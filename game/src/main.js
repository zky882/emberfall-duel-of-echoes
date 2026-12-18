// main.js — screen conductor, mouse/keyboard input, Execute & Bank controls,
// paced Madame Probate turns with hard prophecy resolution, and replay screenshot poses.

import { CARD_BY_ID, FEEDS_ON, spellValue } from './cards.js';
import {
  advanceTurn, breakProphecy, canExecute, canPlayCard, echoesSpentOn, emptyLanes,
  executeAlly, executableLanes, legalTargets, logLine, newGame, optimalEchoSpend, playCard, strikePhase,
} from './rules.js';
import { chooseExecute, chooseNextPlay, foreseeIntent, resolveProphecyPlay } from './ai.js';
import {
  burst, clearTransientEffects, flipFromRect, floatNumber, flyEcho, flyEchoSparks, hitStopShake,
  initEffects, shakeStage, showBanner, victoryRain,
} from './effects.js';
import { endHtml, howtoHtml, prophecyNote, tableHtml, titleHtml } from './render.js';
import { artDefs } from './art.js';
import { isMuted, setMuted, sfx, unlockAudio } from './audio.js';
import {
  codexHtml, codexKeydown, freezeCodexRecords, recordDuelResult, recordSeenFromEvents,
  recordSeenFromState, setCodexPreview, unfreezeCodexRecords, wireCodex,
} from './codex.js';
import { replayShot } from './shots.js';

const stage = document.getElementById('stage');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let state = null;
let difficulty = 'standard';
let screen = 'title'; // title | howto | codex | game | end
let prevScreen = 'title';
let ui = freshUi();
let aimIndex = 0;
let duelsStarted = 0;
let railCollapsed = false; // ledger rail toggle; default expanded so cover/key numbers show
let logCollapsed = false; // ledger-entries segment toggle; default expanded

function freshUi() {
  return {
    selected: null,
    spendEchoes: null, // null = spend all usable; a number = partial spend
    executeMode: false,
    targets: null,
    laneTargets: null,
    busy: false,
    justPlayedUid: null,
    hint: '',
    echoSnapshot: null,
    preview: null,
  };
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fitStage);

function render() {
  const table = document.getElementById('table');
  ui.railCollapsed = railCollapsed;
  ui.logCollapsed = logCollapsed;
  table.classList.toggle('rail-collapsed', railCollapsed);
  table.classList.toggle('log-collapsed', logCollapsed);
  if (state) table.innerHTML = tableHtml(state, ui);
  // Modal screens (title / howto / codex / settlement) isolate the table:
  // without inert, Tab could focus END TURN or ? RULES behind the overlay
  // and Enter would fire them mid-dialog.
  table.inert = screen !== 'game';
  if (screen === 'game' || screen === 'end') recordSeenFromState(state);
  const overlay = document.getElementById('overlay');
  if (screen === 'title') overlay.innerHTML = titleHtml(difficulty);
  else if (screen === 'howto') overlay.innerHTML = howtoHtml(difficulty);
  else if (screen === 'codex') overlay.innerHTML = codexHtml();
  else if (screen === 'end') overlay.innerHTML = endHtml(state);
  else overlay.innerHTML = '';
  wireButtons();
}

function defaultHint() {
  if (!state || state.winner) return '';
  if (ui.busy) return 'Madame Probate moves…';
  if (ui.executeMode) return 'Pick one of your creatures to Execute (+1 bonus echo). Esc to cancel.';
  if (ui.selected !== null) {
    const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
    const avail = echoesSpentOn(state, 'player', card, true);
    const echoTip = avail > 0 ? ' −/+ or wheel: echoes spent, B banks all.' : '';
    if (card.kind === 'creature') return `Choose a glowing lot for ${card.name}.${echoTip} Esc cancels.`;
    if (card.target === 'none' || card.target === 'allEnemies') return `Click ${card.name} again (or Enter) to cast.${echoTip} Esc cancels.`;
    return `Choose a glowing target for ${card.name}.${echoTip} Esc cancels.`;
  }
  const stats = state.stats.player;
  if (state.openingGuide && state.round === 1 && stats.cardsPlayed === 0) {
    return 'Opening ledger: play Pebble Golem — next round Execute it for +2 Stone echoes.';
  }
  if (state.openingGuide && state.round === 2 && state.heroes.player.echoes.stone >= 2
      && state.heroes.player.hand.includes('foreclosure')) {
    return 'Echoes owed: Foreclosure now costs 1 and hits for 6 — clear a lot.';
  }
  if (state.round === 1 && stats.cardsPlayed === 0) {
    if (state.intent) {
      return `Her FORESEEN play: ${prophecyNote(state.intent)} Click a glowing card to answer.`;
    }
    return 'Click a glowing card, then choose an open lot. Creatures strike when you press END TURN [E].';
  }
  if (state.round === 1 && stats.cardsPlayed > 0) {
    return 'Press END TURN [E] — ready creatures strike across their lot. New ones rest unless SWIFT.';
  }
  const echoes = Object.values(state.heroes.player.echoes).reduce((a, b) => a + b, 0);
  if (echoes > 0 && stats.biggestChain === 0) {
    return 'Echoes are owed: play a matching-element card for −1 toll and +1 atk/dmg per echo (or B to bank).';
  }
  if (state.intent && state.round <= 3) {
    return `Her FORESEEN play: ${prophecyNote(state.intent)}`;
  }
  return 'Play a card, press [X] to Execute an ally for bonus echoes, or [E] to end turn.';
}

