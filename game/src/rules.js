// rules.js — the pure rules of THE DEAD PAY FORWARD. No DOM, no timers: the browser UI
// and the headless balance simulator drive exactly the same functions.
// Every mutating call appends animation-ready events to a list it is given.

import { CARD_BY_ID, FEEDS_ON, buildDeck } from './cards.js';

export const HERO_LIFE = 24;
export const OPENING_HAND = 5;
export const HAND_LIMIT = 8;
export const LANE_COUNT = 3;
export const EMBER_CAP = 9;

export function otherSide(side) {
  return side === 'player' ? 'oracle' : 'player';
}

// Small deterministic random source (mulberry32) so a seed replays a game.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function freshHero(deck) {
  return {
    life: HERO_LIFE,
    ember: 0,
    maxEmber: 2, // grows by 1 at the start of each own turn, to EMBER_CAP
    deck,
    hand: [],
    echoes: { flame: 0, wave: 0, leaf: 0, stone: 0 },
    fatigue: 0,
    turnsTaken: 0,
  };
}

// A new duel. The player moves first; Madame Probate, moving second, starts with
// one extra card so the first move is not free. (Balance-simulated: with an
// extra echo as well the second player won 65% of AI-vs-AI games; with the
// extra card alone the split is close to even, and the human also sees the
// Oracle's foreseen intent, which the simulator's stand-in cannot use.)
export const DIFFICULTIES = {
  gentle:   { label: 'Gentle',   oracleLife: 20, threshold: 2.3, noise: 0.9,  prophecyBias: 0.8 },
  standard: { label: 'Standard', oracleLife: 24, threshold: 1.0, noise: 0.35, prophecyBias: 1.6 },
  ruthless: { label: 'Ruthless', oracleLife: 27, threshold: 0.55, noise: 0.08, prophecyBias: 2.4 },
};

export function newGame(seed, difficulty = 'standard') {
  const rng = makeRng(seed);
  const state = {
    seed,
    difficulty: DIFFICULTIES[difficulty] ? difficulty : 'standard',
    rng,
    round: 1,
    turn: 'player',
    winner: null,
    heroes: {
      player: freshHero(buildDeck(rng)),
      oracle: freshHero(buildDeck(rng)),
    },
    lanes: {
      player: [null, null, null],
      oracle: [null, null, null],
    },
    intent: null, // Madame Probate's foreseen next play, set by ai.js
    log: [],
    stats: {
      player: { dealt: 0, echoesKindled: 0, cardsPlayed: 0, biggestChain: 0 },
      oracle: { dealt: 0, echoesKindled: 0, cardsPlayed: 0, biggestChain: 0 },
    },
    uidCounter: 0,
  };
  state.heroes.oracle.life = DIFFICULTIES[state.difficulty].oracleLife;
  const opening = [];
  drawCards(state, 'player', OPENING_HAND, opening);
  drawCards(state, 'oracle', OPENING_HAND + 1, opening);
  logLine(state, 'The duel begins. Your move, Executor. The dead are already paying.');
  startTurn(state, 'player', opening);
  return state;
}

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function cardOf(creature) {
  return CARD_BY_ID[creature.id];
}

// Echoes of a card's own element discount it, one ember each, and are spent.
export function echoesSpentOn(state, side, card) {
  return Math.min(state.heroes[side].echoes[card.element], card.cost);
}

export function effectiveCost(state, side, card) {
  return card.cost - echoesSpentOn(state, side, card);
}

export function emptyLanes(state, side) {
  const lanes = [];
  state.lanes[side].forEach((creature, lane) => {
    if (!creature) lanes.push(lane);
  });
  return lanes;
}

// Targets a spell may legally choose, as {side, lane} with lane 'hero' for
// a hero. Empty for untargeted spells.
export function legalTargets(state, side, card) {
  const foe = otherSide(side);
  const targets = [];
  if (card.target === 'any') {
    targets.push({ side: foe, lane: 'hero' }, { side, lane: 'hero' });
    for (const s of [side, foe]) {
      state.lanes[s].forEach((creature, lane) => {
        if (creature) targets.push({ side: s, lane });
      });
    }
  } else if (card.target === 'enemyCreature') {
    state.lanes[foe].forEach((creature, lane) => {
      if (creature) targets.push({ side: foe, lane });
    });
  } else if (card.target === 'allyCreature') {
    state.lanes[side].forEach((creature, lane) => {
      if (creature) targets.push({ side, lane });
    });
  }
  return targets;
}

