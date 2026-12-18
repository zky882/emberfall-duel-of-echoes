// ai.js — the Madame Probate's mind. It plays by readable heuristics, never at
// random and never perfectly: it trades well, guards when hurt, removes big
// threats, and — the point of the duel — its next play is foreseen and shown
// to the player as a ghost card, so every Oracle turn can be countered.

import { CARD_BY_ID, FEEDS_ON } from './cards.js';
import {
  EMBER_CAP, canPlayCard, cardOf, effectiveCost, echoesSpentOn, emptyLanes,
  DIFFICULTIES, endTurn, legalTargets, otherSide, playCard, strikeDamage,
} from './rules.js';

// Score one creature play into one lane. Higher is better; Madame Probate plays
// its best-scoring move while any move scores above PLAY_THRESHOLD.
const PLAY_THRESHOLD = 1.0;

function creaturePlayScore(state, side, card, lane) {
  const foe = otherSide(side);
  const fedAtk = card.atk + echoesSpentOn(state, side, card);
  let score = fedAtk * 1.15 + card.hp * 0.85;
  const across = state.lanes[foe][lane];
  if (across) {
    const dealt = fedAtk + (FEEDS_ON[card.element] === cardOf(across).element ? 1 : 0);
    const taken = strikeDamage(across, { id: card.id, atk: fedAtk, hp: card.hp });
    if (dealt >= across.hp && taken < card.hp) score += 3.2; // clean kill
    else if (dealt >= across.hp) score += 1.1; // trade: both kindle echoes
    else if (taken >= card.hp) score -= 2.6; // dies for nothing
    else score += 0.4; // a fair fight
    if (cardOf(across).guard) score += 0.6; // clearing a Guard opens the hero
  } else {
    const foeGuarded = state.lanes[foe].some((c) => c && cardOf(c).guard);
    score += foeGuarded ? fedAtk * 0.1 : fedAtk * 0.38; // face pressure
  }
  if (card.guard) score += state.heroes[side].life <= 14 ? 2.4 : 0.9;
  if (card.swift) score += 1.3;
  if (card.onPlay) score += 1.0;
  if (card.onDeath) score += 1.2; // a Last Will pays out twice: card + echo
  if (card.haunt) score += 1.4; // a Haunt leaves two echoes behind
  score += effectiveCost(state, side, card) * 0.12; // spend ember, don't hoard
  return score;
}

function spellPlayScore(state, side, card, target) {
  const foe = otherSide(side);
  const power = echoesSpentOn(state, side, card);
  const foeLife = state.heroes[foe].life;
  switch (card.id) {
    case 'kindling-bolt': {
      const damage = 3 + power;
      if (target.lane === 'hero') {
        if (target.side === side) return -50;
        if (damage >= foeLife) return 100; // lethal
        return foeLife <= 9 ? 5.5 : 1.6;
      }
      const creature = state.lanes[target.side][target.lane];
      if (target.side === side) return -50;
      if (damage >= creature.hp) return 3.4 + creature.atk * 0.9;
      return creature.atk >= 5 ? 2.2 : 0.4;
    }
    case 'shatter': {
      const creature = state.lanes[target.side][target.lane];
      const damage = 4 + power;
      if (damage >= creature.hp) return 3.2 + creature.atk * 0.9;
      return creature.atk >= 6 ? 2.4 : 0.3;
    }
    case 'undertow': {
      const creature = state.lanes[target.side][target.lane];
      let score = creature.atk * 0.85 + (cardOf(creature).guard ? 1.6 : 0);
      if (creature.atk <= 2) score -= 2.2; // not worth it on a pebble
      return score;
    }
    case 'wild-growth': {
      const creature = state.lanes[target.side][target.lane];
      const across = state.lanes[foe][target.lane];
      let score = 3.6 + creature.atk * 0.25;
      if (!across) score += 1.2; // every point goes to the hero
      if (cardOf(creature).guard) score += 0.8;
      return score;
    }
    case 'renewing-rain': {
      const life = state.heroes[side].life;
      if (life <= 10) return 6.5;
      if (life <= 15) return 4.2;
      return state.heroes[side].hand.length <= 3 ? 2.4 : 0.2;
    }
    case 'runes-of-insight': {
      const hand = state.heroes[side].hand.length;
      return hand <= 3 ? 4.6 : hand <= 5 ? 2.6 : 0.6;
    }
    case 'call-the-debt': {
      const creature = state.lanes[target.side][target.lane];
      const damage = 2 + power; // worth most when echoes make it lethal
      if (damage >= creature.hp) return 3.3 + creature.atk * 0.9;
      return creature.atk >= 6 ? 2.0 : 0.2;
    }
    case 'estate-auction': {
      const damage = 2 + (power > 0 ? 1 : 0);
      const foes = state.lanes[foe].filter(Boolean);
      if (foes.length === 0) return -50;
      const kills = foes.filter((c) => damage >= c.hp);
      return 1.2 + foes.length * 1.1 + kills.reduce((sum, c) => sum + 2.2 + c.atk * 0.7, 0);
    }
    default:
      return 0;
  }
}