function refreshHint() {
  ui.hint = defaultHint();
}

// Damage preview for the selected card: spell value on its legal targets,
// or a creature's first strike (incl. echo ATK + element bonus, Guard
// intercept) from each open lot. Presentation only; rules unchanged.
function computePreview() {
  ui.preview = null;
  if (ui.selected === null || !state || state.winner) return;
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  if (!card) return;
  const spent = echoesSpentOn(state, 'player', card, ui.spendEchoes ?? true);
  const out = [];
  if (card.kind === 'spell' && (card.effect?.type === 'damage' || card.effect?.type === 'aoeDamage')) {
    const val = spellValue(card, spent);
    const targets = card.target === 'allEnemies'
      ? state.lanes.probate.map((c, lane) => (c ? { side: 'probate', lane } : null)).filter(Boolean)
      : (ui.targets ?? []);
    for (const t of targets) {
      const hp = t.lane === 'hero' ? state.heroes[t.side].life : state.lanes[t.side][t.lane]?.hp;
      if (hp != null) out.push({ side: t.side, lane: t.lane, amount: val, kill: val >= hp });
    }
  } else if (card.kind === 'creature') {
    const atk = card.atk + Math.min(spent, 4);
    for (const lane of ui.laneTargets ?? []) {
      let targetLane = state.lanes.probate[lane] ? lane : -1;
      if (targetLane === -1) targetLane = state.lanes.probate.findIndex((c) => c && CARD_BY_ID[c.id].guard);
      if (targetLane === -1) {
        out.push({ side: 'probate', lane: 'hero', amount: atk, kill: atk >= state.heroes.probate.life, next: !card.swift });
      } else {
        const defender = state.lanes.probate[targetLane];
        const dealt = atk + (FEEDS_ON[card.element] === CARD_BY_ID[defender.id].element ? 1 : 0);
        out.push({ side: 'probate', lane: targetLane, amount: dealt, kill: dealt >= defender.hp, next: !card.swift });
      }
    }
  }
  ui.preview = out.length ? out : null;
}

// Screenshot poses freeze a mid-animation echo overlay; the player's first
// real action dismisses it so it never haunts live play. That includes
// non-submitting actions — aiming with arrow keys, opening the rules,
// muting, clicking empty ground — not just playing a card or ending turn.
// Clearing also drops the cover-callout class that hides the echo payoff
// bar and hint in shot poses, so both come back for live play.
function clearEchoSnapshot() {
  const had = ui.echoSnapshot !== null;
  ui.echoSnapshot = null;
  return had;
}

function dismissEchoSnapshot() {
  if (clearEchoSnapshot()) render();
}

// ---------- element lookups & event playback ----------

function laneElement(side, lane) {
  return stage.querySelector(`#lanes-${side} .lane-slot[data-lane="${lane}"]`);
}
function creatureElement(side, lane) {
  return laneElement(side, lane)?.querySelector('.card');
}
function heroElement(side) {
  return document.getElementById(`hero-${side}`);
}
function echoTrayElement(side) {
  return document.getElementById(`echoes-${side}`) ?? heroElement(side);
}

