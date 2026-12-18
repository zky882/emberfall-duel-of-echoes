// rules.js — pure game rules (no DOM, no timers). Shared by browser UI and game/tools/sim.js.
// Mutating functions append structured events to the events array for animation playback.

import { CARD_BY_ID, ELEMENT_KEYS, FEEDS_ON, buildDeck, spellValue } from './cards.js';

export const HERO_LIFE = 24;
export const OPENING_HAND = 5;
export const HAND_LIMIT = 8;
export const LANE_COUNT = 3;
export const TOLL_CAP = 9;
export const EXECUTE_COST = 1;
export const ECHO_ATK_CAP = 4; // echo attack bonus cap; toll discount is uncapped

export function otherSide(side) {
  return side === 'player' ? 'probate' : 'player';
}

// Mulberry32 PRNG for reproducible duels and screenshots.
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

function freshHero(deck, maxLife = HERO_LIFE) {
  return {
    life: maxLife,
    maxLife,
    toll: 0,
    maxToll: 2, // grows by 1 at start of each own turn, up to TOLL_CAP
    tollPenalty: 0, // applied when a foreseen prophecy is broken
    deck,
    hand: [],
    echoes: { flame: 0, wave: 0, leaf: 0, stone: 0 },
    fatigue: 0,
    turnsTaken: 0,
    executedThisTurn: false,
    struckThisTurn: false, // strike phase is idempotent within a turn
  };
}

export const DIFFICULTIES = {
  gentle:   { label: 'Gentle',   probateLife: 20, threshold: 2.3,  noise: 0.85 },
  standard: { label: 'Standard', probateLife: 26, threshold: 1.0,  noise: 0.3  },
  ruthless: { label: 'Ruthless', probateLife: 29, threshold: 0.55, noise: 0.08 },
};

