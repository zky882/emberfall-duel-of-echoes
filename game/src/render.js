// render.js — pure HTML rendering for table, board-level foreseen ghost cards,
// title screen, how-to dialog, and probate settlement deed.

import { CARD_BY_ID, ELEMENTS, ELEMENT_KEYS, FEEDS_ON, rarityOf, spellPayoffText, spellValue } from './cards.js';
import {
  DIFFICULTIES, ECHO_ATK_CAP, EXECUTE_COST, HERO_LIFE, canExecute, canPlayCard, cardOf,
  echoesSpentOn, effectiveCost, legalTargets, optimalEchoSpend,
} from './rules.js';
import { cardArt, cardBack, elementGlyph, heroPortrait, waxSealSvg } from './art.js';
import { isMuted } from './audio.js';

const HERO_INFO = {
  player:  { name: 'The Executor',   title: 'collects the fallen' },
  probate: { name: 'Madame Probate', title: 'has read your will' },
};

const LOT_LABELS = ['LOT I', 'LOT II', 'LOT III'];

export function cardFace(card, opts = {}) {
  const element = ELEMENTS[card.element];
  const cost = opts.cost ?? card.cost;
  const discounted = cost < card.cost;
  const rarity = rarityOf(card);
  const longName = card.name.length >= 14 ? 'long-name' : '';

  const keyword = card.guard
    ? '<span class="keyword-chip guard">GUARD</span>'
    : card.swift
      ? '<span class="keyword-chip swift">SWIFT</span>'
      : card.haunt
        ? '<span class="keyword-chip haunt">HAUNT ×2</span>'
        : card.feeAura
          ? '<span class="keyword-chip fee">FEE</span>'
          : '';
  const legendMark = rarity === 'legend' ? '<span class="legend-star" title="Legend (cost 6+)">★</span>' : '';

  // Rules read upright with bold keywords; flavor is lighter italic.
  // Keyword-chip cards describe the effect instead of repeating the chip word.
  const boldRules = (card.rules ?? '').replace(/\b(Arrives|Death|Execute|Guard|Swift|Haunt|echo|echoes)\b/g, '<b>$1</b>');
  const body = [
    card.rules ? `<div class="card-rules">${boldRules}</div>` : '',
    card.flavor ? `<div class="card-flavor">${card.flavor}</div>` : '',
  ].join('') || `<div class="card-rules">${card.text}</div>`;

  const stats = card.kind === 'creature'
    ? `<div class="card-stats">
         <div class="stat-badge atk ${opts.atk > card.atk ? 'boosted' : ''}"><span class="stat-icon">⚔</span>${opts.atk ?? card.atk}</div>
         <div class="stat-badge hp ${opts.hp < (opts.maxHp ?? card.hp) ? 'wounded' : ''}"><span class="stat-icon">♥</span>${opts.hp ?? card.hp}</div>
       </div>`
    : `<div class="card-stats spell-foot" aria-hidden="true"><span class="spell-foot-rule"></span>${elementGlyph(card.element)}<span class="spell-foot-rule"></span></div>`;

  const classes = [
    'card', `el-${card.element}`, `rarity-${rarity}`,
    opts.sick ? 'sick' : '',
    opts.selected ? 'selected' : '',
    opts.playable ? 'playable' : '',
    opts.unplayable ? 'unplayable' : '',
    opts.targetable ? 'targetable' : '',
    opts.executable ? 'executable' : '',
    opts.justPlayed ? 'just-played' : '',
    opts.echoFed ? 'echo-fed' : '',
  ].filter(Boolean).join(' ');

  const styleParts = [];
  if (opts.rot !== undefined) styleParts.push(`--rot:${opts.rot}deg`, `--lift:${opts.lift ?? 0}px`, `z-index:${opts.z ?? 1}`);
  if (opts.echoFed) styleParts.push(`--echo-glow:${element.bright}`);
  const style = styleParts.length ? ` style="${styleParts.join(';')}"` : '';
  const data = [
    opts.handIndex !== undefined ? `data-hand-index="${opts.handIndex}"` : '',
    opts.laneSide ? `data-lane-side="${opts.laneSide}" data-lane="${opts.lane}"` : '',
    opts.uid ? `data-uid="${opts.uid}"` : '',
  ].filter(Boolean).join(' ');

  return `<div class="${classes}"${style} ${data} role="button" tabindex="-1" aria-label="${card.name}, ${element.name} ${card.kind}, cost ${cost}${card.kind === 'creature' ? `, attack ${opts.atk ?? card.atk}, health ${opts.hp ?? card.hp}` : ''}. ${card.text}" title="${card.name} — ${card.text}">
    <div class="card-inner">
      <div class="card-head">
        <div class="cost-gem ${discounted ? 'discounted' : ''}">${cost}${discounted ? `<s>${card.cost}</s>` : ''}</div>
        <div class="card-name ${longName}">${card.name}${legendMark}</div>
        ${elementGlyph(card.element)}
      </div>
      <div class="card-art">${cardArt(card)}</div>
      <div class="card-type">${elementGlyph(card.element)}<span>${element.name}${card.kind === 'spell' ? ' spell' : ''}</span>${keyword}</div>
      <div class="card-text${card.rules ? '' : ' flavor-only'}">${body}</div>
      ${stats}
    </div>
    ${opts.sick ? '<div class="resting-tag">RESTING</div>' : ''}
    ${opts.foreseenTarget ? '<div class="foreseen-target-tag">FORESEEN TARGET</div>' : ''}
    ${opts.executable ? '<div class="execute-tag">EXECUTE · +ECHO</div>' : ''}
    ${opts.keyHint ? `<div class="hand-key">${opts.keyHint}</div>` : ''}
  </div>`;
}