async function animateEvents(events, pace = 1) {
  recordSeenFromEvents(events);
  for (const event of events) {
    switch (event.type) {
      case 'strikeCreature': {
        const attacker = creatureElement(event.side, event.lane);
        attacker?.classList.add(event.side === 'player' ? 'lunging-up' : 'lunging-down');
        sfx.strike();
        await sleep(230 * pace);
        const foeSide = event.side === 'player' ? 'probate' : 'player';
        const defender = creatureElement(foeSide, event.targetLane) ?? laneElement(foeSide, event.targetLane);
        defender?.classList?.add('shaking');
        floatNumber(defender, `-${event.dealt}`);
        if (event.dealt >= 8) { hitStopShake(); sfx.heavyThud(); }
        if (event.taken > 0) floatNumber(attacker ?? laneElement(event.side, event.lane), `-${event.taken}`);
        await sleep(320 * pace);
        break;
      }
      case 'strikeHero': {
        const attacker = creatureElement(event.side, event.lane);
        attacker?.classList.add(event.side === 'player' ? 'lunging-up' : 'lunging-down');
        await sleep(220 * pace);
        const foeSide = event.side === 'player' ? 'probate' : 'player';
        heroElement(foeSide)?.classList.add('hurt');
        floatNumber(heroElement(foeSide), `-${event.amount}`);
        if (event.amount >= 8) { hitStopShake(); sfx.heavyThud(); }
        else if (event.amount >= 5) shakeStage();
        sfx.heroHit();
        await sleep(340 * pace);
        break;
      }
      case 'heroDamage':
        if (event.cause === 'spell' || event.cause === 'fatigue') {
          heroElement(event.side)?.classList.add('hurt');
          floatNumber(heroElement(event.side), `-${event.amount}`);
          sfx.heroHit();
          await sleep(310 * pace);
        }
        break;
      case 'creatureDamage': {
        const target = creatureElement(event.side, event.lane) ?? laneElement(event.side, event.lane);
        target?.classList?.add('shaking');
        floatNumber(target, `-${event.amount}`);
        sfx.strike();
        await sleep(280 * pace);
        break;
      }
      case 'death':
      case 'execute': {
        const slot = laneElement(event.side, event.lane);
        burst(slot, event.element, event.echoes >= 2 ? 32 : 18);
        flyEcho(slot, echoTrayElement(event.side), event.element, event.echoes);
        if (event.type === 'execute') {
          floatNumber(slot, `EXECUTED +${event.echoes}`, 'buff');
          hitStopShake();
          sfx.heavyThud();
          sfx.execute(event.element);
        } else {
          if (event.echoes > 1) floatNumber(slot, `+${event.echoes} ECHOES`, 'buff');
          sfx.death(event.element);
        }
        await sleep(340 * pace);
        break;
      }
      case 'stealEcho':
        flyEcho(echoTrayElement(event.from), echoTrayElement(event.to), event.element, 1);
        floatNumber(echoTrayElement(event.from), 'SEIZED', 'buff');
        sfx.echo();
        await sleep(300 * pace);
        break;
      case 'prophecyFulfilled':
        showBanner('AS FORESEEN', 'prophecy');
        await sleep(380 * pace);
        break;
      case 'prophecyBroken':
        showBanner('PROPHECY BROKEN · −1 TOLL', 'broken');
        sfx.prophecyBroken();
        shakeStage();
        await sleep(520 * pace);
        break;
      case 'mend':
        floatNumber(heroElement(event.side), `+${event.amount}`, 'heal');
        sfx.mend();
        await sleep(260 * pace);
        break;
      case 'buff':
        floatNumber(creatureElement(event.side, event.lane), `+${event.amount}/+${event.amount}`, 'buff');
        sfx.echo();
        await sleep(260 * pace);
        break;
      case 'return':
        burst(laneElement(event.side, event.lane), 'wave', 12);
        sfx.spell('wave');
        await sleep(250 * pace);
        break;
      case 'burn':
        floatNumber(heroElement(event.side), 'BURNED');
        sfx.denied();
        await sleep(240 * pace);
        break;
      case 'spell':
        sfx.spell(CARD_BY_ID[event.cardId].element);
        await sleep(190 * pace);
        break;
      case 'play':
        if (event.echoesSpent >= 1) sfx.echoBell(event.element);
        if (event.echoesSpent >= 2) {
          sfx.chain(event.echoesSpent);
          showBanner(`ECHO CHAIN ×${event.echoesSpent}`, 'chain');
        }
        break;
      case 'draw':
        if (event.side === 'player') sfx.draw();
        break;
      default:
        break;
    }
  }
}

