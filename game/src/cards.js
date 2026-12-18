// cards.js — elements, 26-card pool (including 3 Probate exclusives), spell effects, and deck recipes.

export const ELEMENTS = {
  flame: { name: 'Flame', shape: 'triangle', hue: 14,  deep: '#6b1804', mid: '#b8370c', bright: '#ff8538', pale: '#ffd9b0' },
  wave:  { name: 'Wave',  shape: 'circle',   hue: 205, deep: '#0a294d', mid: '#145a9e', bright: '#3eb2f7', pale: '#c5e8ff' },
  leaf:  { name: 'Leaf',  shape: 'diamond',  hue: 132, deep: '#0f3c20', mid: '#1f6e39', bright: '#49cc72', pale: '#c8f2d1' },
  stone: { name: 'Stone', shape: 'square',   hue: 40,  deep: '#472e06', mid: '#8c6112', bright: '#e8a82e', pale: '#fae4b4' },
};

export const ELEMENT_KEYS = Object.keys(ELEMENTS);

// Cyclic advantage: striking the next element in the ring deals +1 damage.
export const FEEDS_ON = { flame: 'leaf', leaf: 'wave', wave: 'stone', stone: 'flame' };

export function rarityOf(card) {
  return card.cost >= 6 ? 'legend' : card.cost >= 4 ? 'rare' : 'common';
}

// Compute a spell's scaled value from its declarative effect spec.
export function spellValue(card, spent) {
  const eff = card.effect;
  if (!eff) return 0;
  const used = eff.cap != null ? Math.min(spent, eff.cap) : spent;
  return eff.base + used * (eff.perEcho ?? 0);
}

// One-line readout of what spending echoes adds to a card.
export function spellPayoffText(card, spent) {
  const eff = card.effect;
  if (!eff) return '';
  const base = eff.base;
  const val = spellValue(card, spent);
  switch (eff.type) {
    case 'damage':      return `DEALS ${base}→${val} DMG`;
    case 'aoeDamage':   return val > base ? `ALL FOES ${base}→${val} DMG` : `ALL FOES ${val} DMG`;
    case 'buff':        return `+${base}/+${base} → +${val}/+${val}`;
    case 'bounce':      return val > 0 ? `BOUNCE + ${val} HERO DMG` : 'BOUNCE FOE';
    case 'mendDraw':    return `MEND ${base}→${val} + DRAW 1`;
    case 'draw':        return val > base ? `DRAW ${base}→${val} CARDS` : `DRAW ${val} CARDS`;
    case 'stealEcho':   return `STEAL ${val} ECHO${val > 1 ? 'ES' : ''}`;
    case 'codicil':     return `MEND ${base}→${val} + DRAW 1`;
    default:            return '';
  }
}

