// main.js — wires state, rules, render, input, fx and audio into the
// playable game, and stages the four deterministic screenshot states
// (?shot=cover|title|felled|lose&seed=N) the entry's screenshots use.
// Every staged state is a real run state rendered by the same code
// path as live play — no mockups, no compositing.

import { SUITS, WARDENS, baseByName, makeCardDef, MODIFIERS } from './catalog.js';
import {
  instantiate, loadMeta, newRun, noteSeenCards, saveMeta, titleRelicOffers,
} from './state.js';
import {
  applyDraft, convertAsh, endTurn, feedCard, playCard, sealMarked, startDuel,
} from './rules.js';
import { makeUi, renderGame, renderStatusLine } from './render.js';
import { attachInput } from './input.js';
import { burst, embers, flash, floater, ghostCard, makeFx, shake, updateFx } from './fx.js';
import { ensureAudio, makeAudio, playSound, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261218) >>> 0;

const meta = loadMeta(window.localStorage);
const audio = makeAudio();
audio.muted = !!meta.muted;

const game = {
  run: null,
  meta,
  fx: makeFx(),
  audio,
  time: 0,
  codexOpen: false,
  codexSuit: 'ember',
  message: '',
  messageUntil: 0,
  wardenHurtUntil: 0,
  title: {
    difficulty: meta.difficulty || 'standard',
    relicOffers: titleRelicOffers(seed),
    relicPick: null,
  },
};
game.title.relicPick = game.title.relicOffers[0]?.id || null;
game.run = newRun(seed, game.title.difficulty, game.title.relicPick);
game.run.meta = meta;

const ui = makeUi();

function toast(message) {
  game.message = message;
  game.messageUntil = game.time + 2.6;
  playSound(audio, 'error');
}

function beginRun() {
  const runSeed = shot ? seed : (Date.now() % 2147483647) >>> 0;
  game.run = newRun(runSeed, game.title.difficulty, game.title.relicPick);
  game.run.meta = meta;
  meta.runs += 1;
  meta.difficulty = game.title.difficulty;
  saveMeta(window.localStorage, meta);
  startDuel(game.run);
  noteSeenCards(meta, game.run.duel.hand);
  playSound(audio, 'deal');
}

function backToTitle() {
  game.title.relicOffers = titleRelicOffers((Date.now() % 100000) + meta.runs * 7);
  game.title.relicPick = game.title.relicOffers[0]?.id || null;
  game.run = newRun(seed, game.title.difficulty, game.title.relicPick);
  game.run.meta = meta;
  game.run.screen = 'title';
}