// Never let an animation/AI error soft-lock the duel behind ui.busy. If the
// error struck mid–Madame Probate turn, force the turn back to the player
// (skipping whatever of her turn remained) and foresee a fresh intent; if it
// struck after the player's strike phase was already applied, force the turn
// forward instead of handing the player a second play/strike phase. Advance
// events are still recorded (a burned draw counts as witnessed), and a
// foreseen play discarded by recovery is logged rather than silently gone.
// If the duel already has a winner, record it before showing the deed.
function recoverFromError(err) {
  console.error(err);
  ui.busy = false;
  ui.justPlayedUid = null;
  ui.selected = null;
  ui.spendEchoes = null;
  ui.executeMode = false;
  ui.targets = null;
  ui.laneTargets = null;
  clearEchoSnapshot();
  const advanceAndRecord = () => {
    const events = [];
    advanceTurn(state, events);
    recordSeenFromEvents(events);
  };
  const discardIntent = () => {
    if (state.intent) {
      logLine(state, 'The foreseen play slips away in the confusion.');
      state.intent = null;
    }
  };
  try {
    if (state?.winner) {
      recordDuelResult(state);
      screen = 'end';
    } else if (state && state.turn === 'probate') {
      discardIntent();
      advanceAndRecord();
      if (state.winner) {
        recordDuelResult(state);
        screen = 'end';
      } else {
        screen = 'game';
        state.intent = foreseeIntent(state);
      }
    } else if (state && state.turn === 'player' && state.heroes.player.struckThisTurn) {
      // Strike already landed; skip her interrupted reply and start fresh.
      discardIntent();
      advanceAndRecord();
      if (!state.winner) advanceAndRecord();
      if (state.winner) {
        recordDuelResult(state);
        screen = 'end';
      } else {
        screen = 'game';
        state.intent = foreseeIntent(state);
      }
    } else if (state && screen === 'end') {
      screen = 'game';
    }
  } catch (recoveryErr) {
    console.error(recoveryErr);
    if (state?.winner) {
      try { recordDuelResult(state); } catch { /* deed still shows below */ }
      screen = 'end';
    }
  }
  refreshHint();
  try {
    render();
  } catch (renderErr) {
    console.error(renderErr);
  }
}

// ---------- game flow ----------

function startDuel(seed) {
  // A real duel started from a ?shot= pose ends the pose: restore the
  // player's actual codex record and resume saving (poses freeze both),
  // and drop the shot-only layout class.
  if (unfreezeCodexRecords()) document.body.classList.remove('shot-mode');
  clearTransientEffects();
  const firstDuel = duelsStarted === 0;
  duelsStarted += 1;
  state = newGame(seed, difficulty, { openingGuarantee: firstDuel });
  state.intent = foreseeIntent(state);
  screen = 'game';
  prevScreen = 'game';
  ui = freshUi();
  refreshHint();
  render();
  showBanner('YOUR TURN');
  sfx.turn();
}

async function finishIfWon() {
  if (!state.winner) return false;
  recordDuelResult(state);
  ui.busy = true;
  refreshHint();
  render();
  await sleep(620);
  screen = 'end';
  render();
  if (state.winner === 'player') {
    sfx.win();
    setTimeout(() => sfx.stamp(), 300); // syncs with seal-stamp-in CSS delay
    victoryRain();
  } else {
    sfx.loss();
  }
  return true;
}

async function playerExecutes(lane) {
  try { await playerExecutesInner(lane); } catch (err) { recoverFromError(err); }
}
async function playerExecutesInner(lane) {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  clearEchoSnapshot();
  const events = [];
  ui.busy = true;
  ui.preview = null;
  ui.executeMode = false;
  ui.selected = null;
  ui.targets = null;
  ui.laneTargets = null;
  const ok = executeAlly(state, 'player', lane, events);
  if (!ok) {
    ui.busy = false;
    sfx.denied();
    refreshHint();
    render();
    return;
  }
  refreshHint();
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;
  ui.busy = false;
  refreshHint();
  render();
}

async function playerPlays(choice) {
  try { await playerPlaysInner(choice); } catch (err) { recoverFromError(err); }
}
async function playerPlaysInner(choice) {
  const handIndex = ui.selected;
  if (handIndex === null) return;
  clearEchoSnapshot();
  const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
  const handEl = stage.querySelector(`[data-hand-index="${handIndex}"]`);
  const fromRect = handEl?.getBoundingClientRect() ?? null;
  const spendEchoes = ui.spendEchoes ?? true;

  const events = [];
  ui.busy = true;
  ui.preview = null;
  ui.selected = null;
  ui.spendEchoes = null;
  ui.targets = null;
  ui.laneTargets = null;

  const played = playCard(state, 'player', handIndex, { ...choice, spendEchoes }, events);
  if (!played) {
    ui.busy = false;
    sfx.denied();
    refreshHint();
    render();
    return;
  }
  if (card.kind === 'creature') {
    ui.justPlayedUid = state.lanes.player[choice.lane]?.uid ?? null;
    sfx.play();
  }
  refreshHint();
  render();
  if (card.kind === 'creature' && fromRect) {
    flipFromRect(creatureElement('player', choice.lane), fromRect);
  }
  await animateEvents(events);
  ui.justPlayedUid = null;
  if (await finishIfWon()) return;
  ui.busy = false;
  refreshHint();
  render();
}

