// rules.js — the duel itself. The warden burn-marks a card in your hand
// every turn; everything else (energy, suits, Ledger cards, poison) is
// the machinery you use to answer that one threat: play it and defy the
// mark, seal it with wax, feed the fire a cheaper card, or let it burn
// and take the ash. DOM-free: the browser and the simulator share this.

import { INTENT_PATTERNS, MARK_RULES, SUITS, cardRulesText } from './catalog.js';
import {
  awardAchievement, handSize, hasRelic, instantiate, newDuel, pushLog,
  randomCatalogCard, relicOffers, rngInt, rngPick, shuffle,
} from './state.js';

export function patternOf(warden) {
  return INTENT_PATTERNS.find((p) => p.id === warden.pattern) || INTENT_PATTERNS[0];
}

export function startDuel(run) {
  const duel = newDuel(run);
  run.duel = duel;
  run.screen = 'duel';
  pushLog(duel, `${duel.warden.name} opens the ledger.`, 'warden');
  pushLog(duel, `“${duel.warden.quote}”`, 'quote');
  pushLog(duel, `They ${MARK_RULES[duel.warden.markRule]}.`, 'warn');
  beginTurn(run, true);
  return duel;
}

export function drawCards(run, n) {
  const duel = run.duel;
  const drawn = [];
  for (let i = 0; i < n; i++) {
    if (duel.hand.length >= 9) break;
    if (duel.drawPile.length === 0) {
      if (duel.discard.length === 0) break;
      duel.drawPile = shuffle(run.rng, duel.discard.splice(0));
      pushLog(duel, 'Discard shuffled back into the deck.', 'plain');
    }
    const card = duel.drawPile.pop();
    duel.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function beginTurn(run, first) {
  const duel = run.duel;
  duel.turn += 1;
  run.stats.turns += 1;
  duel.energy = duel.maxEnergy + (duel.pendingEnergy || 0);
  duel.pendingEnergy = 0;
  duel.block = 0;
  duel.chainSuits = [];
  duel.chainCount = 0;
  duel.spectrumDone = false;
  duel.feedMode = false;
  duel.ashConverted = false;
  for (const c of duel.hand) c.sealed = false;

  // Ledger cards tick first: the table you built works before you do.
  const events = tickLedger(run, first);
  // Poison ticks, then fades by one.
  if (duel.poison > 0 && duel.enemyHp > 0) {
    const dealt = damageEnemy(run, duel.poison, 'poison');
    pushLog(duel, `Poison ticks for ${dealt}.`, 'thorn');
    duel.poison = Math.max(0, duel.poison - 1);
    events.push({ kind: 'poison', amount: dealt });
  }
  if (checkDuelEnd(run)) return events;

  const want = first ? handSize(run) + (hasRelic(run, 'tide-bell') ? 1 : 0) : 2;
  drawCards(run, want);
  chooseMarks(run);
  setIntent(run);
  return events;
}

function tickLedger(run, first) {
  const duel = run.duel;
  const events = [];
  const times = first && hasRelic(run, 'ledger-chain') ? 2 : 1;
  for (let t = 0; t < times; t++) {
    for (const card of duel.ledger) {
      if (duel.enemyHp <= 0) break;
      const flipped = card.flipped > 0;
      if (card.effect === 'tickDamage') {
        if (flipped) hurtPlayer(run, card.power, `${card.name} (stolen)`);
        else damageEnemy(run, card.power, card.name);
      } else if (card.effect === 'tickBlock') {
        if (flipped) duel.enemyBlock += card.power;
        else duel.block += card.power;
      } else if (card.effect === 'tickPoison') {
        if (flipped) hurtPlayer(run, 2, `${card.name} (stolen)`);
        else duel.poison += card.power;
      } else if (card.effect === 'tickDraw') {
        if (!flipped) drawCards(run, 1);
      }
      events.push({ kind: 'ledger', uid: card.uid, flipped });
    }
  }
  if (duel.ledger.length >= 4) awardAchievement(run, run.meta, 'ledger4');
  return events;
}

// The attacking variable. The warden reads your hand and marks the card
// your plan most wants to keep, by their personal rule.
export function chooseMarks(run) {
  const duel = run.duel;
  duel.marks = [];
  const candidates = duel.hand.filter((c) => !c.immune && !c.sealed);
  if (!candidates.length) return duel.marks;
  const rule = duel.warden.markRule;
  const suitPlays = duel.suitPlays;
  const sorted = [...candidates].sort((a, b) => {
    if (rule === 'highest-cost') return b.cost - a.cost || b.power - a.power;
    if (rule === 'cheapest') return a.cost - b.cost || b.power - a.power;
    if (rule === 'ledger-hunter') {
      const la = a.type === 'ledger' ? 0 : 1;
      const lb = b.type === 'ledger' ? 0 : 1;
      return la - lb || b.cost - a.cost;
    }
    if (rule === 'suit-hunter') {
      return (suitPlays[b.suit] - suitPlays[a.suit]) || b.power - a.power;
    }
    return 0;
  });
  const count = rule === 'double' ? 2 : 1;
  for (let i = 0; i < count && i < sorted.length; i++) {
    const card = rule === 'random'
      ? sorted[rngInt(run.rng, sorted.length)]
      : sorted[i];
    if (!duel.marks.includes(card.uid)) duel.marks.push(card.uid);
  }
  // Cool Palm: the first mark of the duel seals itself, free.
  if (hasRelic(run, 'cool-palm') && !duel.coolPalmUsed && duel.marks.length) {
    duel.coolPalmUsed = true;
    const uid = duel.marks.shift();
    const card = duel.hand.find((c) => c.uid === uid);
    if (card) {
      card.sealed = true;
      pushLog(duel, `Cool Palm seals ${card.name} before the flame lands.`, 'glass');
    }
  }
  for (const uid of duel.marks) {
    const card = duel.hand.find((c) => c.uid === uid);
    if (card) pushLog(duel, `BURN MARK on ${card.name} — it burns at end of turn.`, 'warn');
  }
  return duel.marks;
}

export function setIntent(run) {
  const duel = run.duel;
  const cycle = patternOf(duel.warden).cycle;
  const kind = cycle[(duel.turn - 1) % cycle.length];
  const base = Math.round(duel.slot.strike * run.difficulty.strikeMul);
  const amount = kind === 'heavy' ? base + 5 : kind === 'guard' ? 8 + duel.turn : base;
  const labels = {
    strike: `Strike ${amount}`,
    heavy: `Heavy strike ${amount}`,
    hex: 'Hex: smouldering card into your hand',
    steal: duel.ledger.length ? 'Steal: flip a Ledger card' : 'Steal: take your ash',
    guard: `Guard +${amount} block`,
  };
  duel.intent = { kind, amount, label: labels[kind] };
  return duel.intent;
}

export function markedCards(duel) {
  return duel.marks
    .map((uid) => duel.hand.find((c) => c.uid === uid))
    .filter(Boolean);
}

export function burnDamageFor(run, card) {
  if (hasRelic(run, 'iron-hand')) return 0;
  return card.cost + 2;
}

export function resonanceBonus(run, card) {
  const duel = run.duel;
  if (!duel.chainSuits.includes(card.suit)) return 0;
  let bonus = 2 + card.echoBonus;
  if (hasRelic(run, 'glass-eye')) bonus += 2;
  return bonus;
}

export function defyBonus(run) {
  return 3 + (hasRelic(run, 'spark-knife') ? 4 : 0);
}

// The flame tax: a burn-marked card costs +1 energy to play. Defying
// the mark is never free, which is what makes seal / feed / let-it-burn
// real answers instead of decorations. Simulation showed marks almost
// never burned without it (0.1 cards per run); with the tax the fire
// collects often enough that the choice matters every turn.
export function effectiveCost(run, card) {
  const duel = run.duel;
  return card.cost + (duel && duel.marks.includes(card.uid) ? 1 : 0);
}

export function canPlay(run, card) {
  const duel = run.duel;
  if (!duel || duel.over) return { ok: false, why: 'The duel is over.' };
  const cost = effectiveCost(run, card);
  if (cost > duel.energy) {
    return {
      ok: false,
      why: duel.marks.includes(card.uid)
        ? `Marked: needs ${cost} energy (flame tax +1). Seal, feed, or let it burn.`
        : `Needs ${cost} energy.`,
    };
  }
  if (card.type === 'ledger' && duel.ledger.length >= 4) {
    return { ok: false, why: 'Ledger row is full (4).' };
  }
  return { ok: true, why: '' };
}

export function damageEnemy(run, amount, source) {
  const duel = run.duel;
  let dmg = amount;
  if (duel.vulnerable > 0 && source !== 'poison') dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(duel.enemyBlock, dmg);
  duel.enemyBlock -= blocked;
  const dealt = dmg - blocked;
  duel.enemyHp = Math.max(0, duel.enemyHp - dealt);
  run.stats.damageDealt += dealt;
  return dealt;
}

export function hurtPlayer(run, amount, source) {
  const duel = run.duel;
  const blocked = Math.min(duel.block, amount);
  duel.block -= blocked;
  const dealt = amount - blocked;
  run.hp = Math.max(0, run.hp - dealt);
  run.stats.damageTaken += dealt;
  if (dealt > 0) pushLog(duel, `${source} hits you for ${dealt}.`, 'hurt');
  return dealt;
}

function applyEffect(run, card, events) {
  const duel = run.duel;
  const amt = card.effectAmt;
  switch (card.effect) {
    case 'draw': drawCards(run, amt); break;
    case 'ash': gainAsh(run, amt); break;
    case 'poison': duel.poison += amt; break;
    case 'vulnerable': duel.vulnerable += amt; break;
    case 'weaken': duel.weaken += amt; break;
    case 'heal': run.hp = Math.min(run.maxHp, run.hp + amt); break;
    case 'seal': duel.seals += amt; break;
    case 'energy': duel.energy += amt; break;
    case 'block': duel.block += amt; break;
    default: break;
  }
  if (card.drawBonus) drawCards(run, card.drawBonus);
  if (card.ashBonus) gainAsh(run, card.ashBonus);
  if (card.poisonBonus) duel.poison += card.poisonBonus;
  if (card.healBonus) run.hp = Math.min(run.maxHp, run.hp + card.healBonus);
  if (card.selfHarm) {
    run.hp = Math.max(0, run.hp - card.selfHarm);
    events.push({ kind: 'selfHarm', amount: card.selfHarm });
  }
  run.stats.maxPoison = Math.max(run.stats.maxPoison, duel.poison);
  if (duel.poison >= 20) awardAchievement(run, run.meta, 'poison20');
}

export function gainAsh(run, n) {
  const duel = run.duel;
  duel.ash += n;
  run.stats.ashEarned += n;
  if (duel.ash >= 10) awardAchievement(run, run.meta, 'ash-rich');
}

export function playCard(run, uid) {
  const duel = run.duel;
  const idx = duel.hand.findIndex((c) => c.uid === uid);
  if (idx < 0) return { ok: false, why: 'That card is not in your hand.', events: [] };
  const card = duel.hand[idx];
  const legal = canPlay(run, card);
  if (!legal.ok) return { ok: false, why: legal.why, events: [] };
  const events = [];
  duel.energy -= effectiveCost(run, card);
  duel.hand.splice(idx, 1);
  run.stats.played += 1;
  duel.suitPlays[card.suit] += 1;

  const resonance = resonanceBonus(run, card);
  const defied = duel.marks.includes(uid);
  if (defied) {
    duel.marks = duel.marks.filter((m) => m !== uid);
    run.stats.defied += 1;
    gainAsh(run, 1);
    awardAchievement(run, run.meta, 'first-defy');
    if (run.stats.defied >= 10) awardAchievement(run, run.meta, 'ten-defy');
    pushLog(duel, `You play the marked ${card.name} — mark defied, +1 ash.`, 'good');
    events.push({ kind: 'defy', uid, name: card.name });
  }
  const bonus = resonance + (defied ? defyBonus(run) : 0);

  if (card.type === 'strike') {
    const dealt = damageEnemy(run, card.power + bonus, card.name);
    pushLog(duel, `${card.name} deals ${dealt}.`, 'ember');
    events.push({ kind: 'strike', uid, amount: dealt, suit: card.suit });
  } else if (card.type === 'guard') {
    duel.block += card.power + bonus;
    pushLog(duel, `${card.name}: block ${duel.block}.`, 'tide');
    events.push({ kind: 'guard', uid, amount: card.power + bonus, suit: card.suit });
  } else if (card.type === 'ledger') {
    card.bornTurn = duel.turn;
    duel.ledger.push(card);
    pushLog(duel, `${card.name} joins the Ledger row.`, 'glass');
    events.push({ kind: 'ledgerPlay', uid, suit: card.suit });
    if (duel.ledger.length >= 4) awardAchievement(run, run.meta, 'ledger4');
  } else {
    pushLog(duel, `${card.name}: ${cardRulesText(card)}`, 'plain');
    events.push({ kind: 'rite', uid, suit: card.suit });
  }
  applyEffect(run, card, events);

  // Chain bookkeeping: resonance for repeats, spectrum for variety.
  duel.chainSuits.push(card.suit);
  duel.chainCount += 1;
  run.stats.bestChain = Math.max(run.stats.bestChain, duel.chainCount);
  if (duel.chainCount >= 5) awardAchievement(run, run.meta, 'resonance5');
  const distinct = new Set(duel.chainSuits).size;
  if (distinct >= 3 && !duel.spectrumDone) {
    duel.spectrumDone = true;
    run.stats.spectrums += 1;
    duel.energy += 1;
    drawCards(run, 1);
    awardAchievement(run, run.meta, 'spectrum');
    pushLog(duel, 'SPECTRUM: three suits in one turn — +1 energy, draw 1.', 'good');
    events.push({ kind: 'spectrum' });
  }
  if (resonance > 0) events.push({ kind: 'resonance', amount: resonance });

  if (card.type !== 'ledger') {
    if (card.exhaust) duel.burned.push(card);
    else duel.discard.push(card);
  }
  duel.selectedUid = null;
  checkDuelEnd(run);
  return { ok: true, events, card };
}

// Seal the (first) marked card with wax: costs one seal, the card stays
// in hand and cannot be marked again this turn.
export function sealMarked(run, uid) {
  const duel = run.duel;
  const target = uid && duel.marks.includes(uid) ? uid : duel.marks[0];
  if (!target) return { ok: false, why: 'No card is marked.' };
  if (duel.seals <= 0) return { ok: false, why: 'No seals left this duel.' };
  const card = duel.hand.find((c) => c.uid === target);
  if (!card) return { ok: false, why: 'Marked card already left your hand.' };
  duel.seals -= 1;
  card.sealed = true;
  duel.marks = duel.marks.filter((m) => m !== target);
  run.stats.sealed += 1;
  if (run.stats.sealed >= 5) awardAchievement(run, run.meta, 'seal-master');
  pushLog(duel, `Sealed ${card.name} in wax. The flame slides off.`, 'glass');
  return { ok: true, events: [{ kind: 'seal', uid: target }] };
}

// Feed the fire a different card: the sacrifice burns instead of the
// marked card, and you keep the ash.
export function feedCard(run, uid) {
  const duel = run.duel;
  if (!duel.marks.length) return { ok: false, why: 'Nothing is marked — no fire to feed.' };
  if (duel.marks.includes(uid)) return { ok: false, why: 'That is the marked card itself.' };
  const idx = duel.hand.findIndex((c) => c.uid === uid);
  if (idx < 0) return { ok: false, why: 'That card is not in your hand.' };
  const [sacrifice] = duel.hand.splice(idx, 1);
  duel.burned.push(sacrifice);
  const savedUid = duel.marks.shift();
  const saved = duel.hand.find((c) => c.uid === savedUid);
  gainAsh(run, 1);
  run.stats.fed += 1;
  awardAchievement(run, run.meta, 'feed-save');
  pushLog(duel, `Fed ${sacrifice.name} to the fire — ${saved ? saved.name : 'the mark'} is safe, +1 ash.`, 'warn');
  duel.feedMode = false;
  return { ok: true, events: [{ kind: 'feed', uid }] };
}

export function convertAsh(run) {
  const duel = run.duel;
  if (duel.ashConverted) return { ok: false, why: 'Already converted ash this turn.' };
  if (duel.ash < 2) return { ok: false, why: 'Converting takes 2 ash.' };
  duel.ash -= 2;
  duel.energy += 1;
  duel.ashConverted = true;
  pushLog(duel, '2 ash crumble into +1 energy.', 'plain');
  return { ok: true, events: [{ kind: 'ashConvert' }] };
}

function hexCard() {
  return instantiate({
    baseIndex: -1, modIndex: 0, baseName: 'Smouldering Hex', modId: 'plain',
    modName: '', name: 'Smouldering Hex', suit: 'ember', type: 'rite',
    cost: 2, power: 0, effect: 'ash', effectAmt: 1,
    flavour: 'It wants to be in your hand. That is the hex.',
    immune: false, exhaust: true, selfHarm: 0, drawBonus: 0, ashBonus: 0,
    poisonBonus: 0, healBonus: 0, echoBonus: 0, modNote: '',
  });
}

export function endTurn(run) {
  const duel = run.duel;
  if (duel.over) return { ok: false, events: [] };
  const events = [];

  // 1. The fire collects: marked cards still in hand burn.
  for (const uid of [...duel.marks]) {
    const idx = duel.hand.findIndex((c) => c.uid === uid);
    if (idx < 0) continue;
    const [card] = duel.hand.splice(idx, 1);
    duel.burned.push(card);
    duel.burnedThisDuel += 1;
    run.stats.burned += 1;
    const dmg = burnDamageFor(run, card);
    run.hp = Math.max(0, run.hp - dmg);
    run.stats.damageTaken += dmg;
    gainAsh(run, 1 + (hasRelic(run, 'ember-heart') ? 1 : 0));
    pushLog(duel, `${card.name} BURNS. You take ${dmg}, gain ash.`, 'burn');
    events.push({ kind: 'burn', uid, name: card.name, amount: dmg });
  }
  duel.marks = [];
  if (checkDuelEnd(run)) return { ok: true, events };

  // 2. The warden acts on the intent you were shown all turn.
  const intent = duel.intent;
  if (intent) {
    if (intent.kind === 'strike' || intent.kind === 'heavy') {
      const amount = Math.max(0, intent.amount - duel.weaken * 2);
      const dealt = hurtPlayer(run, amount, duel.warden.short);
      events.push({ kind: 'enemyStrike', amount: dealt });
    } else if (intent.kind === 'hex') {
      duel.hand.push(hexCard());
      pushLog(duel, 'A Smouldering Hex slides into your hand.', 'warn');
      events.push({ kind: 'hex' });
    } else if (intent.kind === 'steal') {
      const target = duel.ledger.find((c) => c.flipped === 0);
      if (target) {
        target.flipped = 2;
        pushLog(duel, `${target.name} is flipped — it works for ${duel.warden.short} now.`, 'warn');
        events.push({ kind: 'steal', uid: target.uid });
      } else {
        const taken = Math.min(2, duel.ash);
        duel.ash -= taken;
        pushLog(duel, `${duel.warden.short} steals ${taken} ash.`, 'warn');
        events.push({ kind: 'stealAsh', amount: taken });
      }
    } else if (intent.kind === 'guard') {
      duel.enemyBlock += intent.amount;
      pushLog(duel, `${duel.warden.short} guards (+${intent.amount} block).`, 'plain');
      events.push({ kind: 'enemyGuard', amount: intent.amount });
    }
  }
  duel.enemyHand = 3 + rngInt(run.rng, 3);

  // 3. Timers fade, stolen cards come back.
  if (duel.vulnerable > 0) duel.vulnerable -= 1;
  if (duel.weaken > 0) duel.weaken -= 1;
  for (const card of duel.ledger) {
    if (card.flipped > 0) card.flipped -= 1;
  }
  if (checkDuelEnd(run)) return { ok: true, events };

  // 4. Your next turn: Ledger ticks, poison ticks, draw, new mark.
  events.push(...beginTurn(run, false));
  return { ok: true, events };
}

export function checkDuelEnd(run) {
  const duel = run.duel;
  if (!duel || duel.over) return !!duel?.over;
  if (duel.enemyHp <= 0) {
    duel.over = 'won';
    run.stats.duelsWon += 1;
    if (duel.burnedThisDuel === 0) {
      run.stats.noBurnDuels += 1;
      awardAchievement(run, run.meta, 'no-burn');
    }
    if (run.duelIndex === 3) awardAchievement(run, run.meta, 'boss1');
    const earned = 10 + run.duelIndex * 3;
    run.embers += earned;
    pushLog(duel, `${duel.warden.short} is felled. +${earned} embers.`, 'good');
    if (run.duelIndex >= 7) {
      run.screen = 'win';
      awardAchievement(run, run.meta, 'crown');
    } else {
      run.draft = makeDraft(run);
      run.screen = 'draft';
    }
    return true;
  }
  if (run.hp <= 0) {
    duel.over = 'lost';
    run.screen = 'lose';
    pushLog(duel, 'The ledger closes on your hand.', 'burn');
    return true;
  }
  return false;
}

export function makeDraft(run) {
  const slot = run.duel.slot;
  if (slot.reward === 'relic') {
    return { kind: 'relic', relics: relicOffers(run), cards: [] };
  }
  const cards = [];
  const seen = new Set();
  while (cards.length < 3) {
    const card = randomCatalogCard(run.rng, run.duelIndex);
    if (seen.has(card.name)) continue;
    seen.add(card.name);
    cards.push(card);
  }
  return { kind: 'card', cards, relics: [] };
}

// choice: {kind:'card'|'relic', index} | {kind:'heal'} | {kind:'trim'}
export function applyDraft(run, choice) {
  if (run.screen !== 'draft' || !run.draft) return { ok: false };
  if (choice.kind === 'card') {
    const card = run.draft.cards[choice.index];
    if (card) run.deck.push(instantiate(card));
  } else if (choice.kind === 'relic') {
    const relic = run.draft.relics[choice.index];
    if (relic) {
      run.relics.push(relic.id);
      if (relic.id === 'second-skin') {
        run.maxHp += 10;
        run.hp = Math.min(run.maxHp, run.hp + 10);
      }
    }
  } else if (choice.kind === 'heal') {
    run.hp = Math.min(run.maxHp, run.hp + 10);
  } else if (choice.kind === 'trim') {
    // Remove the weakest plain starter-grade card from the deck.
    let worst = -1;
    let worstScore = Infinity;
    run.deck.forEach((c, i) => {
      const score = c.power + c.effectAmt * 2 - c.cost * 2;
      if (score < worstScore) { worstScore = score; worst = i; }
    });
    if (worst >= 0 && run.deck.length > 10) run.deck.splice(worst, 1);
  }
  run.draft = null;
  run.duelIndex += 1;
  run.hp = Math.min(run.maxHp, run.hp + 3); // a breath between duels
  startDuel(run);
  return { ok: true };
}

// The consequence panel: PLAN (what this card does), CHAIN (what it sets
// off), FIX (how the burn mark gets answered). Pure read, no mutation.
export function forecast(run, uid) {
  const duel = run.duel;
  const card = duel.hand.find((c) => c.uid === uid) || markedCards(duel)[0] || duel.hand[0];
  const plan = [];
  const chain = [];
  const fix = [];
  if (!card) {
    return { card: null, plan: ['Hand is empty.'], chain: [], fix: [], lethal: false };
  }
  const resonance = resonanceBonus(run, card);
  const defied = duel.marks.includes(card.uid);
  const bonus = resonance + (defied ? defyBonus(run) : 0);
  const legal = canPlay(run, card);
  plan.push(`${card.name} — ${effectiveCost(run, card)} energy${defied ? ' (flame tax +1)' : ''}, ${SUITS[card.suit].name} ${card.type}`);
  plan.push(cardRulesText(card));
  if (!legal.ok) plan.push(`Cannot play: ${legal.why}`);
  let lethal = false;
  if (card.type === 'strike') {
    let dmg = card.power + bonus;
    if (duel.vulnerable > 0) dmg = Math.floor(dmg * 1.5);
    const through = Math.max(0, dmg - duel.enemyBlock);
    plan.push(`Hits for ${dmg}${duel.enemyBlock ? ` (${through} through block)` : ''}`);
    plan.push(`Warden ${duel.enemyHp} → ${Math.max(0, duel.enemyHp - through)} HP`);
    lethal = through >= duel.enemyHp;
    if (lethal) plan.push('LETHAL — this ends the duel.');
  }
  if (card.type === 'guard') plan.push(`Block ${duel.block} → ${duel.block + card.power + bonus}`);
  if (card.type === 'ledger') {
    plan.push(`Ledger row ${duel.ledger.length}/4, ticks every turn after this`);
  }
  if (resonance) chain.push(`Resonance: ${SUITS[card.suit].name} again, +${resonance} power`);
  else chain.push(`First ${SUITS[card.suit].name} this turn — a second one resonates +2`);
  const distinct = new Set([...duel.chainSuits, card.suit]).size;
  if (!duel.spectrumDone) {
    chain.push(distinct >= 3
      ? 'Spectrum completes: +1 energy, draw 1'
      : `Spectrum ${distinct}/3 suits this turn`);
  }
  if (duel.ledger.length) {
    chain.push(`Ledger ticks next turn: ${duel.ledger.map((c) => c.name).join(', ')}`);
  }
  if (duel.poison) chain.push(`Poison ${duel.poison} ticks at turn start`);
  const intent = duel.intent;
  if (intent) chain.push(`Then ${duel.warden.short}: ${intent.label}`);

  const marked = markedCards(duel);
  if (!marked.length) {
    fix.push('No burn mark live. Your hand is safe — this turn.');
  }
  for (const m of marked) {
    if (m.uid === card.uid) {
      fix.push(`This card is MARKED. Play it: defy +${defyBonus(run)} power, +1 ash`);
    } else {
      fix.push(`${m.name} is MARKED and burns at end of turn`);
    }
    fix.push(`Seal it: ${duel.seals} seal(s) left, card stays safe`);
    const sacrifices = duel.hand.filter((c) => !duel.marks.includes(c.uid));
    if (sacrifices.length) {
      const cheap = [...sacrifices].sort((a, b) => a.cost - b.cost || a.power - b.power)[0];
      fix.push(`Feed the fire ${cheap.name} instead, +1 ash`);
    }
    fix.push(`Let it burn: lose the card, take ${burnDamageFor(run, m)}, gain ash`);
  }
  return { card, plan, chain, fix, lethal };
}

// Greedy autoplay policy for the headless simulation: defy marks when
// affordable, seal expensive marks, feed cheap cards, otherwise play
// the highest-value card the energy allows. Proves no state can stick.
export function autoplayTurn(run) {
  const duel = run.duel;
  let guard = 0;
  while (!duel.over && guard++ < 30) {
    const marked = markedCards(duel);
    const playable = duel.hand.filter((c) => canPlay(run, c).ok);
    const markedPlayable = marked.find((c) => canPlay(run, c).ok);
    if (markedPlayable && (markedPlayable.cost >= 1 || playable.length <= 2)) {
      playCard(run, markedPlayable.uid);
      continue;
    }
    if (marked.length && duel.seals > 0 && marked[0].cost >= 2 && !markedPlayable) {
      sealMarked(run);
      continue;
    }
    if (marked.length && marked[0].cost >= 2) {
      const sacrifice = duel.hand
        .filter((c) => !duel.marks.includes(c.uid) && c.cost === 0)
        .sort((a, b) => a.power - b.power)[0];
      if (sacrifice) { feedCard(run, sacrifice.uid); continue; }
    }
    if (!playable.length) {
      if (duel.ash >= 2 && !duel.ashConverted) { convertAsh(run); continue; }
      break;
    }
    const scored = playable
      .map((c) => ({
        c,
        score: (c.type === 'strike' ? c.power * 1.2 : c.power)
          + c.effectAmt * 1.5 + resonanceBonus(run, c)
          + (duel.marks.includes(c.uid) ? 6 : 0)
          + (c.type === 'ledger' ? 5 : 0),
      }))
      .sort((a, b) => b.score - a.score);
    playCard(run, scored[0].c.uid);
  }
  if (!duel.over) endTurn(run);
}

export function autoplayRun(run, maxTurns) {
  let turns = 0;
  while (run.screen === 'duel' || run.screen === 'draft') {
    if (run.screen === 'draft') {
      const choice = run.draft.kind === 'relic'
        ? { kind: 'relic', index: 0 }
        : (run.hp < run.maxHp * 0.35
          ? { kind: 'heal' }
          : { kind: 'card', index: rngInt(run.rng, run.draft.cards.length) });
      applyDraft(run, choice);
    } else {
      autoplayTurn(run);
    }
    if (++turns > (maxTurns || 400)) break;
  }
  return { screen: run.screen, duelIndex: run.duelIndex, turns, hp: run.hp };
}
