// catalog.js — every named thing in The Ash Ledger, and how the big lists
// are grown from small tables. 36 card bases x 12 modifiers = 432 named
// cards; 12 warden names x 12 titles x 6 intent patterns grow 24 wardens
// (plus 4 bosses). Nothing here touches the DOM, so the headless
// simulation in tools/ imports the same tables the browser plays with.

export const SUITS = {
  ember: {
    id: 'ember', name: 'Ember', glyph: '▲', shape: 'triangle',
    color: '#ff7a3c', deep: '#8f2d12', pale: '#ffd9b8', ink: '#3a1406',
    verb: 'burns harder', blurb: 'Direct damage. Ember cards hit first and ask later.',
  },
  tide: {
    id: 'tide', name: 'Tide', glyph: '●', shape: 'circle',
    color: '#39b6d9', deep: '#14506e', pale: '#c8eef7', ink: '#062635',
    verb: 'holds the line', blurb: 'Block, draw and patience. Tide outlasts the fire.',
  },
  thorn: {
    id: 'thorn', name: 'Thorn', glyph: '◆', shape: 'diamond',
    color: '#7fce4f', deep: '#2e5c1a', pale: '#e2f5cd', ink: '#17300b',
    verb: 'keeps bleeding', blurb: 'Poison stacks that tick every turn, marked or not.',
  },
  glass: {
    id: 'glass', name: 'Glass', glyph: '★', shape: 'star',
    color: '#c07df0', deep: '#56257e', pale: '#efdcff', ink: '#2a0f42',
    verb: 'breaks the rule', blurb: 'Seals, vulnerability and echoes. Glass bends the ledger.',
  },
};

export const SUIT_ORDER = ['ember', 'tide', 'thorn', 'glass'];

// Card bases: [name, suit, type, cost, power, effect, effectAmount, flavour]
// type: strike (damage) / guard (block) / rite (effect) / ledger (stays
// on the table and ticks each turn). effect rides along with the type:
// a strike may also poison, a guard may also draw, and so on.
export const BASES = [
  // Ember — damage with teeth
  ['Cinder Slash', 'ember', 'strike', 1, 7, 'none', 0, 'The ledger opens with a cut.'],
  ['Kiln Hammer', 'ember', 'strike', 2, 13, 'none', 0, 'Forged debts ring loudest.'],
  ['Spark Jab', 'ember', 'strike', 0, 3, 'ash', 1, 'A spark is a promise of ash.'],
  ['Pyre Lance', 'ember', 'strike', 2, 10, 'vulnerable', 1, 'It finds the crack in the armour.'],
  ['Ember Volley', 'ember', 'strike', 1, 5, 'draw', 1, 'Loose, reload, loose again.'],
  ['Magma Verdict', 'ember', 'strike', 3, 20, 'none', 0, 'The final column, written in lava.'],
  ['Ashfall Rite', 'ember', 'rite', 1, 0, 'ash', 3, 'What burned once can burn for you.'],
  ['Standing Pyre', 'ember', 'ledger', 2, 4, 'tickDamage', 4, 'It burns on the table, not in your hand.'],
  ['Coalheart Guard', 'ember', 'guard', 1, 6, 'ash', 1, 'Warm hands, steady shield.'],
  // Tide — block and draw
  ['Breakwater', 'tide', 'guard', 1, 8, 'none', 0, 'The wave spends itself on stone.'],
  ['Deep Current', 'tide', 'rite', 1, 0, 'draw', 2, 'Under the surface, everything moves.'],
  ['Tidal Slam', 'tide', 'strike', 2, 9, 'block', 6, 'Hit like the sea, stand like the shore.'],
  ['Mist Veil', 'tide', 'guard', 0, 4, 'none', 0, 'Hard to burn what you cannot see.'],
  ['Harbour Wall', 'tide', 'ledger', 2, 5, 'tickBlock', 5, 'A wall that rebuilds itself nightly.'],
  ['Second Wind', 'tide', 'rite', 2, 0, 'heal', 6, 'Breathe. The duel is not over.'],
  ['Undertow Hook', 'tide', 'strike', 1, 6, 'weaken', 1, 'Drag their next blow off balance.'],
  ['Moonlit Pool', 'tide', 'ledger', 1, 2, 'tickDraw', 1, 'Reflections of cards not yet drawn.'],
  ['Floodgate', 'tide', 'guard', 2, 14, 'none', 0, 'Hold, hold, hold — then release.'],
  // Thorn — poison that keeps working
  ['Briar Sting', 'thorn', 'strike', 1, 4, 'poison', 3, 'The sting is the least of it.'],
  ['Venom Ledger', 'thorn', 'ledger', 2, 3, 'tickPoison', 3, 'Every entry drips.'],
  ['Thornwall', 'thorn', 'guard', 1, 7, 'poison', 2, 'Come closer. Please.'],
  ['Nightshade Draught', 'thorn', 'rite', 1, 0, 'poison', 5, 'Sweet, then silent, then sorry.'],
  ['Root Snare', 'thorn', 'strike', 1, 5, 'weaken', 2, 'Roots do not argue.'],
  ['Gravebloom', 'thorn', 'ledger', 3, 5, 'tickPoison', 5, 'It flowers over old debts.'],
  ['Sap and Salt', 'thorn', 'rite', 0, 0, 'heal', 3, 'Field medicine, forest style.'],
  ['Bramble Charge', 'thorn', 'strike', 2, 11, 'poison', 2, 'Through the hedge, not around it.'],
  ['Old Growth', 'thorn', 'guard', 3, 18, 'heal', 2, 'Older than the ledger. Older than fire.'],
  // Glass — seals, echoes, vulnerability
  ['Glass Shard', 'glass', 'strike', 0, 4, 'none', 0, 'Beautiful. Sharp. Yours.'],
  ['Mirror Verdict', 'glass', 'strike', 2, 8, 'vulnerable', 2, 'They see themselves lose.'],
  ['Seal of Wax', 'glass', 'rite', 1, 0, 'seal', 1, 'Pressed while the mark still smokes.'],
  ['Prism Ward', 'glass', 'guard', 1, 6, 'draw', 1, 'Light goes in, plans come out.'],
  ['Echo Chamber', 'glass', 'ledger', 2, 3, 'tickDamage', 3, 'Every blow, said twice.'],
  ['Shatterpoint', 'glass', 'strike', 3, 16, 'vulnerable', 1, 'One tap, exactly there.'],
  ['Stained Window', 'glass', 'ledger', 2, 3, 'tickBlock', 3, 'Saints of the four suits watch.'],
  ['Borrowed Hour', 'glass', 'rite', 2, 0, 'energy', 2, 'Time, lent at interest.'],
  ['Fracture Line', 'glass', 'rite', 1, 0, 'vulnerable', 2, 'The crack was always there.'],
];