function echoTokens(state, side) {
  const echoes = state.heroes[side].echoes;
  const tokens = ELEMENT_KEYS
    .filter((key) => echoes[key] > 0)
    .map((key) => `<span class="echo-token el-${key}" data-echo-element="${key}" title="${echoes[key]} ${key} echo${echoes[key] > 1 ? 'es' : ''}">${elementGlyph(key)}${echoes[key] > 1 ? `<b>×${echoes[key]}</b>` : ''}</span>`)
    .join('');
  return tokens || '<span class="echo-none">none owed yet</span>';
}

export function heroPanel(state, side, ui) {
  const hero = state.heroes[side];
  const info = HERO_INFO[side];
  const pips = Array.from({ length: 9 }, (_, i) =>
    `<span class="toll-pip ${i < hero.toll ? 'lit' : ''}" style="opacity:${i < hero.maxToll ? 1 : 0.28}"></span>`).join('');
  const targetable = ui.targets?.some((t) => t.side === side && t.lane === 'hero');
  const penaltyTag = hero.tollPenalty > 0 ? `<span class="penalty-pill">−${hero.tollPenalty} NEXT</span>` : '';
  const preview = ui.preview?.find((p) => p.side === side && p.lane === 'hero');
  const previewTag = preview ? `<span class="damage-preview ${preview.kill ? 'lethal' : ''}">${preview.next ? 'NEXT ' : ''}−${preview.amount}${preview.kill ? ' LETHAL' : ''}</span>` : '';
  return `<section class="hero-panel side-${side} ${state.turn === side && !state.winner ? 'active-turn' : ''}"
      id="hero-${side}" data-hero-side="${side}" ${targetable ? 'style="cursor:pointer;outline:2px solid #d94326"' : ''}>
    <div class="hero-top">
      <div class="portrait">${heroPortrait(side)}<div class="life-seal" title="life ${Math.max(0, hero.life)} / ${hero.maxLife}"><span class="life-heart">♥</span>${Math.max(0, hero.life)}</div></div>
      <div class="hero-meta">
        <div class="hero-name">${info.name}</div>
        <div class="hero-title">${info.title}</div>
      </div>
    </div>
    <div class="hero-stats">
      <span class="toll-pool" title="toll: spend to play cards or Execute">TOLL ${hero.toll}/${hero.maxToll}</span>
      <span class="toll-pips">${pips}</span>
      ${penaltyTag}
      <span class="deck-count" title="cards left in deck">DECK ${hero.deck.length}</span>${previewTag}
    </div>
    <div class="echo-row"><span class="echo-label">ECHOES<br><small>−1 toll · +1 atk/dmg</small></span><span class="echo-orbs" id="echoes-${side}">${echoTokens(state, side)}</span></div>
  </section>`;
}

