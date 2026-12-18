// shots.js — deterministic poses for the entry's screenshots (?shot=title,
// ?shot=play, ?shot=win, ?shot=loss). Each pose is a real game state rendered
// by the real table: a mid-duel moment chosen to show hands, lanes, echoes,
// the foreseen intent and readable card numbers all at once.

import { buildDeck } from './cards.js';
import { makeRng, newGame } from './rules.js';

let uid = 100;
function creature(id, atk, hp, maxHp = hp, sick = false) {
  return { uid: ++uid, id, atk, hp, maxHp, sick, bornRound: 4 };
}

function deckOf(seed, count) {
  return buildDeck(makeRng(seed)).slice(0, count);
}

// Round 6, mid-duel: the Warden is about to feed two flame echoes into a
// Pyre Phoenix while Madame Probate foresees an 8-cost Stone creature.
function midDuel(seed) {
  const state = newGame(seed);
  state.round = 6;
  state.turn = 'player';
  state.winner = null;

  Object.assign(state.heroes.player, {
    life: 17, ember: 6, maxEmber: 7, turnsTaken: 6,
    deck: deckOf(seed + 1, 14),
    hand: ['pyre-phoenix', 'estate-auction', 'haunted-ledger', 'call-the-debt', 'last-will', 'cinder-imp'],
    echoes: { flame: 2, wave: 0, leaf: 1, stone: 0 },
  });
  Object.assign(state.heroes.oracle, {
    life: 14, ember: 0, maxEmber: 6, turnsTaken: 5,
    deck: deckOf(seed + 2, 13),
    hand: ['obsidian-colossus', 'undertow', 'granite-ram', 'renewing-rain', 'thorn-cub'],
    echoes: { flame: 0, wave: 1, leaf: 0, stone: 0 },
  });

  state.lanes.oracle = [
    creature('frost-revenant', 4, 5),
    creature('thorn-cub', 2, 3),
    null,
  ];
  state.lanes.player = [
    creature('ember-hound', 5, 2), // fed by two echoes when played
    creature('grove-stag', 4, 3, 5), // wounded in the last exchange
    null, // the open lane the Phoenix is about to take
  ];
  state.intent = { cardId: 'obsidian-colossus', element: 'stone', cost: 8, kind: 'creature' };
  state.stats = {
    player: { dealt: 16, echoesKindled: 5, cardsPlayed: 8, biggestChain: 2 },
    oracle: { dealt: 13, echoesKindled: 4, cardsPlayed: 8, biggestChain: 1 },
  };
  state.log = [
    'Granite Ram hits Grove Stag for 4, takes 4 back.',
    'Granite Ram falls — and pays forward a stone echo.',
    'Madame Probate plays Thorn Cub (2/3) in lane 2.',
    'Frost Revenant strikes you for 4.',
    'Match Imp falls — and pays forward a flame echo.',
    'Your turn. Two flame echoes are owed to you.',
  ];
  return state;
}

function finishedDuel(seed, winner) {
  const state = midDuel(seed);
  state.winner = winner;
  state.round = winner === 'player' ? 9 : 8;
  state.heroes.player.life = winner === 'player' ? 11 : 0;
  state.heroes.oracle.life = winner === 'player' ? 0 : 6;
  state.stats.player = winner === 'player'
    ? { dealt: 31, echoesKindled: 9, cardsPlayed: 15, biggestChain: 3 }
    : { dealt: 22, echoesKindled: 7, cardsPlayed: 13, biggestChain: 2 };
  state.intent = null;
  return state;
}

export function stagedShot(shot, seed) {
  if (shot === 'title') {
    const state = newGame(seed);
    return { state, screen: 'title', ui: {} };
  }
  if (shot === 'win') return { state: finishedDuel(seed, 'player'), screen: 'end', ui: { busy: true } };
  if (shot === 'loss') return { state: finishedDuel(seed, 'oracle'), screen: 'end', ui: { busy: true } };
  // 'play' — the cover: Phoenix selected, open lane glowing, intent foreseen.
  return {
    state: midDuel(seed),
    screen: 'game',
    ui: { selected: 0, laneTargets: [2], targets: null, busy: false },
    hint: 'Choose a lane for the Receipt Phoenix — swift, and fed by the dead.',
  };
}