// Modifiers: each one changes real numbers or real rules, never just the
// name. Applied on top of a base when a card instance is made.
export const MODIFIERS = [
  { id: 'plain', name: '', power: 0, cost: 0, note: 'As written in the ledger.' },
  { id: 'gilded', name: 'Gilded', power: 2, cost: 0, note: '+2 power.' },
  { id: 'cracked', name: 'Cracked', power: -2, cost: -1, note: '-1 cost, -2 power.' },
  { id: 'hungry', name: 'Hungry', power: 3, cost: 0, selfHarm: 1, note: '+3 power, bite yourself for 1.' },
  { id: 'patient', name: 'Patient', power: 0, cost: 0, draw: 1, note: 'Draw 1 when played.' },
  { id: 'sealed', name: 'Sealed', power: 0, cost: 0, immune: true, note: 'Can never be burn-marked.' },
  { id: 'ashen', name: 'Ashen', power: 0, cost: 0, ash: 2, note: 'Gain 2 ash when played.' },
  { id: 'echoing', name: 'Echoing', power: 1, cost: 0, echo: 3, note: '+1 power, resonance pays +3 more.' },
  { id: 'heavy', name: 'Heavy', power: 4, cost: 1, note: '+4 power, +1 cost.' },
  { id: 'swift', name: 'Swift', power: -1, cost: -1, exhaust: true, note: '-1 cost, -1 power, exhausts.' },
  { id: 'thornbound', name: 'Thornbound', power: 0, cost: 0, poison: 2, note: 'Apply 2 poison when played.' },
  { id: 'bright', name: 'Bright', power: 1, cost: 0, heal: 1, note: '+1 power, heal 1 when played.' },
];

export function baseByName(name) {
  const i = BASES.findIndex((b) => b[0] === name);
  return i < 0 ? null : i;
}

export function modifierById(id) {
  return MODIFIERS.find((m) => m.id === id) || MODIFIERS[0];
}

