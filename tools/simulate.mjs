// tools/simulate.mjs — headless balance check. Drives whole runs with
// the greedy autoplay policy in rules.js over the exact catalog, state
// and rules modules the browser game imports. Proves no duel can stick
// (every run terminates) and reports win rate per difficulty.
//
// Usage: node tools/simulate.mjs [runsPerDifficulty]

import { catalogCounts, fullCatalog } from '../game/src/catalog.js';
import { newRun } from '../game/src/state.js';
import { autoplayRun, startDuel } from '../game/src/rules.js';

const runs = Number(process.argv[2] || 200);
const counts = catalogCounts();
console.log('catalog:', JSON.stringify(counts));
const catalog = fullCatalog();
const names = new Set(catalog.map((c) => c.name));
console.log(`named cards: ${catalog.length}, unique names: ${names.size}`);
if (names.size !== catalog.length) {
  console.error('FAIL: duplicate card names in catalog');
  process.exit(1);
}

let failures = 0;
for (const difficulty of ['story', 'standard', 'ashen']) {
  let wins = 0;
  let duelsWon = 0;
  let turns = 0;
  let defied = 0;
  let burned = 0;
  for (let i = 0; i < runs; i++) {
    const run = newRun(100000 + i * 7919, difficulty, null);
    run.meta = null;
    startDuel(run);
    const result = autoplayRun(run, 600);
    if (result.screen !== 'win' && result.screen !== 'lose') {
      failures += 1;
      console.error(`FAIL: run ${i} (${difficulty}) stuck on ${result.screen}`);
    }
    if (result.screen === 'win') wins += 1;
    duelsWon += run.stats.duelsWon;
    turns += run.stats.turns;
    defied += run.stats.defied;
    burned += run.stats.burned;
  }
  console.log(
    `${difficulty}: wins ${wins}/${runs} (${Math.round((wins / runs) * 100)}%), `
    + `avg duels won ${(duelsWon / runs).toFixed(2)}, avg turns ${(turns / runs).toFixed(1)}, `
    + `avg marks defied ${(defied / runs).toFixed(1)}, avg cards burned ${(burned / runs).toFixed(1)}`,
  );
}
if (failures) process.exit(1);
console.log('all runs terminated cleanly');
