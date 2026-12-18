// render.js — draws every screen on one 1280x720 canvas: title, the
// duel table (your hand, the warden's hand, the Ledger row, the burn
// mark), the PLAN / CHAIN / FIX consequence panel, draft, win, loss
// and the codex. It also registers clickable rects into ui.buttons and
// ui.cardRects for input.js. Reading state only — never mutating it.

import {
  ACHIEVEMENTS, BASES, DIFFICULTIES, MARK_RULES, MODIFIERS, RELICS,
  SUITS, SUIT_ORDER, WARDENS, BOSSES, cardRulesText, catalogCounts,
  makeCardDef, relicById,
} from './catalog.js';
import { forecast, markedCards } from './rules.js';
import {
  drawCardArt, drawCardBack, drawEnergyOrb, drawFlame, drawSealWax,
  drawSuitShape, drawTable, drawWarden,
} from './art.js';
import { ambientAsh, drawFx, roundRect } from './fx.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const INK = '#f3e6cf';
const DIM = '#c9b48f';
const GOLD = '#c9973f';
const RED = '#ff5340';
const PANEL = 'rgba(24,13,7,0.88)';

export function makeUi() {
  return { buttons: [], cardRects: [], hoverUid: null, hoverButton: null, mouseX: 0, mouseY: 0 };
}