// Build one card definition from a base index + modifier index. This is
// the single place stats are derived, so the codex, the deck builder and
// the reward draft can never disagree about what a card does.
export function makeCardDef(baseIndex, modIndex) {
  const [baseName, suit, type, baseCost, basePower, effect, effectAmt, flavour] =
    BASES[baseIndex % BASES.length];
  const mod = MODIFIERS[modIndex % MODIFIERS.length];
  const cost = Math.max(0, Math.min(4, baseCost + mod.cost));
  let power = Math.max(0, basePower + mod.power);
  if (type !== 'rite' && power < 1) power = 1;
  const name = mod.name ? `${mod.name} ${baseName}` : baseName;
  return {
    baseIndex, modIndex, baseName, modId: mod.id, modName: mod.name,
    name, suit, type, cost, power, effect, effectAmt, flavour,
    immune: !!mod.immune,
    exhaust: !!mod.exhaust,
    selfHarm: mod.selfHarm || 0,
    drawBonus: mod.draw || 0,
    ashBonus: mod.ash || 0,
    poisonBonus: mod.poison || 0,
    healBonus: mod.heal || 0,
    echoBonus: mod.echo || 0,
    modNote: mod.note,
  };
}

// The full named catalog: every base in every modifier. 432 entries.
export function fullCatalog() {
  const out = [];
  for (let b = 0; b < BASES.length; b++) {
    for (let m = 0; m < MODIFIERS.length; m++) out.push(makeCardDef(b, m));
  }
  return out;
}

export function catalogCounts() {
  return {
    bases: BASES.length,
    modifiers: MODIFIERS.length,
    cards: BASES.length * MODIFIERS.length,
    suits: SUIT_ORDER.length,
    wardens: WARDENS.length,
    bosses: BOSSES.length,
    relics: RELICS.length,
    duels: DUEL_LADDER.length,
  };
}

// One readable rules line for a card, used on the card face, in the
// codex and in the PLAN panel so all three always agree.
export function cardRulesText(def) {
  const parts = [];
  if (def.type === 'strike') parts.push(`Deal ${def.power}`);
  if (def.type === 'guard') parts.push(`Block ${def.power}`);
  if (def.type === 'ledger') parts.push(`Ledger: ${tickText(def)} each turn`);
  const eff = effectText(def.effect, def.effectAmt);
  if (eff && def.type !== 'ledger') parts.push(eff);
  if (def.drawBonus) parts.push(`Draw ${def.drawBonus}`);
  if (def.ashBonus) parts.push(`+${def.ashBonus} ash`);
  if (def.poisonBonus) parts.push(`Poison ${def.poisonBonus}`);
  if (def.healBonus) parts.push(`Heal ${def.healBonus}`);
  if (def.selfHarm) parts.push(`Lose ${def.selfHarm} HP`);
  if (def.immune) parts.push('Never marked');
  if (def.exhaust) parts.push('Exhaust');
  return parts.join('. ') + '.';
}

export function tickText(def) {
  switch (def.effect) {
    case 'tickDamage': return `deal ${def.power}`;
    case 'tickBlock': return `block ${def.power}`;
    case 'tickPoison': return `poison ${def.power}`;
    case 'tickDraw': return 'draw 1';
    default: return `deal ${def.power}`;
  }
}

export function effectText(effect, amt) {
  switch (effect) {
    case 'draw': return `Draw ${amt}`;
    case 'ash': return `+${amt} ash`;
    case 'poison': return `Poison ${amt}`;
    case 'vulnerable': return `Vulnerable ${amt}`;
    case 'weaken': return `Weaken ${amt}`;
    case 'heal': return `Heal ${amt}`;
    case 'seal': return `+${amt} seal`;
    case 'energy': return `+${amt} energy`;
    case 'block': return `Block ${amt}`;
    default: return '';
  }
}

// Warden intent patterns. Each turn a warden shows one intent; the burn
// mark is always live on top of it. Patterns are cycles, so a player who
// watches can plan two turns ahead — the counterplay is the point.
export const INTENT_PATTERNS = [
  { id: 'arsonist', label: 'Arsonist', cycle: ['strike', 'strike', 'hex', 'strike'] },
  { id: 'thief', label: 'Ledger-thief', cycle: ['steal', 'strike', 'strike', 'steal'] },
  { id: 'hexer', label: 'Hexer', cycle: ['hex', 'strike', 'hex', 'guard'] },
  { id: 'brute', label: 'Brute', cycle: ['strike', 'heavy', 'guard', 'strike'] },
  { id: 'miser', label: 'Ash-miser', cycle: ['steal', 'guard', 'strike', 'hex'] },
  { id: 'judge', label: 'Judge', cycle: ['strike', 'hex', 'heavy', 'steal'] },
];

