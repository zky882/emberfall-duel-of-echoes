// effects.js — drifting paper ash motes, floating combat numbers, bursts, flying echo tokens,
// FLIP card-play transitions, notary stamps, and settlement confetti.

import { ELEMENTS } from './cards.js';
import { elementGlyph } from './art.js';

let effectsStage = null;
const soulFireRuns = new Set();
const rainTimers = new Set();

export function initEffects(stage) {
  effectsStage = stage;
  const layer = document.createElement('div');
  layer.id = 'ash-layer';
  stage.prepend(layer);
  // Subtle drifting parchment ash and brass dust flecks.
  for (let i = 0; i < 30; i++) {
    const mote = document.createElement('div');
    mote.className = 'ash-fleck';
    const w = 2.5 + Math.random() * 5;
    const h = 2 + Math.random() * 3.5;
    mote.style.width = `${w}px`;
    mote.style.height = `${h}px`;
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.top = `${Math.random() * 100}%`;
    mote.style.animationDuration = `${11 + Math.random() * 12}s`;
    mote.style.animationDelay = `${-Math.random() * 18}s`;
    layer.appendChild(mote);
  }
}

export function stagePoint(element) {
  if (!element || !effectsStage) return { x: 640, y: 400 };
  const stageRect = effectsStage.getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  return {
    x: (rect.left + rect.width / 2 - stageRect.left) / scale,
    y: (rect.top + rect.height / 2 - stageRect.top) / scale,
  };
}

export function floatNumber(element, text, kind = '') {
  if (!effectsStage) return;
  const { x, y } = stagePoint(element);
  const floater = document.createElement('div');
  floater.className = `floater ${kind}`;
  floater.textContent = text;
  floater.style.left = `${x}px`;
  floater.style.top = `${y}px`;
  effectsStage.appendChild(floater);
  setTimeout(() => floater.remove(), 1150);
}

export function burst(element, elementKey, count = 16) {
  if (!effectsStage) return;
  const { x, y } = stagePoint(element);
  const colours = elementKey
    ? [ELEMENTS[elementKey].bright, ELEMENTS[elementKey].pale, '#fff3da']
    : ['#e8a82e', '#fae4b4', '#fff3da'];
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('div');
    particle.className = 'burst-particle';
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.45;
    const distance = 44 + Math.random() * 76;
    particle.style.left = `${x}px`;
    particle.style.top = `${y}px`;
    particle.style.background = colours[i % colours.length];
    particle.style.boxShadow = `0 0 10px ${colours[i % colours.length]}`;
    particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--dy', `${Math.sin(angle) * distance - 24}px`);
    effectsStage.appendChild(particle);
    setTimeout(() => particle.remove(), 820);
  }
}

// Fly element echo token(s) from a dying lane slot directly into the owner's echo tray.
export function flyEcho(fromEl, toEl, elementKey, count = 1) {
  if (!effectsStage || !fromEl || !toEl) return;
  const from = stagePoint(fromEl);
  const to = stagePoint(toEl);
  const n = Math.min(count, 3);
  for (let i = 0; i < n; i++) {
    const token = document.createElement('div');
    token.className = 'flying-echo';
    token.innerHTML = elementGlyph(elementKey);
    const ox = (i - (n - 1) / 2) * 24;
    token.style.left = `${from.x + ox}px`;
    token.style.top = `${from.y}px`;
    token.style.setProperty('--tx', `${to.x - (from.x + ox)}px`);
    token.style.setProperty('--ty', `${to.y - from.y}px`);
    token.style.animationDelay = `${i * 80}ms`;
    effectsStage.appendChild(token);
    setTimeout(() => token.remove(), 760 + i * 80);
  }
}