async function playerEndsTurn() {
  try { await playerEndsTurnInner(); } catch (err) { recoverFromError(err); }
}
async function playerEndsTurnInner() {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  clearEchoSnapshot();
  ui.busy = true;
  ui.preview = null;
  ui.selected = null;
  ui.executeMode = false;
  ui.targets = null;
  ui.laneTargets = null;
  refreshHint();
  render();

  let events = [];
  strikePhase(state, 'player', events);
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;

  events = [];
  advanceTurn(state, events);
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;
  showBanner('MADAME PROBATE MOVES');
  sfx.turn();
  await sleep(580);

  // Hard prophecy check before Madame Probate takes any other action.
  if (state.intent && !state.winner) {
    const res = resolveProphecyPlay(state);
    events = [];
    if (res.broken) {
      breakProphecy(state, events);
      render();
      await animateEvents(events);
    } else if (res.play) {
      const p = res.play;
      if (playCard(state, 'probate', p.handIndex, p.choice, events)) {
        state.intent = null;
        events.unshift({ type: 'prophecyFulfilled', cardId: p.card.id });
        if (p.card.kind === 'creature') {
          ui.justPlayedUid = state.lanes.probate[p.choice.lane]?.uid ?? null;
          sfx.play();
        }
        render();
        await animateEvents(events);
        ui.justPlayedUid = null;
        render();
        await sleep(320);
      } else {
        breakProphecy(state, events);
        render();
        await animateEvents(events);
      }
    }
  }
  if (await finishIfWon()) return;

  let guard = 0;
  while (!state.winner && guard++ < 14) {
    const exec = chooseExecute(state, 'probate');
    if (exec) {
      events = [];
      if (executeAlly(state, 'probate', exec.lane, events)) {
        render();
        await animateEvents(events);
        await sleep(280);
        continue;
      }
    }
    const play = chooseNextPlay(state, 'probate');
    if (!play) break;
    events = [];
    const card = play.card;
    if (!playCard(state, 'probate', play.handIndex, play.choice, events)) break;
    if (card.kind === 'creature') {
      ui.justPlayedUid = state.lanes.probate[play.choice.lane]?.uid ?? null;
      sfx.play();
    }
    render();
    await animateEvents(events);
    ui.justPlayedUid = null;
    render();
    await sleep(280);
  }
  if (await finishIfWon()) return;

  events = [];
  strikePhase(state, 'probate', events);
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;

  events = [];
  advanceTurn(state, events);
  if (state.winner) {
    render();
    await animateEvents(events);
    await finishIfWon();
    return;
  }
  state.intent = foreseeIntent(state);
  refreshHint();
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;
  ui.busy = false;
  refreshHint();
  render();
  showBanner('YOUR TURN');
  sfx.turn();
}

// ---------- selection, execute mode & banking ----------


// Soul-fire trigger with anti-jitter cooldown: hovering then clicking the
// same echo-fed card fires once, not twice.
let lastSparkKey = '';
let lastSparkAt = 0;
function triggerEchoSparks(handIndex) {
  if (screen !== 'game' || !state || ui.busy || state.turn !== 'player' || state.winner) return;
  const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
  if (!card) return;
  const echoes = echoesSpentOn(state, 'player', card, true);
  if (echoes <= 0) return;
  const key = `${handIndex}:${card.element}:${echoes}:${state.round}`;
  const now = performance.now();
  if (key === lastSparkKey && now - lastSparkAt < 900) return;
  lastSparkKey = key;
  lastSparkAt = now;
  const cardEl = stage.querySelector(`[data-hand-index="${handIndex}"]`);
  const fromEl = stage.querySelector(`#echoes-player .echo-token[data-echo-element="${card.element}"]`)
    ?? echoTrayElement('player');
  flyEchoSparks(fromEl, cardEl, card.element, Math.min(echoes, 3));
}

// spend: null = smart default (full power + needed discount, bank the rest),
// 0 = bank all (right-click), n = partial. Never silently waste capped echoes.
function selectCard(handIndex, spend = null) {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  const hadSnapshot = clearEchoSnapshot();
  const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
  if (!card) {
    if (hadSnapshot) render();
    return;
  }
  const avail = echoesSpentOn(state, 'player', card, true);
  const desired = spend === null ? optimalEchoSpend(state, 'player', card) : Math.max(0, Math.min(avail, spend));
  if (!canPlayCard(state, 'player', handIndex, desired)) {
    // A denied pick must not leave the previous card armed behind the hint.
    ui.selected = null;
    ui.targets = null;
    ui.laneTargets = null;
    ui.preview = null;
    sfx.denied();
    ui.hint = spend === 0
      ? `Not enough toll to bank echoes on ${card.name} — it needs its echo discount. Left-click to spend.`
      : 'Cannot play that card now — check toll cost, open lots, and valid targets.';
    render();
    return;
  }
  ui.executeMode = false;
  ui.selected = handIndex;
  ui.spendEchoes = desired;
  aimIndex = 0;
  if (card.kind === 'creature') {
    ui.laneTargets = emptyLanes(state, 'player');
    ui.targets = null;
  } else if (card.target && card.target !== 'none' && card.target !== 'allEnemies') {
    ui.targets = legalTargets(state, 'player', card);
    ui.laneTargets = null;
  } else {
    ui.targets = null;
    ui.laneTargets = null;
  }
  sfx.select();
  computePreview();
  refreshHint();
  render();
  triggerEchoSparks(handIndex);
}