function font(size, weight) {
  return `${weight || 700} ${size}px Georgia, 'Times New Roman', serif`;
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.save();
  ctx.font = font(size, weight);
  ctx.fillStyle = color || INK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function wrapText(ctx, str, maxWidth, size, weight) {
  ctx.save();
  ctx.font = font(size, weight);
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

function wrapped(ctx, str, x, y, maxWidth, size, color, lineH, align, weight) {
  const lines = wrapText(ctx, str, maxWidth, size, weight);
  lines.forEach((line, i) => text(ctx, line, x, y + i * (lineH || size * 1.25), size, color, align, weight));
  return y + lines.length * (lineH || size * 1.25);
}

function panel(ctx, x, y, w, h, fill, stroke) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || PANEL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke || 'rgba(201,151,63,0.65)';
  ctx.stroke();
  ctx.restore();
}

function button(ctx, ui, id, x, y, w, h, label, opts) {
  const o = opts || {};
  const hovered = ui.hoverButton === id;
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (o.disabled) {
    grad.addColorStop(0, '#3a2c1e');
    grad.addColorStop(1, '#241a10');
  } else if (o.primary) {
    grad.addColorStop(0, hovered ? '#ffb347' : '#e8792e');
    grad.addColorStop(1, hovered ? '#e8792e' : '#b34a16');
  } else {
    grad.addColorStop(0, hovered ? '#5a3d22' : '#3d2812');
    grad.addColorStop(1, hovered ? '#3d2812' : '#281809');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = o.selected ? 3.5 : 2;
  ctx.strokeStyle = o.selected ? '#ffd23c' : (hovered ? '#ffd23c' : GOLD);
  ctx.stroke();
  ctx.restore();
  const lines = wrapText(ctx, label, w - 16, o.size || 17, 900);
  lines.slice(0, 2).forEach((line, i) => {
    text(ctx, line, x + w / 2, y + h / 2 + 6 + (i - (lines.length - 1) / 2) * 19,
      o.size || 17, o.disabled ? '#8a7558' : (o.primary ? '#fff6e0' : INK), 'center', 900);
  });
  if (!o.disabled) ui.buttons.push({ id, x, y, w, h });
}

function hpBar(ctx, x, y, w, h, hp, max, color, label) {
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const frac = Math.max(0, Math.min(1, hp / max));
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * frac, h - 4, (h - 4) / 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(243,230,207,0.5)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 6, 16, '#ffffff', 'center', 900);
}

// One card face. Cost orb top-left, suit shape + name in the header,
// procedural art, type line, rules text, power badge bottom-right.
// Marked cards get a pulsing red frame and a BURNS ribbon; sealed
// cards get the wax stamp; flipped Ledger cards are tinted hostile.
export function drawCard(ctx, card, x, y, w, h, opts) {
  const o = opts || {};
  const suit = SUITS[card.suit];
  const time = o.time || 0;
  ctx.save();
  if (o.angle) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(o.angle);
    ctx.translate(-w / 2, -h / 2);
    x = 0; y = 0;
  }
  // Shadow + body
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = o.hover ? 22 : 10;
  ctx.shadowOffsetY = o.hover ? 10 : 5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = o.flipped ? '#e8d3c8' : '#f7ecd4';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 12);
  ctx.lineWidth = o.marked ? 5 : 3;
  ctx.strokeStyle = o.marked
    ? (Math.sin(time * 6) > 0 ? RED : '#ffb347')
    : (o.selected ? '#ffd23c' : suit.deep);
  ctx.stroke();
  // Header band in suit colour
  ctx.save();
  roundRect(ctx, x + 3, y + 3, w - 6, h * 0.20, 9);
  ctx.fillStyle = suit.color;
  ctx.fill();
  ctx.restore();
  drawSuitShape(ctx, card.suit, x + w - 17, y + h * 0.105, Math.min(13, w * 0.09), '#ffffff');
  const nameSize = card.name.length > 14 && w < 140 ? 12 : (card.name.length > 19 ? 12.5 : 14.5);
  const nameLines = wrapText(ctx, card.name, w - 52, nameSize, 900).slice(0, 2);
  nameLines.forEach((line, i) => {
    text(ctx, line, x + 34, y + 21 + i * 14, nameSize, suit.ink, 'left', 900);
  });
  // Cost orb
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 17, y + 17, 14, 0, Math.PI * 2);
  const cg = ctx.createRadialGradient(x + 12, y + 12, 2, x + 17, y + 17, 15);
  cg.addColorStop(0, '#ffe9a8');
  cg.addColorStop(1, o.affordable === false ? '#7a6a55' : '#e8792e');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#5a2c08';
  ctx.stroke();
  ctx.restore();
  text(ctx, String(card.cost), x + 17, y + 24, 19, '#3a1406', 'center', 900);
  // Art window
  drawCardArt(ctx, card, x + 8, y + h * 0.225, w - 16, h * 0.34, time);
  // Type line
  const typeLabel = `${suit.name} ${card.type[0].toUpperCase()}${card.type.slice(1)}`;
  text(ctx, typeLabel, x + 10, y + h * 0.625, 13, suit.deep, 'left', 900);
  drawSuitShape(ctx, card.suit, x + w - 15, y + h * 0.605, 8, suit.color);
  // Rules text
  wrapped(ctx, cardRulesText(card), x + 10, y + h * 0.685, w - 20, 13.5, '#33241a', 16, 'left', 700);
  // Flavour, small and italic-ish at the foot
  const flavour = wrapText(ctx, card.flavour || '', w - 52, 10.5, 400).slice(0, 2);
  flavour.forEach((line, i) => {
    text(ctx, line, x + 10, y + h - 22 + i * 12, 10.5, '#8a7156', 'left', 400);
  });
  // Power badge
  if (card.type !== 'rite') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + w - 19, y + h - 19, 16, 0, Math.PI * 2);
    ctx.fillStyle = card.type === 'guard' ? '#14506e' : (card.type === 'ledger' ? '#56257e' : '#a52828');
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f7ecd4';
    ctx.stroke();
    ctx.restore();
    text(ctx, String(card.power), x + w - 19, y + h - 12, 18, '#ffffff', 'center', 900);
  }
  if (o.hotkey) {
    ctx.save();
    roundRect(ctx, x + 5, y + h - 24, 19, 19, 5);
    ctx.fillStyle = 'rgba(20,10,5,0.85)';
    ctx.fill();
    ctx.restore();
    text(ctx, o.hotkey, x + 14.5, y + h - 10, 13, '#ffd23c', 'center', 900);
  }
  if (o.marked) {
    // BURNS ribbon across the art
    ctx.save();
    ctx.translate(x + w / 2, y + h * 0.40);
    ctx.rotate(-0.10);
    roundRect(ctx, -w * 0.46, -15, w * 0.92, 30, 6);
    ctx.fillStyle = 'rgba(165,30,20,0.94)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd23c';
    ctx.stroke();
    ctx.restore();
    text(ctx, 'BURNS! +1⚡ DEFY', x + w / 2, y + h * 0.40 + 5, Math.min(14.5, w * 0.105), '#ffffff', 'center', 900);
    drawFlame(ctx, x + 14, y + 6, 11, 34 + Math.sin(time * 7) * 5);
    drawFlame(ctx, x + w - 14, y + 6, 11, 30 + Math.cos(time * 6.3) * 5);
  }
  if (card.sealed || o.sealed) drawSealWax(ctx, x + w - 24, y + h * 0.30, 17);
  if (o.flipped) {
    text(ctx, 'STOLEN', x + w / 2, y + h * 0.52, 16, '#a52828', 'center', 900);
  }
  if (o.dim) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(20,12,6,0.45)';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Ledger cards on the table get a compact face: art, name, and the one
