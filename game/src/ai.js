// ai.js — Madame Probate's heuristics, hard prophecy fulfillment, and Execute evaluation.

import { CARD_BY_ID, FEEDS_ON, spellValue } from './cards.js';
import {
  DIFFICULTIES, ECHO_ATK_CAP, EXECUTE_COST, TOLL_CAP, canExecute, canPlayCard, cardOf,
  effectiveCost, emptyLanes, endTurn, executeAlly, legalTargets,
  optimalEchoSpend, otherSide, playCard, breakProphecy, strikeDamage,
} from './rules.js';

const FORESEEN_PLAY_THRESHOLD = 1.0;

function creaturePlayScore(state, side, card, lane) {
  const foe = otherSide(side);
  const fedAtk = card.atk + Math.min(optimalEchoSpend(state, side, card), ECHO_ATK_CAP);
  let score = fedAtk * 1.15 + card.hp * 0.85;
  const across = state.lanes[foe][lane];
  if (across) {
    const dealt = fedAtk + (FEEDS_ON[card.element] === cardOf(across).element ? 1 : 0);
    const taken = strikeDamage(across, { id: card.id, atk: fedAtk, hp: card.hp });
    if (dealt >= across.hp && taken < card.hp) score += 3.2;
    else if (dealt >= across.hp) score += 1.1;
    else if (taken >= card.hp) score -= 2.6;
    else score += 0.4;
    if (cardOf(across).guard) score += 0.6;
  } else {
    const foeGuarded = state.lanes[foe].some((c) => c && cardOf(c).guard);
    score += foeGuarded ? fedAtk * 0.1 : fedAtk * 0.38;
  }
  if (card.guard) score += state.heroes[side].life <= 14 ? 2.4 : 0.9;
  if (card.swift) score += 1.3;
  if (card.onPlay) score += 1.0;
  if (card.onDeath) score += 1.2;
  if (card.haunt) score += 1.5;
  if (card.feeAura) score += 1.1;
  score += (card.cost - optimalEchoSpend(state, side, card)) * 0.12;
  return score;
}

function spellPlayScore(state, side, card, target) {
  const foe = otherSide(side);
  const spent = optimalEchoSpend(state, side, card);
  const val = spellValue(card, spent);
  const foeLife = state.heroes[foe].life;
  const eff = card.effect;
  if (!eff) return 0;

  switch (eff.type) {
    case 'damage': {
      if (target.lane === 'hero') {
        if (target.side === side) return -50;
        if (val >= foeLife) return 100;
        return foeLife <= 9 ? 5.5 : 1.6;
      }
      if (target.side === side) return -50;
      const creature = state.lanes[target.side][target.lane];
      if (val >= creature.hp) return 3.3 + creature.atk * 0.9;
      return creature.atk >= 5 ? 2.2 : 0.35;
    }
    case 'aoeDamage': {
      const foes = state.lanes[foe].filter(Boolean);
      if (foes.length === 0) return -50;
      const kills = foes.filter((c) => val >= c.hp);
      return 1.2 + foes.length * 1.1 + kills.reduce((sum, c) => sum + 2.2 + c.atk * 0.7, 0);
    }
    case 'bounce': {
      const creature = state.lanes[target.side][target.lane];
      let score = creature.atk * 0.85 + (cardOf(creature).guard ? 1.6 : 0) + val * 0.9;
      if (creature.atk <= 2 && val === 0) score -= 2.2;
      return score;
    }
    case 'buff': {
      const creature = state.lanes[target.side][target.lane];
      const across = state.lanes[foe][target.lane];
      let score = 2.4 + val * 0.65 + creature.atk * 0.22;
      if (!across) score += 1.2;
      if (cardOf(creature).guard) score += 0.8;
      return score;
    }
    case 'mendDraw': {
      const hero = state.heroes[side];
      const missing = hero.maxLife - hero.life;
      if (missing >= 10 || hero.life <= 10) return 6.4;
      if (missing >= 5) return 4.1;
      return hero.hand.length <= 3 ? 2.4 : 0.25;
    }
    case 'draw': {
      const hand = state.heroes[side].hand.length;
      return hand <= 3 ? 4.6 : hand <= 5 ? 2.6 : 0.6;
    }
    case 'stealEcho': {
      const foeEchoes = Object.values(state.heroes[foe].echoes).reduce((a, b) => a + b, 0);
      if (foeEchoes >= 2) return 5.4;
      if (foeEchoes === 1) return 3.8;
      return state.heroes[side].hand.length <= 4 ? 2.1 : 0.5;
    }
    case 'codicil': {
      const hero = state.heroes[side];
      const missing = hero.maxLife - hero.life;
      return 2.6 + Math.min(missing, val) * 0.55 + (hero.hand.length <= 4 ? 1.2 : 0);
    }
    default:
      return 0;
  }
}