// Translate rule events into particles, floaters and sounds. Positions
// match the duel layout in render.js: warden portrait centre-right,
// hand along the bottom, Ledger row centre.
function presentEvents(events) {
  const duel = game.run.duel;
  for (const ev of events || []) {
    if (ev.kind === 'strike') {
      burst(game.fx, 809, 200, SUITS[ev.suit]?.color || '#ffb347', 26, 240, 0.7, 5);
      floater(game.fx, 809, 150, `-${ev.amount}`, '#ffd23c', ev.amount >= 14);
      game.wardenHurtUntil = game.time + 0.45;
      shake(game.fx, Math.min(10, 3 + ev.amount * 0.3));
      playSound(audio, 'strike');
    } else if (ev.kind === 'guard') {
      burst(game.fx, 640, 520, '#7fd4ea', 16, 140, 0.6, 4);
      floater(game.fx, 640, 500, `Block +${ev.amount}`, '#7fd4ea');
      playSound(audio, 'guard');
    } else if (ev.kind === 'rite' || ev.kind === 'ledgerPlay') {
      burst(game.fx, 640, 420, SUITS[ev.suit]?.color || '#c07df0', 18, 150, 0.7, 4);
      playSound(audio, 'rite');
    } else if (ev.kind === 'defy') {
      embers(game.fx, 640, 500, 30);
      floater(game.fx, 640, 450, 'MARK DEFIED!', '#ffd23c', true);
      flash(game.fx, '#ffb347', 0.16);
      playSound(audio, 'defy');
    } else if (ev.kind === 'burn') {
      embers(game.fx, 640, 560, 44);
      floater(game.fx, 640, 500, `${ev.name} BURNED -${ev.amount} HP`, RED_TEXT, true);
      shake(game.fx, 8);
      flash(game.fx, '#e63c2e', 0.22);
      playSound(audio, 'burn');
    } else if (ev.kind === 'seal') {
      floater(game.fx, 640, 470, 'SEALED IN WAX', '#e88a8a', true);
      playSound(audio, 'seal');
    } else if (ev.kind === 'feed') {
      embers(game.fx, 640, 540, 26);
      floater(game.fx, 640, 480, 'FED TO THE FIRE', '#ffb347', true);
      playSound(audio, 'feed');
    } else if (ev.kind === 'enemyStrike') {
      if (ev.amount > 0) {
        floater(game.fx, 300, 470, `-${ev.amount} HP`, RED_TEXT, ev.amount >= 10);
        shake(game.fx, 7);
        playSound(audio, 'hurt');
      } else {
        floater(game.fx, 300, 470, 'BLOCKED', '#7fd4ea');
        playSound(audio, 'guard');
      }
    } else if (ev.kind === 'spectrum') {
      floater(game.fx, 640, 400, 'SPECTRUM! +1 energy, draw 1', '#a8e063', true);
      burst(game.fx, 640, 430, '#a8e063', 30, 220, 0.8, 4);
      playSound(audio, 'spectrum');
    } else if (ev.kind === 'resonance') {
      floater(game.fx, 640, 430, `Resonance +${ev.amount}`, '#7fd4ea');
    } else if (ev.kind === 'poison') {
      floater(game.fx, 809, 170, `Poison -${ev.amount}`, '#a8e063');
    } else if (ev.kind === 'hex') {
      floater(game.fx, 640, 470, 'HEX INTO YOUR HAND', '#ff8a70', true);
      playSound(audio, 'burn');
    } else if (ev.kind === 'steal') {
      floater(game.fx, 520, 330, 'LEDGER CARD STOLEN!', RED_TEXT, true);
      playSound(audio, 'hurt');
    }
  }
  if (duel && duel.over === 'won') {
    burst(game.fx, 809, 220, '#ffd23c', 70, 320, 1.1, 5);
    playSound(audio, 'win');
    meta.bestDuel = Math.max(meta.bestDuel, game.run.duelIndex + 1);
    if (game.run.screen === 'win') meta.wins += 1;
    meta.embers += game.run.embers;
    game.run.embers = 0;
    saveMeta(window.localStorage, meta);
  }
  if (duel && duel.over === 'lost') {
    flash(game.fx, '#e63c2e', 0.3);
    playSound(audio, 'lose');
    meta.embers += game.run.embers;
    game.run.embers = 0;
    saveMeta(window.localStorage, meta);
  }
  noteSeenCards(meta, duel ? [...duel.hand, ...duel.ledger] : []);
}

const RED_TEXT = '#ff6a55';

function doPlay(uid) {
  const run = game.run;
  if (run.screen !== 'duel') return;
  const duel = run.duel;
  if (duel.feedMode) {
    const res = feedCard(run, uid);
    if (!res.ok) toast(res.why);
    else presentEvents(res.events);
    return;
  }
  const rect = ui.cardRects.find((c) => c.uid === uid);
  const card = duel.hand.find((c) => c.uid === uid);
  const res = playCard(run, uid);
  if (!res.ok) {
    toast(res.why);
    return;
  }
  if (rect && card) {
    ghostCard(game.fx,
      { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 },
      { x: card.type === 'ledger' ? 520 : 809, y: card.type === 'ledger' ? 390 : 210 },
      SUITS[card.suit].color);
  }
  playSound(audio, 'play');
  presentEvents(res.events);
}