// line that matters — what it ticks for each turn.
function drawLedgerMini(ctx, card, x, y, w, h, time) {
  const suit = SUITS[card.suit];
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = card.flipped > 0 ? '#e8d3c8' : '#f7ecd4';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = card.flipped > 0 ? RED : suit.deep;
  ctx.stroke();
  ctx.restore();
  drawCardArt(ctx, card, x + 5, y + 5, w - 10, 44, time);
  const nameLines = wrapText(ctx, card.name, w - 10, 11, 900).slice(0, 2);
  nameLines.forEach((line, i) => {
    text(ctx, line, x + w / 2, y + 63 + i * 12, 11, '#33241a', 'center', 900);
  });
  const tick = card.effect === 'tickDraw' ? 'draw 1/turn'
    : `${card.effect.replace('tick', '').toLowerCase()} ${card.power}/turn`;
  text(ctx, card.flipped > 0 ? 'STOLEN' : tick, x + w / 2, y + h - 8, 11.5,
    card.flipped > 0 ? RED : suit.deep, 'center', 900);
  drawSuitShape(ctx, card.suit, x + 12, y + 14, 7, '#ffffff');
}

function scaleStrip(ctx, x, y, align) {
  const c = catalogCounts();
  text(ctx, `${c.cards} named cards  •  ${c.wardens} wardens + ${c.bosses} bosses  •  ${c.relics} relics  •  ${c.duels} duels`,
    x, y, 15, DIM, align || 'center', 700);
}

export function renderGame(ctx, game, ui) {
  const { run, fx } = game;
  const time = game.time;
  ui.buttons = [];
  ui.cardRects = [];
  ctx.save();
  if (fx.shake > 0) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  drawTable(ctx, VIEW_W, VIEW_H, time);
  ambientAsh(ctx, time, VIEW_W, VIEW_H);
  if (run.screen === 'title') drawTitle(ctx, game, ui);
  else if (run.screen === 'duel') drawDuel(ctx, game, ui);
  else if (run.screen === 'draft') drawDraft(ctx, game, ui);
  else if (run.screen === 'win') drawEnd(ctx, game, ui, true);
  else if (run.screen === 'lose') drawEnd(ctx, game, ui, false);
  if (game.codexOpen) drawCodex(ctx, game, ui);
  drawFx(ctx, fx, VIEW_W, VIEW_H);
  if (game.message && game.messageUntil > time) {
    panel(ctx, VIEW_W / 2 - 320, VIEW_H - 58, 640, 42, 'rgba(60,16,8,0.94)', RED);
    text(ctx, game.message, VIEW_W / 2, VIEW_H - 31, 17, '#ffe9d9', 'center', 900);
  }
  ctx.restore();
}

