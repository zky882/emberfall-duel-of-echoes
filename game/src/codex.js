// codex.js — the Estate Codex: a browsable collection ledger of every card in
// the pool, with element / kind / rarity / ownership filters, text search,
// sorting, a per-card dossier (deck copies, keyword glossary, element
// matchups), an interactive echo-spend simulator, and lifetime duel records
// kept in localStorage. Fully offline; no network, no assets beyond the
// game's own procedural card faces.

import {
  CARD_BY_ID, CARD_POOL, ELEMENTS, ELEMENT_KEYS, FEEDS_ON, PLAYER_DECK_RECIPE,
  PROBATE_DECK_RECIPE, rarityOf, spellPayoffText,
} from './cards.js';
import { ECHO_ATK_CAP } from './rules.js';
import { cardFace } from './render.js';
import { cardBack, elementGlyph } from './art.js';
import { sfx } from './audio.js';

// ---------------------------------------------------------------------------
// Lifetime records (localStorage, guarded so file:// and private modes work)
// ---------------------------------------------------------------------------

const CODEX_STORE_KEY = 'the-dead-pay-forward.codex.v1';

const EMPTY_LIFETIME_RECORD = {
  seen: [],          // card ids the Executor has encountered in a duel
  duels: 0,          // finished duels
  wins: 0,
  losses: 0,
  bestChain: 0,      // largest echo chain ever spent on one card
  propheciesBroken: 0,
  executed: 0,       // allies Executed across all duels
  echoesKindled: 0,  // echoes earned across all duels
  fastestWin: null,  // fewest rounds in a victory
};

let record = loadRecord();
let persistRecords = true;
const countedStates = new WeakSet();

// A hand-edited or corrupted store must not poison the ledger: numeric
// fields are accepted only as finite numbers, `seen` keeps only known card
// ids, de-duplicated (duplicates/unknown ids once read as >100% witnessed),
// and fastestWin must floor to at least round 1 — a stored 0.5 used to
// become 0, which no real win could ever beat. Card-id membership uses
// Object.hasOwn: CARD_BY_ID['constructor'] is truthy via the prototype
// chain, so prototype keys once slipped into `seen` (131% witnessed).
// Counts are also clamped to what real duels can produce: wins + losses
// cannot exceed duels, bestChain cannot exceed the priciest card's toll
// (echoes spent are capped by base cost), and the cumulative stats are
// only ever written when a duel finishes, so duels=0 zeroes them.
const MAX_CHAIN = Math.max(...CARD_POOL.map((card) => card.cost));

function sanitizeRecord(parsed) {
  if (!parsed || typeof parsed !== 'object') return { ...EMPTY_LIFETIME_RECORD, seen: [] };
  const count = (value) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);
  const fastest = Number.isFinite(parsed.fastestWin) ? Math.floor(parsed.fastestWin) : null;
  const duels = count(parsed.duels);
  const wins = Math.min(count(parsed.wins), duels);
  return {
    seen: Array.isArray(parsed.seen)
      ? [...new Set(parsed.seen.filter((id) => typeof id === 'string' && Object.hasOwn(CARD_BY_ID, id)))]
      : [],
    duels,
    wins,
    losses: Math.min(count(parsed.losses), duels - wins),
    bestChain: duels > 0 ? Math.min(count(parsed.bestChain), MAX_CHAIN) : 0,
    // Generous per-duel ceilings (one execute/prophecy per round at most,
    // echoes bounded by creatures fielded): only absurd corruption trips them.
    propheciesBroken: Math.min(count(parsed.propheciesBroken), duels * 100),
    executed: Math.min(count(parsed.executed), duels * 100),
    echoesKindled: Math.min(count(parsed.echoesKindled), duels * 200),
    fastestWin: duels > 0 && fastest !== null && fastest >= 1 ? fastest : null,
  };
}