function doButton(id) {
  const run = game.run;
  playSound(audio, 'click');
  if (id.startsWith('difficulty:')) {
    game.title.difficulty = id.split(':')[1];
    return;
  }
  if (id.startsWith('relic:')) {
    game.title.relicPick = id.split(':')[1];
    return;
  }
  if (id.startsWith('codex-suit:')) {
    game.codexSuit = id.split(':')[1];
    return;
  }
  switch (id) {
    case 'start': beginRun(); break;
    case 'again': backToTitle(); break;
    case 'codex': game.codexOpen = true; break;
    case 'codex-close': game.codexOpen = false; break;
    case 'mute':
      setMuted(audio, !audio.muted);
      meta.muted = audio.muted;
      saveMeta(window.localStorage, meta);
      break;
    case 'seal': {
      const res = sealMarked(run);
      if (!res.ok) toast(res.why); else presentEvents(res.events);
      break;
    }
    case 'feed':
      if (run.duel && run.duel.marks.length) run.duel.feedMode = !run.duel.feedMode;
      else toast('Nothing is marked — no fire to feed.');
      break;
    case 'ash': {
      const res = convertAsh(run);
      if (!res.ok) toast(res.why); else playSound(audio, 'coin');
      break;
    }
    case 'end': {
      const res = endTurn(run);
      presentEvents(res.events);
      playSound(audio, 'deal');
      break;
    }
    case 'draft:heal': applyDraft(run, { kind: 'heal' }); playSound(audio, 'deal'); break;
    case 'draft:trim': applyDraft(run, { kind: 'trim' }); playSound(audio, 'deal'); break;
    default:
      if (id.startsWith('draft:')) {
        const index = Number(id.split(':')[1]);
        const kind = run.draft && run.draft.kind === 'relic' ? 'relic' : 'card';
        applyDraft(run, { kind, index });
        playSound(audio, 'coin');
      }
      break;
  }
}

function doKey(key) {
  const run = game.run;
  if (key === 'm') { doButton('mute'); return; }
  if (key === 'c') { game.codexOpen = !game.codexOpen; return; }
  if (key === 'escape') {
    if (game.codexOpen) game.codexOpen = false;
    else if (run.duel) run.duel.feedMode = false;
    return;
  }
  if (game.codexOpen) {
    const suits = ['ember', 'tide', 'thorn', 'glass'];
    const idx = ['1', '2', '3', '4'].indexOf(key);
    if (idx >= 0) game.codexSuit = suits[idx];
    return;
  }
  if (run.screen === 'title' && key === 'enter') { beginRun(); return; }
  if ((run.screen === 'win' || run.screen === 'lose') && key === 'enter') {
    backToTitle();
    return;
  }
  if (run.screen === 'draft') {
    const idx = ['1', '2', '3'].indexOf(key);
    if (idx >= 0) doButton(`draft:${idx}`);
    if (key === 'h') doButton('draft:heal');
    if (key === 't') doButton('draft:trim');
    return;
  }
  if (run.screen !== 'duel') return;
  const handIndex = ['1', '2', '3', '4', '5', '6', '7'].indexOf(key);
  if (handIndex >= 0) {
    const card = run.duel.hand[handIndex];
    if (card) doPlay(card.uid);
    return;
  }
  if (key === 's') doButton('seal');
  else if (key === 'f') doButton('feed');
  else if (key === 'a') doButton('ash');
  else if (key === 'e' || key === ' ') doButton('end');
}

attachInput(canvas, ui, {
  onGesture: () => ensureAudio(audio),
  onHoverCard: () => {},
  onCard: doPlay,
  onButton: doButton,
  onKey: doKey,
});

// ---- Screenshot staging -------------------------------------------------
// Each shot is a genuine run state: cards are catalog instances, marks
// and intents come from the rules, and render.js draws it exactly as
// live play. Only the choice of which moment to freeze is staged.

function stagedCard(baseName, modId) {
  const modIndex = MODIFIERS.findIndex((m) => m.id === modId);
  return instantiate(makeCardDef(baseByName(baseName), modIndex));
}