// One shared reading of a foreseen play, used by both the notary slip below
// and main.js's hint line so the two can never disagree about what is pinned.
export function prophecyNote(intent) {
  if (!intent) return '';
  if (intent.kind === 'creature') {
    return intent.lane != null
      ? `Pinned to ${LOT_LABELS[intent.lane]} — counter it there.`
      : 'She must play it — counter where it lands.';
  }
  const card = CARD_BY_ID[intent.cardId];
  if (intent.target && intent.target.lane !== 'hero') {
    const lot = LOT_LABELS[intent.target.lane];
    return intent.target.side === 'player'
      ? `Pinned to your ${lot} — remove it to break (−1 toll).`
      : `Pinned to her ${lot} — remove it to break (−1 toll).`;
  }
  if (intent.target?.lane === 'hero') {
    return intent.target.side === 'player'
      ? 'Aimed at your balance — brace.'
      : 'Aimed at her own balance — let her pay.';
  }
  if (card?.target === 'allEnemies') {
    return 'Hits every ally — clear board to break (−1 toll).';
  }
  return 'Unconditional — plan around her turn.';
}

// Left-rail notary slip summarizing Madame Probate's hard prophecy.
export function intentPanel(state) {
  const intent = state.intent;
  if (!intent || state.winner) {
    return `<section id="intent" class="notary-slip">
      <div><h3>FORESEEN — HER NEXT PLAY</h3>
      <p>${state.winner ? 'The estate ledger is closed.' : 'No opening play is foreseen — she may still improvise.'}</p></div>
    </section>`;
  }
  const element = ELEMENTS[intent.element];
  const where = intent.lane != null
    ? ` · <b>${LOT_LABELS[intent.lane]}</b>`
    : intent.target
      ? intent.target.lane === 'hero'
        ? ` · targets <b>${intent.target.side === 'player' ? 'YOU' : 'HERSELF'}</b>`
        : ` · targets <b>${intent.target.side === 'player' ? 'your' : 'her'} ${LOT_LABELS[intent.target.lane]}</b>`
      : '';
  const shownCost = intent.effectiveCost ?? intent.cost;
  const costText = shownCost < intent.cost ? `<s>${intent.cost}</s> <b>${shownCost}</b>` : `<b>${shownCost}</b>`;
  const note = prophecyNote(intent);
  return `<section id="intent" class="notary-slip active-prophecy">
    <div class="intent-ghost el-${intent.element}">${elementGlyph(intent.element)}<div class="intent-cost">${shownCost}</div><div class="intent-next">NEXT</div></div>
    <div>
      <h3>FORESEEN — HER NEXT PLAY</h3>
      <p><b>${element.name.toUpperCase()} ${intent.kind.toUpperCase()}</b><br>cost ${costText}${where}.<br>
      <span class="prophecy-note">${note}</span></p>
    </div>
  </section>`;
}

export function logPanel(state, ui = {}) {
  const allLines = state.log.slice(-4).reverse();
  // Collapsed rail still shows the newest entry, so the ledger bar earns its space.
  const lines = (ui.logCollapsed ? allLines.slice(0, 1) : allLines).map((line) => `<div>${line}</div>`).join('');
  const collapsed = Boolean(ui.logCollapsed);
  return `<section id="log" class="${collapsed ? 'log-collapsed' : ''}"><button type="button" class="log-head" id="log-toggle" title="Toggle ledger entries" aria-label="Toggle ledger entries" aria-expanded="${collapsed ? 'false' : 'true'}" aria-controls="log-lines"><span>LEDGER ENTRIES</span><span class="log-chevron" aria-hidden="true">${collapsed ? '▸' : '▾'}</span></button><div class="log-lines" id="log-lines">${lines}</div></section>`;
}

export function foeHand(state) {
  const count = state.heroes.probate.hand.length;
  const backs = Array.from({ length: count }, (_, i) => {
    const offset = i - (count - 1) / 2;
    return `<div class="card-back" style="--rot:${offset * 3.5}deg;--lift:${Math.abs(offset) * 2.5}px;z-index:${i}">${cardBack()}</div>`;
  }).join('');
  return `<div class="foe-hand" title="Madame Probate holds ${count} cards">${backs}</div>`;
}

