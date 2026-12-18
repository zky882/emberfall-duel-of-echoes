// art.js — inline SVG art: element glyphs, 26 distinct card illustrations, portraits, card back, wax seals.

import { ELEMENTS } from './cards.js';

export function elementGlyph(element, cls = 'glyph') {
  const e = ELEMENTS[element];
  const shapes = {
    triangle: '<path d="M50 8 L92 86 L8 86 Z"/>',
    circle:   '<circle cx="50" cy="50" r="40"/>',
    diamond:  '<path d="M50 4 L90 50 L50 96 L10 50 Z"/>',
    square:   '<rect x="12" y="12" width="76" height="76" rx="8"/>',
  };
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><g fill="${e.bright}" stroke="${e.pale}" stroke-width="5" stroke-linejoin="round">${shapes[e.shape]}</g></svg>`;
}

// 26 unique artwork silhouettes (200x150 view space), one per card art key.
const SILHOUETTES = {
  imp:         'M100 34 q10-16 24-18 q-4 12-12 18 q20 4 24 26 q3 20-10 34 l14 26 q-14 2-24-8 l-8 14 h-16 l-8-14 q-10 10-24 8 l14-26 q-13-14-10-34 q4-22 24-26 q-8-6-12-18 q14 2 24 18 Z',
  hound:       'M30 100 q-18-4-24-26 q16-2 28 8 q4-22 26-30 l10-26 q10 8 12 20 q24-8 42 4 l30-14 q4 18-12 30 q10 18 0 36 l8 24 h-17 l-11-22 q-24 8-46 0 l-9 22 h-17 l3-26 q-14-2-23 0 Z',
  phoenix:     'M100 58 q-8-34-44-48 q10 22 6 34 q-26-16-48-14 q18 14 20 30 q-14 0-24 8 q26 10 40 28 q6 22 28 34 l-6 14 q14-6 28-6 q14 0 28 6 l-6-14 q22-12 28-34 q14-18 40-28 q-10-8-24-8 q2-16 20-30 q-22-2-48 14 q-4-12 6-34 q-36 14-44 48 Z',
  titan:       'M76 30 q24-14 48 0 l8 26 q26 6 30 34 l10 40 h-20 l-8-30 q-2 22-12 34 l4 14 h-72 l4-14 q-10-12-12-34 l-8 30 h-20 l10-40 q4-28 30-34 Z',
  sprite:      'M100 22 q26 18 26 48 q0 34-26 52 q-26-18-26-52 q0-30 26-48 Z M74 66 q-34-20-52-8 q10 26 38 34 Z M126 66 q34-20 52-8 q-10 26-38 34 Z',
  serpent:     'M150 26 q22 6 20 28 q-2 20-26 26 q-34 8-40 30 q-5 20 16 26 l-8 12 q-34-8-34-40 q0-34 40-44 q26-6 24-22 q-1-10-12-14 Z M158 20 l16-12 q0 14-8 22 Z',
  revenant:    'M100 16 q34 10 36 48 l10 66 q-14-10-24 2 q-8-14-22-14 q-14 0-22 14 q-10-12-24-2 l10-66 q2-38 36-48 Z M66 74 q-24 6-34 26 q18 6 36-4 Z M134 74 q24 6 34 26 q-18 6-36-4 Z',
  cub:         'M62 40 q-16-18-32-14 q-2 18 12 30 q-16 14-12 40 q4 30 36 38 l-4 12 h76 l-4-12 q32-8 36-38 q4-26-12-40 q14-12 12-30 q-16-4-32 14 q-18-14-38-14 q-20 0-38 14 Z',
  stag:        'M118 44 q4-26 26-38 q0 18-10 28 q16-10 30-8 q-12 14-28 18 q10 10 8 26 l34 30 q6 22-6 38 l6 18 h-16 l-12-22 q-26 6-50-2 l-10 24 h-16 l6-30 q-20-14-20-40 q0-24 20-36 l8-24 q14 4 30 18 Z',
  treant:      'M100 10 q12 18 30 22 q22 4 28 24 q-16 6-30 2 q14 12 12 30 l22 26 q-12 8-26 2 l6 30 h-20 l-8-26 q-14 6-28 0 l-8 26 h-20 l6-30 q-14 6-26-2 l22-26 q-2-18 12-30 q-14 4-30-2 q6-20 28-24 q18-4 30-22 Z',
  golem:       'M70 34 h60 l10 30 h22 l6 44 h-24 l-6-28 q-2 26-10 40 l4 18 h-64 l4-18 q-8-14-10-40 l-6 28 h-24 l6-44 h22 Z',
  ram:         'M58 62 q-30-4-34-32 q24-10 40 8 q10-18 36-18 q26 0 36 18 q16-18 40-8 q-4 28-34 32 q16 14 12 38 q-4 26-30 34 l4 14 h-56 l4-14 q-26-8-30-34 q-4-24 12-38 Z',
  colossus:    'M84 18 h32 l10 24 q30 2 42 26 l14 52 h-22 l-12-38 q0 30-10 46 l6 20 h-88 l6-20 q-10-16-10-46 l-12 38 h-22 l14-52 q12-24 42-26 Z',
  bolt:        'M112 6 L52 86 h34 L74 144 L148 54 h-38 Z',
  rain:        'M56 74 q-26 2-28 24 q-2 20 24 22 h96 q24-2 24-22 q0-18-20-24 q-6-26-36-30 q-34-4-46 22 q-8-2-14 8 Z',
  wave:        'M22 118 q10-62 62-84 q44-18 76 8 q24 20 12 44 q-10 20-36 18 q-22-2-24-24 q-2-18 16-24 q-26-14-52 2 q-30 18-36 60 Z',
  sprout:      'M100 84 q-36 4-52-30 q38-8 52 30 Z M100 66 q36 4 52-30 q-38-8-52 30 Z',
  crack:       'M100 8 L88 48 L118 70 L92 104 L108 142 L84 108 L56 122 L78 84 L48 62 L80 44 Z',
  will:        'M58 14 h84 q10 0 10 10 v104 q0 10-10 10 h-84 q-10 0-10-10 v-104 q0-10 10-10 Z',
  runes:       'M40 118 L52 44 h34 l10 74 Z M104 118 L116 30 h34 l10 88 Z M72 118 L82 66 h28 l8 52 Z',
  // Distinct illustrations added for v4 (zero shared artwork across all 26 cards):
  ghostledger: 'M34 38 q33-14 66 4 q33-18 66-4 v70 q-33-12-66 6 q-33-18-66-6 Z M76 112 q10 20 24 24 q14-4 24-24 q-12 6-24 2 q-12 4-24-2 Z',
  summons:     'M54 16 h92 v88 l-46 32 l-46-32 Z',
  gavel:       'M58 26 l24-16 l42 54 l-24 16 Z M102 62 l54 44 l-12 14 l-54-44 Z M34 114 h96 v18 h-96 Z',
  sealbreak:   'M96 24 a44 44 0 0 0-10 86 l16-30 l-14-18 l14-24 Z M108 26 l-10 22 l14 18 l-16 32 a44 44 0 0 0 12-72 Z',
  quill:       'M156 16 q-54 18-88 68 l-16 42 l36-18 q46-24 68-92 Z M44 128 h104 v8 h-104 Z',
  scale:       'M94 24 h12 v94 h28 v12 h-68 v-12 h28 Z M40 46 h120 v8 h-120 Z M54 54 l-18 36 h36 Z M146 54 l-18 36 h36 Z',
};

const EYES = {
  imp: [[88, 66], [112, 66]], hound: [[96, 44]], phoenix: [[100, 66]],
  titan: [[88, 44], [112, 44]], sprite: [[88, 68], [112, 68]],
  serpent: [[156, 40]], revenant: [[86, 58], [114, 58]],
  cub: [[82, 82], [118, 82]], stag: [[128, 58]], treant: [[86, 66], [114, 66]],
  golem: [[86, 50], [114, 50]], ram: [[84, 76], [116, 76]],
  colossus: [[90, 34], [110, 34]], ghostledger: [[84, 64], [116, 64]],
};

// Element-specific engraved background texture (replaces identical dots across all cards).
function artPattern(element, e) {
  switch (element) {
    case 'flame':
      return `<g stroke="${e.pale}" stroke-width="1.4" opacity="0.24" fill="none">
        <path d="M12 114 Q48 80 30 34 M188 112 Q154 78 172 28 M60 120 Q80 86 68 54 M140 120 Q126 90 136 48"/>
      </g>`;
    case 'wave':
      return `<g stroke="${e.pale}" stroke-width="1.5" opacity="0.22" fill="none">
        <path d="M0 32 Q50 18 100 32 T200 32 M0 68 Q50 54 100 68 T200 68 M0 104 Q50 90 100 104 T200 104"/>
      </g>`;
    case 'leaf':
      return `<g stroke="${e.pale}" stroke-width="1.3" opacity="0.22" fill="none">
        <path d="M0 122 L66 56 M200 122 L134 56 M0 64 L52 12 M200 64 L148 12"/>
      </g>`;
    case 'stone':
    default:
      return `<g stroke="${e.pale}" stroke-width="1.2" opacity="0.20" fill="none">
        <path d="M16 24 H184 M16 54 H184 M16 84 H184 M16 112 H184 M100 10 V116"/>
      </g>`;
  }
}

function artExtras(art, e) {
  switch (art) {
    case 'will':
      return `<rect x="62" y="18" width="76" height="96" rx="5" fill="${e.pale}" opacity="0.92"/>
        ${[38, 56, 74].map((y) => `<path d="M74 ${y} h52" stroke="${e.deep}" stroke-width="4.5" stroke-linecap="round"/>`).join('')}
        <circle cx="118" cy="96" r="11" fill="#a81c14"/><path d="M112 96 l4 4 l8-9" stroke="#fff3da" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    case 'ghostledger':
      return `<path d="M100 42 v68" stroke="${e.pale}" stroke-width="3" opacity="0.8"/>
        <path d="M46 54 h42 M46 70 h38 M46 86 h34 M112 54 h42 M112 70 h38 M112 86 h30" stroke="${e.pale}" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
        <circle cx="144" cy="96" r="7" fill="#3eb2f7" opacity="0.85"/><circle cx="56" cy="98" r="5" fill="#c5e8ff" opacity="0.75"/>`;
    case 'summons':
      return `<path d="M66 32 h68 M66 48 h68 M66 64 h44" stroke="${e.pale}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
        <circle cx="100" cy="92" r="15" fill="#9e1b14" stroke="#ffd9b0" stroke-width="2.5"/>
        <path d="M93 85 l14 14 M107 85 l-14 14" stroke="#fff3da" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'gavel':
      return `<path d="M74 28 l34 44" stroke="${e.pale}" stroke-width="3" opacity="0.65"/>
        <path d="M44 102 l12-10 M120 102 l12-10 M82 96 v-12" stroke="${e.pale}" stroke-width="3" stroke-linecap="round" opacity="0.8"/>`;
    case 'sealbreak':
      return `<circle cx="100" cy="68" r="44" fill="none" stroke="${e.pale}" stroke-width="2" stroke-dasharray="6 5" opacity="0.55"/>
        <path d="M102 18 L86 58 L108 74 L92 122" stroke="#fff3da" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
    case 'quill':
      return `<path d="M150 22 Q108 56 60 118" stroke="${e.pale}" stroke-width="3" fill="none" opacity="0.85"/>
        <path d="M56 122 q16-6 36 0 t36 0" stroke="#fff3da" stroke-width="2.5" fill="none" opacity="0.8"/>`;
    case 'scale':
      return `<circle cx="100" cy="46" r="6" fill="${e.pale}"/>
        <path d="M36 90 q18 14 36 0 M128 90 q18 14 36 0" stroke="${e.pale}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    case 'titan':
      return `<path d="M78 84 h44 l-6 26 h-32 Z" fill="#ff7a2e" opacity="0.92"/>
        <path d="M88 104 q4-14 12-20 q8 6 12 20 q-12 6-24 0Z" fill="#ffd966"/>
        <path d="M64 58 l14 12 M136 58 l-14 12 M100 30 v18" stroke="#ffb27a" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="58" cy="96" r="4" fill="#ffd9b0"/><circle cx="142" cy="96" r="4" fill="#ffd9b0"/>`;
    case 'colossus':
      return `<rect x="84" y="66" width="32" height="32" rx="4" fill="none" stroke="#ffe9b0" stroke-width="4"/>
        <path d="M100 74 l8 8 l-8 8 l-8-8Z" fill="#ffe9b0"/>
        <path d="M58 52 l18 14 M142 52 l-18 14 M72 118 l12-16 M128 118 l-12-16" stroke="#d8c9a3" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M84 18 h32 M78 44 h44" stroke="#d8c9a3" stroke-width="3" opacity="0.8"/>`;
    case 'golem':
      return `<path d="M74 66 h52 M86 92 h28" stroke="#ffe9b0" stroke-width="3.5" stroke-linecap="round" opacity="0.85"/>
        <circle cx="100" cy="80" r="6" fill="#ffe9b0"/>`;
    case 'phoenix':
      return `<path d="M100 66 q-6 26 0 48 q6-22 0-48Z" fill="#ffd966"/>
        <path d="M52 62 q28 10 40 30 M148 62 q-28 10-40 30" stroke="#ffb27a" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    case 'treant':
      return `<path d="M100 34 v54 M100 56 l-24-16 M100 56 l24-16 M84 118 h32" stroke="#b7e4a8" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="62" cy="42" r="4" fill="#d8ffb0"/><circle cx="138" cy="42" r="4" fill="#d8ffb0"/><circle cx="100" cy="26" r="4" fill="#d8ffb0"/>`;
    case 'sprite':
      return `<path d="M100 40 q10 18 0 44 q-10-26 0-44Z" fill="#c5e8ff" opacity="0.9"/>
        <circle cx="66" cy="96" r="3.5" fill="#c5e8ff"/><circle cx="134" cy="96" r="3.5" fill="#c5e8ff"/>`;
    case 'serpent':
      return `<path d="M96 84 q22 6 34-8 M84 108 q24 8 44-4" stroke="#c5e8ff" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.85"/>`;
    case 'imp':
      return `<path d="M84 96 q16 10 32 0" stroke="#ffd9b0" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <circle cx="100" cy="82" r="5" fill="#ffd966"/>`;
    case 'rain':
      return [60, 92, 124, 152].map((x) => `<path d="M${x} 126 l-6 16" stroke="${e.bright}" stroke-width="5" stroke-linecap="round"/>`).join('');
    case 'sprout':
      return `<path d="M100 138 q0-44 0-72" stroke="${e.deep}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

export function cardArt(card) {
  const e = ELEMENTS[card.element];
  const glyphShape = {
    triangle: '<path d="M100 8 L160 112 L40 112 Z"/>',
    circle:   '<circle cx="100" cy="61" r="50"/>',
    diamond:  '<path d="M100 4 L156 61 L100 118 L44 61 Z"/>',
    square:   '<rect x="50" y="12" width="100" height="100" rx="10"/>',
  }[e.shape];
  const body = SILHOUETTES[card.art] ?? SILHOUETTES.imp;
  const eyes = (EYES[card.art] ?? [])
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${e.bright}" opacity="0.52"/><circle cx="${x}" cy="${y}" r="4.2" fill="${e.pale}"/>`)
    .join('');
  return `<svg class="card-art-svg" viewBox="0 0 200 122" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="200" height="122" fill="${e.mid}"/>
    <rect width="200" height="122" fill="url(#sky-${card.element})"/>
    ${artPattern(card.element, e)}
    <g fill="${e.pale}" opacity="0.16">${glyphShape}</g>
    <ellipse cx="100" cy="113" rx="60" ry="7" fill="${e.deep}" opacity="0.55"/>
    <g transform="translate(0,-14)">
      <g transform="translate(-3,-3)" fill="${e.bright}" opacity="0.82"><path d="${body}"/></g>
      <g fill="${e.deep}"><path d="${body}"/></g>
      ${artExtras(card.art, e)}${eyes}
    </g>
    <rect x="3" y="3" width="194" height="116" rx="3" fill="none" stroke="${e.pale}" stroke-width="1" opacity="0.32"/>
  </svg>`;
}