function drawTitle(ctx, game, ui) {
  const { run, meta, title } = game;
  const time = game.time;
  text(ctx, 'THE ASH LEDGER', 56, 92, 64, '#ffd9a8', 'left', 900);
  text(ctx, 'Your hand is the battlefield. The warden marks a card to burn — every turn.',
    58, 126, 20, INK, 'left', 700);
  text(ctx, 'Play it and defy the mark. Seal it in wax. Feed the fire a cheaper card. Or let it burn.',
    58, 152, 17, DIM, 'left', 400);
  scaleStrip(ctx, 58, 182, 'left');

  // A fan of sample cards, one of them marked and burning.
  const samples = [
    makeCardDef(0, 1), makeCardDef(9, 4), makeCardDef(18, 10),
    makeCardDef(27, 5), makeCardDef(5, 8),
  ];
  // Marked sample drawn last so its ribbon sits on top of the fan.
  [0, 1, 3, 4, 2].forEach((i) => {
    const def = samples[i];
    const card = { ...def, uid: -i - 1, sealed: i === 3 };
    const x = 84 + i * 118;
    const y = 232 + Math.abs(i - 2) * 16;
    drawCard(ctx, card, x, y, 148, 208, {
      time, angle: (i - 2) * 0.055, marked: i === 2, affordable: true,
    });
  });
  text(ctx, '▲ Ember damage   ● Tide block   ◆ Thorn poison   ★ Glass seals — suits are shapes, not just colours',
    58, 492, 15, DIM, 'left', 700);

  // How to play, four steps.
  panel(ctx, 52, 512, 640, 150);
  text(ctx, 'HOW A DUEL WORKS', 72, 542, 17, '#ffd23c', 'left', 900);
  const steps = [
    '1. The warden BURN-MARKS a card in your hand and shows their intent.',
    '2. Spend energy: same suit again = Resonance, three suits = Spectrum.',
    '3. Answer the mark — play it (defy bonus), seal it (S), feed it (F).',
    '4. End turn (E): unanswered marks burn, then the warden acts. Fell 8 wardens.',
  ];
  steps.forEach((s, i) => text(ctx, s, 72, 570 + i * 24, 16, INK, 'left', 400));

  // Right column: difficulty, starting relic, start.
  panel(ctx, 724, 196, 504, 466);
  text(ctx, 'DIFFICULTY', 748, 232, 16, '#ffd23c', 'left', 900);
  DIFFICULTIES.forEach((d, i) => {
    button(ctx, ui, `difficulty:${d.id}`, 748 + i * 162, 244, 152, 46, d.name, {
      selected: title.difficulty === d.id, size: 17,
    });
  });
  const diff = DIFFICULTIES.find((d) => d.id === title.difficulty) || DIFFICULTIES[1];
  text(ctx, diff.note, 748, 314, 15, DIM, 'left', 400);
  text(ctx, 'CHOOSE A STARTING RELIC', 748, 350, 16, '#ffd23c', 'left', 900);
  title.relicOffers.forEach((relic, i) => {
    const y = 362 + i * 74;
    const selected = title.relicPick === relic.id;
    panel(ctx, 748, y, 456, 64, selected ? 'rgba(90,50,16,0.95)' : 'rgba(40,24,12,0.9)',
      selected ? '#ffd23c' : 'rgba(201,151,63,0.5)');
    text(ctx, relic.name, 766, y + 26, 18, '#ffd9a8', 'left', 900);
    wrapped(ctx, relic.text, 766, y + 48, 420, 14, DIM, 16);
    ui.buttons.push({ id: `relic:${relic.id}`, x: 748, y, w: 456, h: 64 });
  });
  button(ctx, ui, 'start', 748, 592, 290, 54, 'OPEN THE LEDGER  (Enter)', { primary: true, size: 19 });
  button(ctx, ui, 'codex', 1052, 592, 152, 54, 'CODEX (C)', { size: 17 });
  text(ctx, `Banked embers ${meta.embers}  •  Runs ${meta.runs}  •  Wins ${meta.wins}  •  Achievements ${meta.achievements.length}/${ACHIEVEMENTS.length}`,
    976, 682, 15, DIM, 'center', 700);
  text(ctx, 'Mouse or keys 1-7 play cards  •  S seal  •  F feed  •  A ash→energy  •  E end turn  •  M mute',
    640, 700, 14.5, DIM, 'center', 400);
  if (run) { /* run exists behind title for meta only */ }
}

function drawDuel(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  const time = game.time;
  const marked = markedCards(duel);

  // Top bar: run progress, warden, scale.
  panel(ctx, 12, 10, 1256, 50, 'rgba(18,9,4,0.92)');
  text(ctx, 'THE ASH LEDGER', 28, 43, 20, '#ffd9a8', 'left', 900);
  for (let i = 0; i < 8; i++) {
    const x = 252 + i * 30;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, 35, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < run.duelIndex ? '#7fce4f' : (i === run.duelIndex ? '#ffb347' : '#3d2812');
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.restore();
    text(ctx, String(i + 1), x, 40, 13, '#160b06', 'center', 900);
  }
  text(ctx, `Duel ${run.duelIndex + 1}/8 — ${duel.warden.name}`,
    512, 43, 18, INK, 'left', 900);
  text(ctx, '432 cards • 24 wardens', 1252, 43, 15, DIM, 'right', 700);

  drawPlanPanel(ctx, game, ui);
  drawArena(ctx, game, ui);
  drawSidePanel(ctx, game, ui);
  drawHand(ctx, game, ui);

  // Burn banner above the hand: the one sentence the game is about.
  if (marked.length) {
    const names = marked.map((c) => c.name).join(' + ');
    panel(ctx, 292, 468, 626, 40, 'rgba(90,18,10,0.95)', RED);
    drawFlame(ctx, 318, 504, 12, 30 + Math.sin(time * 8) * 4);
    text(ctx, `BURN MARK: ${names} burns at end of turn — play it, seal (S), feed (F)`,
      605, 494, 16, '#ffe9d9', 'center', 900);
  } else if (duel.feedMode) {
    panel(ctx, 292, 468, 626, 40, 'rgba(90,50,10,0.95)', '#ffd23c');
    text(ctx, 'FEED MODE: click a card to sacrifice it to the fire (F / Esc cancels)',
      605, 494, 16, '#fff3d9', 'center', 900);
  }
}