function loadRecord() {
  try {
    const raw = localStorage.getItem(CODEX_STORE_KEY);
    if (!raw) return { ...EMPTY_LIFETIME_RECORD, seen: [] };
    return sanitizeRecord(JSON.parse(raw));
  } catch {
    return { ...EMPTY_LIFETIME_RECORD, seen: [] };
  }
}

function saveRecord() {
  if (!persistRecords) return;
  try {
    localStorage.setItem(CODEX_STORE_KEY, JSON.stringify(record));
  } catch {
    // Storage may be unavailable (private mode, quota); the codex still works
    // for the session from the in-memory copy.
  }
}

// Screenshot poses (?shot=…) must never write the player's real save:
// freeze persistence for the whole pose, whatever screen it shows.
export function freezeCodexRecords() {
  persistRecords = false;
}

// Starting a real duel from a shot pose ends the pose: restore the player's
// actual record (the in-memory copy may hold a preview ledger or pose-duel
// results) and resume persistence, so the real duel is recorded normally.
// No-op when records were never frozen. Returns true if it unfroze.
export function unfreezeCodexRecords() {
  if (persistRecords) return false;
  persistRecords = true;
  record = loadRecord();
  Object.assign(view, {
    element: 'all', kind: 'all', rarity: 'all', owner: 'all', query: '',
    sort: 'element', sealUnseen: false, selectedId: 'obsidian-colossus', echoSpend: 2,
  });
  return true;
}

// Used by reproducible ?shot=codex previews without touching the user's localStorage.
export function setCodexPreview(previewRecord, opts = {}) {
  persistRecords = false;
  record = sanitizeRecord(previewRecord);
  if (opts.selectedId) view.selectedId = opts.selectedId;
  if (typeof opts.echoSpend === 'number') view.echoSpend = opts.echoSpend;
  if (typeof opts.sealUnseen === 'boolean') view.sealUnseen = opts.sealUnseen;
}

// Only events where a card is actually revealed on the table count as
// witnessed. In particular a probate 'draw' (her hidden hand) and a
// 'prophecyBroken' (a ghost that never materialized) must not mark the card
// seen; the player's own draws are covered by recordSeenFromState (hand).
const SEEN_EVENT_TYPES = new Set(['play', 'spell', 'summon', 'death', 'execute', 'return', 'burn']);

export function recordSeenFromEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return;
  const ids = new Set(record.seen);
  const before = ids.size;
  for (const event of events) {
    if (event?.cardId && Object.hasOwn(CARD_BY_ID, event.cardId) && SEEN_EVENT_TYPES.has(event.type)) {
      ids.add(event.cardId);
    }
  }
  if (ids.size !== before) {
    record.seen = [...ids];
    saveRecord();
  }
}

// Mark every card currently visible to the player as encountered: their hand
// and both boards. The foreseen ghost deliberately does not count — a
// prophecy that breaks was never witnessed. Called from the render loop;
// writes only when something new was actually seen.
export function recordSeenFromState(state) {
  if (!state) return;
  const ids = new Set(record.seen);
  const before = ids.size;
  for (const id of state.heroes.player.hand) if (Object.hasOwn(CARD_BY_ID, id)) ids.add(id);
  for (const side of ['player', 'probate']) {
    for (const creature of state.lanes[side]) {
      if (creature?.id && Object.hasOwn(CARD_BY_ID, creature.id)) ids.add(creature.id);
    }
  }
  if (ids.size !== before) {
    record.seen = [...ids];
    saveRecord();
  }
}

// Fold a finished duel into the lifetime record exactly once per game state.
export function recordDuelResult(state) {
  if (!state?.winner || countedStates.has(state)) return;
  countedStates.add(state);
  const stats = state.stats.player;
  record.duels += 1;
  if (state.winner === 'player') {
    record.wins += 1;
    if (!(record.fastestWin >= 1) || state.round < record.fastestWin) {
      record.fastestWin = state.round;
    }
  } else {
    record.losses += 1;
  }
  record.bestChain = Math.max(record.bestChain, stats.biggestChain);
  record.propheciesBroken += stats.propheciesBroken;
  record.executed += stats.executed;
  record.echoesKindled += stats.echoesKindled;
  saveRecord();
}