// On-board ghost card rendered directly inside Madame Probate's foreseen lane slot.
function foreseenGhostCard(intent) {
  const el = ELEMENTS[intent.element];
  const shownCost = intent.effectiveCost ?? intent.cost;
  const discounted = shownCost < intent.cost;
  return `<div class="foreseen-ghost-card el-${intent.element}" title="Foreseen: ${el.name} ${intent.kind}, cost ${shownCost}. She will play this here unless broken.">
    <div class="ghost-head">
      <span class="ghost-cost">${shownCost}${discounted ? `<s>${intent.cost}</s>` : ''}</span>
      <span class="ghost-label">${el.name.toUpperCase()}</span>
    </div>
    <div class="ghost-glyph">${elementGlyph(intent.element)}</div>
    <div class="ghost-stamp">FORESEEN</div>
    <div class="ghost-foot">${intent.kind.toUpperCase()} · NEXT</div>
  </div>`;
}

export function lanesRow(state, side, ui) {
  const intent = state.intent;
  const slots = state.lanes[side].map((creature, lane) => {
    if (!creature) {
      const targetable = ui.laneTargets?.includes(lane) && side === 'player';
      const showGhost = side === 'probate' && !state.winner && intent?.kind === 'creature' && intent.lane === lane;
      const snapBurst = ui.echoSnapshot?.side === side && ui.echoSnapshot?.lane === lane;
      const emptyPreview = ui.preview?.find((p) => p.side === side && p.lane === lane);
      return `<div class="lane-slot ${targetable ? 'targetable' : ''} ${showGhost ? 'has-foreseen' : ''} ${snapBurst ? 'snap-origin' : ''}" data-lane-side="${side}" data-lane="${lane}">
        <div class="lot-stamp">${LOT_LABELS[lane]}</div>
        ${emptyPreview ? `<div class="damage-preview lane-preview ${emptyPreview.kill ? 'lethal' : ''}">${emptyPreview.next ? 'NEXT ' : ''}−${emptyPreview.amount}${emptyPreview.kill ? ' LETHAL' : ''}</div>` : ''}
        ${showGhost ? foreseenGhostCard(intent) : ''}
        ${targetable ? '<div class="play-here">PLAY HERE</div>' : ''}
        ${snapBurst ? `<div class="snap-burst el-${ui.echoSnapshot.element}"><span>${ui.echoSnapshot.badge}</span></div>` : ''}
      </div>`;
    }
    const card = cardOf(creature);
    const targetable = ui.targets?.some((t) => t.side === side && t.lane === lane);
    const executable = Boolean(ui.executeMode && side === 'player' && creature.bornRound !== state.round);
    const foreseenTarget = !state.winner && intent?.kind === 'spell' && intent.target?.side === side
      && intent.target?.lane === lane && (intent.target.uid == null || intent.target.uid === creature.uid);
    const preview = ui.preview?.find((p) => p.side === side && p.lane === lane);
    return `<div class="lane-slot occupied" data-lane-side="${side}" data-lane="${lane}">
      <div class="lot-stamp corner">${LOT_LABELS[lane]}</div>
      ${preview ? `<div class="damage-preview lane-preview ${preview.kill ? 'lethal' : ''}">${preview.next ? 'NEXT ' : ''}−${preview.amount}${preview.kill ? ' LETHAL' : ''}</div>` : ''}
      ${cardFace(card, {
        atk: creature.atk, hp: creature.hp, maxHp: creature.maxHp,
        sick: creature.sick, uid: creature.uid, laneSide: side, lane,
        targetable, executable, foreseenTarget,
        justPlayed: ui.justPlayedUid === creature.uid,
      })}
    </div>`;
  }).join('');
  return `<div class="lanes" id="lanes-${side}">${slots}</div>`;
}

