// render.js — turns game state into the table you see: hero panels with life
// orbs and echo orbs, Madame Probate's ghost intent, both hands, the three lanes,
// and the title / how-to / victory / defeat screens. Pure string building;
// main.js owns input and timing.

import { CARD_BY_ID, ELEMENTS, ELEMENT_KEYS, FEEDS_ON, rarityOf } from './cards.js';
import { HERO_LIFE, canPlayCard, cardOf, effectiveCost, echoesSpentOn, legalTargets } from './rules.js';
import { cardArt, cardBack, elementGlyph, heroPortrait } from './art.js';

const HERO_INFO = {
  player: { name: 'The Executor', title: 'you collect what the fallen leave' },
  oracle: { name: 'Madame Probate', title: 'she has already read your will' },
};

const LANE_RUNES = ['I', 'II', 'III'];

// One card face. opts may override the printed numbers for a creature in a
// lane (fed attack, wounds) and flag states like selected or resting.
export function cardFace(card, opts = {}) {
  const element = ELEMENTS[card.element];
  const cost = opts.cost ?? card.cost;
  const discounted = cost < card.cost;
  const rarity = rarityOf(card);
  const keyword = card.guard
    ? '<span class="keyword-chip guard">GUARD</span>'
    : card.swift
      ? '<span class="keyword-chip swift">SWIFT</span>'
      : card.haunt
        ? '<span class="keyword-chip haunt">HAUNT ×2</span>'
        : rarity === 'legend'
          ? '<span class="keyword-chip legend">★ LEGEND</span>'
          : '';
  const stats = card.kind === 'creature'
    ? `<div class="card-stats">
         <div class="stat-badge atk ${opts.atk > card.atk ? 'boosted' : ''}"><span class="stat-icon">⚔</span>${opts.atk ?? card.atk}</div>
         <div class="stat-badge hp ${opts.hp < (opts.maxHp ?? card.hp) ? 'wounded' : ''}"><span class="stat-icon">♥</span>${opts.hp ?? card.hp}</div>
       </div>`
    : '<div class="card-stats"><div class="spell-mark">✦ SPELL ✦</div></div>';
  const classes = [
    'card', `el-${card.element}`, `rarity-${rarity}`,
    opts.sick ? 'sick' : '',
    opts.selected ? 'selected' : '',
    opts.playable ? 'playable' : '',
    opts.unplayable ? 'unplayable' : '',
    opts.targetable ? 'targetable' : '',
    opts.justPlayed ? 'just-played' : '',
  ].join(' ');
  const style = opts.rot !== undefined
    ? ` style="--rot:${opts.rot}deg;--lift:${opts.lift ?? 0}px;z-index:${opts.z ?? 1}"`
    : '';
  const data = [
    opts.handIndex !== undefined ? `data-hand-index="${opts.handIndex}"` : '',
    opts.laneSide ? `data-lane-side="${opts.laneSide}" data-lane="${opts.lane}"` : '',
    opts.uid ? `data-uid="${opts.uid}"` : '',
  ].join(' ');
  return `<div class="${classes}"${style} ${data} title="${card.name} — ${card.text}">
    <div class="card-inner">
      <div class="card-head">
        <div class="cost-gem ${discounted ? 'discounted' : ''}">${cost}${discounted ? `<s>${card.cost}</s>` : ''}</div>
        <div class="card-name">${card.name}</div>
        ${elementGlyph(card.element)}
      </div>
      <div class="card-art">${cardArt(card)}</div>
      <div class="card-type">${elementGlyph(card.element)} ${element.name}${card.kind === 'spell' ? ' spell' : ''}${keyword}</div>
      <div class="card-text">${card.text}</div>
      ${stats}
    </div>
    ${opts.sick ? '<div class="resting-tag">RESTING</div>' : ''}
    ${opts.keyHint ? `<div class="hand-key">${opts.keyHint}</div>` : ''}
  </div>`;
}

function echoOrbs(state, side) {
  const echoes = state.heroes[side].echoes;
  const orbs = ELEMENT_KEYS
    .filter((key) => echoes[key] > 0)
    .map((key) => `<span class="echo-orb" title="${echoes[key]} ${key} echo${echoes[key] > 1 ? 'es' : ''}">${elementGlyph(key)}${echoes[key] > 1 ? `<b>${echoes[key]}</b>` : ''}</span>`)
    .join('');
  return orbs || '<span class="echo-none">none yet — the fallen leave them</span>';
}