function selectedEchoAvail() {
  if (ui.selected === null) return 0;
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  return card ? echoesSpentOn(state, 'player', card, true) : 0;
}

function adjustEchoSpend(delta) {
  if (ui.selected === null || ui.busy) return;
  const hadSnapshot = clearEchoSnapshot();
  const avail = selectedEchoAvail();
  if (avail === 0) {
    if (hadSnapshot) render();
    return;
  }
  const current = typeof ui.spendEchoes === 'number' ? ui.spendEchoes : avail;
  const next = Math.max(0, Math.min(avail, current + delta));
  if (next === current) {
    if (hadSnapshot) render();
    return;
  }
  if (!canPlayCard(state, 'player', ui.selected, next)) {
    sfx.denied();
    ui.hint = 'Not enough toll to spend that few echoes on this card.';
    render();
    return;
  }
  ui.spendEchoes = next;
  sfx.bankToggle();
  computePreview();
  refreshHint();
  render();
}

function toggleBankEchoes() {
  if (ui.selected === null || ui.busy) return;
  const avail = selectedEchoAvail();
  const current = typeof ui.spendEchoes === 'number' ? ui.spendEchoes : avail;
  adjustEchoSpend(current > 0 ? -current : avail);
}

function toggleExecuteMode() {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  clearEchoSnapshot();
  if (ui.executeMode) {
    cancelSelection();
    return;
  }
  if (!canExecute(state, 'player')) {
    ui.selected = null;
    ui.targets = null;
    ui.laneTargets = null;
    ui.preview = null;
    sfx.denied();
    ui.hint = 'Execute needs 1 toll and an ally that did not arrive this round (once per turn).';
    render();
    return;
  }
  ui.selected = null;
  ui.targets = null;
  ui.laneTargets = null;
  ui.executeMode = true;
  aimIndex = 0;
  sfx.select();
  refreshHint();
  render();
}

function cancelSelection() {
  clearEchoSnapshot();
  ui.preview = null;
  ui.selected = null;
  ui.spendEchoes = null;
  ui.executeMode = false;
  ui.targets = null;
  ui.laneTargets = null;
  refreshHint();
  render();
}

function aimOptions() {
  if (ui.executeMode) {
    return executableLanes(state, 'player').map((lane) => ({ executeLane: lane }));
  }
  if (ui.selected === null) return [];
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  if (card.kind === 'creature') return (ui.laneTargets ?? []).map((lane) => ({ lane }));
  if (card.target === 'none' || card.target === 'allEnemies') return [{}];
  return (ui.targets ?? []).map((target) => ({ target }));
}

function highlightAim() {
  stage.querySelectorAll('.aimed').forEach((el) => {
    el.classList.remove('aimed');
    el.style.outline = '';
    el.style.outlineOffset = '';
  });
  const options = aimOptions();
  if (options.length === 0) return;
  const option = options[aimIndex % options.length];
  let el = null;
  if (option.executeLane !== undefined) el = laneElement('player', option.executeLane);
  else if (option.lane !== undefined) el = laneElement('player', option.lane);
  else if (option.target) {
    el = option.target.lane === 'hero'
      ? heroElement(option.target.side)
      : laneElement(option.target.side, option.target.lane);
  }
  if (el) {
    el.style.outline = '3px solid #f3d494';
    el.style.outlineOffset = '3px';
    el.classList.add('aimed');
  }
}

function openHowto() {
  if (screen === 'howto') return; // re-entry would overwrite prevScreen and orphan the duel
  clearEchoSnapshot();
  prevScreen = screen;
  screen = 'howto';
  render();
}

function closeHowto() {
  screen = prevScreen === 'game' && state && !state.winner ? 'game' : 'title';
  render();
}

function openCodex() {
  if (screen === 'codex') return; // same prevScreen protection as openHowto
  clearEchoSnapshot();
  prevScreen = screen;
  screen = 'codex';
  render();
}

function closeCodex() {
  screen = prevScreen === 'end' && state?.winner ? 'end' : 'title';
  prevScreen = screen;
  render();
}

// ---------- input wiring ----------

// Muting mid-animation must not re-render the table: a full render replaces
// the DOM nodes carrying lunge/shake classes and overwrites the live hint.
// While busy, flip the flag and the button label in place only.
function toggleMute() {
  clearEchoSnapshot();
  setMuted(!isMuted());
  if (ui.busy) {
    const button = document.getElementById('mute-toggle');
    if (button) button.textContent = isMuted() ? '✕ MUTED' : '♪ SOUND';
    return;
  }
  ui.hint = isMuted() ? 'Sound muted. Press M to unmute.' : 'Sound on.';
  render(); // corner mute icon must reflect M on title/end screens too
}