// Hover/select soul-fire: wisps arc from the echo tray into the card's cost
// and attack numerals in 0.35s, burst a small ring, then vanish. No static
// line is ever left on the table.
export function flyEchoSparks(fromEl, cardEl, elementKey, count = 3) {
  if (!effectsStage || !fromEl || !cardEl) return;
  const colour = ELEMENTS[elementKey]?.bright ?? '#e8a82e';
  const costEl = cardEl.querySelector('.cost-gem') ?? cardEl;
  const atkEl = cardEl.querySelector('.stat-badge.atk') ?? cardEl.querySelector('.spell-foot') ?? cardEl;
  const targets = [costEl, atkEl, costEl].slice(0, Math.max(1, Math.min(count, 3)));
  const from = stagePoint(fromEl);
  const ringAt = (pt) => {
    const ring = document.createElement('div');
    ring.className = 'echo-spark-ring';
    ring.style.left = `${pt.x}px`;
    ring.style.top = `${pt.y}px`;
    ring.style.setProperty('--wisp', colour);
    effectsStage.appendChild(ring);
    setTimeout(() => ring.remove(), 420);
  };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    targets.forEach((t) => ringAt(stagePoint(t)));
    return;
  }
  const DURATION = 350;
  targets.forEach((targetEl, i) => {
    const to = stagePoint(targetEl);
    const ctrl = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 90 - i * 26 };
    const wisp = document.createElement('div');
    wisp.className = 'echo-wisp';
    wisp.style.setProperty('--wisp', colour);
    effectsStage.appendChild(wisp);
    const trails = Array.from({ length: 5 }, (_, k) => {
      const dot = document.createElement('div');
      dot.className = 'echo-trail';
      dot.style.setProperty('--wisp', colour);
      dot.style.opacity = String(0.55 - k * 0.1);
      effectsStage.appendChild(dot);
      return dot;
    });
    const history = [];
    const run = { raf: 0, els: [wisp, ...trails] };
    soulFireRuns.add(run);
    const start = performance.now() + i * 45;
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      const e = 1 - (1 - t) * (1 - t);
      const x = (1 - e) ** 2 * from.x + 2 * (1 - e) * e * ctrl.x + e ** 2 * to.x;
      const y = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * ctrl.y + e ** 2 * to.y;
      wisp.style.left = `${x}px`;
      wisp.style.top = `${y}px`;
      history.unshift({ x, y });
      trails.forEach((dot, k) => {
        const h = history[Math.min(history.length - 1, (k + 1) * 2)];
        if (h) { dot.style.left = `${h.x}px`; dot.style.top = `${h.y}px`; }
      });
      if (t < 1) {
        run.raf = requestAnimationFrame(tick);
      } else {
        soulFireRuns.delete(run);
        run.els.forEach((el) => el.remove());
        ringAt(to);
      }
    };
    run.raf = requestAnimationFrame(tick);
  });
}

// FLIP animation: smoothly glide a freshly rendered lane card from its previous hand rect.
export function flipFromRect(el, prevRect) {
  if (!el || !prevRect || !effectsStage) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const stageRect = effectsStage.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  const nextRect = el.getBoundingClientRect();
  const dx = (prevRect.left - nextRect.left) / scale;
  const dy = (prevRect.top - nextRect.top) / scale;
  el.style.transition = 'none';
  el.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;
  void el.offsetWidth;
  el.style.transition = 'transform 0.34s cubic-bezier(0.2, 0.9, 0.25, 1)';
  el.style.transform = 'translate(0, 0) scale(1)';
  setTimeout(() => {
    el.style.transition = '';
    el.style.transform = '';
  }, 380);
}

export function victoryRain() {
  if (!effectsStage) return;
  for (let wave = 0; wave < 4; wave++) {
    const timer = setTimeout(() => {
      rainTimers.delete(timer);
      for (let i = 0; i < 18; i++) {
        const particle = document.createElement('div');
        particle.className = 'burst-particle';
        particle.style.left = `${120 + Math.random() * 1040}px`;
        particle.style.top = `${-10 + Math.random() * 50}px`;
        particle.style.background = ['#f3d494', '#e8a82e', '#fff3da', '#c84b31'][i % 4];
        particle.style.boxShadow = '0 0 10px #e8a82e';
        particle.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
        particle.style.setProperty('--dy', `${430 + Math.random() * 320}px`);
        particle.style.animationDuration = '1.9s';
        effectsStage.appendChild(particle);
        setTimeout(() => particle.remove(), 2000);
      }
    }, wave * 340);
    rainTimers.add(timer);
  }
}

export function shakeStage() {
  if (!effectsStage) return;
  effectsStage.classList.remove('stage-shake');
  void effectsStage.offsetWidth;
  effectsStage.classList.add('stage-shake');
  setTimeout(() => effectsStage.classList.remove('stage-shake'), 420);
}

// Centre banner: YOUR TURN, MADAME PROBATE MOVES, ECHO CHAIN x2, PROPHECY BROKEN.
export function showBanner(text, kind = '') {
  if (!effectsStage) return;
  let banner = effectsStage.querySelector('#banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'banner';
    effectsStage.appendChild(banner);
  }
  banner.className = kind ? `banner-${kind}` : '';
  banner.textContent = text;
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
}

// 40-60ms hit-stop feel + 2-4px micro shake via margins (stage transform is
// owned by fitStage scaling). Class removal restores exact coordinates.
export function hitStopShake() {
  if (!effectsStage) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  effectsStage.classList.remove('micro-shake');
  void effectsStage.offsetWidth;
  effectsStage.classList.add('micro-shake');
  setTimeout(() => effectsStage.classList.remove('micro-shake'), 140);
}

export function clearTransientEffects() {
  // Cancel pending victory-rain waves so confetti cannot leak into a rematch.
  for (const timer of rainTimers) clearTimeout(timer);
  rainTimers.clear();
  for (const run of soulFireRuns) {
    cancelAnimationFrame(run.raf);
    run.els.forEach((el) => el.remove());
  }
  soulFireRuns.clear();
  if (!effectsStage) return;
  effectsStage.classList.remove('micro-shake', 'stage-shake');
  effectsStage.style.marginLeft = '';
  effectsStage.style.marginTop = '';
  effectsStage.querySelectorAll('.floater, .burst-particle, .flying-echo, .echo-wisp, .echo-trail, .echo-spark-ring').forEach((el) => el.remove());
  effectsStage.querySelector('#banner')?.classList.remove('show');
}