export function midline(state, ui = {}) {
  // Ring order follows FEEDS_ON (flame -> leaf -> wave -> stone -> flame),
  // not ELEMENT_KEYS declaration order, so "+1 vs next" reads true.
  const ringOrder = [];
  for (let key = 'flame'; !ringOrder.includes(key); key = FEEDS_ON[key]) ringOrder.push(key);
  const ring = ringOrder.map((key) =>
    `${elementGlyph(key)}<span class="feeds-arrow">▸</span>`).join('').replace(/<span class="feeds-arrow">▸<\/span>$/, '');
  const muted = isMuted();
  return `<div id="midline">
    <div class="rule"></div>
    <div id="element-ring" title="Flame burns Leaf, Leaf drinks Wave, Wave wears Stone, Stone smothers Flame (+1 damage)">${ring}<span>&nbsp;+1 beats next</span></div>
    <div id="round-banner">— ROUND ${state.round} —</div>
    <div class="mid-tools">
      <button class="tool-btn" id="ingame-howto" ${ui.busy ? 'disabled' : ''} title="Rules (?)" aria-label="How to play">? RULES</button>
      <button class="tool-btn" id="mute-toggle" title="Toggle sound (M)" aria-label="Toggle sound">${muted ? '✕ MUTED' : '♪ SOUND'}</button>
      <button class="tool-btn" id="rail-toggle" title="Toggle ledger rail (L)" aria-label="Toggle ledger rail" aria-expanded="${ui.railCollapsed ? 'false' : 'true'}">${ui.railCollapsed ? '▸ LEDGER' : '◂ LEDGER'}</button>
    </div>
    <div class="rule"></div>
  </div>`;
}

export function handFan(state, ui) {
  const hero = state.heroes.player;
  const count = hero.hand.length;
  const rotStep = count >= 7 ? 1.5 : 2.0;
  const cards = hero.hand.map((id, i) => {
    const card = CARD_BY_ID[id];
    const offset = i - (count - 1) / 2;
    const isSel = ui.selected === i;
    const spend = isSel ? (ui.spendEchoes ?? true) : optimalEchoSpend(state, 'player', card);
    const playable = !ui.busy && state.turn === 'player' && canPlayCard(state, 'player', i, spend);
    const spent = echoesSpentOn(state, 'player', card, spend);
    return cardFace(card, {
      handIndex: i,
      // Live attack incl. echo bonus, so the card face always matches the
      // payoff banner (e.g. 3 Stone echoes: cost 5 AND 12 ATK, not 9).
      atk: card.kind === 'creature' ? card.atk + Math.min(spent, ECHO_ATK_CAP) : undefined,
      cost: effectiveCost(state, 'player', card, spend),
      rot: isSel ? 0 : offset * rotStep,
      lift: isSel ? -14 : Math.abs(offset) * 3,
      z: isSel ? 24 : i + 1,
      selected: isSel,
      echoFed: echoesSpentOn(state, 'player', card, true) > 0,
      playable,
      unplayable: !playable && state.turn === 'player' && !ui.busy,
      keyHint: i + 1,
    });
  }).join('');
  return `<div id="hand" class="hand-count-${count}">${cards}</div>`;
}

export function echoPayoff(state, ui) {
  if (ui.selected === undefined || ui.selected === null) return '';
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  if (!card) return '';
  const avail = echoesSpentOn(state, 'player', card, true);
  if (avail === 0) return '';
  const spending = echoesSpentOn(state, 'player', card, ui.spendEchoes ?? true);
  const element = ELEMENTS[card.element];
  const glyphs = elementGlyph(card.element).repeat(avail);
  const stepBtn = (id, label, disabled) =>
    `<button class="bank-toggle echo-step" id="${id}" ${disabled ? 'disabled' : ''} title="Adjust echoes spent (− / + keys or mouse wheel)">${label}</button>`;
  const controls = `${stepBtn('echo-minus', '−', spending <= 0)}${stepBtn('echo-plus', '+', spending >= avail)}`
    + `<button class="bank-toggle ${spending > 0 ? '' : 'banking'}" id="toggle-bank" title="Bank all or spend all echoes (B)">${spending > 0 ? 'BANK [B]' : 'SPEND [B]'}</button>`;

  if (spending === 0) {
    return `<div id="echo-payoff" class="banking-mode"><span class="payoff-glyphs">${glyphs}</span>
      <span>BANKING <b>${avail} ${element.name.toUpperCase()} ECHO${avail > 1 ? 'ES' : ''}</b> · ${card.name.toUpperCase()} AT FULL COST <b>${card.cost}</b> · −/+ TO SPEND SOME</span>
      ${controls}</div>`;
  }
  const gain = card.kind === 'creature'
    ? `ENTERS AT ${card.atk + Math.min(spending, ECHO_ATK_CAP)} ATK${spending > ECHO_ATK_CAP ? ` (ATK CAP +${ECHO_ATK_CAP})` : ''}`
    : spellPayoffText(card, spending);
  const kept = avail - spending;
  return `<div id="echo-payoff"><span class="payoff-glyphs">${glyphs}</span>
    <span>SPENDING <b>${spending}/${avail} ${element.name.toUpperCase()} ECHO${avail > 1 ? 'ES' : ''}</b> → ${card.name.toUpperCase()}:
    COST <s>${card.cost}</s> <b>${card.cost - spending}</b> · <b>${gain}</b>${kept > 0 ? ` · KEEPS ${kept}` : ''}</span>
    ${controls}</div>`;
}