function wireButtons() {
  const on = (id, handler) => document.getElementById(id)?.addEventListener('click', handler);
  on('play-button', () => startDuel((Math.random() * 1e9) | 0));
  on('howto-button', openHowto);
  on('codex-button', openCodex);
  if (screen === 'codex') wireCodex(closeCodex);
  // Table buttons are inert behind modal screens; the screen guards are the
  // second lock (programmatic clicks bypass inert hit-testing).
  on('ingame-howto', () => { if (screen === 'game' && !ui.busy) openHowto(); });
  on('howto-close', closeHowto);
  on('rematch-button', () => startDuel((Math.random() * 1e9) | 0));
  on('title-button', () => { screen = 'title'; prevScreen = 'title'; render(); });
  on('end-turn', () => { if (screen === 'game') playerEndsTurn(); });
  on('execute-btn', () => { if (screen === 'game') toggleExecuteMode(); });
  on('toggle-bank', () => { if (screen === 'game') toggleBankEchoes(); });
  on('echo-minus', () => { if (screen === 'game') adjustEchoSpend(-1); });
  on('echo-plus', () => { if (screen === 'game') adjustEchoSpend(1); });
  on('mute-toggle', () => { if (screen === 'game') toggleMute(); });
  on('rail-toggle', () => { if (screen === 'game') { railCollapsed = !railCollapsed; render(); } });
  on('log-toggle', () => { if (screen === 'game') { logCollapsed = !logCollapsed; render(); } });
  on('mute-toggle-corner', () => { unlockAudio(); toggleMute(); if (screen !== 'game') render(); });
  stage.querySelectorAll('[data-difficulty]').forEach((button) => {
    button.addEventListener('click', () => {
      difficulty = button.dataset.difficulty;
      sfx.select();
      render();
    });
  });
}

document.addEventListener('pointerdown', unlockAudio, { once: false });
document.addEventListener('keydown', unlockAudio);
let lastHoverCard = null;
stage.addEventListener('mouseover', (event) => {
  const handCard = event.target.closest?.('[data-hand-index]');
  if (handCard && handCard !== lastHoverCard && screen === 'game' && !ui.busy) {
    sfx.hover();
    triggerEchoSparks(Number(handCard.dataset.handIndex));
  }
  lastHoverCard = handCard ?? null;
});

stage.addEventListener('contextmenu', (event) => {
  if (screen !== 'game' || !state || ui.busy) return;
  dismissEchoSnapshot();
  const handCard = event.target.closest('[data-hand-index]');
  if (!handCard) return;
  event.preventDefault();
  const handIndex = Number(handCard.dataset.handIndex);
  if (ui.selected === handIndex) toggleBankEchoes();
  else selectCard(handIndex, 0);
});

stage.addEventListener('click', (event) => {
  if (screen !== 'game' || !state || ui.busy) return;
  if (event.target.closest('button')) return;
  // Even a click on empty ground (or an invalid lot) is a real action:
  // dismiss the frozen shot overlay, keeping any selection intact.
  dismissEchoSnapshot();

  if (ui.executeMode) {
    const laneSlot = event.target.closest('[data-lane-side="player"]');
    if (laneSlot) {
      const lane = Number(laneSlot.dataset.lane);
      if (executableLanes(state, 'player').includes(lane)) playerExecutes(lane);
    } else {
      cancelSelection();
    }
    return;
  }

  const handCard = event.target.closest('[data-hand-index]');
  if (handCard) {
    const handIndex = Number(handCard.dataset.handIndex);
    if (ui.selected === handIndex) {
      const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
      if (card.kind === 'spell' && (card.target === 'none' || card.target === 'allEnemies')) playerPlays({});
      else cancelSelection();
    } else {
      selectCard(handIndex);
    }
    return;
  }
  if (ui.selected === null) return;
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  const laneSlot = event.target.closest('[data-lane-side]');
  const heroPanel = event.target.closest('[data-hero-side]');
  if (card.kind === 'creature' && laneSlot?.dataset.laneSide === 'player') {
    const lane = Number(laneSlot.dataset.lane);
    if (ui.laneTargets?.includes(lane)) playerPlays({ lane });
    return;
  }
  if (card.kind === 'spell' && card.target !== 'none') {
    let target = null;
    if (laneSlot) target = { side: laneSlot.dataset.laneSide, lane: Number(laneSlot.dataset.lane) };
    else if (heroPanel) target = { side: heroPanel.dataset.heroSide, lane: 'hero' };
    if (target && ui.targets?.some((t) => t.side === target.side && t.lane === target.lane)) {
      playerPlays({ target });
    }
  }
});

