// state.js — run and duel state, the seeded RNG, and meta-progression
// storage. Pure data and constructors: rules.js mutates this state,
// render.js only reads it. No DOM here, so tools/simulate.mjs can drive
// whole runs headlessly with the exact code the browser uses.

import {
  BASES, BOSSES, DIFFICULTIES, DUEL_LADDER, RELICS, STARTER_DECK, WARDENS,
  baseByName, makeCardDef, modifierById, MODIFIERS,
} from './catalog.js';

// mulberry32: tiny, fast, and identical in Node and Chrome, which is
// what makes screenshot seeds and simulation seeds mean the same thing.
export function makeRng(seed) {
  return { s: (seed >>> 0) || 1 };
}

export function rngNext(rng) {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rngInt(rng, n) {
  return Math.floor(rngNext(rng) * n);
}

export function rngPick(rng, arr) {
  return arr[rngInt(rng, arr.length)];
}

export function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rngInt(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

let nextUid = 1;

// A card instance: the catalog definition plus duel-local flags. The
// definition fields are copied flat so render and rules read one object.
export function instantiate(def) {
  return {
    ...def,
    uid: nextUid++,
    sealed: false,      // sealed against this turn's mark
    flipped: 0,         // turns a stolen Ledger card stays flipped
    bornTurn: 0,
  };
}

export function starterDeckInstances() {
  return STARTER_DECK.map(([baseName, modId]) => {
    const baseIndex = baseByName(baseName);
    const modIndex = MODIFIERS.findIndex((m) => m.id === modId);
    return instantiate(makeCardDef(baseIndex, modIndex));
  });
}

export function randomCatalogCard(rng, duelIndex) {
  // Later duels draft from stronger modifiers more often: plain and
  // cracked fade out, heavy/echoing/hungry come forward.
  const weights = MODIFIERS.map((m, i) => {
    if (i === 0) return Math.max(1, 6 - duelIndex);
    if (m.id === 'cracked') return Math.max(1, 4 - duelIndex);
    if (m.id === 'heavy' || m.id === 'echoing') return 2 + duelIndex;
    return 3;
  });
  let total = 0;
  for (const w of weights) total += w;
  let roll = rngNext(rng) * total;
  let modIndex = 0;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { modIndex = i; break; }
  }
  const baseIndex = rngInt(rng, BASES.length);
  return instantiate(makeCardDef(baseIndex, modIndex));
}

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
}

// A fresh run. screen drives render: title -> duel -> draft -> duel ...
// -> win | lose. codex is an overlay flag, not a screen.
export function newRun(seed, difficultyId, relicId) {
  const diff = difficultyById(difficultyId);
  const run = {
    seed,
    rng: makeRng(seed),
    difficulty: diff,
    screen: 'title',
    duelIndex: 0,
    hp: diff.playerHp,
    maxHp: diff.playerHp,
    deck: starterDeckInstances(),
    relics: relicId ? [relicId] : [],
    embers: 0,
    stats: {
      turns: 0, played: 0, defied: 0, burned: 0, sealed: 0, fed: 0,
      spectrums: 0, bestChain: 0, duelsWon: 0, damageDealt: 0,
      damageTaken: 0, ashEarned: 0, maxPoison: 0, noBurnDuels: 0,
    },
    achievements: [],
    draft: null,
    duel: null,
    message: '',
    startedAtTurn: 0,
  };
  if (relicId === 'second-skin') {
    run.maxHp += 10;
    run.hp += 10;
  }
  return run;
}

export function hasRelic(run, id) {
  return run.relics.includes(id);
}

export function handSize(run) {
  return hasRelic(run, 'open-hand') ? 7 : 6;
}

