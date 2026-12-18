// cards.js — the card pool of THE DEAD PAY FORWARD: elements, creatures, spells, decks.
// Every name, number and picture seed here is original to this game.

// The four elements. Each is told apart by colour AND shape, never text alone:
// flame is a red triangle, wave a blue circle, leaf a green diamond,
// stone an amber square. The glyph is drawn as inline SVG by art.js.
export const ELEMENTS = {
  flame: { name: 'Flame', shape: 'triangle', hue: 14,  deep: '#7a1e05', mid: '#c33d0e', bright: '#ff8a3c', pale: '#ffd9a8' },
  wave:  { name: 'Wave',  shape: 'circle',   hue: 205, deep: '#0a2e5c', mid: '#1463b8', bright: '#3fb6ff', pale: '#bfe9ff' },
  leaf:  { name: 'Leaf',  shape: 'diamond',  hue: 130, deep: '#0d4423', mid: '#1d7a3a', bright: '#4ed97a', pale: '#c9f5d2' },
  stone: { name: 'Stone', shape: 'square',   hue: 42,  deep: '#4d3205', mid: '#96690f', bright: '#ffb52e', pale: '#ffe9b8' },
};

export const ELEMENT_KEYS = Object.keys(ELEMENTS);

// Which element feeds on which: a creature striking a foe of the element it
// feeds on deals +1 damage. Flame burns Leaf, Leaf drinks Wave,
// Wave wears Stone, Stone smothers Flame. Shown on the table as a ring.
export const FEEDS_ON = { flame: 'leaf', leaf: 'wave', wave: 'stone', stone: 'flame' };

// Rarity is read off the printed cost: legends (6+) wear a gold-foil frame,
// rares (4-5) a silver one. Pure presentation; the numbers do the balancing.
export function rarityOf(card) {
  return card.cost >= 6 ? 'legend' : card.cost >= 4 ? 'rare' : 'common';
}