stage.addEventListener('wheel', (event) => {
  if (screen !== 'game' || !state || ui.busy) return;
  dismissEchoSnapshot();
  if (ui.selected === null) return;
  if (selectedEchoAvail() === 0) return;
  event.preventDefault();
  adjustEchoSpend(event.deltaY < 0 ? 1 : -1);
}, { passive: false });

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  // Toggle keys must not machine-gun on key repeat: holding B/X/M once
  // flipped bank/execute/mute back and forth until release.
  if (event.repeat && (key === 'b' || key === 'x' || key === 'm' || key === 'l' || key === 'e' || key === 'enter' || /^[1-8]$/.test(key))) return;
  // Native button activation (Tab + Enter/Space, e.g. the log toggle) wins
  // over game shortcuts: Enter on a focused button must not also play a card.
  if ((key === 'enter' || key === ' ') && event.target?.closest?.('button')) return;
  // Any keypress is a real action: dismiss a frozen shot overlay first
  // (arrow-key aiming, mute, rules, no-op keys included), then handle it.
  if (screen !== 'codex') dismissEchoSnapshot();
  if (key === 'm') {
    toggleMute();
    return;
  }
  if (key === 'l' && screen === 'game') {
    railCollapsed = !railCollapsed;
    render();
    return;
  }
  if (screen === 'codex') {
    if (key === 'escape') {
      event.preventDefault();
      closeCodex();
    } else {
      codexKeydown(event);
    }
    return;
  }
  if (screen === 'title' && key === 'c') {
    openCodex();
    return;
  }
  if (screen === 'title' && (key === 'enter' || key === ' ')) {
    event.preventDefault();
    const focused = document.activeElement;
    if (focused?.tagName === 'BUTTON' && focused.id !== 'play-button') focused.click();
    else startDuel((Math.random() * 1e9) | 0);
    return;
  }
  if (screen === 'howto' && (key === 'enter' || key === 'escape')) {
    event.preventDefault();
    closeHowto();
    return;
  }
  if (screen === 'end' && key === 'r') {
    startDuel((Math.random() * 1e9) | 0);
    return;
  }
  if (screen === 'end' && key === 'c') {
    openCodex();
    return;
  }
  if (screen !== 'game' || !state || ui.busy) return;
  if (key === '?' || key === 'h') {
    openHowto();
    return;
  }
  if (key === 'x') {
    toggleExecuteMode();
    highlightAim();
    return;
  }
  if (key === 'b' && ui.selected !== null) {
    toggleBankEchoes();
    return;
  }
  if ((key === '+' || key === '=' || key === ']') && ui.selected !== null) {
    adjustEchoSpend(1);
    return;
  }
  if ((key === '-' || key === '_' || key === '[') && ui.selected !== null) {
    adjustEchoSpend(-1);
    return;
  }
  if (key >= '1' && key <= '8') {
    const handIndex = Number(key) - 1;
    if (handIndex < state.heroes.player.hand.length) {
      if (ui.selected === handIndex) cancelSelection();
      else selectCard(handIndex);
      highlightAim();
    }
  } else if (key === 'escape') {
    cancelSelection();
  } else if (key === 'arrowleft' || key === 'arrowright') {
    event.preventDefault();
    const options = aimOptions();
    if (options.length > 0) {
      aimIndex = (aimIndex + (key === 'arrowright' ? 1 : options.length - 1)) % options.length;
      sfx.select();
      highlightAim();
    }
  } else if (key === 'enter') {
    const options = aimOptions();
    if (options.length > 0) {
      const opt = options[aimIndex % options.length];
      if (opt.executeLane !== undefined) playerExecutes(opt.executeLane);
      else playerPlays(opt);
    }
  } else if (key === 'e') {
    event.preventDefault();
    playerEndsTurn();
  }
});

// ---------- boot ----------

function boot() {
  stage.insertAdjacentHTML('afterbegin', artDefs());
  initEffects(stage);
  fitStage();
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? 20261218);
  if (shot) {
    document.body.classList.add('shot-mode');
    // Poses are replays, not real duels: never write seen cards or duel
    // results into the player's localStorage, whatever the pose shows.
    freezeCodexRecords();
    const replay = replayShot(shot, seed);
    if (replay.codexPreview) {
      setCodexPreview(replay.codexPreview.record, replay.codexPreview.opts);
    }
    state = replay.state;
    screen = replay.screen;
    ui = { ...freshUi(), ...replay.ui };
    if (replay.ui.logCollapsed) logCollapsed = true;
    refreshHint();
    if (replay.hint) ui.hint = replay.hint;
    render();
    return;
  }
  if (params.has('seed')) {
    startDuel(seed);
    return;
  }
  state = newGame(seed);
  state.intent = foreseeIntent(state);
  screen = 'title';
  prevScreen = 'title';
  ui = freshUi();
  render();
}

boot();
