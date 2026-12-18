// tools/sim.js — headless balance simulator driving rules.js and ai.js directly.
// Run: node game/tools/sim.js [gamesPerDifficulty]

import { newGame } from '../src/rules.js';
import { foreseeIntent, takeAiTurn } from '../src/ai.js';

const gamesPerDiff = Number(process.argv[2] ?? 400);

function simulate(difficulty, count) {
  let playerWins = 0;
  let totalRounds = 0;
  let totalExecutes = 0;
  let totalChains = 0;
  let totalBroken = 0;

  for (let i = 0; i < count; i++) {
    const state = newGame(20261218 + i * 7919, difficulty);
    state.intent = foreseeIntent(state);
    let safety = 0;
    while (!state.winner && safety++ < 80) {
      const events = [];
      const side = state.turn;
      takeAiTurn(state, side, events);
      if (!state.winner && state.turn === 'player') {
        state.intent = foreseeIntent(state);
      }
    }
    if (state.winner === 'player') playerWins++;
    totalRounds += state.round;
    totalExecutes += state.stats.player.executed;
    totalChains += state.stats.player.biggestChain >= 2 ? 1 : 0;
    totalBroken += state.stats.player.propheciesBroken;
  }

  return {
    difficulty,
    games: count,
    playerWinPct: ((playerWins / count) * 100).toFixed(1),
    avgRounds: (totalRounds / count).toFixed(2),
    avgExecutes: (totalExecutes / count).toFixed(2),
    chainGamePct: ((totalChains / count) * 100).toFixed(1),
    avgBroken: (totalBroken / count).toFixed(2),
  };
}

for (const diff of ['gentle', 'standard', 'ruthless']) {
  const r = simulate(diff, gamesPerDiff);
  console.log(
    `${r.difficulty.padEnd(9)} | P1 win ${r.playerWinPct}% | rounds ${r.avgRounds} | exec/game ${r.avgExecutes} | chain games ${r.chainGamePct}% | broken/game ${r.avgBroken}`,
  );
}