// Every play side could make right now, scored. emberOverride lets the
// foresight look one turn ahead without touching the real state.
export function scoredPlays(state, side, emberOverride = null) {
  const hero = state.heroes[side];
  const ember = emberOverride ?? hero.ember;
  const plays = [];
  hero.hand.forEach((id, handIndex) => {
    const card = CARD_BY_ID[id];
    if (effectiveCost(state, side, card) > ember) return;
    if (card.kind === 'creature') {
      for (const lane of emptyLanes(state, side)) {
        plays.push({ handIndex, card, choice: { lane }, score: creaturePlayScore(state, side, card, lane) });
      }
    } else if (card.target === 'none' || card.target === 'allEnemies') {
      plays.push({ handIndex, card, choice: {}, score: spellPlayScore(state, side, card, null) });
    } else {
      for (const target of legalTargets(state, side, card)) {
        plays.push({ handIndex, card, choice: { target }, score: spellPlayScore(state, side, card, target) });
      }
    }
  });
  return plays.sort((a, b) => b.score - a.score);
}

// Madame Probate's next single play, or null when it would rather hold its cards.
// preferredCardId is the foreseen card: Madame Probate honours its own prophecy
// unless the board has changed enough to make another play clearly better.
export function chooseNextPlay(state, side, preferredCardId = null) {
  const plays = scoredPlays(state, side).filter((play) => canPlayCard(state, side, play.handIndex));
  if (plays.length === 0) return null;
  // Difficulty shapes Madame Probate only; the simulator's stand-in for the
  // player always plays the standard mind, so balance numbers stay honest.
  const mind = side === 'oracle' ? DIFFICULTIES[state.difficulty ?? 'standard'] : DIFFICULTIES.standard;
  for (const play of plays) {
    if (preferredCardId && play.card.id === preferredCardId) play.score += mind.prophecyBias;
    play.score += state.rng() * mind.noise; // a whisper of temperament, not dice
  }
  plays.sort((a, b) => b.score - a.score);
  return plays[0].score >= mind.threshold ? plays[0] : null;
}

// What Madame Probate will most likely open with next turn, shown to the player
// as a ghost: element, printed cost and kind — readable, counterable, and
// honest, because chooseNextPlay is biased to keep the prophecy.
export function foreseeIntent(state) {
  const oracle = state.heroes.oracle;
  const emberNext = Math.min(EMBER_CAP, oracle.maxEmber + 1);
  const plays = scoredPlays(state, 'oracle', emberNext);
  if (plays.length === 0 || plays[0].score < PLAY_THRESHOLD) return null;
  const { card } = plays[0];
  return { cardId: card.id, element: card.element, cost: card.cost, kind: card.kind };
}

// A whole AI turn at once, for the balance simulator. The browser instead
// steps chooseNextPlay with pauses so the player can watch each card land.
export function takeAiTurn(state, side, events) {
  let guard = 0;
  while (!state.winner && guard++ < 14) {
    const preferred = side === 'oracle' ? state.intent?.cardId : null;
    const play = chooseNextPlay(state, side, preferred);
    if (!play) break;
    if (!playCard(state, side, play.handIndex, play.choice, events)) break;
  }
  if (!state.winner) endTurn(state, side, events);
}