function drawPlanPanel(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  const focusUid = ui.hoverUid || duel.selectedUid
    || (duel.marks[0] ?? null);
  const fc = forecast(run, focusUid);
  panel(ctx, 12, 68, 264, 396);
  let y = 96;
  const section = (title, lines, color) => {
    text(ctx, title, 28, y, 16, color, 'left', 900);
    y += 4;
    for (const line of lines.slice(0, 4)) {
      y = wrapped(ctx, `• ${line}`, 28, y + 15, 232, 12.5, INK, 14.5) + 1;
    }
    y += 8;
  };
  section('PLAN', fc.plan, '#ffd23c');
  section('CHAIN', fc.chain, '#7fd4ea');
  section('FIX THE MARK', fc.fix, '#ff8a70');

  // Player vitals + actions under the panel.
  panel(ctx, 12, 472, 264, 104);
  hpBar(ctx, 26, 484, 236, 24, run.hp, run.maxHp,
    run.hp > run.maxHp * 0.35 ? '#7fce4f' : RED, `YOU  ${run.hp}/${run.maxHp} HP`);
  text(ctx, `Block ${duel.block}   Ash ${duel.ash}   Seals ${duel.seals}`, 28, 532, 16, INK, 'left', 900);
  text(ctx, 'Energy', 28, 560, 15, DIM, 'left', 700);
  for (let i = 0; i < Math.max(duel.maxEnergy, duel.energy); i++) {
    drawEnergyOrb(ctx, 96 + i * 30, 553, 11, i < duel.energy, game.time);
  }
  button(ctx, ui, 'seal', 12, 584, 84, 44, 'SEAL (S)', {
    disabled: !duel.marks.length || duel.seals <= 0, size: 15,
  });
  button(ctx, ui, 'feed', 102, 584, 84, 44, duel.feedMode ? 'FEEDING…' : 'FEED (F)', {
    disabled: !duel.marks.length, selected: duel.feedMode, size: 15,
  });
  button(ctx, ui, 'ash', 192, 584, 84, 44, 'ASH→⚡ (A)', {
    disabled: duel.ash < 2 || duel.ashConverted, size: 14,
  });
  button(ctx, ui, 'end', 12, 636, 264, 56, 'END TURN  (E)', { primary: true, size: 21 });
}

