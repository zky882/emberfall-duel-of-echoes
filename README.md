# THE DEAD PAY FORWARD

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/zky882/emberfall-duel-of-echoes/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/zky882/emberfall-duel-of-echoes/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

An original card duel built for the [make.fun "Make the best card game" bounty](https://make.fun/bounty/best-card-game-20261218-0000).
You are the Executor; across three lanes sits Madame Probate, and she has
already read your will.

## The hook: the dead pay forward

- **The dead pay forward.** When one of your creatures dies it leaves an echo
  of its element — Flame ▲, Wave ●, Leaf ◆, Stone ■. Echoes discount your next
  card of that element by 1 each and feed it: creatures enter with +1 attack
  per echo spent, spells grow stronger. The table shows the payoff in plain
  numbers before you commit (`2 FLAME ECHOES → COST 5→3 · ENTERS AT 8 ATK`).
  Losing a creature is never only a loss; it is an inheritance.
- **Madame Probate's next play is foreseen.** A ghost card shows its element, cost
  and kind before it happens, and Madame Probate keeps its prophecy. Hold a removal
  spell, raise a Guard, or race her — you always know what is coming.
- **Elements feed on each other.** Flame burns Leaf, Leaf drinks Wave, Wave
  wears Stone, Stone smothers Flame: striking the element you feed on deals
  +1 damage.

Creatures strike the foe across their lane at the end of your turn, or the
enemy hero if the lane is open — unless a **Guard** stands in the way. New
creatures rest a turn unless **Swift**. Toll grows by 1 each turn. Reduce
Madame Probate from 24 life to 0 before she settles your account. The 23-card pool includes a **Last Will** that draws when it dies, **Call the
Debt**, a spell that hits harder for every echo you spend on it, a **Haunted
Ledger** that leaves *two* echoes behind, and **Estate Auction**, which
hammers every enemy creature at once. Legends (cost 6+) wear gold foil;
spending two or more echoes at once is an **echo chain**, celebrated on the
table and sealed on the victory screen beside your settlement grade (S/A/B/C)
and achievement seals.

## Play it

Static files, no build step, no network requests. Either open `game/index.html`
through any static server, or:

```sh
node serve.ts        # then open http://localhost:8080
```

Mouse: click a glowing card, then a lane or target. Keyboard: `1`–`8` select,
`←`/`→` aim, `Enter` play, `E` end turn, `M` mute, `R` rematch. All art is
inline SVG drawn by the game itself; all sound is synthesised with WebAudio.

Three difficulties shape Madame Probate: **Gentle** (20 life, a wandering
mind), **Standard** (24 life) and **Ruthless** (27 life, a sharper mind that
keeps its prophecy almost always). Balance was tuned with a headless
simulator driving the same rules module the browser uses (AI vs AI, 3000
games per difficulty): on Standard the first player wins 47.7% against a
stand-in that cannot see the foreseen intent — a human who plans against the
ghost plays a close, winnable duel of about eight rounds (Gentle 52.8%,
Ruthless 44.7%). A first-duel coach line teaches the opening moves in place.

## Layout

- `game/index.html` — the page shell
- `game/src/cards.js` — elements, the 23-card pool, rarity, deck recipe
- `game/src/rules.js` — pure game rules (no DOM; the simulator drives these)
- `game/src/ai.js` — Madame Probate's readable heuristics and its foresight
- `game/src/art.js` — every picture as inline SVG
- `game/src/render.js` — state to table, title and end screens
- `game/src/effects.js` — embers, floating numbers, bursts, banners
- `game/src/audio.js` — synthesised sound effects
- `game/src/main.js` — input, turn flow, animation pacing
- `game/src/shots.js` — deterministic poses for the screenshots
- `game/styles/` — table, cards and screens styling
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes the dossier)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four real renders of the game

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 zky882.