export function canPlayCard(state, side, handIndex) {
  if (state.winner || state.turn !== side) return false;
  const hero = state.heroes[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  if (!card) return false;
  if (hero.ember < effectiveCost(state, side, card)) return false;
  if (card.kind === 'creature') return emptyLanes(state, side).length > 0;
  if (card.target === 'allEnemies') return state.lanes[otherSide(side)].some(Boolean);
  if (card.target && card.target !== 'none') return legalTargets(state, side, card).length > 0;
  return true;
}

export function drawCards(state, side, count, events) {
  const hero = state.heroes[side];
  for (let i = 0; i < count; i++) {
    if (state.winner) return;
    if (hero.deck.length === 0) {
      hero.fatigue += 1;
      damageHero(state, side, hero.fatigue, events, 'fatigue');
      logLine(state, `${sideName(side)} reaches for a card that is not there. Fatigue ${hero.fatigue}.`);
      continue;
    }
    const id = hero.deck.pop();
    if (hero.hand.length >= HAND_LIMIT) {
      events.push({ type: 'burn', side, cardId: id });
      logLine(state, `${sideName(side)}'s hand is full — ${CARD_BY_ID[id].name} burns away.`);
    } else {
      hero.hand.push(id);
      events.push({ type: 'draw', side, cardId: id });
    }
  }
}

export function sideName(side) {
  return side === 'player' ? 'You' : 'Madame Probate';
}

function damageHero(state, side, amount, events, cause) {
  const hero = state.heroes[side];
  hero.life -= amount;
  events.push({ type: 'heroDamage', side, amount, cause });
  if (hero.life <= 0 && !state.winner) {
    state.winner = otherSide(side);
    events.push({ type: 'win', side: state.winner });
    logLine(state, state.winner === 'player' ? 'Madame Probate signs the ledger over. You win!' : 'Your account is settled in full. Madame Probate wins.');
  }
}

function mendHero(state, side, amount, events) {
  const hero = state.heroes[side];
  const healed = Math.min(amount, HERO_LIFE - hero.life);
  hero.life += healed;
  if (healed > 0) events.push({ type: 'mend', side, amount: healed });
  return healed;
}

// Remove every creature at 0 health or below; each death kindles an echo of
// its element for its owner — the heart of the game.
export function reapTheDead(state, events) {
  for (const side of ['player', 'oracle']) {
    state.lanes[side].forEach((creature, lane) => {
      if (creature && creature.hp <= 0) {
        state.lanes[side][lane] = null;
        const card = cardOf(creature);
        const left = card.haunt ? 2 : 1; // a Haunt pays forward twice
        state.heroes[side].echoes[card.element] += left;
        state.stats[side].echoesKindled += left;
        events.push({ type: 'death', side, lane, cardId: creature.id, element: card.element, echoes: left });
        logLine(state, left > 1
          ? `${card.name} falls — and pays forward TWO ${card.element} echoes.`
          : `${card.name} falls — and pays forward a ${card.element} echo.`);
        if (card.onDeath === 'draw') {
          logLine(state, `${card.name}'s last will is read: ${sideName(side)} draw${side === 'player' ? '' : 's'} a card.`);
          drawCards(state, side, 1, events);
        }
      }
    });
  }
}

// Play the card at handIndex. choice is {lane} for a creature, or
// {target: {side, lane}} for a targeted spell. Returns true if it resolved.
export function playCard(state, side, handIndex, choice, events) {
  if (!canPlayCard(state, side, handIndex)) return false;
  const hero = state.heroes[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  if (card.kind === 'creature' && state.lanes[side][choice?.lane]) return false;
  if (card.kind === 'spell' && card.target && card.target !== 'none') {
    const ok = legalTargets(state, side, card).some(
      (t) => t.side === choice?.target?.side && t.lane === choice?.target?.lane,
    );
    if (!ok) return false;
  }
  const spent = echoesSpentOn(state, side, card);
  state.stats[side].biggestChain = Math.max(state.stats[side].biggestChain, spent);
  hero.ember -= card.cost - spent;
  hero.echoes[card.element] -= spent;
  hero.hand.splice(handIndex, 1);
  state.stats[side].cardsPlayed += 1;
  events.push({ type: 'play', side, cardId: card.id, echoesSpent: spent, lane: choice?.lane ?? null });
  if (spent > 0) {
    logLine(state, `${sideName(side)} feed${side === 'player' ? '' : 's'} ${spent} ${card.element} echo${spent > 1 ? 'es' : ''} into ${card.name}.`);
  }

  if (card.kind === 'creature') {
    const lane = choice.lane;
    const creature = {
      uid: ++state.uidCounter,
      id: card.id,
      atk: card.atk + spent, // fed by echoes: +1 attack per echo spent
      hp: card.hp,
      maxHp: card.hp,
      sick: !card.swift,
      bornRound: state.round,
    };
    state.lanes[side][lane] = creature;
    events.push({ type: 'summon', side, lane, cardId: card.id, echoesSpent: spent });
    logLine(state, `${sideName(side)} play${side === 'player' ? '' : 's'} ${card.name} (${creature.atk}/${creature.hp}) in lane ${lane + 1}.`);
    if (card.onPlay === 'draw') drawCards(state, side, 1, events);
    if (card.onPlay === 'mend') mendHero(state, side, 2, events);
    return true;
  }

  resolveSpell(state, side, card, spent, choice?.target, events);
  reapTheDead(state, events);
  return true;
}

// A spell's number grows by 1 per echo spent on it.
function resolveSpell(state, side, card, echoesSpent, target, events) {
  const foe = otherSide(side);
  const power = echoesSpent;
  events.push({ type: 'spell', side, cardId: card.id, target: target ?? null, echoesSpent });
  switch (card.id) {
    case 'kindling-bolt': {
      const damage = 3 + power;
      if (target.lane === 'hero') {
        if (target.side === foe) state.stats[side].dealt += damage;
        damageHero(state, target.side, damage, events, 'spell');
        logLine(state, `Final Notice scorches ${target.side === 'player' ? 'you' : 'Madame Probate'} for ${damage}.`);
      } else {
        const creature = state.lanes[target.side][target.lane];
        creature.hp -= damage;
        events.push({ type: 'creatureDamage', side: target.side, lane: target.lane, amount: damage });
        logLine(state, `Final Notice hits ${cardOf(creature).name} for ${damage}.`);
      }
      break;
    }
    case 'shatter': {
      const damage = 4 + power;
      const creature = state.lanes[target.side][target.lane];
      creature.hp -= damage;
      events.push({ type: 'creatureDamage', side: target.side, lane: target.lane, amount: damage });
      logLine(state, `Foreclosure seizes ${cardOf(creature).name} for ${damage}.`);
      break;
    }
    case 'wild-growth': {
      const bonus = 2 + power;
      const creature = state.lanes[target.side][target.lane];
      creature.atk += bonus;
      creature.hp += bonus;
      creature.maxHp += bonus;
      events.push({ type: 'buff', side: target.side, lane: target.lane, amount: bonus });
      logLine(state, `${cardOf(creature).name} surges +${bonus}/+${bonus}.`);
      break;
    }
    case 'undertow': {
      const creature = state.lanes[target.side][target.lane];
      state.lanes[target.side][target.lane] = null;
      const owner = state.heroes[target.side];
      if (owner.hand.length < HAND_LIMIT) owner.hand.push(creature.id);
      events.push({ type: 'return', side: target.side, lane: target.lane, cardId: creature.id });
      logLine(state, `Undertow drags ${cardOf(creature).name} back to its hand.`);
      break;
    }
    case 'renewing-rain': {
      const healed = mendHero(state, side, 5 + power, events);
      drawCards(state, side, 1, events);
      logLine(state, `Renewing Rain mends ${sideName(side).toLowerCase()} for ${healed} and draws a card.`);
      break;
    }
    case 'runes-of-insight': {
      drawCards(state, side, 2 + Math.min(power, 1), events);
      logLine(state, `${sideName(side)} audit${side === 'player' ? '' : 's'} the ledger.`);
      break;
    }
    case 'call-the-debt': {
      // The one spell whose whole point is the echoes: base 2, +1 per echo.
      const damage = 2 + power;
      const creature = state.lanes[target.side][target.lane];
      creature.hp -= damage;
      events.push({ type: 'creatureDamage', side: target.side, lane: target.lane, amount: damage });
      logLine(state, `Call the Debt collects ${damage} from ${cardOf(creature).name}.`);
      break;
    }
    case 'estate-auction': {
      const damage = 2 + (power > 0 ? 1 : 0);
      state.lanes[foe].forEach((creature, lane) => {
        if (!creature) return;
        creature.hp -= damage;
        events.push({ type: 'creatureDamage', side: foe, lane, amount: damage });
      });
      logLine(state, `Estate Auction hammers every enemy creature for ${damage}. Sold, sold, sold.`);
      break;
    }
    default:
      break;
  }
}

// Damage one creature deals another: +1 when it feeds on the foe's element.
export function strikeDamage(attacker, defender) {
  const bonus = FEEDS_ON[cardOf(attacker).element] === cardOf(defender).element ? 1 : 0;
  return attacker.atk + bonus;
}

// The end-of-turn strikes: each ready creature hits the foe across its lane,
// or the enemy hero — unless a Guard creature stands, which takes the blow.
// A struck creature strikes back. Deaths kindle echoes at once.
export function strikePhase(state, side, events) {
  const foe = otherSide(side);
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    if (state.winner) return;
    const attacker = state.lanes[side][lane];
    if (!attacker || attacker.sick || attacker.hp <= 0) continue;
    let targetLane = state.lanes[foe][lane] ? lane : -1;
    if (targetLane === -1) {
      targetLane = state.lanes[foe].findIndex((c) => c && cardOf(c).guard);
    }
    if (targetLane === -1) {
      events.push({ type: 'strikeHero', side, lane, amount: attacker.atk });
      state.stats[side].dealt += attacker.atk;
      logLine(state, `${cardOf(attacker).name} strikes ${foe === 'player' ? 'you' : 'Madame Probate'} for ${attacker.atk}.`);
      damageHero(state, foe, attacker.atk, events, 'strike');
    } else {
      const defender = state.lanes[foe][targetLane];
      const dealt = strikeDamage(attacker, defender);
      const taken = strikeDamage(defender, attacker);
      defender.hp -= dealt;
      attacker.hp -= taken;
      events.push({ type: 'strikeCreature', side, lane, targetLane, dealt, taken });
      logLine(state, `${cardOf(attacker).name} hits ${cardOf(defender).name} for ${dealt}, takes ${taken} back.`);
      reapTheDead(state, events);
    }
  }
}

export function startTurn(state, side, events) {
  const hero = state.heroes[side];
  hero.turnsTaken += 1;
  hero.maxEmber = Math.min(EMBER_CAP, hero.maxEmber + 1);
  hero.ember = hero.maxEmber;
  for (const creature of state.lanes[side]) {
    if (creature) creature.sick = false;
  }
  // The very first turn of the game draws nothing; every later turn draws 1.
  if (!(side === 'player' && hero.turnsTaken === 1)) {
    drawCards(state, side, 1, events);
  }
  events.push({ type: 'turnStart', side, round: state.round });
}

// Hand the turn over after a strike phase (the UI paces the two halves so
// strikes can be watched before the next side draws).
export function advanceTurn(state, events) {
  if (state.winner) return;
  const next = otherSide(state.turn);
  if (next === 'player') state.round += 1;
  state.turn = next;
  startTurn(state, next, events);
}

// End side's turn: its creatures strike, then the other side begins.
export function endTurn(state, side, events) {
  strikePhase(state, side, events);
  advanceTurn(state, events);
}