// kind: 'creature' fights in a lane; 'spell' resolves at once.
// Keywords: guard — enemy strikes meant for your hero hit this creature first;
// swift — may strike on the turn it is played. onPlay: a small arrival gift.
export const CARD_POOL = [
  // Flame — fast, hungry, fragile.
  { id: 'cinder-imp',    name: 'Match Imp',    element: 'flame', kind: 'creature', cost: 1, atk: 2, hp: 1, art: 'imp',     text: 'Small. Loud. On fire.' },
  { id: 'ember-hound',   name: 'Grave Hound',   element: 'flame', kind: 'creature', cost: 2, atk: 3, hp: 2, art: 'hound',   text: 'It fetches what was buried.' },
  { id: 'pyre-phoenix',  name: 'Receipt Phoenix',  element: 'flame', kind: 'creature', cost: 5, atk: 6, hp: 4, art: 'phoenix', swift: true, text: 'Swift. Death, itemised.' },
  { id: 'cinder-titan',  name: 'Kiln Titan',  element: 'flame', kind: 'creature', cost: 7, atk: 8, hp: 8, art: 'titan',   text: 'The mountain learned to walk.' },
  { id: 'kindling-bolt', name: 'Final Notice', element: 'flame', kind: 'spell',    cost: 2, art: 'bolt',    target: 'any', text: 'Deal 3 damage to anything. Past due.' },

  // Wave — patient, mending, slippery.
  { id: 'mist-sprite',   name: 'Mist Sprite',   element: 'wave',  kind: 'creature', cost: 1, atk: 1, hp: 3, art: 'sprite',  onPlay: 'draw', text: 'Arrives: draw a card.' },
  { id: 'tide-serpent',  name: 'Tide Serpent',  element: 'wave',  kind: 'creature', cost: 3, atk: 3, hp: 4, art: 'serpent', onPlay: 'mend', text: 'Arrives: mend your hero 2.' },
  { id: 'frost-revenant',name: 'Frost Revenant',element: 'wave',  kind: 'creature', cost: 4, atk: 4, hp: 5, art: 'revenant',text: 'It remembers drowning.' },
  { id: 'renewing-rain', name: 'Renewing Rain', element: 'wave',  kind: 'spell',    cost: 3, art: 'rain',    target: 'none', text: 'Mend your hero 5. Draw a card.' },
  { id: 'undertow',      name: 'Undertow',      element: 'wave',  kind: 'spell',    cost: 2, art: 'wave',    target: 'enemyCreature', text: 'Return an enemy creature to its hand.' },

  // Leaf — growing walls and thorns.
  { id: 'thorn-cub',     name: 'Thorn Cub',     element: 'leaf',  kind: 'creature', cost: 2, atk: 2, hp: 3, art: 'cub',     guard: true, text: 'Guard. All thorns, no mercy.' },
  { id: 'grove-stag',    name: 'Grove Stag',    element: 'leaf',  kind: 'creature', cost: 4, atk: 4, hp: 5, art: 'stag',    text: 'Antlers older than the forest.' },
  { id: 'elder-treant',  name: 'Elder Treant',  element: 'leaf',  kind: 'creature', cost: 6, atk: 5, hp: 9, art: 'treant',  guard: true, text: 'Guard. It has seen your grandfather.' },
  { id: 'wild-growth',   name: 'Wild Growth',   element: 'leaf',  kind: 'spell',    cost: 2, art: 'sprout',  target: 'allyCreature', text: 'Give a friendly creature +2/+2.' },

  // Stone — slow, immovable, final.
  { id: 'pebble-golem',  name: 'Pebble Golem',  element: 'stone', kind: 'creature', cost: 2, atk: 1, hp: 5, art: 'golem',   guard: true, text: 'Guard. Mostly pebble. Entirely stubborn.' },
  { id: 'granite-ram',   name: 'Granite Ram',   element: 'stone', kind: 'creature', cost: 3, atk: 4, hp: 3, art: 'ram',     text: 'It headbutts cliffs for practice.' },
  { id: 'obsidian-colossus', name: 'Obsidian Colossus', element: 'stone', kind: 'creature', cost: 8, atk: 9, hp: 9, art: 'colossus', text: 'The last word, carved in black glass.' },
  { id: 'shatter',       name: 'Foreclosure',       element: 'stone', kind: 'spell',    cost: 3, art: 'crack',   target: 'enemyCreature', text: 'Deal 4 damage to an enemy creature. Seized.' },
  { id: 'runes-of-insight', name: 'Audit the Ledger', element: 'stone', kind: 'spell', cost: 2, art: 'runes', target: 'none', text: 'Draw 2 cards. Every echo accounted for.' },
  { id: 'last-will',   name: 'Last Will',    element: 'stone', kind: 'creature', cost: 3, atk: 2, hp: 5, art: 'will', guard: true, onDeath: 'draw', text: 'Guard. On death: draw a card. (And leave an echo.)' },
  { id: 'call-the-debt', name: 'Call the Debt', element: 'flame', kind: 'spell',  cost: 2, art: 'bolt', target: 'enemyCreature', text: 'Deal 2 damage +1 per echo spent. Collect.' },
  { id: 'haunted-ledger', name: 'Haunted Ledger', element: 'wave', kind: 'creature', cost: 3, atk: 2, hp: 4, art: 'will', haunt: true, text: 'Haunt: leaves TWO echoes when it falls.' },
  { id: 'estate-auction', name: 'Estate Auction', element: 'stone', kind: 'spell', cost: 4, art: 'crack', target: 'allEnemies', text: 'Deal 2 damage to every enemy creature. Everything must go.' },
];

export const CARD_BY_ID = Object.fromEntries(CARD_POOL.map((card) => [card.id, card]));

// One recipe for both duelists: cheap cards twice, legends once. 32 cards.
export const DECK_RECIPE = [
  ['cinder-imp', 2], ['ember-hound', 2], ['pyre-phoenix', 1], ['cinder-titan', 1], ['kindling-bolt', 2],
  ['mist-sprite', 2], ['tide-serpent', 2], ['frost-revenant', 1], ['renewing-rain', 1], ['undertow', 1],
  ['thorn-cub', 2], ['grove-stag', 2], ['elder-treant', 1], ['wild-growth', 1],
  ['pebble-golem', 2], ['granite-ram', 2], ['obsidian-colossus', 1], ['shatter', 1], ['runes-of-insight', 1], ['last-will', 1], ['call-the-debt', 1], ['haunted-ledger', 1], ['estate-auction', 1],
];

export function deckSize() {
  return DECK_RECIPE.reduce((sum, [, copies]) => sum + copies, 0);
}

// A fresh shuffled deck of card ids. rng is a function returning [0, 1).
export function buildDeck(rng) {
  const deck = [];
  for (const [id, copies] of DECK_RECIPE) {
    for (let i = 0; i < copies; i++) deck.push(id);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