export function heroPanel(state, side, ui) {
  const hero = state.heroes[side];
  const info = HERO_INFO[side];
  const pips = Array.from({ length: 9 }, (_, i) =>
    `<span class="ember-pip ${i < hero.ember ? 'lit' : ''}" style="opacity:${i < hero.maxEmber ? 1 : 0.35}"></span>`).join('');
  const targetable = ui.targets?.some((t) => t.side === side && t.lane === 'hero');
  return `<section class="hero-panel ${state.turn === side && !state.winner ? 'active-turn' : ''}"
      id="hero-${side}" data-hero-side="${side}" ${targetable ? 'style="cursor:pointer;outline:2px solid #ff5a3c"' : ''}>
    <div class="hero-top">
      <div class="portrait">${heroPortrait(side)}<div class="life-orb" title="life">${Math.max(0, hero.life)}</div></div>
      <div>
        <div class="hero-name">${info.name}</div>
        <div class="hero-title">${info.title}</div>
      </div>
    </div>
    <div class="hero-stats">
      <span class="ember-pool" title="toll: spend it to play cards">TOLL ${hero.ember}/${hero.maxEmber}</span>
      <span class="ember-pips">${pips}</span>
      <span class="deck-count" title="cards left in deck">DECK ${hero.deck.length}</span>
    </div>
    <div class="echo-row"><span class="echo-label">ECHOES<br><small>−1 cost · +1 atk</small></span><span class="echo-orbs">${echoOrbs(state, side)}</span></div>
  </section>`;
}

// The ghost of Madame Probate's next play: element shape, cost and kind.
export function intentPanel(state) {
  const intent = state.intent;
  if (!intent || state.winner) {
    return `<section id="intent"><div><h3>FORESEEN — HER NEXT PLAY</h3>
      <p>${state.winner ? 'The duel is decided.' : 'Nothing. Its hand holds no play it loves.'}</p></div></section>`;
  }
  const element = ELEMENTS[intent.element];
  return `<section id="intent">
    <div class="intent-ghost">${elementGlyph(intent.element)}<div class="intent-cost">${intent.cost}</div><div class="intent-next">NEXT</div></div>
    <div>
      <h3>FORESEEN — HER NEXT PLAY</h3>
      <p><b>${element.name.toUpperCase()} ${intent.kind.toUpperCase()}</b> · cost <b>${intent.cost}</b>.<br>She keeps her prophecy. Plan against it.</p>
    </div>
  </section>`;
}

export function logPanel(state) {
  const lines = state.log.slice(-8).map((line) => `<div>${line}</div>`).join('');
  return `<section id="log">${lines}</section>`;
}

export function foeHand(state) {
  const count = state.heroes.oracle.hand.length;
  const backs = Array.from({ length: count }, (_, i) => {
    const offset = i - (count - 1) / 2;
    return `<div class="card-back" style="--rot:${offset * 5}deg;--lift:${Math.abs(offset) * 4}px;z-index:${i}">${cardBack()}</div>`;
  }).join('');
  return `<div class="foe-hand" title="Madame Probate holds ${count} cards">${backs}</div>`;
}

export function lanesRow(state, side, ui) {
  const slots = state.lanes[side].map((creature, lane) => {
    if (!creature) {
      const targetable = ui.laneTargets?.includes(lane) && side === 'player';
      return `<div class="lane-slot ${targetable ? 'targetable' : ''}" data-lane-side="${side}" data-lane="${lane}">
        <div class="lane-rune">${LANE_RUNES[lane]}</div>${targetable ? '<div class="play-here">PLAY HERE</div>' : ''}</div>`;
    }
    const card = cardOf(creature);
    const targetable = ui.targets?.some((t) => t.side === side && t.lane === lane);
    return `<div class="lane-slot" data-lane-side="${side}" data-lane="${lane}">
      ${cardFace(card, {
        atk: creature.atk, hp: creature.hp, maxHp: creature.maxHp,
        sick: creature.sick, uid: creature.uid, laneSide: side, lane,
        targetable, justPlayed: ui.justPlayedUid === creature.uid,
      })}
    </div>`;
  }).join('');
  return `<div class="lanes" id="lanes-${side}">${slots}</div>`;
}

export function midline(state) {
  const ring = ELEMENT_KEYS.map((key) =>
    `${elementGlyph(key)}<span class="feeds-arrow">▸</span>`).join('').replace(/<span class="feeds-arrow">▸<\/span>$/, '');
  return `<div id="midline">
    <div class="rule"></div>
    <div id="element-ring" title="Each element deals +1 damage to the next: flame burns leaf, leaf drinks wave, wave wears stone, stone smothers flame">${ring}<span>&nbsp;+1 vs next</span></div>
    <div id="round-banner">— ROUND ${state.round} —</div>
    <div class="rule"></div>
  </div>`;
}