export function scoredPlays(state, side, tollOverride = null) {
  const hero = state.heroes[side];
  const toll = tollOverride ?? hero.toll;
  const plays = [];
  hero.hand.forEach((id, handIndex) => {
    const card = CARD_BY_ID[id];
    const spendEchoes = optimalEchoSpend(state, side, card, toll);
    if (card.cost - spendEchoes > toll) return;
    if (card.kind === 'creature') {
      for (const lane of emptyLanes(state, side)) {
        plays.push({ handIndex, card, choice: { lane, spendEchoes }, score: creaturePlayScore(state, side, card, lane) });
      }
    } else if (card.target === 'none' || card.target === 'allEnemies') {
      plays.push({ handIndex, card, choice: { spendEchoes }, score: spellPlayScore(state, side, card, null) });
    } else {
      for (const target of legalTargets(state, side, card)) {
        plays.push({ handIndex, card, choice: { target, spendEchoes }, score: spellPlayScore(state, side, card, target) });
      }
    }
  });
  return plays.sort((a, b) => b.score - a.score);
}

// Consider using Execute (1 toll -> sacrifice ally for +1 bonus echo) when it unlocks a stronger chain.
export function chooseExecute(state, side) {
  if (!canExecute(state, side)) return null;
  const hero = state.heroes[side];
  const foe = otherSide(side);
  let best = null;
  state.lanes[side].forEach((creature, lane) => {
    if (!creature || creature.bornRound === state.round) return;
    const card = cardOf(creature);
    // Only consider low-value, damaged, resting, or haunt/onDeath creatures.
    const gainEchoes = (card.haunt ? 2 : 1) + 1;
    const currentEchoes = hero.echoes[card.element];
    const hasMatchInHand = hero.hand.some((id, handIndex) => {
      const c = CARD_BY_ID[id];
      if (c.element !== card.element || c.cost < 3) return false;
      const newCost = Math.max(0, c.cost - (currentEchoes + gainEchoes));
      if (newCost > hero.toll - EXECUTE_COST) return false;
      // Affordability is not legality: a targetless spell (Foreclosure with
      // an empty enemy board) must not justify the sacrifice. Check the
      // match against the post-Execute board — toll paid, echoes gained,
      // and the executed lane freed, so executing to make room for a
      // creature on a full board still counts as playable.
      const after = {
        ...state,
        heroes: {
          ...state.heroes,
          [side]: {
            ...hero,
            toll: hero.toll - EXECUTE_COST,
            echoes: { ...hero.echoes, [card.element]: currentEchoes + gainEchoes },
          },
        },
        lanes: {
          ...state.lanes,
          [side]: state.lanes[side].map((c2, l) => (l === lane ? null : c2)),
        },
      };
      return canPlayCard(after, side, handIndex);
    });
    if (!hasMatchInHand) return;
    const boardLoss = creature.atk * 0.9 + creature.hp * 0.65 + (creature.sick ? -0.6 : 0.5);
    const deathBonus = (card.onDeath ? 2.4 : 0) + (card.haunt ? 2.6 : 0);
    const across = state.lanes[foe][lane];
    const doomedBonus = across && strikeDamage(across, creature) >= creature.hp ? 1.4 : 0;
    const score = gainEchoes * 2.1 + deathBonus + doomedBonus - boardLoss;
    if (score >= 2.2 && (!best || score > best.score)) {
      best = { lane, score };
    }
  });
  return best;
}

