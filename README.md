# THE DEAD PAY FORWARD

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/zky882/emberfall-duel-of-echoes/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/zky882/emberfall-duel-of-echoes/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

An original three-lot card duel built for the [make.fun "Make the best card game" bounty](https://make.fun/bounty/best-card-game-20261218-0000).
You are **The Executor**; across three probate lots sits **Madame Probate**, and she has already read your will.

## Core hooks

- **The dead pay forward.** When a creature falls it leaves an echo of its element — Flame ▲, Wave ●, Leaf ◆, Stone ■. Matching-element cards may spend echoes (up to their base toll) to cost 1 less toll and gain +1 attack (max +4) or scaled spell power per echo spent. Spend **exactly as many as you choose** (`−`/`+`, mouse wheel, or the payoff-bar steppers) and bank the rest (`B` banks all) for a bigger chain later.
- **Execute (`X`, 1 toll, once per turn).** Sacrifice one of your own creatures for **+1 bonus echo** (2 total, or 3 from a **Haunt**) — but never one that arrived this round.
- **Hard foreseen prophecy on the board.** Madame Probate's opening move appears as a blue-ink **FORESEEN** ghost pinned to its lot (for creatures) or stamped on its target (for spells) — she cannot dodge. Station a counter across from a foreseen creature, or remove a foreseen spell's target (even by Execute) and her prophecy **breaks**: she loses **1 toll** next turn and cannot play that card at all for the rest of her turn.
- **Estate Codex (`C`).** Browsable 26-card collection ledger with element/kind/rarity/owner filters, live search (`/`), deck-copy dossiers, an interactive echo-spend simulator (`−`/`+`), and persistent lifetime duel records.
- **Asymmetric 26-card pool.** Both duelists bring 32-card decks; Madame Probate runs three exclusives (**Contested Will**, **Codicil**, **Probate Fee**) that punish careless executes and contest your echoes.
- **Elements feed.** Flame burns Leaf, Leaf drinks Wave, Wave wears Stone, Stone smothers Flame (+1 combat damage).

## Play it

Zero build step, zero external assets, zero network requests inside `game/`.

```sh
node serve.ts        # then open http://localhost:8080
```

Controls: click a glowing card then a lot or target, `−`/`+` or mouse wheel to choose echoes spent, `Right-click`/`B` to bank all echoes, `X` to Execute an ally, `1`–`8` select, `←`/`→` aim, `Enter` confirm, `E` end turn, `?` rules, `C` Estate Codex (title/settlement), `M` mute, `R` rematch. The stage scales to fit any window.

## Balance simulator

Run the included headless simulator (`game/tools/sim.js`) driving the exact same `rules.js` and `ai.js` modules:

```sh
node game/tools/sim.js 3000
```

Measured AI-vs-AI baseline (3000 games per difficulty; the P1 stand-in never deliberately counters foreseen ghosts, banks, or partial-spends, so a human Executor does better):
- **Gentle** (20 life): 56.5% P1 win, avg 9.13 rounds
- **Standard** (26 life): 41.9% P1 win, avg 10.29 rounds, 77.5% games with Echo Chains
- **Ruthless** (29 life): 35.8% P1 win, avg 10.70 rounds

## Layout

- `game/index.html` — page shell
- `game/src/cards.js` — elements, 26-card pool, declarative spell effects, player & Probate decks
- `game/src/rules.js` — pure game rules (`playCard`, `executeAlly`, `breakProphecy`, `strikePhase`)
- `game/src/ai.js` — Madame Probate heuristics, hard prophecy fulfillment, Execute AI
- `game/src/art.js` — 26 distinct inline SVG card illustrations, portraits, card back, wax seal
- `game/src/render.js` — ledger table, on-board foreseen ghost card, title, rules, settlement deed
- `game/src/codex.js` — Estate Codex collection ledger, filters, card dossier, echo simulator, lifetime records
- `game/src/effects.js` — paper ash motes, flying echo tokens, FLIP card glide, bursts, banners
- `game/src/audio.js` — WebAudio synthesis
- `game/src/main.js` — input, turn pacing, animation playback
- `game/src/shots.js` — reproducible screenshot poses replayed from real seed-586 turns
- `game/tools/sim.js` — headless balance simulator
- `game/styles/` — walnut desk, ledger cards, Estate Codex, and settlement deed styling
- `main.ts` — packages `game/`, `screenshots/`, and `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four 1280×800 renders from real game states (cover duel, title ledger, victory and defeat settlements)

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 zky882.