export function handFan(state, ui) {
  const hero = state.heroes.player;
  const cards = hero.hand.map((id, i) => {
    const card = CARD_BY_ID[id];
    const offset = i - (hero.hand.length - 1) / 2;
    const playable = !ui.busy && state.turn === 'player' && canPlayCard(state, 'player', i);
    return cardFace(card, {
      handIndex: i,
      cost: effectiveCost(state, 'player', card),
      rot: offset * 3.6,
      lift: Math.abs(offset) * 6 - (ui.selected === i ? 32 : 0),
      z: i + 1,
      selected: ui.selected === i,
      playable,
      unplayable: !playable && state.turn === 'player' && !ui.busy,
      keyHint: i + 1,
    });
  }).join('');
  return `<div id="hand">${cards}</div>`;
}

// The whole table. ui: {selected, targets, laneTargets, busy, justPlayedUid, hint}
// The one-line payoff readout shown while a card is selected: exactly what
// the echoes buy, in numbers big enough to read at thumbnail size.
export function echoPayoff(state, ui) {
  if (ui.selected === undefined || ui.selected === null) return '';
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  if (!card) return '';
  const spent = echoesSpentOn(state, 'player', card);
  if (spent === 0) return '';
  const element = ELEMENTS[card.element];
  const glyphs = elementGlyph(card.element).repeat(spent);
  const gain = card.kind === 'creature'
    ? `ENTERS AT ${card.atk + spent} ATK`
    : `SPELL +${spent} STRONGER`;
  return `<div id="echo-payoff"><span class="payoff-glyphs">${glyphs}</span>
    <span><b>${spent} ${element.name.toUpperCase()} ECHO${spent > 1 ? 'ES' : ''}</b> PAY FORWARD → ${card.name.toUpperCase()}:
    COST <s>${card.cost}</s> <b>${card.cost - spent}</b> · <b>${gain}</b></span></div>`;
}

export function tableHtml(state, ui) {
  return `
  <div id="rail">
    ${heroPanel(state, 'oracle', ui)}
    ${intentPanel(state)}
    ${logPanel(state)}
    ${heroPanel(state, 'player', ui)}
  </div>
  <div id="field">
    ${foeHand(state)}
    ${lanesRow(state, 'oracle', ui)}
    ${midline(state)}
    ${lanesRow(state, 'player', ui)}
    <div id="hand-zone">
      ${echoPayoff(state, ui)}<div id="hint">${ui.hint ?? ''}</div>
      ${handFan(state, ui)}
      <button id="end-turn" ${ui.busy || state.turn !== 'player' || state.winner ? 'disabled' : ''}>
        END TURN<small>creatures strike · [E]</small>
      </button>
    </div>
  </div>`;
}

export function titleHtml(difficulty = 'standard') {
  const fanIds = ['elder-treant', 'pyre-phoenix', 'obsidian-colossus', 'tide-serpent', 'cinder-titan'];
  const fan = fanIds.map((id, i) => {
    const offset = i - 2;
    return cardFace(CARD_BY_ID[id], { rot: offset * 7, lift: Math.abs(offset) * 13, z: 5 - Math.abs(offset) });
  }).join('');
  const ring = ELEMENT_KEYS.map((key) => `${elementGlyph(key)}<span class="feeds-arrow">▸</span>`).join('')
    .replace(/<span class="feeds-arrow">▸<\/span>$/, '');
  return `<div class="screen" id="title-screen">
    <h1 class="game-logo">THE DEAD<br>PAY FORWARD</h1>
    <div class="game-subtitle">ECHOES · FORESIGHT · THREE LANES</div>
    <div class="title-ring">${ring}</div>
    <p class="title-tagline">When your creature dies it leaves an <b>echo</b>: your next card of that element costs <b>1 less</b> and hits <b>+1 harder</b> per echo.<br>
    Madame Probate's next play is <b>foreseen</b> — she has read your will. Out-plan her.</p>
    <div class="title-fan">${fan}</div>
    <div class="difficulty-row" role="group" aria-label="difficulty">
      <span class="difficulty-label">MADAME PROBATE</span>
      ${[['gentle', 'GENTLE · 20 life'], ['standard', 'STANDARD · 24 life'], ['ruthless', 'RUTHLESS · 27 life']]
        .map(([key, label]) => `<button class="difficulty-button ${difficulty === key ? 'chosen' : ''}" data-difficulty="${key}">${label}</button>`).join('')}
    </div>
    <div class="menu-buttons">
      <button class="big-button" id="play-button">⚔ &nbsp;OPEN THE LEDGER</button>
      <button class="big-button secondary" id="howto-button">HOW TO PLAY</button>
    </div>
    <div class="feature-chips"><span>23-card pool</span><span>echo inheritance</span><span>foreseen AI</span><span>3 difficulties</span><span>keyboard + mouse</span></div>
    <div class="title-controls"><b>Mouse</b> click a card, then a lane or target &nbsp;·&nbsp; <b>1–8</b> select &nbsp;·&nbsp; <b>← →</b> aim &nbsp;·&nbsp; <b>Enter</b> play &nbsp;·&nbsp; <b>E</b> end turn &nbsp;·&nbsp; <b>M</b> mute</div>
  </div>`;
}