export function artDefs() {
  const gradients = Object.entries(ELEMENTS).map(([key, e]) => `
    <linearGradient id="sky-${key}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${e.bright}" stop-opacity="0.5"/>
      <stop offset="0.55" stop-color="${e.mid}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${e.deep}" stop-opacity="0.8"/>
    </linearGradient>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${gradients}</defs></svg>`;
}

// Portraits for The Executor (player) and Madame Probate (probate).
export function heroPortrait(side) {
  if (side === 'player') {
    return `<svg class="portrait-svg" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47" fill="#2c150c" stroke="#c89b4f" stroke-width="3"/>
      <path d="M50 13 q26 8 28 38 l6 35 h-68 l6-35 q2-30 28-38 Z" fill="#6b1d0d"/>
      <path d="M50 25 q17 6 18 26 q1 18-18 26 q-19-8-18-26 q1-20 18-26 Z" fill="#1e0c06"/>
      <circle cx="42" cy="50" r="3.2" fill="#fae4b4"/><circle cx="58" cy="50" r="3.2" fill="#fae4b4"/>
      <circle cx="50" cy="74" r="7.5" fill="#9e1b14" stroke="#f3d494" stroke-width="1.8"/>
      <path d="M47 74 h6 M50 71 v6" stroke="#fff3da" stroke-width="1.6"/>
    </svg>`;
  }
  return `<svg class="portrait-svg" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" fill="#121826" stroke="#7fb3dc" stroke-width="3"/>
    <path d="M50 10 q28 10 30 42 l4 34 h-68 l4-34 q2-32 30-42 Z" fill="#1c273d"/>
    <ellipse cx="50" cy="48" rx="17" ry="23" fill="#e8e2d5"/>
    <circle cx="50" cy="39" r="6" fill="none" stroke="#145a9e" stroke-width="2.2"/>
    <circle cx="50" cy="39" r="2.6" fill="#0a294d"/>
    <path d="M40 58 q10 5 20 0" stroke="#5a6c85" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M72 22 L62 66" stroke="#c89b4f" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M50 75 l7 10 h-14 Z" fill="#3eb2f7"/>
  </svg>`;
}

export function cardBack() {
  return `<svg class="card-back-svg" viewBox="0 0 100 140" aria-hidden="true">
    <rect x="3" y="3" width="94" height="134" rx="8" fill="#1f1611" stroke="#9e763a" stroke-width="2"/>
    <rect x="9" y="9" width="82" height="122" rx="5" fill="#182b24" stroke="#c89b4f" stroke-width="1.5"/>
    <circle cx="50" cy="70" r="26" fill="none" stroke="#c89b4f" stroke-width="1.5" opacity="0.75"/>
    <circle cx="50" cy="70" r="14" fill="#8f1b14" stroke="#f3d494" stroke-width="1.4"/>
    <path d="M50 61 l6 12 h-12 Z" fill="#fae4b4"/>
    <circle cx="50" cy="32" r="5" fill="#3eb2f7"/>
    <path d="M82 70 l-7 9 l-7-9 l7-9 Z" fill="#49cc72"/>
    <rect x="12" y="65" width="10" height="10" rx="2" fill="#e8a82e"/>
    <path d="M50 100 l6 11 h-12 Z" fill="#ff8538"/>
  </svg>`;
}

// Scalloped crimson wax seal for settlement grade and notary stamps.
export function waxSealSvg(letter, muted = false) {
  const fill = muted ? '#3b3733' : '#9e1b14';
  const rim = muted ? '#6b655e' : '#d6412b';
  const inner = muted ? '#292623' : '#73110c';
  const ink = muted ? '#d6cfc4' : '#fff2d2';
  return `<svg class="wax-seal-svg" viewBox="0 0 120 120" aria-hidden="true">
    <path d="M60 4 C70 2 74 10 83 11 C92 12 94 21 101 27 C108 33 105 42 110 50 C115 58 111 66 111 75 C111 84 103 87 99 95 C95 103 86 102 79 108 C72 114 63 110 54 113 C45 116 39 108 30 107 C21 106 19 97 13 91 C7 85 11 76 7 68 C3 60 9 52 9 43 C9 34 17 31 22 23 C27 15 35 16 42 10 C49 4 53 6 60 4 Z" fill="${fill}" stroke="${rim}" stroke-width="2.5"/>
    <circle cx="60" cy="59" r="39" fill="${inner}" stroke="${rim}" stroke-width="2" stroke-dasharray="3 2"/>
    <circle cx="60" cy="59" r="33" fill="none" stroke="${ink}" stroke-width="1.2" opacity="0.55"/>
    <text x="60" y="74" text-anchor="middle" font-family="Georgia, serif" font-size="44" font-weight="bold" fill="${ink}">${letter}</text>
  </svg>`;
}