// Pick the warden for a duel slot: bosses at 4 and 8 (index 3 and 7),
// otherwise a seeded draw from the 24 without immediate repeats.
export function wardenForDuel(run, duelIndex) {
  const slot = DUEL_LADDER[duelIndex];
  if (slot.boss) {
    return BOSSES[duelIndex === 3 ? rngInt(run.rng, 2) : 1 + rngInt(run.rng, 2)];
  }
  let w = rngPick(run.rng, WARDENS);
  if (run.lastWardenId === w.id) w = rngPick(run.rng, WARDENS);
  run.lastWardenId = w.id;
  return w;
}

// Build the duel state for run.duelIndex. The deck is cloned into a
// draw pile; burned cards leave the duel but return to the deck after
// it (the run deck itself is only changed by drafts and removals).
export function newDuel(run) {
  const slot = DUEL_LADDER[run.duelIndex];
  const warden = wardenForDuel(run, run.duelIndex);
  const enemyMax = Math.round(slot.hp * run.difficulty.hpMul);
  const drawPile = shuffle(run.rng, run.deck.map((c) => instantiate(c)));
  const duel = {
    warden,
    slot,
    enemyHp: enemyMax,
    enemyMax,
    enemyBlock: 0,
    poison: hasRelic(run, 'thorn-ring') ? 3 : 0,
    vulnerable: 0,
    weaken: 0,
    turn: 0,
    energy: 3,
    maxEnergy: 3,
    block: 0,
    ash: hasRelic(run, 'ash-purse') ? 4 : 0,
    seals: 2 + (hasRelic(run, 'wax-thumb') ? 2 : 0),
    hand: [],
    drawPile,
    discard: [],
    burned: [],
    ledger: [],
    marks: [],          // uids of burn-marked hand cards
    intent: null,       // {kind, amount, label}
    chainSuits: [],     // suits played this turn, in order
    chainCount: 0,
    spectrumDone: false,
    feedMode: false,
    selectedUid: null,
    ashConverted: false,
    coolPalmUsed: false,
    over: null,         // 'won' | 'lost'
    burnedThisDuel: 0,
    log: [],
    suitPlays: { ember: 0, tide: 0, thorn: 0, glass: 0 },
    enemyHand: 5,       // face-down cards the warden holds (shown on table)
  };
  return duel;
}

export function pushLog(duel, text, tone) {
  duel.log.push({ text, tone: tone || 'plain', turn: duel.turn });
  if (duel.log.length > 40) duel.log.splice(0, duel.log.length - 40);
}

// Meta-progression: embers banked between runs, achievements, best run.
// Storage is injected so this file stays DOM-free; main.js passes
// localStorage, the simulator passes a plain object.
export function loadMeta(storage) {
  const fallback = {
    embers: 0, runs: 0, wins: 0, bestDuel: 0, achievements: [],
    seenCards: [], muted: false, difficulty: 'standard',
  };
  try {
    const raw = storage && storage.getItem('ash-ledger-meta');
    if (!raw) return { ...fallback };
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return { ...fallback };
  }
}

export function saveMeta(storage, meta) {
  try {
    if (storage) storage.setItem('ash-ledger-meta', JSON.stringify(meta));
  } catch {
    // Private mode or a full store: the run continues without saving.
  }
}

export function awardAchievement(run, meta, id) {
  if (run.achievements.includes(id)) return false;
  run.achievements.push(id);
  if (meta && !meta.achievements.includes(id)) meta.achievements.push(id);
  return true;
}

export function noteSeenCards(meta, cards) {
  if (!meta) return;
  const seen = new Set(meta.seenCards);
  for (const c of cards) seen.add(c.name);
  meta.seenCards = [...seen].slice(-600);
}

export function relicOffers(run) {
  const pool = RELICS.filter((r) => !run.relics.includes(r.id));
  const offers = [];
  const copy = [...pool];
  while (offers.length < 3 && copy.length) {
    offers.push(copy.splice(rngInt(run.rng, copy.length), 1)[0]);
  }
  return offers;
}

export function titleRelicOffers(seed) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const copy = [...RELICS];
  const offers = [];
  while (offers.length < 3 && copy.length) {
    offers.push(copy.splice(rngInt(rng, copy.length), 1)[0]);
  }
  return offers;
}