// How a warden chooses which card in your hand to burn-mark. This is the
// attacking variable: your plan is visible to them, and they aim at it.
export const MARK_RULES = {
  'highest-cost': 'marks your most expensive card',
  'cheapest': 'marks your cheapest card',
  'suit-hunter': 'marks a card of your most-played suit',
  'ledger-hunter': 'marks Ledger cards first',
  'random': 'marks a card at random',
  'double': 'marks TWO cards at once',
};

const WARDEN_NAMES = [
  'Vessa', 'Corin', 'Maud', 'Ivo', 'Selka', 'Bran',
  'Odile', 'Tomas', 'Runa', 'Caspar', 'Ines', 'Haldor',
];
const WARDEN_TITLES = [
  'the Ash Auditor', 'Keeper of Burnt Pages', 'the Cinder Clerk',
  'Warden of the Ninth Shelf', 'the Smoke Notary', 'Collector of Due Dates',
  'the Ember Bailiff', 'Sister of the Scorched Index', 'the Wax-Seal Widow',
  'Master of Small Fires', 'the Ledger Hound', 'Voice of the Furnace',
];
const WARDEN_QUOTES = [
  'Every hand hides a debt. I collect in fire.',
  'Play it now, or watch it burn. Either way, it leaves.',
  'Your best card? A pity. It was my favourite too.',
  'The ledger balances. It always balances.',
  'Seals are just wax. Wax melts.',
  'I do not hate your plan. I simply burn it.',
];

// 24 wardens grown from names x titles x patterns x mark rules. Stats
// scale with the duel slot they are drawn into, not with their name.
export const WARDENS = (() => {
  const out = [];
  const rules = ['highest-cost', 'cheapest', 'suit-hunter', 'ledger-hunter', 'random'];
  for (let i = 0; i < 24; i++) {
    const pattern = INTENT_PATTERNS[i % INTENT_PATTERNS.length];
    out.push({
      id: `warden-${i}`,
      name: `${WARDEN_NAMES[i % 12]} ${WARDEN_TITLES[(i * 5 + 3) % 12]}`,
      short: WARDEN_NAMES[i % 12],
      pattern: pattern.id,
      patternLabel: pattern.label,
      markRule: rules[i % rules.length],
      quote: WARDEN_QUOTES[i % WARDEN_QUOTES.length],
      hue: (i * 47) % 360,
      boss: false,
    });
  }
  return out;
})();

export const BOSSES = [
  {
    id: 'boss-vesper', name: 'Vesper, the Double Flame', short: 'Vesper',
    pattern: 'judge', patternLabel: 'Judge', markRule: 'double',
    quote: 'One mark is mercy. I brought two.', hue: 18, boss: true,
  },
  {
    id: 'boss-mother', name: 'Mother Cinder, First Auditor', short: 'Mother Cinder',
    pattern: 'arsonist', patternLabel: 'Arsonist', markRule: 'double',
    quote: 'I wrote the first page. I will burn the last.', hue: 340, boss: true,
  },
  {
    id: 'boss-quill', name: 'The Quill That Writes Fire', short: 'The Quill',
    pattern: 'hexer', patternLabel: 'Hexer', markRule: 'suit-hunter',
    quote: 'Your signature, please. In ash.', hue: 265, boss: true,
  },
  {
    id: 'boss-vault', name: 'Vaultkeeper of the Ashen Deep', short: 'Vaultkeeper',
    pattern: 'thief', patternLabel: 'Ledger-thief', markRule: 'ledger-hunter',
    quote: 'Everything you keep, I keep better.', hue: 150, boss: true,
  },
];

// The 8-duel ladder: HP and strike grow, bosses at duels 4 and 8.
// Tuned against tools/simulate.mjs (greedy autoplay, 300 runs each):
// story ~90% wins, standard roughly half, ashen a real climb.
export const DUEL_LADDER = [
  { hp: 36, strike: 6, reward: 'card' },
  { hp: 44, strike: 7, reward: 'card' },
  { hp: 52, strike: 8, reward: 'card' },
  { hp: 66, strike: 9, reward: 'relic', boss: true },
  { hp: 60, strike: 9, reward: 'card' },
  { hp: 68, strike: 10, reward: 'card' },
  { hp: 76, strike: 10, reward: 'card' },
  { hp: 94, strike: 11, reward: 'crown', boss: true },
];