export function newGame(seed, difficulty = 'standard', opts = {}) {
  // hasOwn, not truthiness: DIFFICULTIES['constructor'] is inherited.
  const diff = Object.hasOwn(DIFFICULTIES, difficulty) ? difficulty : 'standard';
  const rng = makeRng(seed);
  const probateLife = DIFFICULTIES[diff].probateLife;
  const state = {
    seed,
    difficulty: diff,
    rng,
    round: 1,
    turn: 'player',
    winner: null,
    heroes: {
      player: freshHero(buildDeck(rng, 'player'), HERO_LIFE),
      probate: freshHero(buildDeck(rng, 'probate'), probateLife),
    },
    lanes: {
      player: [null, null, null],
      probate: [null, null, null],
    },
    intent: null, // Madame Probate's foreseen play: { cardId, element, cost, effectiveCost, spendEchoes, kind, lane, target }
    brokenProphecyCardId: null, // card she may not play for the rest of the turn its prophecy broke
    log: [],
    stats: {
      player:  { dealt: 0, echoesKindled: 0, cardsPlayed: 0, biggestChain: 0, executed: 0, propheciesBroken: 0 },
      probate: { dealt: 0, echoesKindled: 0, cardsPlayed: 0, biggestChain: 0, executed: 0, propheciesBroken: 0 },
    },
    uidCounter: 0,
  };
  const opening = [];
  if (opts.openingGuarantee) {
    // First-duel opening ledger (real rules, not a pose): a gentle fixed
    // hand so the first 30 seconds teach the core loop — play Pebble
    // Golem, next round Execute it for +2 Stone echoes, then Foreclosure
    // hits for 6 at 1 toll. Later draws and rematches shuffle normally.
    state.openingGuide = true;
    const guaranteed = ['pebble-golem', 'granite-ram', 'foreclosure', 'match-imp', 'grave-hound'];
    const deck = state.heroes.player.deck;
    for (const id of guaranteed) {
      const at = deck.indexOf(id);
      if (at >= 0) deck.splice(at, 1);
    }
    state.heroes.player.hand.push(...guaranteed);
    // Round-2 draw (deck pops from the end) completes the Stone line.
    const willAt = deck.indexOf('last-will');
    if (willAt >= 0) { deck.splice(willAt, 1); deck.push('last-will'); }
  } else {
    drawCards(state, 'player', OPENING_HAND, opening);
  }
  drawCards(state, 'probate', OPENING_HAND + 1, opening);
  logLine(state, 'Ledger opened. Your move, Executor.');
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

// Echoes of matching element discount cost by 1 each. spendEchoes: true = spend
// all usable, false/0 = bank all, a number = spend exactly that many (partial spend).
export function echoesSpentOn(state, side, card, spendEchoes = true) {
  const avail = Math.min(state.heroes[side].echoes[card.element], card.cost);
  if (spendEchoes === true || spendEchoes == null) return avail;
  return Math.max(0, Math.min(avail, Math.floor(spendEchoes) || 0));
}

// Echoes beyond this count add no power (attack cap / spell cap) — only discount.
export function echoSpendCap(card) {
  return card.kind === 'creature' ? ECHO_ATK_CAP : (card.effect?.cap ?? Infinity);
}

// Smart default spend: enough for full power, plus whatever discount is needed
// to afford the card; bank the rest for later chains.
export function optimalEchoSpend(state, side, card, toll = state.heroes[side].toll) {
  const avail = echoesSpentOn(state, side, card, true);
  const need = Math.max(0, card.cost - toll);
  return Math.min(avail, Math.max(echoSpendCap(card), need));
}

export function effectiveCost(state, side, card, spendEchoes = true) {
  return card.cost - echoesSpentOn(state, side, card, spendEchoes);
}

export function emptyLanes(state, side) {
  const lanes = [];
  state.lanes[side].forEach((creature, lane) => {
    if (!creature) lanes.push(lane);
  });
  return lanes;
}

export function legalTargets(state, side, card) {
  const foe = otherSide(side);
  const targets = [];
  if (card.target === 'any') {
    targets.push({ side: foe, lane: 'hero' });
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

export function canPlayCard(state, side, handIndex, spendEchoes = true) {
  if (state.winner || state.turn !== side) return false;
  const hero = state.heroes[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  if (!card) return false;
  if (hero.toll < effectiveCost(state, side, card, spendEchoes)) return false;
  if (card.kind === 'creature') return emptyLanes(state, side).length > 0;
  if (card.target === 'allEnemies') return state.lanes[otherSide(side)].some(Boolean);
  if (card.target && card.target !== 'none') return legalTargets(state, side, card).length > 0;
  return true;
}

// Executor skill: pay 1 toll (once per turn) to sacrifice an ally for +1 bonus echo.
// A creature that entered this round cannot be Executed until next round.
export function executableLanes(state, side) {
  const lanes = [];
  state.lanes[side].forEach((c, lane) => {
    if (c && c.bornRound !== state.round) lanes.push(lane);
  });
  return lanes;
}

export function canExecute(state, side) {
  if (state.winner || state.turn !== side) return false;
  const hero = state.heroes[side];
  if (hero.executedThisTurn || hero.toll < EXECUTE_COST) return false;
  return executableLanes(state, side).length > 0;
}

export function executeAlly(state, side, lane, events) {
  if (!canExecute(state, side)) return false;
  if (!Number.isInteger(lane) || lane < 0 || lane >= LANE_COUNT) return false;
  const creature = state.lanes[side][lane];
  if (!creature || creature.bornRound === state.round) return false;
  const hero = state.heroes[side];
  const card = cardOf(creature);
  hero.toll -= EXECUTE_COST;
  hero.executedThisTurn = true;
  state.stats[side].executed += 1;

  state.lanes[side][lane] = null;
  const left = (card.haunt ? 2 : 1) + 1; // Execute grants +1 bonus echo
  hero.echoes[card.element] += left;
  state.stats[side].echoesKindled += left;
  events.push({ type: 'execute', side, lane, cardId: creature.id, element: card.element, echoes: left });
  logLine(state, `${sideName(side)} execute${side === 'player' ? '' : 's'} ${card.name} — ${left} ${card.element} echoes paid forward.`);

  if (card.onDeath === 'draw') {
    logLine(state, `${card.name}'s last will is read: ${sideName(side)} draw${side === 'player' ? '' : 's'} a card.`);
    drawCards(state, side, 1, events);
  }
  // Probate Fee aura: whenever player executes an ally, Madame Probate mends 2.
  const foe = otherSide(side);
  for (const c of state.lanes[foe]) {
    if (c && cardOf(c).feeAura) {
      const healed = mendHero(state, foe, 2, events);
      if (healed > 0) logLine(state, `Probate Fee collects ${healed} life for ${sideName(foe)}.`);
    }
  }
  return true;
}

export function drawCards(state, side, count, events) {
  const hero = state.heroes[side];
  for (let i = 0; i < count; i++) {
    if (state.winner) return;
    if (hero.deck.length === 0) {
      hero.fatigue += 1;
      damageHero(state, side, hero.fatigue, events, 'fatigue');
      logLine(state, `${sideName(side)} draws from an empty ledger. Fatigue ${hero.fatigue}.`);
      continue;
    }
    const id = hero.deck.pop();
    if (hero.hand.length >= HAND_LIMIT) {
      events.push({ type: 'burn', side, cardId: id });
      logLine(state, `${sideName(side)}'s hand is full — ${CARD_BY_ID[id].name} burns.`);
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
  if (state.winner) return;
  const hero = state.heroes[side];
  hero.life -= amount;
  events.push({ type: 'heroDamage', side, amount, cause });
  if (hero.life <= 0 && !state.winner) {
    state.winner = otherSide(side);
    events.push({ type: 'win', side: state.winner });
    logLine(state, state.winner === 'player'
      ? 'Madame Probate signs the ledger over. Estate settled.'
      : 'Your account is closed. Madame Probate claims the estate.');
  }
}

function mendHero(state, side, amount, events) {
  if (state.winner) return 0; // the ledger is closed; no posthumous mending
  const hero = state.heroes[side];
  const healed = Math.min(amount, Math.max(0, hero.maxLife - hero.life));
  hero.life += healed;
  if (healed > 0) events.push({ type: 'mend', side, amount: healed });
  return healed;
}

export function reapTheDead(state, events) {
  if (state.winner) return; // decided duels settle nothing further
  for (const side of ['player', 'probate']) {
    state.lanes[side].forEach((creature, lane) => {
      if (state.winner) return; // a death-draw fatigue may have just decided it
      if (creature && creature.hp <= 0) {
        state.lanes[side][lane] = null;
        const card = cardOf(creature);
        const left = card.haunt ? 2 : 1;
        state.heroes[side].echoes[card.element] += left;
        state.stats[side].echoesKindled += left;
        events.push({ type: 'death', side, lane, cardId: creature.id, element: card.element, echoes: left });
        logLine(state, left > 1
          ? `${card.name} falls — pays forward 2 ${card.element} echoes.`
          : `${card.name} falls — pays forward a ${card.element} echo.`);
        if (card.onDeath === 'draw') {
          logLine(state, `${card.name}'s last will: ${sideName(side)} draw${side === 'player' ? '' : 's'} a card.`);
          drawCards(state, side, 1, events);
        }
      }
    });
  }
}

// choice: { lane?, target?, spendEchoes? } — spendEchoes may be a partial count.
export function playCard(state, side, handIndex, choice, events) {
  const spendEchoes = choice?.spendEchoes ?? true;
  if (!canPlayCard(state, side, handIndex, spendEchoes)) return false;
  const hero = state.heroes[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  if (card.kind === 'creature') {
    // Integer lanes only: 1.5 once slipped past the range check and was
    // assigned as an array property, eating the card and its toll.
    if (!Number.isInteger(choice?.lane) || choice.lane < 0 || choice.lane >= LANE_COUNT) return false;
    if (state.lanes[side][choice.lane]) return false;
  }
  if (card.kind === 'spell' && card.target && card.target !== 'none' && card.target !== 'allEnemies') {
    const ok = legalTargets(state, side, card).some(
      (t) => t.side === choice?.target?.side && t.lane === choice?.target?.lane,
    );
    if (!ok) return false;
  }
  const spent = echoesSpentOn(state, side, card, spendEchoes);
  state.stats[side].biggestChain = Math.max(state.stats[side].biggestChain, spent);
  hero.toll -= card.cost - spent;
  hero.echoes[card.element] -= spent;
  hero.hand.splice(handIndex, 1);
  state.stats[side].cardsPlayed += 1;
  events.push({ type: 'play', side, cardId: card.id, element: card.element, echoesSpent: spent, lane: choice?.lane ?? null });
  if (spent > 0) {
    logLine(state, `${sideName(side)} feed${side === 'player' ? '' : 's'} ${spent} ${card.element} echo${spent > 1 ? 'es' : ''} into ${card.name}.`);
  }

  if (card.kind === 'creature') {
    const lane = choice.lane;
    const creature = {
      uid: ++state.uidCounter,
      id: card.id,
      atk: card.atk + Math.min(spent, ECHO_ATK_CAP),
      hp: card.hp,
      maxHp: card.hp,
      sick: !card.swift,
      bornRound: state.round,
    };
    state.lanes[side][lane] = creature;
    events.push({ type: 'summon', side, lane, cardId: card.id, echoesSpent: spent });
    logLine(state, `${sideName(side)} play${side === 'player' ? '' : 's'} ${card.name} (${creature.atk}/${creature.hp}) in Lot ${lane + 1}.`);
    if (card.onPlay === 'draw') drawCards(state, side, 1, events);
    if (card.onPlay === 'mend') mendHero(state, side, 2, events);
    return true;
  }

  resolveSpell(state, side, card, spent, choice?.target, events);
  reapTheDead(state, events);
  return true;
}

function resolveSpell(state, side, card, spent, target, events) {
  const foe = otherSide(side);
  const eff = card.effect;
  const val = spellValue(card, spent);
  events.push({ type: 'spell', side, cardId: card.id, target: target ?? null, echoesSpent: spent });

  switch (eff.type) {
    case 'damage': {
      if (target.lane === 'hero') {
        if (target.side === foe) state.stats[side].dealt += val;
        damageHero(state, target.side, val, events, 'spell');
        logLine(state, `${card.name} hits ${target.side === 'player' ? 'you' : 'Madame Probate'} for ${val}.`);
      } else {
        const creature = state.lanes[target.side][target.lane];
        creature.hp -= val;
        events.push({ type: 'creatureDamage', side: target.side, lane: target.lane, amount: val });
        logLine(state, `${card.name} hits ${cardOf(creature).name} for ${val}.`);
      }
      break;
    }
    case 'aoeDamage': {
      state.lanes[foe].forEach((creature, lane) => {
        if (!creature) return;
        creature.hp -= val;
        events.push({ type: 'creatureDamage', side: foe, lane, amount: val });
      });
      logLine(state, `${card.name} deals ${val} to every enemy creature.`);
      break;
    }
    case 'buff': {
      const creature = state.lanes[target.side][target.lane];
      creature.atk += val;
      creature.hp += val;
      creature.maxHp += val;
      events.push({ type: 'buff', side: target.side, lane: target.lane, amount: val });
      logLine(state, `${cardOf(creature).name} gains +${val}/+${val}.`);
      break;
    }
    case 'bounce': {
      const creature = state.lanes[target.side][target.lane];
      state.lanes[target.side][target.lane] = null;
      const owner = state.heroes[target.side];
      if (owner.hand.length < HAND_LIMIT) {
        owner.hand.push(creature.id);
        events.push({ type: 'return', side: target.side, lane: target.lane, cardId: creature.id });
        logLine(state, `${card.name} returns ${cardOf(creature).name} to hand.`);
      } else {
        events.push({ type: 'burn', side: target.side, lane: target.lane, cardId: creature.id });
        logLine(state, `${card.name} bounces ${cardOf(creature).name} — hand full, it burns.`);
      }
      if (val > 0) {
        if (target.side === foe) state.stats[side].dealt += val;
        damageHero(state, target.side, val, events, 'spell');
        logLine(state, `Echo surge deals ${val} to ${target.side === 'player' ? 'you' : 'Madame Probate'}.`);
      }
      break;
    }
    case 'mendDraw': {
      const healed = mendHero(state, side, val, events);
      drawCards(state, side, eff.draw, events);
      logLine(state, `${card.name} mends ${healed} and draws ${eff.draw}.`);
      break;
    }
    case 'draw': {
      drawCards(state, side, val, events);
      logLine(state, `${sideName(side)} draw${side === 'player' ? '' : 's'} ${val} (${card.name}).`);
      break;
    }
    case 'stealEcho': {
      const foeHero = state.heroes[foe];
      const ownHero = state.heroes[side];
      let stolen = 0;
      for (let i = 0; i < val; i++) {
        const best = ELEMENT_KEYS
          .filter((k) => foeHero.echoes[k] > 0)
          .sort((a, b) => foeHero.echoes[b] - foeHero.echoes[a])[0];
        if (!best) break;
        foeHero.echoes[best] -= 1;
        ownHero.echoes[best] += 1;
        state.stats[side].echoesKindled += 1;
        stolen += 1;
        events.push({ type: 'stealEcho', from: foe, to: side, element: best });
      }
      if (stolen > 0) {
        logLine(state, `${card.name} seizes ${stolen} echo${stolen > 1 ? 'es' : ''} from ${sideName(foe)}.`);
      } else {
        drawCards(state, side, 1, events);
        logLine(state, `${card.name} finds no echoes — ${sideName(side)} draws 1.`);
      }
      break;
    }
    case 'codicil': {
      const healed = mendHero(state, side, val, events);
      drawCards(state, side, eff.draw, events);
      logLine(state, `${card.name} amends the will: mends ${healed} and draws ${eff.draw}.`);
      break;
    }
    default:
      break;
  }
}

export function strikeDamage(attacker, defender) {
  const bonus = FEEDS_ON[cardOf(attacker).element] === cardOf(defender).element ? 1 : 0;
  return attacker.atk + bonus;
}

export function strikePhase(state, side, events) {
  // Idempotent per turn: if animation/UI code throws after the strike was
  // applied and the turn is retried, creatures must not strike twice.
  if (state.heroes[side].struckThisTurn) return;
  state.heroes[side].struckThisTurn = true;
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

// Called when Madame Probate cannot fulfill her foreseen prophecy at the start of her turn.
export function breakProphecy(state, events) {
  if (!state.intent) return;
  const lost = state.intent;
  state.intent = null;
  // The broken card is spent for this turn: she cannot simply play it anyway
  // (in another lot / at another target) after the prophecy breaks.
  state.brokenProphecyCardId = lost.cardId;
  state.heroes.probate.tollPenalty += 1;
  state.stats.player.propheciesBroken += 1;
  events.push({ type: 'prophecyBroken', cardId: lost.cardId, element: lost.element });
  // Do not name the card: a broken prophecy was never witnessed.
  logLine(state, `Prophecy broken! Madame Probate loses 1 toll next turn and cannot play that card this turn.`);
}

export function startTurn(state, side, events) {
  const hero = state.heroes[side];
  hero.turnsTaken += 1;
  hero.executedThisTurn = false;
  hero.struckThisTurn = false;
  hero.maxToll = Math.min(TOLL_CAP, hero.maxToll + 1);
  const penalty = Math.min(hero.tollPenalty, hero.maxToll - 1);
  hero.tollPenalty = 0;
  hero.toll = hero.maxToll - penalty;
  for (const creature of state.lanes[side]) {
    if (creature) creature.sick = false;
  }
  if (!(side === 'player' && hero.turnsTaken === 1)) {
    drawCards(state, side, 1, events);
  }
  events.push({ type: 'turnStart', side, round: state.round, tollPenalty: penalty });
}

export function advanceTurn(state, events) {
  if (state.winner) return;
  state.brokenProphecyCardId = null; // the ban lasts only for the turn it broke in
  const next = otherSide(state.turn);
  if (next === 'player') state.round += 1;
  state.turn = next;
  startTurn(state, next, events);
}

export function endTurn(state, side, events) {
  strikePhase(state, side, events);
  advanceTurn(state, events);
}