// Optional frozen mid-animation overlay for screenshot poses: soul-fire wisps
// mid-flight (no static arc line) plus the payoff banner.
function echoSnapshotOverlay(snap) {
  if (!snap) return '';
  const el = ELEMENTS[snap.element];
  const wisps = (snap.wisps ?? []).map((w) =>
    `<div class="snap-wisp" style="left:${w.x}px;top:${w.y}px;--wisp:${el.bright};transform:translate(-50%,-50%) scale(${w.scale ?? 1});opacity:${w.opacity ?? 1}"></div>`,
  ).join('');
  const rings = (snap.rings ?? []).map((r) =>
    `<div class="snap-ring" style="left:${r.x}px;top:${r.y}px;--wisp:${el.bright}"></div>`,
  ).join('');
  const bannerCls = snap.bannerClass ? `snap-banner ${snap.bannerClass}` : 'snap-banner';
  const banner = snap.banner
    ? `<div class="${bannerCls}">
        <div class="snap-banner-main">${snap.banner}</div>
        ${snap.sub ? `<div class="snap-banner-sub">${snap.sub}</div>` : ''}
      </div>`
    : '';
  return `<div class="snap-overlay" aria-hidden="true">${wisps}${rings}${banner}</div>`;
}

export function tableHtml(state, ui) {
  const execReady = !ui.busy && canExecute(state, 'player');
  const execLabel = state.heroes.player.executedThisTurn ? 'USED THIS TURN' : `${EXECUTE_COST} TOLL · +1 ECHO`;
  return `
  <div id="rail">
    <div id="title-plate"><b>THE DEAD PAY FORWARD</b><span>fall → echo → −1 toll · +1 atk/dmg</span></div>
    ${heroPanel(state, 'probate', ui)}
    ${intentPanel(state)}
    ${logPanel(state, ui)}
    ${heroPanel(state, 'player', ui)}
  </div>
  <div id="field">
    ${foeHand(state)}
    ${lanesRow(state, 'probate', ui)}
    ${midline(state, ui)}
    ${lanesRow(state, 'player', ui)}
    <div id="hand-zone" class="${[ui.echoSnapshot?.bannerClass === 'cover-callout' ? 'has-cover-callout' : '', state.winner ? 'settled' : ''].filter(Boolean).join(' ')}">
      ${echoPayoff(state, ui)}<div id="hint">${ui.hint ?? ''}</div>
      ${handFan(state, ui)}
      <div id="action-stack"${state.winner ? ' class="settled-hidden"' : ''}>
        <button id="execute-btn" class="${ui.executeMode ? 'active' : ''}" ${execReady ? '' : 'disabled'} title="Sacrifice an ally for 1 toll: leaves +1 bonus echo (X)">
          ${ui.executeMode ? 'CANCEL' : 'EXECUTE'}<small>${ui.executeMode ? 'pick an ally · [Esc]' : `${execLabel} · [X]`}</small>
        </button>
        <button id="end-turn" ${ui.busy || state.turn !== 'player' || state.winner ? 'disabled' : ''}>
          END TURN<small>creatures strike · [E]</small>
        </button>
      </div>
    </div>
  </div>
  ${echoSnapshotOverlay(ui.echoSnapshot)}`;
}

function muteCorner(top = false) {
  return `<button class="mute-corner${top ? ' mute-corner-top' : ''}" id="mute-toggle-corner" title="Toggle sound (M)" aria-label="Toggle sound" aria-pressed="${isMuted()}">${isMuted() ? '✕' : '♪'}</button>`;
}