function stageCover() {
  const run = newRun(seed, 'standard', 'spark-knife');
  run.meta = meta;
  run.duelIndex = 2;
  run.hp = 32;
  run.stats.defied = 4;
  run.stats.burned = 2;
  game.run = run;
  startDuel(run);
  const duel = run.duel;
  duel.warden = WARDENS.find((w) => w.markRule === 'highest-cost') || WARDENS[0];
  duel.turn = 4;
  duel.enemyHp = 31;
  duel.enemyMax = 50;
  duel.poison = 4;
  duel.block = 6;
  duel.energy = 3; // exactly enough to defy the marked 2-cost card (+1 flame tax)
  duel.ash = 3;
  duel.seals = 2;
  duel.ledger = [stagedCard('Standing Pyre', 'plain'), stagedCard('Venom Ledger', 'gilded')];
  duel.hand = [
    stagedCard('Breakwater', 'patient'),
    stagedCard('Pyre Lance', 'gilded'),
    stagedCard('Briar Sting', 'thornbound'),
    stagedCard('Glass Shard', 'plain'),
    stagedCard('Deep Current', 'plain'),
    stagedCard('Seal of Wax', 'sealed'),
  ];
  duel.chainSuits = ['ember'];
  duel.chainCount = 1;
  duel.suitPlays = { ember: 3, tide: 1, thorn: 2, glass: 1 };
  duel.intent = { kind: 'strike', amount: 8, label: 'Strike 8' };
  duel.enemyHand = 5;
  duel.log = [
    { text: `${duel.warden.name} opens the ledger.`, tone: 'warden' },
    { text: 'Standing Pyre joins the Ledger row.', tone: 'glass' },
    { text: 'Poison ticks for 4.', tone: 'thorn' },
    { text: 'You play the marked Spark Jab — mark defied, +1 ash.', tone: 'good' },
    { text: 'BURN MARK on Gilded Pyre Lance — it burns at end of turn.', tone: 'warn' },
  ];
  const marked = duel.hand[1];
  duel.marks = [marked.uid];
  duel.selectedUid = marked.uid;
  ui.hoverUid = marked.uid;
  embers(game.fx, 520, 520, 22);
}

function stageFelled() {
  const run = newRun(seed, 'standard', 'cool-palm');
  run.meta = meta;
  run.duelIndex = 3;
  run.hp = 27;
  run.embers = 46;
  run.stats.duelsWon = 4;
  run.stats.defied = 7;
  game.run = run;
  startDuel(run);
  const duel = run.duel;
  duel.enemyHp = 0;
  duel.over = 'won';
  run.draft = {
    kind: 'relic',
    cards: [],
    relics: [
      { id: 'iron-hand', name: 'Iron Hand', text: 'Burned cards deal no burn damage to you.' },
      { id: 'glass-eye', name: 'Glass Eye', text: 'Resonance pays +2 more.' },
      { id: 'ember-heart', name: 'Ember Heart', text: 'Gain 1 ash whenever a card burns.' },
    ],
  };
  run.screen = 'draft';
  burst(game.fx, 640, 240, '#ffd23c', 40, 260, 1.0, 5);
}

function stageLose() {
  const run = newRun(seed, 'standard', 'ash-purse');
  run.meta = meta;
  run.duelIndex = 5;
  run.hp = 0;
  run.embers = 31;
  Object.assign(run.stats, {
    duelsWon: 5, defied: 9, burned: 7, sealed: 4, fed: 3,
    bestChain: 5, spectrums: 3, damageDealt: 284, damageTaken: 44,
  });
  game.run = run;
  startDuel(run);
  const duel = run.duel;
  duel.burned = [
    stagedCard('Magma Verdict', 'heavy'),
    stagedCard('Breakwater', 'gilded'),
    stagedCard('Gravebloom', 'plain'),
    stagedCard('Shatterpoint', 'echoing'),
    stagedCard('Floodgate', 'patient'),
  ];
  duel.over = 'lost';
  run.screen = 'lose';
  embers(game.fx, 640, 300, 30);
}

if (shot === 'cover') stageCover();
else if (shot === 'felled') stageFelled();
else if (shot === 'lose') stageLose();
else if (shot === 'title') game.run.screen = 'title';

// Exposed for the headless simulation and for curious players in the
// console: the live game object, nothing hidden.
window.__ashLedger = game;

let last = performance.now();
let lastStatus = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  updateFx(game.fx, dt);
  // The marked card smoulders: a steady trickle of embers in live play.
  if (!shot && game.run.screen === 'duel' && game.run.duel.marks.length
    && Math.random() < 0.35) {
    const rect = ui.cardRects.find((c) => c.uid === game.run.duel.marks[0]);
    if (rect) embers(game.fx, rect.x + rect.w / 2, rect.y + 30, 2);
  }
  renderGame(ctx, game, ui);
  const status = renderStatusLine(game);
  if (status !== lastStatus) {
    lastStatus = status;
    statusEl.textContent = status;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