export const CARD_POOL = [
  // Flame — fast debts, scorched paper, high leverage.
  { id: 'match-imp',        name: 'Match Imp',         element: 'flame', kind: 'creature', cost: 1, atk: 2, hp: 1, art: 'imp',         flavor: 'Struck once. Billed twice.', text: 'Struck once. Billed twice.' },
  { id: 'grave-hound',      name: 'Grave Hound',       element: 'flame', kind: 'creature', cost: 2, atk: 3, hp: 2, art: 'hound',       flavor: 'Fetches deeds from buried vaults.', text: 'Fetches deeds from buried vaults.' },
  { id: 'receipt-phoenix',  name: 'Receipt Phoenix',   element: 'flame', kind: 'creature', cost: 5, atk: 6, hp: 4, art: 'phoenix',     swift: true, rules: 'Strikes the round it arrives.', flavor: 'Ashes itemized in full.', text: 'Strikes the round it arrives. Ashes itemized in full.' },
  { id: 'kiln-titan',       name: 'Kiln Titan',        element: 'flame', kind: 'creature', cost: 7, atk: 8, hp: 8, art: 'titan',       rules: 'Feed Flame echoes: −1 toll, +1 ATK each.', text: 'Feed Flame echoes: −1 toll, +1 ATK each. Forged from melted estate seals.' },
  { id: 'final-notice',     name: 'Final Notice',      element: 'flame', kind: 'spell',    cost: 2, art: 'bolt',    target: 'any',           effect: { type: 'damage', base: 3, perEcho: 1 }, rules: 'Deal 3 (+1/echo) to a creature or a hero.', text: 'Deal 3 (+1/echo) to a creature or a hero.' },
  { id: 'call-the-debt',    name: 'Call the Debt',     element: 'flame', kind: 'spell',    cost: 2, art: 'summons', target: 'enemyCreature', effect: { type: 'damage', base: 2, perEcho: 2 }, rules: 'Deal 2 (+2/echo) to a foe.', text: 'Deal 2 (+2/echo) to a foe.' },

  // Wave — ink, tide, haunting echoes.
  { id: 'mist-sprite',      name: 'Mist Sprite',       element: 'wave',  kind: 'creature', cost: 1, atk: 1, hp: 3, art: 'sprite',      onPlay: 'draw', rules: 'Arrives: draw a card.', text: 'Arrives: draw a card.' },
  { id: 'tide-serpent',     name: 'Tide Serpent',      element: 'wave',  kind: 'creature', cost: 3, atk: 3, hp: 4, art: 'serpent',     onPlay: 'mend', rules: 'Arrives: mend your hero 2.', text: 'Arrives: mend your hero 2.' },
  { id: 'haunted-ledger',   name: 'Haunted Ledger',    element: 'wave',  kind: 'creature', cost: 3, atk: 2, hp: 4, art: 'ghostledger', haunt: true, rules: 'Death: 2 echoes. Execute: 3.', text: 'Death: 2 echoes. Execute: 3.' },
  { id: 'frost-revenant',   name: 'Frost Revenant',    element: 'wave',  kind: 'creature', cost: 4, atk: 4, hp: 5, art: 'revenant',    flavor: 'Drowned holding the deed.', text: 'Drowned holding the deed.' },
  { id: 'undertow',         name: 'Undertow',          element: 'wave',  kind: 'spell',    cost: 2, art: 'wave',    target: 'enemyCreature', effect: { type: 'bounce', base: 0, perEcho: 1 }, rules: 'Bounce a foe (+1 hero dmg/echo).', text: 'Bounce a foe (+1 hero dmg/echo).' },
  { id: 'renewing-rain',    name: 'Renewing Rain',     element: 'wave',  kind: 'spell',    cost: 3, art: 'rain',    target: 'none',          effect: { type: 'mendDraw', base: 5, perEcho: 1, draw: 1 }, rules: 'Mend 5 (+1/echo). Draw 1.', text: 'Mend 5 (+1/echo). Draw 1.' },

  // Leaf — living hedgerows and heirloom wards.
  { id: 'thorn-cub',        name: 'Thorn Cub',         element: 'leaf',  kind: 'creature', cost: 2, atk: 2, hp: 3, art: 'cub',         guard: true, rules: 'Intercepts strikes aimed at your hero.', flavor: 'Briar of the boundary.', text: 'Intercepts strikes aimed at your hero. Briar of the boundary.' },
  { id: 'grove-stag',       name: 'Grove Stag',        element: 'leaf',  kind: 'creature', cost: 4, atk: 4, hp: 5, art: 'stag',        flavor: 'Antlers older than the title.', text: 'Antlers older than the title.' },
  { id: 'elder-treant',     name: 'Elder Treant',      element: 'leaf',  kind: 'creature', cost: 6, atk: 5, hp: 9, art: 'treant',      guard: true, rules: 'Intercepts strikes aimed at your hero.', flavor: 'Witness to three wills.', text: 'Intercepts strikes aimed at your hero. Witness to three wills.' },
  { id: 'wild-growth',      name: 'Wild Growth',       element: 'leaf',  kind: 'spell',    cost: 2, art: 'sprout',  target: 'allyCreature',  effect: { type: 'buff', base: 2, perEcho: 1 }, rules: 'Give an ally +2/+2 (+1/echo).', text: 'Give an ally +2/+2 (+1/echo).' },

  // Stone — vaults, liens, foreclosure.
  { id: 'pebble-golem',     name: 'Pebble Golem',      element: 'stone', kind: 'creature', cost: 2, atk: 1, hp: 5, art: 'golem',       guard: true, rules: 'Intercepts strikes aimed at your hero.', flavor: 'Boundary marker, unmoved.', text: 'Intercepts strikes aimed at your hero. Boundary marker, unmoved.' },
  { id: 'granite-ram',      name: 'Granite Ram',       element: 'stone', kind: 'creature', cost: 3, atk: 4, hp: 3, art: 'ram',         flavor: 'Breaks sealed vaults on notice.', text: 'Breaks sealed vaults on notice.' },
  { id: 'last-will',        name: 'Last Will',         element: 'stone', kind: 'creature', cost: 3, atk: 2, hp: 5, art: 'will',        guard: true, onDeath: 'draw', rules: 'Death: draw 1, plus its echo.', text: 'Death: draw 1, plus its echo.' },
  { id: 'obsidian-colossus',name: 'Obsidian Colossus', element: 'stone', kind: 'creature', cost: 8, atk: 9, hp: 9, art: 'colossus',    rules: 'Feed Stone echoes: −1 toll, +1 ATK each.', text: 'Feed Stone echoes: −1 toll, +1 ATK each. Final clause, carved in slate.' },
  { id: 'foreclosure',      name: 'Foreclosure',       element: 'stone', kind: 'spell',    cost: 3, art: 'crack',   target: 'enemyCreature', effect: { type: 'damage', base: 4, perEcho: 1 }, rules: 'Deal 4 (+1/echo) to a foe.', text: 'Deal 4 (+1/echo) to a foe.' },
  { id: 'audit-ledger',     name: 'Audit the Ledger',  element: 'stone', kind: 'spell',    cost: 2, art: 'runes',   target: 'none',          effect: { type: 'draw', base: 2, perEcho: 1, cap: 1 }, rules: 'Draw 2 (+1 max with echo).', text: 'Draw 2 (+1 max with echo).' },
  { id: 'estate-auction',   name: 'Estate Auction',    element: 'stone', kind: 'spell',    cost: 4, art: 'gavel',   target: 'allEnemies',    effect: { type: 'aoeDamage', base: 2, perEcho: 1, cap: 1 }, rules: 'Deal 2 (+1 max with echo) to all foes.', text: 'Deal 2 (+1 max with echo) to all foes.' },

  // Madame Probate exclusives — asymmetric counterplay against the Executor.
  { id: 'contested-will',   name: 'Contested Will',    element: 'wave',  kind: 'spell',    cost: 3, art: 'sealbreak', target: 'none', probateOnly: true, effect: { type: 'stealEcho', base: 1, perEcho: 1, cap: 1 }, rules: 'Steal 1 echo (+1 w/ echo), or draw.', text: 'Steal 1 echo (+1 w/ echo), or draw.' },
  { id: 'codicil',          name: 'Codicil',           element: 'stone', kind: 'spell',    cost: 3, art: 'quill',     target: 'none', probateOnly: true, effect: { type: 'codicil', base: 2, perEcho: 1, draw: 1 }, rules: 'Mend 2 (+1/echo), draw 1.', text: 'Mend 2 (+1/echo), draw 1.' },
  { id: 'probate-fee',      name: 'Probate Fee',       element: 'flame', kind: 'creature', cost: 3, atk: 2, hp: 4, art: 'scale', probateOnly: true, feeAura: true, rules: 'When you Execute, she mends 2.', text: 'When you Execute, she mends 2.' },
];