export function titleHtml(difficulty = 'standard') {
  const fanIds = ['elder-treant', 'haunted-ledger', 'obsidian-colossus', 'receipt-phoenix', 'estate-auction'];
  const fan = fanIds.map((id, i) => {
    const offset = i - 2;
    return cardFace(CARD_BY_ID[id], { rot: offset * 6.4, lift: Math.abs(offset) * 13, z: 5 - Math.abs(offset) });
  }).join('');
  return `<div class="screen title-screen" id="title-screen">${muteCorner(true)}
    <div class="title-ledger-frame">
      <div class="title-kicker">PROBATE COURT · THREE-LOT DUEL</div>
      <h1 class="game-logo">THE DEAD PAY FORWARD</h1>
      <div class="hook-strip" aria-label="Core rule">
        <div class="hook-step"><span class="hook-num">I</span><b>FALL OR EXECUTE</b><small>a creature dies</small></div>
        <span class="hook-arrow">➔</span>
        <div class="hook-step"><span class="hook-num">II</span><b>ECHO OWED</b><small class="hook-glyphs">${elementGlyph('flame')}${elementGlyph('wave')}${elementGlyph('leaf')}${elementGlyph('stone')}</small></div>
        <span class="hook-arrow">➔</span>
        <div class="hook-step"><span class="hook-num">III</span><b>−1 TOLL · +1 ATK/DMG</b><small>next same-element card</small></div>
      </div>
      <div class="title-fan">${fan}</div>
      <div class="difficulty-row" role="group" aria-label="difficulty">
        <span class="difficulty-label">MADAME PROBATE</span>
        ${Object.entries(DIFFICULTIES)
          .map(([key, d]) => `<button class="difficulty-button ${difficulty === key ? 'chosen' : ''}" data-difficulty="${key}" title="Madame Probate starts at ${d.probateLife} life" aria-pressed="${difficulty === key}">${key.toUpperCase()} · <span class="diff-hp">♥ ${d.probateLife}</span></button>`).join('')}
      </div>
      <div class="menu-buttons">
        <button class="big-button primary" id="play-button">START DUEL<small>open the ledger</small></button>
        <button class="big-button secondary" id="howto-button">HOW TO PLAY</button>
        <button class="big-button secondary" id="codex-button">ESTATE CODEX</button>
      </div>
      <div class="title-legend"><span class="legend-star">★</span> Legend (toll 6+) &nbsp;·&nbsp; <b>FORESEEN:</b> her next play is pinned to its lot — counter it</div>
    </div>
  </div>`;
}

export function howtoHtml(difficulty = 'standard') {
  const g = (key) => elementGlyph(key);
  const probateLife = DIFFICULTIES[difficulty]?.probateLife ?? HERO_LIFE;
  return `<div class="screen dimmed" id="howto-screen">
    <div class="howto-panel">
      <h2>LEDGER RULES</h2>
      <div class="howto-grid">
        <div><h3>THE DUEL</h3><p>Your <b>${HERO_LIFE} life</b> against Madame Probate's <b>${probateLife} life</b> (${DIFFICULTIES[difficulty]?.label ?? 'Standard'}) across <b>three lots</b>. Settle her balance to 0 first.</p></div>
        <div><h3>ECHOES — PAID FORWARD</h3><p>When a creature dies it leaves an <b>echo</b> ${g('flame')}${g('wave')}${g('leaf')}${g('stone')}. Matching-element cards may spend echoes (up to their base toll): <b>−1 toll</b> and <b>+1 attack</b> (max +4) or spell power per echo. Choose how many to spend with <b>−/+</b> or the wheel; <b>B</b> banks them all.</p></div>
        <div><h3>EXECUTE (1 TOLL)</h3><p>Once per turn, press <b>EXECUTE [X]</b> to sacrifice one of your creatures for <b>+1 bonus echo</b> (2 total, or 3 from a <b>Haunt</b>). A creature cannot be Executed the round it arrives.</p></div>
        <div><h3>FORESEEN PROPHECY</h3><p>Madame Probate's opening move appears as a <b>ghost on the board</b>, pinned to its lot or target — she cannot dodge. <b>Station a counter</b> across from a creature ghost; <b>remove a spell's target</b> (even by Execute) to <b>break her prophecy</b>: she loses <b>1 toll</b> next turn and <b>cannot play that card at all for the rest of her turn</b>.</p></div>
        <div><h3>STRIKES &amp; KEYWORDS</h3><p>Press <b>END TURN [E]</b> to strike across each lot. Open lots hit the enemy hero unless a <b>GUARD</b> intercepts. New creatures rest unless <b>SWIFT</b>. <b>HAUNT ×2</b> leaves two echoes.</p></div>
        <div><h3>ELEMENTS FEED</h3><p>${g('flame')} Flame burns ${g('leaf')} Leaf, Leaf drinks ${g('wave')} Wave, Wave wears ${g('stone')} Stone, Stone smothers Flame — dealing <b>+1 damage</b> in combat.</p></div>
      </div>
      <div class="menu-buttons"><button class="big-button" id="howto-close">RETURN TO TABLE</button></div>
    </div>
  </div>`;
}

