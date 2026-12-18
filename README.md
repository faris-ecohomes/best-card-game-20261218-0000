# The Ash Ledger

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/faris-ecohomes/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/faris-ecohomes/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

**Your hand is the battlefield.** The Ash Ledger is a complete card game for
desktop Chrome: eight duels against the wardens of a burning ledger, where
every turn the warden reads your hand and **burn-marks** the card your plan
most wants to keep. At end of turn, an unanswered mark burns — the card is
gone, you take the fire, and you keep the ash.

Every turn is one decision with four answers:

- **Play it** — defy the mark for bonus power and ash (the flame tax makes
  a marked card cost +1 energy, so defying is never free).
- **Seal it (S)** — spend a wax seal; the flame slides off.
- **Feed it (F)** — sacrifice a cheaper card to the fire instead.
- **Let it burn** — lose the card, bleed, and bank the ash.

Around that one threat sits a full deckbuilder: four suits told apart by
shape and colour (▲ Ember damage, ● Tide block, ◆ Thorn poison, ★ Glass
seals), Resonance for repeating a suit, Spectrum for playing three suits in
a turn, Ledger cards that stay on the table and tick every turn (and can be
stolen and flipped by the warden), readable warden intents and mark rules,
reward drafts, boss relics, a codex, achievements and meta-progression.

## Scale

- **432 named cards** — 36 bases × 12 modifiers, every modifier a real rule
  change (Sealed cards can never be marked, Hungry cards bite you, Echoing
  cards pay double Resonance…), each with its own procedural art.
- **24 wardens + 4 bosses**, each with an intent pattern and a personal
  mark rule: highest-cost hunter, cheapest-card hunter, suit hunter,
  Ledger hunter, and bosses that mark **two** cards at once.
- **12 relics**, 3 difficulties, 8-duel runs, 12 achievements.

## Play

Open `game/index.html` in desktop Chrome (no network, no build step), or:

```sh
node serve.ts          # then open http://localhost:8080/
```

Mouse or keys `1`–`7` play cards · `S` seal · `F` feed · `A` ash→energy ·
`E` end turn · `C` codex · `M` mute · `Enter` start.

The PLAN / CHAIN / FIX panel always shows the consequence chain before you
commit: what the card does, what it sets off, and every way to answer the
burn mark.

## Layout

- `game/` — the static game (`index.html` + `src/` ES modules, canvas art
  and WebAudio sound synthesized at runtime; zero assets, zero requests).
  - `src/catalog.js` — suits, 432-card catalog, wardens, relics.
  - `src/state.js` — run/duel state, seeded RNG, meta-progression.
  - `src/rules.js` — marks, intents, chains, forecast, autoplay policy.
  - `src/render.js` — title, table, PLAN/CHAIN/FIX, draft, win, loss, codex.
  - `src/art.js` — suit shapes, procedural card art, warden portraits.
  - `src/fx.js`, `src/audio.js`, `src/input.js`, `src/main.js`.
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (cover, title, warden
  felled, ledger closes), staged with `?shot=cover|title|felled|lose`.
- `tools/simulate.mjs` — headless balance simulation over the same rules
  the browser runs: `node tools/simulate.mjs 300`.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed; see `LICENSE`.