// ---------------------------------------------------------------------------
// Codex view state
// ---------------------------------------------------------------------------

const view = {
  element: 'all',     // all | flame | wave | leaf | stone
  kind: 'all',        // all | creature | spell
  rarity: 'all',      // all | common | rare | legend
  owner: 'all',       // all | executor | probate
  query: '',
  sort: 'element',    // element | cost | name
  sealUnseen: false,  // hide faces of cards never encountered
  selectedId: 'obsidian-colossus',
  echoSpend: 2,       // simulator: echoes spent on the selected card
};

const RARITY_LABEL = { common: 'COMMON', rare: 'RARE', legend: 'LEGEND ★' };

const KEYWORD_GLOSSARY = [
  ['guard', 'GUARD', 'Enemy strikes across open lots must hit this creature first.'],
  ['swift', 'SWIFT', 'Strikes the turn it arrives instead of resting.'],
  ['haunt', 'HAUNT ×2', 'Leaves two echoes on death instead of one — three if Executed.'],
  ['feeAura', 'FEE', "Madame Probate's toll: whenever you Execute an ally, she mends 2."],
];

function deckCopies(recipe, id) {
  const entry = recipe.find(([cardId]) => cardId === id);
  return entry ? entry[1] : 0;
}

function keywordsOf(card) {
  return KEYWORD_GLOSSARY.filter(([flag]) => card[flag]);
}

