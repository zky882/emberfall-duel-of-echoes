// effects.js — the feel of THE DEAD PAY FORWARD: drifting embers behind the table,
// floating damage numbers, element bursts where creatures fall, and the
// turn banners that sweep across the field.

import { ELEMENTS } from './cards.js';

let stageEl = null;

export function initEffects(stage) {
  stageEl = stage;
  const layer = document.createElement('div');
  layer.id = 'embers';
  stage.prepend(layer);
  // A slow rain of rising embers, denser near the player's side of the table.
  for (let i = 0; i < 42; i++) {
    const mote = document.createElement('div');
    mote.className = 'ember-mote';
    const size = 3 + Math.random() * 7;
    mote.style.width = `${size}px`;
    mote.style.height = `${size}px`;
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.top = `${62 + Math.random() * 40}%`;
    mote.style.animationDuration = `${7 + Math.random() * 9}s`;
    mote.style.animationDelay = `${-Math.random() * 14}s`;
    layer.appendChild(mote);
  }
}

// Centre of an element in stage coordinates (the stage may be CSS-scaled).
export function stagePoint(element) {
  if (!element || !stageEl) return { x: 640, y: 400 };
  const stageRect = stageEl.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  return {
    x: (rect.left + rect.width / 2 - stageRect.left) / scale,
    y: (rect.top + rect.height / 2 - stageRect.top) / scale,
  };
}

// A damage / healing / buff number that pops and floats away.
export function floatNumber(element, text, kind = '') {
  if (!stageEl) return;
  const { x, y } = stagePoint(element);
  const floater = document.createElement('div');
  floater.className = `floater ${kind}`;
  floater.textContent = text;
  floater.style.left = `${x}px`;
  floater.style.top = `${y}px`;
  stageEl.appendChild(floater);
  setTimeout(() => floater.remove(), 1150);
}

// A ring of element-coloured sparks where a creature fell or a spell landed.
export function burst(element, elementKey, count = 16) {
  if (!stageEl) return;
  const { x, y } = stagePoint(element);
  const colours = elementKey
    ? [ELEMENTS[elementKey].bright, ELEMENTS[elementKey].pale, '#fff3da']
    : ['#ffb52e', '#ffd9a8', '#fff3da'];
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('div');
    particle.className = 'burst-particle';
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const distance = 46 + Math.random() * 78;
    particle.style.left = `${x}px`;
    particle.style.top = `${y}px`;
    particle.style.background = colours[i % colours.length];
    particle.style.boxShadow = `0 0 10px ${colours[i % colours.length]}`;
    particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--dy', `${Math.sin(angle) * distance - 26}px`);
    stageEl.appendChild(particle);
    setTimeout(() => particle.remove(), 820);
  }
}

// A golden celebration rain for the victory screen.
export function victoryRain() {
  if (!stageEl) return;
  for (let wave = 0; wave < 5; wave++) {
    setTimeout(() => {
      for (let i = 0; i < 22; i++) {
        const particle = document.createElement('div');
        particle.className = 'burst-particle';
        particle.style.left = `${120 + Math.random() * 1040}px`;
        particle.style.top = `${-10 + Math.random() * 60}px`;
        particle.style.background = ['#ffd94e', '#ffb52e', '#fff3da', '#ff8a3c'][i % 4];
        particle.style.boxShadow = '0 0 12px #ffb52e';
        particle.style.setProperty('--dx', `${(Math.random() - 0.5) * 130}px`);
        particle.style.setProperty('--dy', `${430 + Math.random() * 320}px`);
        particle.style.animationDuration = '1.9s';
        stageEl.appendChild(particle);
        setTimeout(() => particle.remove(), 2000);
      }
    }, wave * 340);
  }
}

// A short table-shaking thud for heavy hero hits.
export function shakeStage() {
  if (!stageEl) return;
  stageEl.classList.remove('stage-shake');
  void stageEl.offsetWidth;
  stageEl.classList.add('stage-shake');
  setTimeout(() => stageEl.classList.remove('stage-shake'), 420);
}

// The big centre banner: YOUR TURN, THE ORACLE STRIKES, and so on.
export function showBanner(text) {
  if (!stageEl) return;
  let banner = stageEl.querySelector('#banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'banner';
    stageEl.appendChild(banner);
  }
  banner.textContent = text;
  banner.classList.remove('show');
  void banner.offsetWidth; // restart the animation
  banner.classList.add('show');
}
