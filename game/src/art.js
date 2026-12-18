// art.js — every picture in THE DEAD PAY FORWARD is drawn here as inline SVG: element
// glyphs (colour + shape), creature silhouettes, spell emblems, hero
// portraits and the card back. No image files, no network, all original.

import { ELEMENTS } from './cards.js';

// The element glyph itself: flame triangle, wave circle, leaf diamond,
// stone square. Used on cards, echo orbs, intent ghost and the title ring.
export function elementGlyph(element, cls = 'glyph') {
  const e = ELEMENTS[element];
  const shapes = {
    triangle: '<path d="M50 8 L92 86 L8 86 Z"/>',
    circle: '<circle cx="50" cy="50" r="40"/>',
    diamond: '<path d="M50 4 L90 50 L50 96 L10 50 Z"/>',
    square: '<rect x="12" y="12" width="76" height="76" rx="8"/>',
  };
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><g fill="${e.bright}" stroke="${e.pale}" stroke-width="5" stroke-linejoin="round">${shapes[e.shape]}</g></svg>`;
}

// Silhouette paths in a 200x150 box, one per card art key. Each is drawn
// twice: a bright rim offset up-left, then the deep body over it.
const SILHOUETTES = {
  imp: 'M100 34 q10-16 24-18 q-4 12-12 18 q20 4 24 26 q3 20-10 34 l14 26 q-14 2-24-8 l-8 14 h-16 l-8-14 q-10 10-24 8 l14-26 q-13-14-10-34 q4-22 24-26 q-8-6-12-18 q14 2 24 18 Z',
  hound: 'M30 100 q-18-4-24-26 q16-2 28 8 q4-22 26-30 l10-26 q10 8 12 20 q24-8 42 4 l30-14 q4 18-12 30 q10 18 0 36 l8 24 h-17 l-11-22 q-24 8-46 0 l-9 22 h-17 l3-26 q-14-2-23-0 Z',
  phoenix: 'M100 58 q-8-34-44-48 q10 22 6 34 q-26-16-48-14 q18 14 20 30 q-14 0-24 8 q26 10 40 28 q6 22 28 34 l-6 14 q14-6 28-6 q14 0 28 6 l-6-14 q22-12 28-34 q14-18 40-28 q-10-8-24-8 q2-16 20-30 q-22-2-48 14 q-4-12 6-34 q-36 14-44 48 Z',
  titan: 'M76 30 q24-14 48 0 l8 26 q26 6 30 34 l10 40 h-20 l-8-30 q-2 22-12 34 l4 14 h-72 l4-14 q-10-12-12-34 l-8 30 h-20 l10-40 q4-28 30-34 Z',
  sprite: 'M100 22 q26 18 26 48 q0 34-26 52 q-26-18-26-52 q0-30 26-48 Z M74 66 q-34-20-52-8 q10 26 38 34 Z M126 66 q34-20 52-8 q-10 26-38 34 Z',
  serpent: 'M150 26 q22 6 20 28 q-2 20-26 26 q-34 8-40 30 q-5 20 16 26 l-8 12 q-34-8-34-40 q0-34 40-44 q26-6 24-22 q-1-10-12-14 Z M158 20 l16-12 q0 14-8 22 Z',
  revenant: 'M100 16 q34 10 36 48 l10 66 q-14-10-24 2 q-8-14-22-14 q-14 0-22 14 q-10-12-24-2 l10-66 q2-38 36-48 Z M66 74 q-24 6-34 26 q18 6 36-4 Z M134 74 q24 6 34 26 q-18 6-36-4 Z',
  cub: 'M62 40 q-16-18-32-14 q-2 18 12 30 q-16 14-12 40 q4 30 36 38 l-4 12 h76 l-4-12 q32-8 36-38 q4-26-12-40 q14-12 12-30 q-16-4-32 14 q-18-14-38-14 q-20 0-38 14 Z',
  stag: 'M118 44 q4-26 26-38 q0 18-10 28 q16-10 30-8 q-12 14-28 18 q10 10 8 26 l34 30 q6 22-6 38 l6 18 h-16 l-12-22 q-26 6-50-2 l-10 24 h-16 l6-30 q-20-14-20-40 q0-24 20-36 l8-24 q14 4 30 18 Z',
  treant: 'M100 10 q12 18 30 22 q22 4 28 24 q-16 6-30 2 q14 12 12 30 l22 26 q-12 8-26 2 l6 30 h-20 l-8-26 q-14 6-28 0 l-8 26 h-20 l6-30 q-14 6-26-2 l22-26 q-2-18 12-30 q-14 4-30-2 q6-20 28-24 q18-4 30-22 Z',
  golem: 'M70 34 h60 l10 30 h22 l6 44 h-24 l-6-28 q-2 26-10 40 l4 18 h-64 l4-18 q-8-14-10-40 l-6 28 h-24 l6-44 h22 Z',
  ram: 'M58 62 q-30-4-34-32 q24-10 40 8 q10-18 36-18 q26 0 36 18 q16-18 40-8 q-4 28-34 32 q16 14 12 38 q-4 26-30 34 l4 14 h-56 l4-14 q-26-8-30-34 q-4-24 12-38 Z',
  colossus: 'M84 18 h32 l10 24 q30 2 42 26 l14 52 h-22 l-12-38 q0 30-10 46 l6 20 h-88 l6-20 q-10-16-10-46 l-12 38 h-22 l14-52 q12-24 42-26 Z',
  bolt: 'M112 6 L52 86 h34 L74 144 L148 54 h-38 Z',
  rain: 'M56 74 q-26 2-28 24 q-2 20 24 22 h96 q24-2 24-22 q0-18-20-24 q-6-26-36-30 q-34-4-46 22 q-8-2-14 8 Z',
  wave: 'M22 118 q10-62 62-84 q44-18 76 8 q24 20 12 44 q-10 20-36 18 q-22-2-24-24 q-2-18 16-24 q-26-14-52 2 q-30 18-36 60 Z',
  sprout: 'M100 140 q0-44 0-74 M100 84 q-36 4-52-30 q38-8 52 30 Z M100 66 q36 4 52-30 q-38-8-52 30 Z',
  crack: 'M100 8 L88 48 L118 70 L92 104 L108 142 L84 108 L56 122 L78 84 L48 62 L80 44 Z',
  will: 'M58 14 h84 q10 0 10 10 v104 q0 10-10 10 h-84 q-10 0-10-10 v-104 q0-10 10-10 Z M66 44 h68 M66 66 h68 M66 88 h44 M118 104 l10 10 l20-22 l8 8 l-28 30 l-18-18 Z',
  runes: 'M40 118 L52 44 h34 l10 74 Z M104 118 L116 30 h34 l10 88 Z M72 118 L82 66 h28 l8 52 Z',
};

// Glowing eye positions per creature, so the silhouettes feel alive.
const EYES = {
  imp: [[88, 66], [112, 66]], hound: [[96, 44]], phoenix: [[100, 66]],
  titan: [[88, 44], [112, 44]], sprite: [[88, 68], [112, 68]],
  serpent: [[156, 40]], revenant: [[86, 58], [114, 58]],
  cub: [[82, 82], [118, 82]], stag: [[128, 58]], treant: [[86, 66], [114, 66]],
  golem: [[86, 50], [114, 50]], ram: [[84, 76], [116, 76]],
  colossus: [[90, 34], [110, 34]],
};

// The illustration panel of a card: element-coloured sky, a huge pale glyph
// behind, drifting motes, and the creature or emblem in front.
export function cardArt(card) {
  const e = ELEMENTS[card.element];
  const glyphShape = {
    triangle: '<path d="M100 6 L164 114 L36 114 Z"/>',
    circle: '<circle cx="100" cy="62" r="52"/>',
    diamond: '<path d="M100 2 L158 62 L100 120 L42 62 Z"/>',
    square: '<rect x="48" y="10" width="104" height="104" rx="10"/>',
  }[e.shape];
  const motes = [[26, 30], [172, 24], [156, 118], [38, 122], [100, 14], [182, 74], [16, 80]]
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${2 + (i % 3)}" fill="${e.pale}" opacity="${0.35 + (i % 3) * 0.2}"/>`)
    .join('');
  const body = SILHOUETTES[card.art] ?? SILHOUETTES.imp;
  const eyes = (EYES[card.art] ?? [])
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${e.bright}" opacity="0.5"/><circle cx="${x}" cy="${y}" r="4.6" fill="${e.pale}"/>`)
    .join('');
  const extras = card.art === 'will'
    ? `<rect x="62" y="18" width="76" height="96" rx="6" fill="${e.pale}" opacity="0.92"/>
       ${[38, 56, 74].map((y) => `<path d="M74 ${y} h52" stroke="${e.deep}" stroke-width="5" stroke-linecap="round"/>`).join('')}
       <circle cx="118" cy="96" r="11" fill="#c21807"/><path d="M112 96 l4 4 l8-9" stroke="#fff3da" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
    : card.art === 'rain'
    ? [60, 92, 124, 152].map((x) => `<path d="M${x} 128 l-6 16" stroke="${e.bright}" stroke-width="5" stroke-linecap="round"/>`).join('')
    : card.art === 'sprout'
      ? `<path d="M100 140 q0-44 0-74" stroke="${e.deep}" stroke-width="9" fill="none" stroke-linecap="round"/>`
      : '';
  return `<svg class="card-art-svg" viewBox="0 0 200 122" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="200" height="122" fill="${e.mid}"/>
    <rect width="200" height="122" fill="url(#sky-${card.element})"/>
    <g fill="${e.pale}" opacity="0.20">${glyphShape}</g>
    ${motes}
    <ellipse cx="100" cy="114" rx="62" ry="7" fill="${e.deep}" opacity="0.55"/>
    <g transform="translate(0,-15)">
      <g transform="translate(-3,-4)" fill="${e.bright}" opacity="0.85"><path d="${body}"/></g>
      <g fill="${e.deep}"><path d="${body}"/></g>
      ${extras}${eyes}
    </g>
  </svg>`;
}

// Shared gradient defs, injected once into the page by render.js.
export function artDefs() {
  const gradients = Object.entries(ELEMENTS).map(([key, e]) => `
    <linearGradient id="sky-${key}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${e.bright}" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="${e.mid}" stop-opacity="0.05"/>
      <stop offset="1" stop-color="${e.deep}" stop-opacity="0.75"/>
    </linearGradient>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${gradients}</defs></svg>`;
}

// The two duelists' portraits: the The Executor (you) and the Madame Probate.
export function heroPortrait(side) {
  if (side === 'player') {
    return `<svg class="portrait-svg" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="48" fill="#3a1408"/>
      <circle cx="50" cy="50" r="48" fill="none" stroke="#ffb52e" stroke-width="3"/>
      <path d="M50 14 q26 8 28 38 l6 34 h-68 l6-34 q2-30 28-38 Z" fill="#7a1e05"/>
      <path d="M50 26 q17 6 18 26 q1 18-18 26 q-19-8-18-26 q1-20 18-26 Z" fill="#2a0d04"/>
      <circle cx="42" cy="52" r="3.4" fill="#ffd9a8"/><circle cx="58" cy="52" r="3.4" fill="#ffd9a8"/>
      <path d="M50 62 q7 9 0 16 q-7-7 0-16 Z" fill="#ff8a3c"/>
    </svg>`;
  }
  return `<svg class="portrait-svg" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="#101826"/>
    <circle cx="50" cy="50" r="48" fill="none" stroke="#3fb6ff" stroke-width="3"/>
    <path d="M50 10 q28 10 30 42 l4 34 h-68 l4-34 q2-32 30-42 Z" fill="#1b2a44"/>
    <ellipse cx="50" cy="48" rx="17" ry="24" fill="#d8e6f5"/>
    <circle cx="50" cy="38" r="5" fill="#1463b8"/><circle cx="50" cy="38" r="2.2" fill="#0a2e5c"/>
    <path d="M38 58 q12 7 24 0" stroke="#5b7ba6" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M50 76 l7 10 h-14 Z" fill="#3fb6ff"/>
  </svg>`;
}

// The card back: four element glyphs ringed around a single ember.
export function cardBack() {
  return `<svg class="card-back-svg" viewBox="0 0 100 140" aria-hidden="true">
    <rect x="3" y="3" width="94" height="134" rx="9" fill="#0e2e27"/>
    <rect x="9" y="9" width="82" height="122" rx="7" fill="none" stroke="#c9973f" stroke-width="2"/>
    <circle cx="50" cy="70" r="27" fill="none" stroke="#c9973f" stroke-width="1.6" opacity="0.7"/>
    <path d="M50 52 l13 24 h-26 Z" fill="#ff8a3c"/>
    <circle cx="50" cy="34" r="6" fill="#3fb6ff"/>
    <path d="M82 70 l-8 11 l-8-11 l8-11 Z" fill="#4ed97a"/>
    <rect x="12" y="64" width="12" height="12" rx="2" fill="#ffb52e"/>
    <path d="M50 96 q8 10 0 20 q-8-10 0-20 Z" fill="#ffd9a8"/>
  </svg>`;
}