function drawArena(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  const time = game.time;

  // The warden's hand: face-down cards, fanned, top centre-left.
  text(ctx, `${duel.warden.short}'s hand`, 352, 92, 15, DIM, 'left', 700);
  for (let i = 0; i < duel.enemyHand; i++) {
    drawCardBack(ctx, 352 + i * 52, 100 + Math.abs(i - 2) * 5, 62, 88, (i - 2) * 0.07);
  }
  // Intent card, face up: what they will do after the fire collects.
  panel(ctx, 352, 206, 300, 86, 'rgba(70,20,12,0.92)', RED);
  text(ctx, 'WARDEN INTENT', 368, 232, 15, '#ff8a70', 'left', 900);
  wrapped(ctx, duel.intent ? duel.intent.label : '—', 368, 258, 268, 19, '#ffffff', 22, 'left', 900);
  text(ctx, `Pattern: ${duel.warden.patternLabel} • ${MARK_RULES[duel.warden.markRule]}`,
    368, 282, 12.5, DIM, 'left', 400);

  // Warden portrait + HP.
  drawWarden(ctx, duel.warden, 700, 76, 218, 252, time, game.wardenHurtUntil > time);
  hpBar(ctx, 700, 336, 218, 26, duel.enemyHp, duel.enemyMax, '#e63c2e',
    `${duel.warden.short}  ${duel.enemyHp}/${duel.enemyMax}`);
  const status = [];
  if (duel.enemyBlock) status.push(`Block ${duel.enemyBlock}`);
  if (duel.poison) status.push(`Poison ${duel.poison}`);
  if (duel.vulnerable) status.push(`Vulnerable ${duel.vulnerable}`);
  if (duel.weaken) status.push(`Weakened ${duel.weaken}`);
  text(ctx, status.join('   ') || 'No status', 809, 384, 15, '#ffd9a8', 'center', 900);

  // Ledger row: persistent cards on the table, four slots.
  text(ctx, 'LEDGER ROW — ticks every turn (stolen cards work for the warden)',
    352, 326, 14.5, DIM, 'left', 700);
  for (let i = 0; i < 4; i++) {
    const x = 352 + i * 86;
    const card = duel.ledger[i];
    if (card) {
      drawLedgerMini(ctx, card, x, 336, 78, 110, time);
    } else {
      ctx.save();
      roundRect(ctx, x, 336, 78, 110, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.fill();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(201,151,63,0.55)';
      ctx.stroke();
      ctx.restore();
      text(ctx, 'empty', x + 39, 396, 13, DIM, 'center', 400);
    }
  }
  // Chain meter
  const chain = duel.chainSuits.map((s) => SUITS[s].glyph).join(' ');
  text(ctx, `Chain this turn: ${chain || '—'}  (${duel.chainCount} played)`,
    352, 462, 15, '#7fd4ea', 'left', 700);
}

function drawSidePanel(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  panel(ctx, 934, 68, 334, 396);
  text(ctx, duel.warden.name, 950, 96, 16.5, '#ffd9a8', 'left', 900);
  wrapped(ctx, `“${duel.warden.quote}”`, 950, 120, 302, 14, DIM, 17);
  text(ctx, `Turn ${duel.turn}  •  Deck ${duel.drawPile.length}  •  Discard ${duel.discard.length}  •  Burned ${duel.burned.length}`,
    950, 168, 15, INK, 'left', 700);
  const relicNames = run.relics.map((id) => relicById(id)?.name).filter(Boolean);
  wrapped(ctx, `Relics: ${relicNames.join(', ') || 'none'}`, 950, 192, 302, 13.5, '#c07df0', 16);
  text(ctx, 'DUEL LOG', 950, 238, 15, '#ffd23c', 'left', 900);
  const tones = {
    warn: '#ff8a70', burn: '#ff5340', good: '#a8e063', hurt: '#ff8a70',
    glass: '#d9b8ff', thorn: '#a8e063', ember: '#ffb347', tide: '#7fd4ea',
    warden: '#ffd9a8', quote: DIM, plain: INK,
  };
  let y = 262;
  for (const entry of duel.log.slice(-9)) {
    y = wrapped(ctx, entry.text, 950, y, 302, 13, tones[entry.tone] || INK, 15) + 3;
    if (y > 448) break;
  }
  button(ctx, ui, 'codex', 934, 472, 160, 44, 'CODEX (C)', { size: 15 });
  button(ctx, ui, 'mute', 1108, 472, 160, 44, game.audio.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', { size: 15 });
  panel(ctx, 934, 524, 334, 168);
  text(ctx, 'ANSWERING THE MARK', 950, 550, 15, '#ffd23c', 'left', 900);
  const tips = [
    'Play it: defy bonus + ash.',
    'Seal it (S): wax stops one mark.',
    'Feed it (F): a cheaper card burns.',
    'Ignore it: it burns, you bleed, ash +1.',
    'Sealed-modifier cards are never marked.',
  ];
  tips.forEach((tip, i) => text(ctx, `• ${tip}`, 950, 576 + i * 23, 14.5, INK, 'left', 400));
}

function drawHand(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  const time = game.time;
  const hand = duel.hand;
  const cardW = 122;
  const cardH = 172;
  const spacing = hand.length <= 1 ? 0 : Math.min(106, 530 / (hand.length - 1));
  const totalW = cardW + spacing * Math.max(0, hand.length - 1);
  const startX = 605 - totalW / 2;
  const baseY = VIEW_H - cardH - 12;
  // Draw plain cards first, marked/hovered last, so the BURNS ribbon
  // is never hidden under a neighbour.
  const order = hand.map((card, i) => ({ card, i })).sort((a, b) => {
    const rank = (e) => (duel.marks.includes(e.card.uid) ? 2 : 0)
      + (ui.hoverUid === e.card.uid ? 1 : 0);
    return rank(a) - rank(b);
  });
  order.forEach(({ card, i }) => {
    const marked = duel.marks.includes(card.uid);
    const hovered = ui.hoverUid === card.uid;
    const x = startX + i * spacing;
    const lift = hovered ? 30 : (marked ? 14 + Math.sin(time * 5) * 3 : 0);
    const y = baseY - lift;
    drawCard(ctx, card, x, y, cardW, cardH, {
      time,
      marked,
      hover: hovered,
      selected: duel.selectedUid === card.uid,
      affordable: card.cost + (marked ? 1 : 0) <= duel.energy,
      dim: card.cost + (marked ? 1 : 0) > duel.energy && !marked,
      hotkey: String(i + 1),
      angle: hand.length > 1 ? (i - (hand.length - 1) / 2) * 0.012 : 0,
    });
    ui.cardRects.push({ uid: card.uid, x, y, w: cardW, h: cardH });
  });
  if (!hand.length) {
    text(ctx, 'Your hand is empty — end the turn to draw.', 640, baseY + 90, 19, INK, 'center', 900);
  }
}

function drawDraft(ctx, game, ui) {
  const { run } = game;
  const duel = run.duel;
  const time = game.time;
  text(ctx, 'WARDEN FELLED', 640, 84, 52, '#a8e063', 'center', 900);
  text(ctx, `${duel.warden.name} closes their ledger. Duel ${run.duelIndex + 1} of 8 won — HP ${run.hp}/${run.maxHp}, embers ${run.embers}.`,
    640, 118, 18, INK, 'center', 700);
  for (let i = 0; i < 8; i++) {
    const x = 640 - 7 * 26 + i * 52;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, 152, 16, 0, Math.PI * 2);
    ctx.fillStyle = i <= run.duelIndex ? '#7fce4f' : '#3d2812';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.restore();
    text(ctx, String(i + 1), x, 158, 15, '#160b06', 'center', 900);
  }
  const draft = run.draft;
  if (draft && draft.kind === 'card') {
    text(ctx, 'CHOOSE A CARD FOR YOUR DECK', 640, 208, 20, '#ffd23c', 'center', 900);
    draft.cards.forEach((card, i) => {
      const x = 640 - 330 + i * 232;
      drawCard(ctx, card, x, 228, 196, 276, { time, hover: ui.hoverButton === `draft:${i}`, affordable: true });
      ui.buttons.push({ id: `draft:${i}`, x, y: 228, w: 196, h: 276 });
    });
  } else if (draft && draft.kind === 'relic') {
    text(ctx, 'THE BOSS DROPS A RELIC — CHOOSE ONE', 640, 208, 20, '#ffd23c', 'center', 900);
    draft.relics.forEach((relic, i) => {
      const x = 640 - 330 + i * 232;
      panel(ctx, x, 228, 196, 276, 'rgba(50,28,60,0.95)', '#c07df0');
      text(ctx, '★', x + 98, 300, 54, '#ffd23c', 'center', 900);
      wrapped(ctx, relic.name, x + 98, 348, 168, 21, '#ffd9a8', 24, 'center', 900);
      wrapped(ctx, relic.text, x + 98, 408, 164, 15, INK, 19, 'center', 400);
      ui.buttons.push({ id: `draft:${i}`, x, y: 228, w: 196, h: 276 });
    });
  }
  button(ctx, ui, 'draft:heal', 400, 540, 220, 54, 'REST: HEAL 10', { size: 17 });
  button(ctx, ui, 'draft:trim', 660, 540, 220, 54, 'TRIM WEAKEST CARD', { size: 17 });
  text(ctx, `Deck ${run.deck.length} cards  •  Next: duel ${run.duelIndex + 2} of 8${run.duelIndex + 1 === 3 || run.duelIndex + 1 === 7 ? ' — a BOSS with two burn marks' : ''}`,
    640, 640, 16, DIM, 'center', 700);
  scaleStrip(ctx, 640, 676, 'center');
}

function drawEnd(ctx, game, ui, won) {
  const { run, meta } = game;
  const time = game.time;
  const s = run.stats;
  if (won) {
    text(ctx, 'KEEPER OF THE LEDGER', 640, 110, 58, '#ffd23c', 'center', 900);
    text(ctx, 'Eight wardens felled. Your hand never burned for nothing.', 640, 148, 20, INK, 'center', 700);
    for (let i = 0; i < 5; i++) {
      drawFlame(ctx, 440 + i * 100, 250, 26, 90 + Math.sin(time * 4 + i) * 12);
    }
  } else {
    text(ctx, 'THE LEDGER CLOSES', 640, 110, 58, RED, 'center', 900);
    text(ctx, `${run.duel ? run.duel.warden.name : 'The warden'} collects the last page of your hand.`,
      640, 148, 20, INK, 'center', 700);
    const burned = run.duel ? run.duel.burned.slice(-5) : [];
    burned.forEach((card, i) => {
      drawCard(ctx, card, 640 - 330 + i * 140, 180, 124, 174, { time, dim: true, angle: (i - 2) * 0.06 });
    });
    if (burned.length) text(ctx, 'Cards that burned in the final duel', 640, 382, 15, DIM, 'center', 400);
  }
  panel(ctx, 340, 404, 600, 176);
  const rows = [
    [`Duels won`, `${s.duelsWon}/8`],
    [`Marks defied`, String(s.defied)],
    [`Cards burned`, String(s.burned)],
    [`Seals used / cards fed`, `${s.sealed} / ${s.fed}`],
    [`Best chain / spectrums`, `${s.bestChain} / ${s.spectrums}`],
    [`Damage dealt / taken`, `${s.damageDealt} / ${s.damageTaken}`],
    [`Embers earned this run`, String(run.embers)],
    [`Achievements`, `${meta.achievements.length}/${ACHIEVEMENTS.length}`],
  ];
  rows.forEach(([label, value], i) => {
    const x = 380 + (i % 2) * 300;
    const y = 440 + Math.floor(i / 2) * 36;
    text(ctx, label, x, y, 15.5, DIM, 'left', 700);
    text(ctx, value, x + 238, y, 16.5, INK, 'right', 900);
  });
  button(ctx, ui, 'again', 470, 606, 340, 56, won ? 'NEW RUN  (Enter)' : 'TRY AGAIN  (Enter)', {
    primary: true, size: 20,
  });
  button(ctx, ui, 'codex', 830, 606, 170, 56, 'CODEX (C)', { size: 17 });
}

function drawCodex(ctx, game, ui) {
  const { meta } = game;
  const suitId = game.codexSuit || 'ember';
  const suit = SUITS[suitId];
  ctx.save();
  ctx.fillStyle = 'rgba(8,4,2,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
  panel(ctx, 40, 32, 1200, 656, 'rgba(26,15,8,0.98)', GOLD);
  const c = catalogCounts();
  text(ctx, `CODEX — ${c.cards} named cards (${c.bases} bases × ${c.modifiers} modifiers), ${meta.seenCards.length} seen`,
    64, 76, 26, '#ffd9a8', 'left', 900);
  button(ctx, ui, 'codex-close', 1096, 48, 120, 42, 'CLOSE (Esc)', { size: 15 });
  SUIT_ORDER.forEach((id, i) => {
    const s = SUITS[id];
    button(ctx, ui, `codex-suit:${id}`, 64 + i * 190, 92, 178, 44,
      `${s.glyph} ${s.name}`, { selected: suitId === id, size: 17 });
  });
  text(ctx, suit.blurb, 64, 164, 16, DIM, 'left', 400);

  // Bases of this suit, each with its plain stats.
  const bases = BASES.map((b, i) => ({ b, i })).filter(({ b }) => b[1] === suitId);
  let y = 196;
  bases.forEach(({ b, i }) => {
    const def = makeCardDef(i, 0);
    drawSuitShape(ctx, suitId, 80, y - 5, 9, suit.color);
    text(ctx, `${b[0]}`, 100, y, 16.5, INK, 'left', 900);
    text(ctx, `${def.cost}⚡ ${def.type} ${def.power || ''} — ${cardRulesText(def)}`,
      330, y, 14.5, DIM, 'left', 400);
    y += 30;
  });
  text(ctx, 'Every base also exists in all 12 modifiers:', 64, y + 14, 16, '#ffd23c', 'left', 900);
  MODIFIERS.forEach((m, i) => {
    const x = 64 + (i % 3) * 252;
    const yy = y + 44 + Math.floor(i / 3) * 26;
    text(ctx, `${m.name || 'Plain'} — ${m.note}`, x, yy, 13.5, INK, 'left', 400);
  });

  // Wardens and achievements on the right.
  const rx = 846;
  text(ctx, `${c.wardens} WARDENS + ${c.bosses} BOSSES`, rx, 164, 17, '#ffd23c', 'left', 900);
  let wy = 192;
  for (const w of [...WARDENS.slice(0, 12), ...BOSSES]) {
    text(ctx, `${w.boss ? '★ ' : ''}${w.name}`, rx, wy, 13.5, w.boss ? '#ffd23c' : INK, 'left', 700);
    text(ctx, `${w.patternLabel}, ${MARK_RULES[w.markRule]}`, rx + 14, wy + 16, 12, DIM, 'left', 400);
    wy += 34;
    if (wy > 640) break;
  }
  text(ctx, 'Wardens are drawn seeded per run; bosses guard duels 4 and 8.',
    64, 664, 14, DIM, 'left', 400);
}

export function renderStatusLine(game) {
  const { run } = game;
  if (run.screen === 'title') return 'The Ash Ledger title screen. Choose difficulty and relic, then start.';
  if (run.screen === 'duel') {
    const duel = run.duel;
    const marked = markedCards(duel).map((c) => c.name).join(', ');
    return `Duel ${run.duelIndex + 1} of 8 versus ${duel.warden.name}. `
      + `Your HP ${run.hp}, warden HP ${duel.enemyHp}. `
      + (marked ? `Burn mark on ${marked}. ` : 'No burn mark. ')
      + `Intent: ${duel.intent ? duel.intent.label : 'none'}.`;
  }
  if (run.screen === 'draft') return 'Warden felled. Choose a reward.';
  if (run.screen === 'win') return 'You won the run. Keeper of the Ledger.';
  if (run.screen === 'lose') return 'You lost. The ledger closes.';
  return 'The Ash Ledger.';
}