// Relics: run-long rule bends, chosen at the title screen and after the
// first boss. Each one answers the burn mark in a different way.
export const RELICS = [
  { id: 'wax-thumb', name: 'Wax Thumb', text: '+2 seals each duel. Your thumbprint melts slower.' },
  { id: 'iron-hand', name: 'Iron Hand', text: 'Burned cards deal no burn damage to you.' },
  { id: 'ash-purse', name: 'Ash Purse', text: 'Start each duel with 4 ash.' },
  { id: 'second-skin', name: 'Second Skin', text: '+10 max HP, heal 10 now.' },
  { id: 'cool-palm', name: 'Cool Palm', text: 'The first mark each duel is sealed free.' },
  { id: 'ledger-chain', name: 'Ledger Chain', text: 'Ledger cards tick twice on turn 1.' },
  { id: 'spark-knife', name: 'Spark Knife', text: 'Defying a mark deals +4 extra.' },
  { id: 'tide-bell', name: 'Tide Bell', text: 'Draw 1 extra card on turn 1.' },
  { id: 'thorn-ring', name: 'Thorn Ring', text: 'Start each duel: enemy poisoned 3.' },
  { id: 'glass-eye', name: 'Glass Eye', text: 'Resonance pays +2 more.' },
  { id: 'ember-heart', name: 'Ember Heart', text: 'Gain 1 ash whenever a card burns.' },
  { id: 'open-hand', name: 'Open Hand', text: 'Hand size 7 instead of 6.' },
];

export function relicById(id) {
  return RELICS.find((r) => r.id === id) || null;
}

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', hpMul: 0.8, strikeMul: 0.75, playerHp: 52, note: 'Learn the ledger. Marks still burn.' },
  { id: 'standard', name: 'Standard', hpMul: 1, strikeMul: 1, playerHp: 44, note: 'The duel as written.' },
  { id: 'ashen', name: 'Ashen', hpMul: 1.25, strikeMul: 1.25, playerHp: 40, note: 'For hands that like the heat.' },
];

// The starter deck: 18 cards, every suit present, two Ledger cards, one
// Sealed card so the mark rules are visible from duel one.
export const STARTER_DECK = [
  ['Cinder Slash', 'plain'], ['Cinder Slash', 'gilded'], ['Spark Jab', 'plain'],
  ['Ember Volley', 'plain'], ['Standing Pyre', 'plain'], ['Coalheart Guard', 'plain'],
  ['Breakwater', 'plain'], ['Breakwater', 'patient'], ['Mist Veil', 'plain'],
  ['Deep Current', 'plain'], ['Tidal Slam', 'plain'],
  ['Briar Sting', 'plain'], ['Briar Sting', 'thornbound'], ['Thornwall', 'plain'],
  ['Nightshade Draught', 'plain'],
  ['Glass Shard', 'plain'], ['Seal of Wax', 'sealed'], ['Prism Ward', 'plain'],
];

export const ACHIEVEMENTS = [
  { id: 'first-defy', name: 'Not Today', text: 'Play a burn-marked card.' },
  { id: 'ten-defy', name: 'Fireproof Planner', text: 'Defy 10 marks in one run.' },
  { id: 'spectrum', name: 'Full Spectrum', text: 'Play 3 suits in one turn.' },
  { id: 'resonance5', name: 'Resonant Hand', text: 'Reach a 5-card chain in one turn.' },
  { id: 'ledger4', name: 'Full Ledger', text: 'Hold 4 Ledger cards at once.' },
  { id: 'boss1', name: 'Double Flame, Doused', text: 'Fell the duel-4 boss.' },
  { id: 'crown', name: 'Keeper of the Ledger', text: 'Win the whole run.' },
  { id: 'ash-rich', name: 'Ash Baron', text: 'Hold 10 ash at once.' },
  { id: 'feed-save', name: 'A Cheap Sacrifice', text: 'Feed a card to save a marked one.' },
  { id: 'no-burn', name: 'Nothing Burned', text: 'Win a duel with zero cards burned.' },
  { id: 'seal-master', name: 'Wax and Will', text: 'Seal 5 marks in one run.' },
  { id: 'poison20', name: 'Slow Ink', text: 'Reach 20 poison on a warden.' },
];