export function endHtml(state) {
  const won = state.winner === 'player';
  const stats = state.stats.player;
  const life = Math.max(0, state.heroes.player.life);
  const diffLabel = DIFFICULTIES[state.difficulty]?.label ?? 'Standard';
  const grade = !won ? '✕'
    : life >= 16 && state.round <= 9 ? 'S'
    : life >= 10 ? 'A' : life >= 5 ? 'B' : 'C';

  const seals = [
    ['FIRST INHERITANCE', stats.echoesKindled >= 1],
    [`ECHO CHAIN ×${Math.max(2, stats.biggestChain)}`, stats.biggestChain >= 2],
    ['EXECUTOR\'S HAND', stats.executed >= 1],
    ['PROPHECY BREAKER', stats.propheciesBroken >= 1],
    ['GIANT ACCOUNT', stats.dealt >= 25],
    ['UNTOUCHED ESTATE', won && life >= 16],
  ].filter(([, earned]) => earned).slice(0, 4).map(([label]) => `<span class="seal">✦ ${label}</span>`).join('');

  const row = (label, value) =>
    `<div class="deed-row"><span class="deed-k">${label}</span><span class="deed-dots"></span><span class="deed-v">${value}</span></div>`;

  return `<div class="screen dimmed" id="end-screen" role="dialog" aria-modal="true" aria-label="${won ? 'Victory' : 'Defeat'} settlement">${muteCorner()}
    <div class="settlement-deed ${won ? 'deed-win' : 'deed-loss'}">
      <div class="deed-seal-wrap ${won ? 'seal-stamp-in' : ''}" title="settlement grade">${waxSealSvg(grade, !won)}</div>
      <div class="deed-header">
        <div class="deed-folio">PROBATE COURT · ${diffLabel.toUpperCase()} DOCKET · ROUND ${state.round}</div>
        <h1 class="deed-title ${won ? 'victory' : 'defeat'}">${won ? 'VICTORY' : 'DEFEAT'}</h1>
        <p class="deed-sub">${won
          ? 'ESTATE SETTLED · PAID IN FULL — Madame Probate closes her ledger and signs the estate over.'
          : 'ACCOUNT CLOSED · DELINQUENT — Your account is foreclosed, yet the dead still owe you echoes.'}</p>
      </div>
      <div class="deed-ledger">
        ${row('Rounds Settled', state.round)}
        ${row('Damage Collected', stats.dealt)}
        ${row('Echoes Paid Forward', stats.echoesKindled)}
        ${row('Biggest Echo Chain', stats.biggestChain > 0 ? `×${stats.biggestChain}` : '—')}
        ${row('Allies Executed', stats.executed)}
        ${stats.propheciesBroken > 0 ? row('Prophecies Broken', stats.propheciesBroken) : ''}
        ${row('Executor Balance', `${life} / ${state.heroes.player.maxLife}`)}
      </div>
      ${seals ? `<div class="seal-row">${seals}</div>` : ''}
      <div class="menu-buttons end-buttons">
        <button class="big-button" id="rematch-button">DUEL AGAIN</button>
        <button class="big-button secondary" id="codex-button">CODEX</button>
        <button class="big-button secondary" id="title-button">TITLE</button>
      </div>
      <div class="deed-foot">press <b>R</b> for a rematch &nbsp;·&nbsp; <b>C</b> for codex</div>
    </div>
  </div>`;
}

export { legalTargets, echoesSpentOn };
