// main.js — THE DEAD PAY FORWARD's conductor: screens, mouse and keyboard input, the
// Oracle's paced turn, event-by-event animation playback, and the ?shot=
// poses used to take the entry's screenshots from the real game.

import { CARD_BY_ID } from './cards.js';
import {
  advanceTurn, canPlayCard, emptyLanes, legalTargets, newGame, playCard, strikePhase,
} from './rules.js';
import { chooseNextPlay, foreseeIntent } from './ai.js';
import { endHtml, howtoHtml, tableHtml, titleHtml } from './render.js';
import { artDefs } from './art.js';
import { burst, floatNumber, initEffects, shakeStage, showBanner, victoryRain } from './effects.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { stagedShot } from './shots.js';

const stage = document.getElementById('stage');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let state = null;
let difficulty = 'standard';
let screen = 'title'; // title | howto | game | end
let ui = freshUi();
let aimIndex = 0; // keyboard aim among the current targets

function freshUi() {
  return { selected: null, targets: null, laneTargets: null, busy: false, justPlayedUid: null, hint: '' };
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);

function render() {
  const table = document.getElementById('table');
  if (state) table.innerHTML = tableHtml(state, ui);
  const overlay = document.getElementById('overlay');
  if (screen === 'title') overlay.innerHTML = titleHtml(difficulty);
  else if (screen === 'howto') overlay.innerHTML = howtoHtml();
  else if (screen === 'end') overlay.innerHTML = endHtml(state);
  else overlay.innerHTML = '';
  wireButtons();
}

function defaultHint() {
  if (!state || state.winner) return '';
  if (ui.busy) return 'Madame Probate moves…';
  if (ui.selected !== null) {
    const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
    if (card.kind === 'creature') return `Choose a glowing lane for ${card.name}. Esc to cancel.`;
    if (card.target === 'none' || card.target === 'allEnemies') return `Click ${card.name} again to cast it. Esc to cancel.`;
    return `Choose a glowing target for ${card.name}. Esc to cancel.`;
  }
  // First-duel coaching: teach by pointing at the next real decision.
  const stats = state.stats.player;
  if (state.round === 1 && stats.cardsPlayed === 0) {
    return 'Your first move: click a glowing card, then choose its lane. Creatures strike when you end the turn.';
  }
  if (state.round === 1 && stats.cardsPlayed > 0) {
    return 'Good. Press END TURN — your ready creatures strike. New ones rest a turn unless SWIFT.';
  }
  const echoes = Object.values(state.heroes.player.echoes).reduce((a, b) => a + b, 0);
  if (echoes > 0 && stats.biggestChain === 0) {
    return 'The dead have paid forward: play a card of that element — echoes make it cheaper and stronger.';
  }
  if (state.intent && state.round <= 3) {
    return 'Madame Probate\'s next play is foreseen on the left. Plan against the ghost, then strike.';
  }
  return 'Click a glowing card to play it. The fallen leave echoes: −1 cost, +1 attack, per echo.';
}

function refreshHint() {
  ui.hint = defaultHint();
}

// ---------- event animation playback ----------

function laneElement(side, lane) {
  return stage.querySelector(`#lanes-${side} .lane-slot[data-lane="${lane}"]`);
}
function creatureElement(side, lane) {
  return laneElement(side, lane)?.querySelector('.card');
}
function heroElement(side) {
  return document.getElementById(`hero-${side}`);
}