function filteredCards() {
  const query = view.query.trim().toLowerCase();
  const cards = CARD_POOL.filter((card) => {
    if (view.element !== 'all' && card.element !== view.element) return false;
    if (view.kind !== 'all' && card.kind !== view.kind) return false;
    if (view.rarity !== 'all' && rarityOf(card) !== view.rarity) return false;
    if (view.owner === 'executor' && card.probateOnly) return false;
    if (view.owner === 'probate' && !card.probateOnly) return false;
    if (query && !`${card.name} ${card.text}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const elementOrder = Object.fromEntries(ELEMENT_KEYS.map((key, i) => [key, i]));
  const by = {
    element: (a, b) => elementOrder[a.element] - elementOrder[b.element]
      || a.cost - b.cost || a.name.localeCompare(b.name),
    cost: (a, b) => a.cost - b.cost || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return cards.sort(by[view.sort]);
}

function selectedCard(cards) {
  return cards.find((card) => card.id === view.selectedId) ?? cards[0] ?? null;
}

// ---------------------------------------------------------------------------
// HTML pieces
// ---------------------------------------------------------------------------

function chipRow(group, options) {
  return `<div class="codex-chip-row" role="group" aria-label="${group}">
    ${options.map(([value, label]) => `<button class="codex-chip ${view[group] === value ? 'chosen' : ''}"
      data-codex-filter="${group}" data-codex-value="${value}"
      aria-pressed="${view[group] === value}">${label}</button>`).join('')}
  </div>`;
}

function statsStrip() {
  const seenCount = new Set(record.seen.filter((id) => Object.hasOwn(CARD_BY_ID, id))).size;
  const total = CARD_POOL.length;
  const pct = Math.round((seenCount / total) * 100);
  const winRate = record.duels > 0 ? `${Math.round((record.wins / record.duels) * 100)}%` : '—';
  const cells = [
    ['CARDS WITNESSED', `${seenCount} / ${total}`],
    ['DUELS SETTLED', record.duels],
    ['WINS · LOSSES', `${record.wins} · ${record.losses}`],
    ['WIN RATE', winRate],
    ['BEST ECHO CHAIN', record.bestChain > 0 ? `×${record.bestChain}` : '—'],
    ['PROPHECIES BROKEN', record.propheciesBroken],
    ['ALLIES EXECUTED', record.executed],
    ['FASTEST SETTLEMENT', record.fastestWin ? `round ${record.fastestWin}` : '—'],
  ];
  return `<div class="codex-stats">
    ${cells.map(([label, value]) => `<div class="codex-stat"><b>${value}</b><span>${label}</span></div>`).join('')}
    <div class="codex-progress" title="Collection witnessed: ${pct}%">
      <div class="codex-progress-fill" style="width:${pct}%"></div>
      <span>${pct}% WITNESSED</span>
    </div>
  </div>`;
}

function cardTile(card, isSelected) {
  const seen = record.seen.includes(card.id);
  const sealed = view.sealUnseen && !seen;
  // A sealed tile stays sealed whole: no element, rarity, owner ribbon, or
  // aria hint leaks what the wax is hiding (the dossier already sealed).
  const face = sealed
    ? `<div class="codex-sealed">${cardBack()}<div class="codex-sealed-tag">SEALED</div></div>`
    : cardFace(card);
  return `<button class="codex-tile ${isSelected ? 'selected' : ''} ${seen ? '' : 'unseen'}"
      data-codex-card="${card.id}"
      aria-label="${sealed ? 'Sealed card, not yet witnessed' : `${card.name}, ${ELEMENTS[card.element].name} ${card.kind}, cost ${card.cost}${seen ? '' : ', not yet witnessed'}`}">
    <span class="codex-tile-face">${face}</span>
    ${seen ? '' : '<span class="codex-unseen-ribbon">UNSEEN</span>'}
    ${card.probateOnly && !sealed ? '<span class="codex-probate-ribbon">PROBATE</span>' : ''}
  </button>`;
}

function maxSimEchoes(card) {
  // A card may spend echoes up to its full base toll (Obsidian Colossus: 8).
  return Math.max(0, card?.cost ?? 0);
}

function echoSimulator(card) {
  const maxSpend = maxSimEchoes(card);
  const spend = Math.max(0, Math.min(view.echoSpend, maxSpend));
  const toll = Math.max(0, card.cost - spend);
  let payoff;
  if (card.kind === 'creature') {
    const atk = card.atk + Math.min(spend, ECHO_ATK_CAP);
    const notes = [];
    if (spend > ECHO_ATK_CAP) notes.push(`ATK cap +${ECHO_ATK_CAP}; extra echoes still cut toll`);
    payoff = `<b>${card.atk} → ${atk} ATK</b> · ${card.hp} HP${notes.length ? ` <small>(${notes.join('; ')})</small>` : ''}`;
  } else {
    payoff = `<b>${spellPayoffText(card, spend) || card.text}</b>`;
    if (card.effect?.cap != null && spend > card.effect.cap) {
      payoff += ` <small>(power caps at ${card.effect.cap} echo${card.effect.cap > 1 ? 'es' : ''}; extra still cuts toll)</small>`;
    }
  }
  const pips = Array.from({ length: maxSpend }, (_, i) =>
    `<span class="codex-echo-pip ${i < spend ? 'lit' : ''}">${elementGlyph(card.element)}</span>`).join('');
  return `<div class="codex-sim">
    <h3>ECHO SIMULATOR <small>MAX ${card.cost} ECHO${card.cost === 1 ? '' : 'ES'}</small></h3>
    <div class="codex-sim-controls">
      <button class="codex-step" data-codex-echo="-1" aria-label="Spend one fewer echo" ${spend <= 0 ? 'disabled' : ''}>−</button>
      <div class="codex-echo-pips">${pips}</div>
      <button class="codex-step" data-codex-echo="1" aria-label="Spend one more echo" ${spend >= maxSpend ? 'disabled' : ''}>+</button>
    </div>
    <div class="codex-sim-readout">
      <span>SPEND <b>${spend}/${card.cost}</b> · TOLL <b>${card.cost} → ${toll}</b></span>
      <span>${payoff}</span>
    </div>
  </div>`;
}

function detailPanel(card) {
  if (!card) {
    return `<aside class="codex-detail"><p class="codex-empty-note">
      No card in the ledger matches those filters. Loosen a seal or two.</p></aside>`;
  }
  const seen = record.seen.includes(card.id);
  const sealed = view.sealUnseen && !seen;
  const rarity = rarityOf(card);
  const feedsOn = FEEDS_ON[card.element];
  const fedBy = ELEMENT_KEYS.find((key) => FEEDS_ON[key] === card.element);
  const keywords = keywordsOf(card);
  const arrival = card.onPlay === 'draw' ? 'Arrives: draw a card.'
    : card.onPlay === 'mend' ? 'Arrives: mend your hero 2.'
    : card.onDeath === 'draw' ? 'Death: draw a card, plus its echo.'
    : '';
  // A sealed entry stays sealed in the dossier too: no element, rarity,
  // deck copies, trigger, echo scaling, or keyword glossary leaks through.
  const rows = sealed
    ? [
      ['ELEMENT', '— sealed'],
      ['RARITY', '— sealed'],
      ['IN YOUR DECK', '— sealed'],
      ['IN HER DECK', '— sealed'],
      ['WITNESSED', 'Not yet — meet it in a duel'],
    ]
    : [
      ['ELEMENT', `${ELEMENTS[card.element].name} — feeds on ${ELEMENTS[feedsOn].name} (+1 dmg), fed on by ${ELEMENTS[fedBy].name}`],
      ['RARITY', `${RARITY_LABEL[rarity]} (toll ${card.cost})`],
      ['IN YOUR DECK', deckCopies(PLAYER_DECK_RECIPE, card.id) > 0
        ? `${deckCopies(PLAYER_DECK_RECIPE, card.id)} cop${deckCopies(PLAYER_DECK_RECIPE, card.id) > 1 ? 'ies' : 'y'} of 32`
        : '— not dealt to the Executor'],
      ['IN HER DECK', deckCopies(PROBATE_DECK_RECIPE, card.id) > 0
        ? `${deckCopies(PROBATE_DECK_RECIPE, card.id)} cop${deckCopies(PROBATE_DECK_RECIPE, card.id) > 1 ? 'ies' : 'y'} of 32`
        : '— she never holds it'],
      ['WITNESSED', seen ? 'Yes — entered in your ledger' : 'Not yet — meet it in a duel'],
      ...(arrival ? [['TRIGGER', arrival]] : []),
      ...(card.kind === 'spell' && card.effect
        ? (() => {
          const cap = card.effect.cap != null ? Math.min(card.effect.cap, card.cost) : card.cost;
          const sample = Math.min(3, cap);
          return [['ECHO SCALING', `${spellPayoffText(card, sample) || '—'} (at ${sample} echo${sample === 1 ? '' : 'es'})`]];
        })()
        : []),
    ];
  return `<aside class="codex-detail" aria-label="Card dossier">
    <div class="codex-detail-face">${sealed
      ? `<div class="codex-sealed big">${cardBack()}<div class="codex-sealed-tag">SEALED ENTRY</div></div>`
      : cardFace(card)}</div>
    <h2>${sealed ? 'Sealed Entry' : card.name}</h2>
    <p class="codex-detail-flavor">${sealed
      ? 'The court keeps this page waxed shut until you witness the card across the table.'
      : (card.flavor ?? card.rules ?? card.text)}</p>
    ${!sealed && keywords.length ? `<div class="codex-keywords">${keywords.map(([, label, gloss]) =>
      `<p><b>${label}</b> — ${gloss}</p>`).join('')}</div>` : ''}
    <div class="codex-detail-rows">
      ${rows.map(([k, v]) => `<div class="codex-detail-row"><span>${k}</span><b>${v}</b></div>`).join('')}
    </div>
    ${sealed ? '' : echoSimulator(card)}
  </aside>`;
}

function mechanicsNote() {
  return `<div class="codex-mechanics">
    <h3>HOW ECHOES ARE OWED</h3>
    <p>When a creature dies — struck down, or <b>Executed</b> by its own side for
    1 toll — it leaves an <b>echo</b> of its element
    ${ELEMENT_KEYS.map((key) => elementGlyph(key)).join('')}. Echoes never
    expire: a card of that element may spend any number of them (up to its
    base toll) for <b>−1 toll</b> each, <b>+1 attack</b> each for creatures
    (max +4), or scaled spell power — and whatever you do not spend stays
    banked for a later card. Spend fewer with <b>−/+</b>, or press <b>B</b> to
    spend none on this card and keep them all — the dead are patient, but
    Madame Probate's foreseen ghost is not.</p>
  </div>`;
}

export function codexHtml() {
  const cards = filteredCards();
  const current = selectedCard(cards);
  if (current) view.selectedId = current.id;
  const elementOptions = [['all', 'ALL ELEMENTS'],
    ...ELEMENT_KEYS.map((key) => [key, `${elementGlyph(key)} ${ELEMENTS[key].name.toUpperCase()}`])];
  return `<div class="screen" id="codex-screen" role="dialog" aria-modal="true" aria-label="Estate Codex">
    <div class="codex-panel">
      <header class="codex-header">
        <div>
          <div class="codex-kicker">PROBATE COURT · COLLECTION LEDGER</div>
          <h1>ESTATE CODEX</h1>
        </div>
        <div class="codex-header-actions">
          <label class="codex-search">
            <span aria-hidden="true">⌕</span>
            <input id="codex-search" type="search" placeholder="Search name or text…  ( / )"
              value="${view.query.replace(/"/g, '&quot;')}" aria-label="Search cards">
          </label>
          <button class="big-button secondary codex-close" id="codex-close">RETURN [ESC]</button>
        </div>
      </header>
      ${statsStrip()}
      <div class="codex-filters">
        ${chipRow('element', elementOptions)}
        ${chipRow('kind', [['all', 'ALL KINDS'], ['creature', 'CREATURES'], ['spell', 'SPELLS']])}
        ${chipRow('rarity', [['all', 'ALL RARITIES'], ['common', 'COMMON'], ['rare', 'RARE'], ['legend', 'LEGEND ★']])}
        ${chipRow('owner', [['all', 'BOTH DECKS'], ['executor', 'YOUR DECK'], ['probate', 'HER EXCLUSIVES']])}
        ${chipRow('sort', [['element', 'SORT: ELEMENT'], ['cost', 'SORT: TOLL'], ['name', 'SORT: NAME']])}
        <button class="codex-chip ${view.sealUnseen ? 'chosen' : ''}" id="codex-seal-toggle"
          aria-pressed="${view.sealUnseen}">SEAL UNSEEN</button>
      </div>
      <div class="codex-body">
        <div class="codex-grid-wrap">
          <div class="codex-count">${cards.length} of ${CARD_POOL.length} entries shown ·
            arrow keys browse · / search · −/+ echo simulator</div>
          <div class="codex-grid" role="listbox" aria-label="Cards">
            ${cards.map((card) => cardTile(card, current?.id === card.id)).join('')
              || '<p class="codex-empty-note">The ledger page is blank under those seals.</p>'}
          </div>
          ${mechanicsNote()}
        </div>
        ${detailPanel(current)}
      </div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Wiring: main.js renders codexHtml() into #overlay, then calls wireCodex
// with a close callback. Filter / selection changes re-render in place so
// the rest of the game never has to know codex internals.
// ---------------------------------------------------------------------------

let closeCodex = () => {};

function rerenderCodex(focusSearch = false, selection = null) {
  const overlay = document.getElementById('overlay');
  if (!overlay) return;
  const grid = overlay.querySelector('.codex-grid');
  const scrollTop = grid ? grid.scrollTop : 0;
  overlay.innerHTML = codexHtml();
  wireCodex(closeCodex);
  const nextGrid = overlay.querySelector('.codex-grid');
  if (nextGrid) nextGrid.scrollTop = scrollTop;
  if (focusSearch) {
    const input = document.getElementById('codex-search');
    if (input) {
      input.focus();
      // Restore the caret where the typist left it; forcing it to the end
      // made mid-query edits jump on every keystroke.
      const start = selection?.start ?? input.value.length;
      const end = selection?.end ?? start;
      input.setSelectionRange(
        Math.min(start, input.value.length), Math.min(end, input.value.length));
    }
  }
}

export function wireCodex(onClose) {
  closeCodex = onClose;
  const root = document.getElementById('codex-screen');
  if (!root) return;

  document.getElementById('codex-close')?.addEventListener('click', () => {
    sfx.select();
    closeCodex();
  });

  root.querySelectorAll('[data-codex-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      view[button.dataset.codexFilter] = button.dataset.codexValue;
      sfx.select();
      rerenderCodex();
    });
  });

  document.getElementById('codex-seal-toggle')?.addEventListener('click', () => {
    view.sealUnseen = !view.sealUnseen;
    sfx.select();
    rerenderCodex();
  });

  root.querySelectorAll('[data-codex-card]').forEach((tile) => {
    tile.addEventListener('click', () => {
      view.selectedId = tile.dataset.codexCard;
      sfx.select();
      rerenderCodex();
      document.querySelector(`[data-codex-card="${view.selectedId}"]`)?.focus();
    });
  });

  root.querySelectorAll('[data-codex-echo]').forEach((button) => {
    button.addEventListener('click', () => {
      const card = selectedCard(filteredCards());
      const maxSpend = maxSimEchoes(card);
      const cur = Math.max(0, Math.min(view.echoSpend, maxSpend));
      view.echoSpend = Math.max(0, Math.min(maxSpend, cur + Number(button.dataset.codexEcho)));
      sfx.echo();
      rerenderCodex();
    });
  });

  const search = document.getElementById('codex-search');
  search?.addEventListener('input', () => {
    view.query = search.value;
    rerenderCodex(true, { start: search.selectionStart, end: search.selectionEnd });
  });
  search?.addEventListener('keydown', (event) => {
    // Keep typing in the search box from triggering game shortcuts; Escape
    // still leaves the codex via the handler in main.js.
    if (event.key !== 'Escape') event.stopPropagation();
  });
}