export const CARD_BY_ID = Object.fromEntries(CARD_POOL.map((card) => [card.id, card]));

// 32-card Executor deck.
export const PLAYER_DECK_RECIPE = [
  ['match-imp', 2], ['grave-hound', 2], ['receipt-phoenix', 1], ['kiln-titan', 1], ['final-notice', 2], ['call-the-debt', 1],
  ['mist-sprite', 2], ['tide-serpent', 2], ['haunted-ledger', 1], ['frost-revenant', 1], ['renewing-rain', 1], ['undertow', 1],
  ['thorn-cub', 2], ['grove-stag', 2], ['elder-treant', 1], ['wild-growth', 1],
  ['pebble-golem', 2], ['granite-ram', 2], ['last-will', 1], ['obsidian-colossus', 1], ['foreclosure', 1], ['audit-ledger', 1], ['estate-auction', 1],
];

// 32-card Madame Probate deck: swaps 3 shared cards for her 3 probate exclusives.
export const PROBATE_DECK_RECIPE = [
  ['match-imp', 2], ['grave-hound', 2], ['receipt-phoenix', 1], ['kiln-titan', 1], ['final-notice', 2], ['probate-fee', 1],
  ['mist-sprite', 2], ['tide-serpent', 2], ['haunted-ledger', 1], ['frost-revenant', 1], ['renewing-rain', 1], ['undertow', 1], ['contested-will', 1],
  ['thorn-cub', 2], ['grove-stag', 2], ['elder-treant', 1],
  ['pebble-golem', 1], ['granite-ram', 2], ['last-will', 1], ['obsidian-colossus', 1], ['foreclosure', 1], ['audit-ledger', 1], ['estate-auction', 1], ['codicil', 1],
];

export function deckSize(side = 'player') {
  const recipe = side === 'probate' ? PROBATE_DECK_RECIPE : PLAYER_DECK_RECIPE;
  return recipe.reduce((sum, [, copies]) => sum + copies, 0);
}

export function buildDeck(rng, side = 'player') {
  const recipe = side === 'probate' ? PROBATE_DECK_RECIPE : PLAYER_DECK_RECIPE;
  const deck = [];
  for (const [id, copies] of recipe) {
    for (let i = 0; i < copies; i++) deck.push(id);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