export function howtoHtml() {
  const glyph = (key) => elementGlyph(key);
  return `<div class="screen dimmed" id="howto-screen">
    <div class="howto-panel">
      <h2>HOW TO PLAY</h2>
      <div class="howto-grid">
        <div><h3>THE DUEL</h3><p>You and the Madame Probate each guard <b>${HERO_LIFE} life</b> across <b>three lanes</b>. Reduce Madame Probate to 0 before it does the same to you.</p></div>
        <div><h3>YOUR TURN</h3><p>Draw a card, gain toll (grows by 1 each turn, to 9), and play creatures into empty lanes and spells from your hand. Press <b>END TURN</b> and your ready creatures strike.</p></div>
        <div><h3>STRIKES</h3><p>A creature hits the foe across its lane, or the enemy hero if the lane is open — unless a <b>GUARD</b> creature stands, which takes the blow. Struck creatures strike back. New creatures rest a turn unless <b>SWIFT</b>.</p></div>
        <div><h3>ECHOES — THE HEART</h3><p>When your creature falls it pays forward an <b>echo</b> of its element ${glyph('flame')}${glyph('wave')}${glyph('leaf')}${glyph('stone')}. Echoes discount your next card of that element by 1 each, and feed it: creatures enter with <b>+1 attack per echo</b>, spells grow stronger. Losing a creature is never only a loss.</p></div>
        <div><h3>ELEMENTS FEED</h3><p>${glyph('flame')} Flame burns ${glyph('leaf')} Leaf, Leaf drinks ${glyph('wave')} Wave, Wave wears ${glyph('stone')} Stone, Stone smothers Flame. Feeding on a foe deals <b>+1 damage</b>.</p></div>
        <div><h3>HAUNTS &amp; AUCTIONS</h3><p>A <b>HAUNT</b> creature leaves <b>two</b> echoes when it falls. <b>Estate Auction</b> hammers every enemy creature at once. Legends (★, cost 6+) wear gold foil.</p></div>
        <div><h3>THE FORESEEN PLAY</h3><p>Madame Probate's next card is shown as a <b>ghost</b> — its element, cost and kind. She keeps her prophecy. Hold a removal spell, raise a Guard, or race it: you always know what is coming.</p></div>
      </div>
      <div class="menu-buttons"><button class="big-button" id="howto-close">TO THE DUEL</button></div>
    </div>
  </div>`;
}

export function endHtml(state) {
  const won = state.winner === 'player';
  const stats = state.stats.player;
  const life = Math.max(0, state.heroes.player.life);
  const grade = !won ? '—'
    : life >= 16 && state.round <= 9 ? 'S'
    : life >= 10 ? 'A' : life >= 5 ? 'B' : 'C';
  const seals = [
    ['FIRST INHERITANCE', stats.echoesKindled >= 1],
    [`CHAIN ×${Math.max(2, stats.biggestChain)}`, stats.biggestChain >= 2],
    ['GIANT ACCOUNT', stats.dealt >= 25],
    ['UNTOUCHED ESTATE', won && life >= 16],
    ['SWIFT SETTLEMENT', won && state.round <= 8],
  ].filter(([, earned]) => earned).map(([label]) => `<span class="seal">✦ ${label}</span>`).join('');
  const stat = (value, label) => `<div class="end-stat"><div class="value">${value}</div><div class="label">${label}</div></div>`;
  return `<div class="screen dimmed" id="end-screen">
    <h1 class="end-title ${won ? 'victory' : 'defeat'}">${won ? 'VICTORY' : 'DEFEAT'}</h1>
    <p class="end-line">${won
      ? 'Madame Probate closes her ledger and signs it over. The estate is yours.'
      : 'Your account is settled in full — but the dead still owe you echoes. Duel again.'}</p>
    ${won ? `<div class="grade-seal" title="settlement grade">${grade}</div>` : ''}
    <div class="end-stats">
      ${stat(state.round, 'ROUNDS')}
      ${stat(stats.dealt, 'DAMAGE DEALT')}
      ${stat(stats.echoesKindled, 'ECHOES PAID FORWARD')}
      ${stat(Math.max(0, state.heroes.player.life), 'LIFE LEFT')}
    </div>
    ${seals ? `<div class="seal-row">${seals}</div>` : ''}
    <div class="menu-buttons end-buttons">
      <button class="big-button" id="rematch-button">↻ &nbsp;DUEL AGAIN</button>
      <button class="big-button secondary" id="title-button">TITLE</button>
    </div>
    <div class="title-controls">press <b>R</b> for a rematch</div>
  </div>`;
}

export { legalTargets, echoesSpentOn };