// Play a list of rules events as sights and sounds over the rendered table.
async function animateEvents(events, pace = 1) {
  for (const event of events) {
    switch (event.type) {
      case 'strikeCreature': {
        const attacker = creatureElement(event.side, event.lane);
        attacker?.classList.add(event.side === 'player' ? 'lunging-up' : 'lunging-down');
        sfx.strike();
        await sleep(240 * pace);
        const foeSide = event.side === 'player' ? 'oracle' : 'player';
        const defender = creatureElement(foeSide, event.targetLane) ?? laneElement(foeSide, event.targetLane);
        defender?.classList?.add('shaking');
        floatNumber(defender, `-${event.dealt}`);
        if (event.taken > 0) floatNumber(attacker ?? laneElement(event.side, event.lane), `-${event.taken}`);
        await sleep(330 * pace);
        break;
      }
      case 'strikeHero': {
        const attacker = creatureElement(event.side, event.lane);
        attacker?.classList.add(event.side === 'player' ? 'lunging-up' : 'lunging-down');
        await sleep(230 * pace);
        const foeSide = event.side === 'player' ? 'oracle' : 'player';
        heroElement(foeSide)?.classList.add('hurt');
        floatNumber(heroElement(foeSide), `-${event.amount}`);
        if (event.amount >= 5) shakeStage();
        sfx.heroHit();
        await sleep(360 * pace);
        break;
      }
      case 'heroDamage':
        if (event.cause === 'spell' || event.cause === 'fatigue') {
          heroElement(event.side)?.classList.add('hurt');
          floatNumber(heroElement(event.side), `-${event.amount}`);
          sfx.heroHit();
          await sleep(320 * pace);
        }
        break;
      case 'creatureDamage': {
        const target = creatureElement(event.side, event.lane) ?? laneElement(event.side, event.lane);
        target?.classList?.add('shaking');
        floatNumber(target, `-${event.amount}`);
        sfx.strike();
        await sleep(300 * pace);
        break;
      }
      case 'death':
        burst(laneElement(event.side, event.lane), event.element, event.echoes > 1 ? 34 : 18);
        if (event.echoes > 1) floatNumber(laneElement(event.side, event.lane), '×2 ECHOES', 'buff');
        sfx.death(event.element);
        await sleep(300 * pace);
        break;
      case 'mend':
        floatNumber(heroElement(event.side), `+${event.amount}`, 'heal');
        sfx.mend();
        await sleep(280 * pace);
        break;
      case 'buff':
        floatNumber(creatureElement(event.side, event.lane), `+${event.amount}/+${event.amount}`, 'buff');
        sfx.echo();
        await sleep(280 * pace);
        break;
      case 'return':
        burst(laneElement(event.side, event.lane), 'wave', 12);
        sfx.spell('wave');
        await sleep(260 * pace);
        break;
      case 'spell':
        sfx.spell(CARD_BY_ID[event.cardId].element);
        await sleep(200 * pace);
        break;
      case 'play':
        if (event.echoesSpent >= 2) {
          sfx.chain(event.echoesSpent);
          showBanner(`ECHO CHAIN ×${event.echoesSpent}`);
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

// ---------- game flow ----------

function startDuel(seed) {
  state = newGame(seed, difficulty);
  state.intent = foreseeIntent(state);
  screen = 'game';
  ui = freshUi();
  refreshHint();
  render();
  showBanner('YOUR TURN');
  sfx.turn();
}

async function finishIfWon() {
  if (!state.winner) return false;
  ui.busy = true;
  refreshHint();
  render();
  await sleep(650);
  screen = 'end';
  render();
  if (state.winner === 'player') {
    sfx.win();
    victoryRain();
  } else {
    sfx.loss();
  }
  return true;
}

// The player plays the selected card into a lane or at a target.
async function playerPlays(choice) {
  const handIndex = ui.selected;
  if (handIndex === null) return;
  const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
  const events = [];
  ui.busy = true;
  ui.selected = null;
  ui.targets = null;
  ui.laneTargets = null;
  const played = playCard(state, 'player', handIndex, choice, events);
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
  await animateEvents(events);
  ui.justPlayedUid = null;
  if (await finishIfWon()) return;
  ui.busy = false;
  refreshHint();
  render();
}

// End turn: your creatures strike, then Madame Probate plays card by card.
async function playerEndsTurn() {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  ui.busy = true;
  ui.selected = null;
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
  advanceTurn(state, events); // Oracle draws, ember refills
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;
  showBanner('MADAME PROBATE MOVES');
  sfx.turn();
  await sleep(620);

  let guard = 0;
  while (!state.winner && guard++ < 14) {
    const play = chooseNextPlay(state, 'oracle', state.intent?.cardId);
    if (!play) break;
    events = [];
    const card = play.card;
    if (!playCard(state, 'oracle', play.handIndex, play.choice, events)) break;
    if (card.kind === 'creature') {
      ui.justPlayedUid = state.lanes.oracle[play.choice.lane]?.uid ?? null;
      sfx.play();
    }
    render();
    await animateEvents(events);
    ui.justPlayedUid = null;
    render();
    await sleep(300);
  }
  if (await finishIfWon()) return;

  events = [];
  strikePhase(state, 'oracle', events);
  render();
  await animateEvents(events);
  if (await finishIfWon()) return;

  events = [];
  advanceTurn(state, events); // back to the player
  state.intent = foreseeIntent(state);
  ui.busy = false;
  refreshHint();
  render();
  await animateEvents(events);
  showBanner('YOUR TURN');
  sfx.turn();
}

// ---------- selection & targeting ----------

function selectCard(handIndex) {
  if (ui.busy || state.turn !== 'player' || state.winner) return;
  if (!canPlayCard(state, 'player', handIndex)) {
    sfx.denied();
    ui.hint = 'That card cannot be played now — check its toll cost, open lanes and targets.';
    render();
    return;
  }
  const card = CARD_BY_ID[state.heroes.player.hand[handIndex]];
  ui.selected = handIndex;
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
  refreshHint();
  render();
}

function cancelSelection() {
  ui.selected = null;
  ui.targets = null;
  ui.laneTargets = null;
  refreshHint();
  render();
}

// The ordered list of things Enter can confirm right now (for keyboard aim).
function aimOptions() {
  if (ui.selected === null) return [];
  const card = CARD_BY_ID[state.heroes.player.hand[ui.selected]];
  if (card.kind === 'creature') return (ui.laneTargets ?? []).map((lane) => ({ lane }));
  if (card.target === 'none' || card.target === 'allEnemies') return [{}];
  return (ui.targets ?? []).map((target) => ({ target }));
}

function highlightAim() {
  stage.querySelectorAll('.aimed').forEach((el) => el.classList.remove('aimed'));
  const options = aimOptions();
  if (options.length === 0) return;
  const option = options[aimIndex % options.length];
  let el = null;
  if (option.lane !== undefined) el = laneElement('player', option.lane);
  else if (option.target) {
    el = option.target.lane === 'hero'
      ? heroElement(option.target.side)
      : laneElement(option.target.side, option.target.lane);
  }
  if (el) {
    el.style.outline = '3px solid #ffd94e';
    el.style.outlineOffset = '3px';
    el.classList.add('aimed');
  }
}

// ---------- input wiring ----------

function wireButtons() {
  const on = (id, handler) => document.getElementById(id)?.addEventListener('click', handler);
  on('play-button', () => startDuel((Math.random() * 1e9) | 0));
  on('howto-button', () => { screen = 'howto'; render(); });
  on('howto-close', () => { screen = state && !state.winner ? 'game' : 'title'; render(); });
  on('rematch-button', () => startDuel((Math.random() * 1e9) | 0));
  on('title-button', () => { screen = 'title'; render(); });
  on('end-turn', () => playerEndsTurn());
  stage.querySelectorAll('[data-difficulty]').forEach((button) => {
    button.addEventListener('click', () => {
      difficulty = button.dataset.difficulty;
      sfx.select();
      render();
    });
  });
}

stage.addEventListener('click', (event) => {
  if (screen !== 'game' || !state || ui.busy) return;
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

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'm') {
    setMuted(!isMuted());
    ui.hint = isMuted() ? 'Sound off. Press M to unmute.' : 'Sound on.';
    if (screen === 'game') render();
    return;
  }
  if (screen === 'title' && (key === 'enter' || key === ' ')) {
    event.preventDefault();
    startDuel((Math.random() * 1e9) | 0);
    return;
  }
  if (screen === 'howto' && (key === 'enter' || key === 'escape')) {
    screen = 'title';
    render();
    return;
  }
  if (screen === 'end' && key === 'r') {
    startDuel((Math.random() * 1e9) | 0);
    return;
  }
  if (screen !== 'game' || !state || ui.busy) return;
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
    if (options.length > 0) playerPlays(options[aimIndex % options.length]);
  } else if (key === 'e' || key === ' ') {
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
    const staged = stagedShot(shot, seed);
    state = staged.state;
    screen = staged.screen;
    ui = { ...freshUi(), ...staged.ui };
    refreshHint();
    if (staged.hint) ui.hint = staged.hint;
    render();
    if (screen === 'end' && state.winner === 'player') victoryRain();
    return;
  }
  if (params.has('seed')) {
    startDuel(seed);
    return;
  }
  // Behind the title, a quiet table waits so the first frame is already rich.
  state = newGame(seed);
  state.intent = foreseeIntent(state);
  screen = 'title';
  ui = freshUi();
  render();
}

boot();