// Keyboard browsing while the codex is open. Returns true when the key was
// consumed so main.js can skip its duel shortcuts. Escape is left to main.js,
// which owns screen transitions.
export function codexKeydown(event) {
  const key = event.key.toLowerCase();
  if (key === '/') {
    event.preventDefault();
    document.getElementById('codex-search')?.focus();
    return true;
  }
  if (key === '+' || key === '=' || key === ']' || key === '-' || key === '_' || key === '[') {
    const card = selectedCard(filteredCards());
    if (!card) return false;
    const maxSpend = maxSimEchoes(card);
    const cur = Math.max(0, Math.min(view.echoSpend, maxSpend));
    const delta = (key === '+' || key === '=' || key === ']') ? 1 : -1;
    const nextSpend = Math.max(0, Math.min(maxSpend, cur + delta));
    if (nextSpend !== cur) {
      event.preventDefault();
      view.echoSpend = nextSpend;
      sfx.echo();
      rerenderCodex();
      return true;
    }
    return false;
  }
  const cards = filteredCards();
  if (cards.length === 0) return false;
  const index = Math.max(0, cards.findIndex((card) => card.id === view.selectedId));
  const columns = 6;
  let next = null;
  if (key === 'arrowright') next = Math.min(cards.length - 1, index + 1);
  else if (key === 'arrowleft') next = Math.max(0, index - 1);
  else if (key === 'arrowdown') next = Math.min(cards.length - 1, index + columns);
  else if (key === 'arrowup') next = Math.max(0, index - columns);
  else if (key === 'home') next = 0;
  else if (key === 'end') next = cards.length - 1;
  if (next === null) return false;
  event.preventDefault();
  view.selectedId = cards[next].id;
  sfx.select();
  rerenderCodex();
  const tile = document.querySelector(`[data-codex-card="${view.selectedId}"]`);
  tile?.focus();
  tile?.scrollIntoView({ block: 'nearest' });
  return true;
}