// Hard-prophecy rule: she MUST play the foreseen card exactly as foreseen — same
// lot for creatures, same target for spells, and the same number of echoes spent
// (so the displayed effective cost is the cost she actually pays; echoes she gains
// or loses in the meantime do not quietly reprice the prophecy). Denying that
// lot/target (or making the card unplayable at the foreseen spend) breaks the
// prophecy, and the broken card may not be played at all for the rest of her turn
// (see breakProphecy / chooseNextPlay). Returns { play, fulfilled, broken, cardId }.
export function resolveProphecyPlay(state) {
  const intent = state.intent;
  if (!intent) return { play: null, fulfilled: false, broken: false, cardId: null };
  const plays = scoredPlays(state, 'probate').filter((p) => canPlayCard(state, 'probate', p.handIndex));
  const matching = plays.filter((p) => p.card.id === intent.cardId);
  let exact = null;
  if (intent.kind === 'creature') {
    exact = matching.find((p) => p.choice.lane === intent.lane) ?? null;
  } else if (intent.target) {
    exact = matching.find((p) => {
      const t = p.choice.target;
      if (!t || t.side !== intent.target.side || t.lane !== intent.target.lane) return false;
      if (intent.target.uid != null) {
        return state.lanes[t.side][t.lane]?.uid === intent.target.uid;
      }
      return true;
    }) ?? null;
  } else {
    exact = matching[0] ?? null;
  }
  if (!exact) return { play: null, fulfilled: false, broken: true, cardId: intent.cardId };
  if (Number.isFinite(intent.spendEchoes)) {
    exact = { ...exact, choice: { ...exact.choice, spendEchoes: intent.spendEchoes } };
    if (!canPlayCard(state, 'probate', exact.handIndex, intent.spendEchoes)) {
      return { play: null, fulfilled: false, broken: true, cardId: intent.cardId };
    }
  }
  return { play: exact, fulfilled: true, broken: false, cardId: intent.cardId };
}

export function chooseNextPlay(state, side) {
  const plays = scoredPlays(state, side).filter((play) =>
    canPlayCard(state, side, play.handIndex)
    // A card whose prophecy just broke is banned for the rest of her turn.
    && !(side === 'probate' && state.brokenProphecyCardId && play.card.id === state.brokenProphecyCardId));
  if (plays.length === 0) return null;
  const mind = side === 'probate' ? DIFFICULTIES[state.difficulty ?? 'standard'] : DIFFICULTIES.standard;
  for (const play of plays) {
    play.score += state.rng() * mind.noise;
  }
  plays.sort((a, b) => b.score - a.score);
  return plays[0].score >= mind.threshold ? plays[0] : null;
}

// Predict Madame Probate's opening move on her next turn (including exact lane or spell target).
export function foreseeIntent(state) {
  const probate = state.heroes.probate;
  const nextMax = Math.min(TOLL_CAP, probate.maxToll + 1);
  const penalty = Math.min(probate.tollPenalty, nextMax - 1);
  const tollNext = nextMax - penalty;
  const plays = scoredPlays(state, 'probate', tollNext);
  if (plays.length === 0 || plays[0].score < FORESEEN_PLAY_THRESHOLD) return null;
  const best = plays[0];
  const target = best.choice.target ? { ...best.choice.target } : null;
  if (target && target.lane !== 'hero') {
    target.uid = state.lanes[target.side][target.lane]?.uid ?? null;
  }
  return {
    cardId: best.card.id,
    element: best.card.element,
    cost: best.card.cost,
    effectiveCost: best.card.cost - (best.choice.spendEchoes ?? 0),
    spendEchoes: best.choice.spendEchoes ?? 0,
    kind: best.card.kind,
    lane: best.choice.lane ?? null,
    target,
  };
}

// Headless AI turn used by game/tools/sim.js (and screenshot replays). Mirrors
// main.js: a broken prophecy bans that card for the rest of her turn via
// breakProphecy + chooseNextPlay, exactly as in the browser flow.
export function takeAiTurn(state, side, events) {
  if (side === 'probate' && state.intent) {
    const res = resolveProphecyPlay(state);
    if (res.broken) {
      breakProphecy(state, events);
    } else if (res.play) {
      if (playCard(state, 'probate', res.play.handIndex, res.play.choice, events)) {
        state.intent = null;
        events.push({ type: 'prophecyFulfilled', cardId: res.play.card.id });
      } else {
        breakProphecy(state, events);
      }
    }
  }
  let guard = 0;
  while (!state.winner && guard++ < 14) {
    const exec = chooseExecute(state, side);
    if (exec) {
      executeAlly(state, side, exec.lane, events);
      continue;
    }
    const play = chooseNextPlay(state, side);
    if (!play) break;
    if (!playCard(state, side, play.handIndex, play.choice, events)) break;
  }
  if (!state.winner) endTurn(state, side, events);
}
