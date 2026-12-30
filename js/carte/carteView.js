import {
  carteState,
  loadCarteData,
  toggleCardOwned,
  getSetById,
  getCardsForSet,
  getSetStats,
  getSetsByGame,
  getGamesSummary,
  getCardThumbUrl
} from './carteData.js';

import {
  CARD_LANGUAGES,
  getLanguageFlag,
  exportSetToJson
} from './carteProviders.js';

import {
  closeAllCarteModals,
  openCardDetailModal,
  openSetEditorModal,
  openAddCardModal,
  openImportSetModal
} from './carteModals.js';

const VIEW_MODE_KEY = 'myliste_carte_view_mode';
const LONG_PRESS_MS = 430;
const MOVE_CANCEL_PX = 10;
const BINDER_PAGE_SIZE = 9;

const viewState = {
  mounted: false,
  level: 'games',
  activeGame: null,
  activeSetId: null,
  searchQuery: '',
  statusFilter: 'all',
  rarityFilter: 'all',
  languageFilter: 'all',
  viewMode: localStorage.getItem(VIEW_MODE_KEY) === 'binder' ? 'binder' : 'grid',
  binderPage: 1
};

let viewCallbacks = {
  onToast: () => {}
};

let activePressTimer = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRoot() {
  return document.getElementById('carteRoot');
}

function notify(msg) {
  if (viewCallbacks.onToast) {
    viewCallbacks.onToast(msg);
  }
}

function clearPressTimer() {
  if (activePressTimer) {
    clearTimeout(activePressTimer);
    activePressTimer = null;
  }
}

export async function mountCarteSection(callbacks = {}) {
  viewCallbacks = { ...viewCallbacks, ...callbacks };
  viewState.mounted = true;

  const root = getRoot();
  if (!root) return;

  if (!carteState.loaded) {
    renderLoading();
    await loadCarteData(false);
  }

  if (viewState.mounted) {
    renderCarteView();
  }
}

export function unmountCarteSection() {
  viewState.mounted = false;
  clearPressTimer();
  closeAllCarteModals();
}

export async function refreshCarteSection(force = true) {
  await loadCarteData(force);
  if (viewState.mounted) {
    renderCarteView();
  }
}

function renderLoading() {
  const root = getRoot();
  if (!root) return;
  root.innerHTML = `
    <div class="carte-shell">
      <div class="carte-empty-state">
        <div class="carte-spinner"></div>
        <p>Caricamento collezione carte...</p>
      </div>
    </div>
  `;
}

function renderCarteView() {
  const root = getRoot();
  if (!root || !viewState.mounted) return;

  if (viewState.level === 'cards' && !getSetById(viewState.activeSetId)) {
    viewState.level = viewState.activeGame ? 'sets' : 'games';
    viewState.activeSetId = null;
  }

  if (viewState.level === 'sets') {
    const sets = getSetsByGame(viewState.activeGame);
    if (sets.length === 0) {
      viewState.level = 'games';
      viewState.activeGame = null;
    }
  }

  if (viewState.level === 'games') {
    renderGamesLevel(root);
  } else if (viewState.level === 'sets') {
    renderSetsLevel(root);
  } else {
    renderCardsLevel(root);
  }
}

function renderGamesLevel(root) {
  const games = getGamesSummary();
  const totalOwned = games.reduce((sum, g) => sum + g.owned, 0);
  const totalCards = games.reduce((sum, g) => sum + g.total, 0);
  const totalPercent = totalCards > 0 ? Math.round((totalOwned / totalCards) * 100) : 0;

  root.innerHTML = `
    <div class="carte-shell">
      <div class="carte-header-row">
        <div class="carte-header-titles">
          <div class="carte-breadcrumb">
            <span class="carte-crumb-current">Carte</span>
          </div>
          <h1 class="carte-page-title">Collezione Carte</h1>
          <p class="carte-progress-text">${totalOwned} / ${totalCards} Carte • ${totalPercent}% Completato</p>
        </div>
        <div class="carte-header-actions">
          <button type="button" class="carte-btn carte-btn-secondary" id="carteNewCustomBtn">+ Nuova Raccolta</button>
          <button type="button" class="carte-btn carte-btn-primary" id="carteImportBtn">+ Importa Espansione</button>
        </div>
      </div>

      <div class="carte-progress-track">
        <div class="carte-progress-fill" style="width: ${totalPercent}%;"></div>
      </div>

      ${games.length === 0 ? `
        <div class="carte-empty-state">
          <div class="carte-empty-icon">🃏</div>
          <h3>Nessuna espansione ancora aggiunta</h3>
          <p>Importa un'espansione completa da TCGdex (Pokémon), YGOPRODeck (Yu-Gi-Oh!), Scryfall (Magic) oppure crea una raccolta personalizzata.</p>
          <div class="carte-empty-actions">
            <button type="button" class="carte-btn carte-btn-primary" id="carteEmptyImportBtn">Importa Espansione</button>
            <button type="button" class="carte-btn carte-btn-secondary" id="carteEmptyCreateBtn">Crea Raccolta Custom</button>
          </div>
        </div>
      ` : `
        <div class="carte-games-grid">
          ${games.map((g) => `
            <button type="button" class="carte-game-card" data-game="${esc(g.game)}">
              <div class="carte-game-thumb">
                ${g.cover_url
                  ? `<img src="${esc(g.cover_url)}" alt="${esc(g.game)}" loading="lazy" decoding="async" onerror="this.remove();">`
                  : `<span class="carte-game-initials">${esc(g.game.slice(0, 2).toUpperCase())}</span>`}
              </div>
              <div class="carte-game-body">
                <div class="carte-game-top">
                  <h3 class="carte-game-name">${esc(g.game)}</h3>
                  <span class="carte-badge-subtle">${g.setCount} ${g.setCount === 1 ? 'set' : 'set'}</span>
                </div>
                <div class="carte-game-stats">
                  <span>${g.owned} / ${g.total} carte</span>
                  <span class="carte-percent-accent">${g.percent}%</span>
                </div>
                <div class="carte-progress-track compact">
                  <div class="carte-progress-fill" style="width: ${g.percent}%;"></div>
                </div>
              </div>
            </button>
          `).join('')}
        </div>
      `}
    </div>
  `;

  const openImport = () => {
    openImportSetModal('', {
      onImported: (createdSet) => {
        viewState.activeGame = createdSet.game;
        viewState.activeSetId = createdSet.id;
        viewState.level = 'cards';
        resetCardFilters();
        renderCarteView();
      },
      onToast: notify
    });
  };

  const openCreate = () => {
    openSetEditorModal(null, '', {
      onSaved: (setId, createdSet) => {
        if (createdSet) {
          viewState.activeGame = createdSet.game;
          viewState.activeSetId = setId;
          viewState.level = 'cards';
          resetCardFilters();
        }
        renderCarteView();
      },
      onToast: notify
    });
  };

  root.querySelector('#carteImportBtn')?.addEventListener('click', openImport);
  root.querySelector('#carteNewCustomBtn')?.addEventListener('click', openCreate);
  root.querySelector('#carteEmptyImportBtn')?.addEventListener('click', openImport);
  root.querySelector('#carteEmptyCreateBtn')?.addEventListener('click', openCreate);

  root.querySelectorAll('.carte-game-card').forEach((cardBtn) => {
    cardBtn.addEventListener('click', () => {
      viewState.activeGame = cardBtn.dataset.game;
      viewState.level = 'sets';
      renderCarteView();
    });
  });
}

function renderSetsLevel(root) {
  const gameName = viewState.activeGame;
  const sets = getSetsByGame(gameName);
  const ownedTotal = sets.reduce((sum, s) => sum + s.stats.owned, 0);
  const cardsTotal = sets.reduce((sum, s) => sum + s.stats.total, 0);
  const percent = cardsTotal > 0 ? Math.round((ownedTotal / cardsTotal) * 100) : 0;

  root.innerHTML = `
    <div class="carte-shell">
      <div class="carte-header-row">
        <div class="carte-header-titles">
          <div class="carte-breadcrumb">
            <button type="button" class="carte-crumb-link" id="carteCrumbGames">Carte</button>
            <span class="carte-crumb-sep">›</span>
            <span class="carte-crumb-current">${esc(gameName)}</span>
          </div>
          <h1 class="carte-page-title">${esc(gameName)}</h1>
          <p class="carte-progress-text">${ownedTotal} / ${cardsTotal} Carte • ${percent}% Completato</p>
        </div>
        <div class="carte-header-actions">
          <button type="button" class="carte-btn carte-btn-secondary" id="carteNewSetBtn">+ Raccolta Custom</button>
          <button type="button" class="carte-btn carte-btn-primary" id="carteImportGameSetBtn">+ Importa Espansione</button>
        </div>
      </div>

      <div class="carte-progress-track">
        <div class="carte-progress-fill" style="width: ${percent}%;"></div>
      </div>

      <div class="carte-sets-grid">
        ${sets.map((s) => `
          <div class="carte-set-card" data-set-id="${esc(s.id)}">
            <button type="button" class="carte-set-edit-icon" data-edit-set="${esc(s.id)}" title="Modifica o elimina set" aria-label="Modifica set">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
              </svg>
            </button>
            <div class="carte-set-cover">
              ${s.cover_url
                ? `<img src="${esc(s.cover_url)}" alt="${esc(s.name)}" loading="lazy" decoding="async" onerror="this.remove();">`
                : `<span class="carte-set-code-fallback">${esc((s.code || s.name).slice(0, 6).toUpperCase())}</span>`}
            </div>
            <div class="carte-set-body">
              <div class="carte-set-badges">
                ${s.code ? `<span class="carte-badge-code">${esc(s.code)}</span>` : ''}
                ${s.is_custom ? `<span class="carte-badge-custom">Custom</span>` : ''}
              </div>
              <h3 class="carte-set-title">${esc(s.name)}</h3>
              <div class="carte-game-stats">
                <span>${s.stats.owned} / ${s.stats.total} Carte</span>
                <span class="carte-percent-accent">${s.stats.percent}%</span>
              </div>
              <div class="carte-progress-track compact">
                <div class="carte-progress-fill" style="width: ${s.stats.percent}%;"></div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  root.querySelector('#carteCrumbGames')?.addEventListener('click', () => {
    viewState.level = 'games';
    viewState.activeGame = null;
    renderCarteView();
  });

  root.querySelector('#carteNewSetBtn')?.addEventListener('click', () => {
    openSetEditorModal(null, gameName, {
      onSaved: (setId, createdSet) => {
        if (createdSet) {
          viewState.activeGame = createdSet.game;
          viewState.activeSetId = setId;
          viewState.level = 'cards';
          resetCardFilters();
        }
        renderCarteView();
      },
      onToast: notify
    });
  });

  root.querySelector('#carteImportGameSetBtn')?.addEventListener('click', () => {
    openImportSetModal(gameName, {
      onImported: (createdSet) => {
        viewState.activeGame = createdSet.game;
        viewState.activeSetId = createdSet.id;
        viewState.level = 'cards';
        resetCardFilters();
        renderCarteView();
      },
      onToast: notify
    });
  });

  root.querySelectorAll('[data-edit-set]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetSet = getSetById(btn.dataset.editSet);
      if (!targetSet) return;
      openSetEditorModal(targetSet, gameName, {
        onSaved: () => renderCarteView(),
        onDeleted: () => renderCarteView(),
        onToast: notify
      });
    });
  });

  root.querySelectorAll('.carte-set-card').forEach((cardEl) => {
    cardEl.addEventListener('click', () => {
      viewState.activeSetId = cardEl.dataset.setId;
      viewState.level = 'cards';
      resetCardFilters();
      renderCarteView();
    });
  });
}

function resetCardFilters() {
  viewState.searchQuery = '';
  viewState.statusFilter = 'all';
  viewState.rarityFilter = 'all';
  viewState.languageFilter = 'all';
  viewState.binderPage = 1;
}

function getFilteredCards(allCards) {
  const q = viewState.searchQuery.trim().toLowerCase();
  return allCards.filter((card) => {
    if (viewState.statusFilter === 'owned' && !card.owned) return false;
    if (viewState.statusFilter === 'missing' && card.owned) return false;
    if (viewState.rarityFilter !== 'all' && (card.rarity || '') !== viewState.rarityFilter) return false;
    if (viewState.languageFilter !== 'all' && (card.language || 'IT') !== viewState.languageFilter) return false;
    if (q) {
      const matchName = (card.name || '').toLowerCase().includes(q);
      const matchNum = (card.number || '').toLowerCase().includes(q);
      const matchNotes = (card.notes || '').toLowerCase().includes(q);
      if (!matchName && !matchNum && !matchNotes) return false;
    }
    return true;
  });
}

function renderCardsLevel(root) {
  const setObj = getSetById(viewState.activeSetId);
  if (!setObj) {
    viewState.level = 'games';
    renderCarteView();
    return;
  }

  const allCards = getCardsForSet(setObj.id);
  const stats = getSetStats(setObj.id);
  const rarities = [...new Set(allCards.map((c) => (c.rarity || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const presentLangs = new Set(allCards.map((c) => (c.language || 'IT').toUpperCase()));
  const langOptions = CARD_LANGUAGES.filter((l) => presentLangs.has(l.code) || ['IT', 'EN', 'JP'].includes(l.code));

  const setTitleDisplay = setObj.code ? `${setObj.name} (${setObj.code})` : setObj.name;
  const isBinder = viewState.viewMode === 'binder';

  root.innerHTML = `
    <div class="carte-shell">
      <div class="carte-header-row">
        <div class="carte-header-titles">
          <div class="carte-breadcrumb">
            <button type="button" class="carte-crumb-link" id="carteCrumbRoot">Carte</button>
            <span class="carte-crumb-sep">›</span>
            <button type="button" class="carte-crumb-link" id="carteCrumbGame">${esc(setObj.game)}</button>
            <span class="carte-crumb-sep">›</span>
            <span class="carte-crumb-current">${esc(setTitleDisplay)}</span>
          </div>
          <h1 class="carte-page-title">${esc(setObj.name)}</h1>
          <p class="carte-progress-text" id="carteSetProgressText">${stats.owned} / ${stats.total} Carte • ${stats.percent}% Completato</p>
        </div>

        <div class="carte-header-actions">
          <button type="button" class="carte-btn carte-btn-primary" id="carteAddManualCardBtn">+ Aggiungi Carta</button>
          <button type="button" class="carte-btn carte-btn-secondary" id="carteExportSetBtn" title="Esporta JSON">Esporta</button>
          <button type="button" class="carte-btn carte-btn-secondary" id="carteEditCurrentSetBtn" title="Modifica espansione">Modifica</button>
        </div>
      </div>

      <div class="carte-progress-track">
        <div class="carte-progress-fill" id="carteSetProgressFill" style="width: ${stats.percent}%;"></div>
      </div>

      <div class="carte-search-box">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>
        </svg>
        <input type="text" id="carteSearchInput" placeholder="Cerca carta o numero (es. 025)..." value="${esc(viewState.searchQuery)}" autocomplete="off">
        <button type="button" class="carte-clear-search" id="carteClearSearchBtn" style="display: ${viewState.searchQuery ? 'flex' : 'none'};">&times;</button>
      </div>

      <div class="carte-toolbar-row">
        <div class="carte-filters-group">
          <button type="button" class="carte-filter-chip ${viewState.statusFilter === 'all' ? 'active' : ''}" data-status-filter="all" id="carteChipAll">Tutte (${stats.total})</button>
          <button type="button" class="carte-filter-chip ${viewState.statusFilter === 'owned' ? 'active' : ''}" data-status-filter="owned" id="carteChipOwned">Possedute (${stats.owned})</button>
          <button type="button" class="carte-filter-chip ${viewState.statusFilter === 'missing' ? 'active' : ''}" data-status-filter="missing" id="carteChipMissing">Mancanti (${stats.missing})</button>

          ${rarities.length > 0 ? `
            <select id="carteRarityFilter" class="carte-filter-select" aria-label="Filtra per rarità">
              <option value="all" ${viewState.rarityFilter === 'all' ? 'selected' : ''}>Filtra per Rarità</option>
              ${rarities.map((r) => `<option value="${esc(r)}" ${viewState.rarityFilter === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
            </select>
          ` : ''}

          <select id="carteLangFilter" class="carte-filter-select" aria-label="Filtra per lingua">
            <option value="all" ${viewState.languageFilter === 'all' ? 'selected' : ''}>🌐 Lingua: Tutte</option>
            ${langOptions.map((l) => `<option value="${esc(l.code)}" ${viewState.languageFilter === l.code ? 'selected' : ''}>${l.flag} Lingua: ${esc(l.code)}</option>`).join('')}
          </select>
        </div>

        <label class="carte-binder-toggle" title="Cambia tra Griglia continua e Raccoglitore 3×3">
          <span class="carte-binder-label">Vista Raccoglitore 3×3</span>
          <span class="carte-switch">
            <input type="checkbox" id="carteViewModeToggle" ${isBinder ? 'checked' : ''}>
            <span class="carte-switch-slider"></span>
          </span>
        </label>
      </div>

      <div id="carteCardsContainer"></div>

      <div class="carte-helper-bar">
        <span class="carte-helper-desktop">Clicca per dettagli • Tieni premuto per selezionare / possesso</span>
        <span class="carte-helper-mobile">Tocca per info • Tieni premuto per selezionare / possesso</span>
      </div>
    </div>
  `;

  root.querySelector('#carteCrumbRoot')?.addEventListener('click', () => {
    viewState.level = 'games';
    viewState.activeGame = null;
    viewState.activeSetId = null;
    renderCarteView();
  });

  root.querySelector('#carteCrumbGame')?.addEventListener('click', () => {
    viewState.level = 'sets';
    viewState.activeSetId = null;
    renderCarteView();
  });

  root.querySelector('#carteAddManualCardBtn')?.addEventListener('click', () => {
    openAddCardModal(setObj, {
      onAdded: () => renderCarteView(),
      onToast: notify
    });
  });

  root.querySelector('#carteExportSetBtn')?.addEventListener('click', () => {
    exportSetToJson(setObj, getCardsForSet(setObj.id));
    notify(`Esportato JSON di "${setObj.name}"`);
  });

  root.querySelector('#carteEditCurrentSetBtn')?.addEventListener('click', () => {
    openSetEditorModal(setObj, setObj.game, {
      onSaved: () => renderCarteView(),
      onDeleted: () => {
        viewState.level = 'sets';
        viewState.activeSetId = null;
        renderCarteView();
      },
      onToast: notify
    });
  });

  const searchInput = root.querySelector('#carteSearchInput');
  const clearBtn = root.querySelector('#carteClearSearchBtn');

  searchInput?.addEventListener('input', (e) => {
    viewState.searchQuery = e.target.value;
    viewState.binderPage = 1;
    if (clearBtn) clearBtn.style.display = viewState.searchQuery ? 'flex' : 'none';
    renderCardsGridContent(setObj);
  });

  clearBtn?.addEventListener('click', () => {
    viewState.searchQuery = '';
    viewState.binderPage = 1;
    if (searchInput) searchInput.value = '';
    clearBtn.style.display = 'none';
    renderCardsGridContent(setObj);
  });

  root.querySelectorAll('[data-status-filter]').forEach((chip) => {
    chip.addEventListener('click', () => {
      viewState.statusFilter = chip.dataset.statusFilter;
      viewState.binderPage = 1;
      root.querySelectorAll('[data-status-filter]').forEach((c) => c.classList.toggle('active', c === chip));
      renderCardsGridContent(setObj);
    });
  });

  root.querySelector('#carteRarityFilter')?.addEventListener('change', (e) => {
    viewState.rarityFilter = e.target.value;
    viewState.binderPage = 1;
    renderCardsGridContent(setObj);
  });

  root.querySelector('#carteLangFilter')?.addEventListener('change', (e) => {
    viewState.languageFilter = e.target.value;
    viewState.binderPage = 1;
    renderCardsGridContent(setObj);
  });

  root.querySelector('#carteViewModeToggle')?.addEventListener('change', (e) => {
    viewState.viewMode = e.target.checked ? 'binder' : 'grid';
    localStorage.setItem(VIEW_MODE_KEY, viewState.viewMode);
    viewState.binderPage = 1;
    renderCardsGridContent(setObj);
  });

  renderCardsGridContent(setObj);
}

function updateLiveHeaderStats(setId) {
  const stats = getSetStats(setId);
  const progressText = document.getElementById('carteSetProgressText');
  const progressFill = document.getElementById('carteSetProgressFill');
  const chipAll = document.getElementById('carteChipAll');
  const chipOwned = document.getElementById('carteChipOwned');
  const chipMissing = document.getElementById('carteChipMissing');

  if (progressText) progressText.textContent = `${stats.owned} / ${stats.total} Carte • ${stats.percent}% Completato`;
  if (progressFill) progressFill.style.width = `${stats.percent}%`;
  if (chipAll) chipAll.textContent = `Tutte (${stats.total})`;
  if (chipOwned) chipOwned.textContent = `Possedute (${stats.owned})`;
  if (chipMissing) chipMissing.textContent = `Mancanti (${stats.missing})`;
}

function createCardTileElement(card, setObj) {
  const tile = document.createElement('div');
  tile.className = `carte-tile ${card.owned ? 'is-owned' : 'is-missing'}`;
  tile.dataset.cardId = card.id;
  tile.tabIndex = 0;
  tile.setAttribute('role', 'button');
  tile.setAttribute('aria-label', `${card.name}${card.owned ? ', posseduta' : ', mancante'}`);

  const thumbUrl = getCardThumbUrl(card);
  const qty = Math.max(1, Number(card.quantity) || 1);
  const langCode = (card.language || 'IT').toUpperCase();

  tile.innerHTML = `
    <div class="carte-tile-media">
      ${thumbUrl
        ? `<img src="${esc(thumbUrl)}" alt="${esc(card.name)}" loading="lazy" decoding="async" draggable="false">`
        : `<div class="carte-tile-fallback">
            <span class="carte-tile-fallback-num">${card.number ? `#${esc(card.number)}` : ''}</span>
            <span class="carte-tile-fallback-name">${esc(card.name)}</span>
          </div>`}
      <div class="carte-tile-missing-label">Mancante</div>
      <div class="carte-tile-owned-badge">x${qty} • ${esc(langCode)}</div>
    </div>
    <div class="carte-tile-footer">
      <span class="carte-tile-num">${card.number ? `#${esc(card.number)}` : '—'}</span>
      <span class="carte-tile-name" title="${esc(card.name)}">${esc(card.name)}</span>
    </div>
  `;

  const imgEl = tile.querySelector('img');
  if (imgEl) {
    imgEl.addEventListener('error', () => {
      if (card.image_url && imgEl.src !== card.image_url) {
        imgEl.src = card.image_url;
      } else {
        imgEl.remove();
      }
    });
  }

  attachCardInteractions(tile, card, setObj);
  return tile;
}

function syncTileVisualState(tile, card) {
  tile.classList.toggle('is-owned', Boolean(card.owned));
  tile.classList.toggle('is-missing', !card.owned);
  tile.setAttribute('aria-label', `${card.name}${card.owned ? ', posseduta' : ', mancante'}`);
  const badge = tile.querySelector('.carte-tile-owned-badge');
  if (badge) {
    const qty = Math.max(1, Number(card.quantity) || 1);
    const langCode = (card.language || 'IT').toUpperCase();
    badge.textContent = `x${qty} • ${langCode}`;
  }
}

function attachCardInteractions(tile, card, setObj) {
  let pressTimer = null;
  let startX = 0;
  let startY = 0;
  let pointerId = null;
  let longPressTriggered = false;
  let suppressNextClick = false;

  const cancelPress = () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
      activePressTimer = null;
    }
    tile.classList.remove('is-pressing');
    pointerId = null;
  };

  tile.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  tile.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelPress();
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    longPressTriggered = false;

    tile.classList.add('is-pressing');

    pressTimer = setTimeout(async () => {
      longPressTriggered = true;
      suppressNextClick = true;
      tile.classList.remove('is-pressing');
      pressTimer = null;
      activePressTimer = null;

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(25);
        } catch {}
      }

      const updated = await toggleCardOwned(card.id, setObj.id);
      if (!updated) return;

      tile.classList.add('is-just-toggled');
      setTimeout(() => tile.classList.remove('is-just-toggled'), 260);

      updateLiveHeaderStats(setObj.id);

      if (viewState.statusFilter !== 'all') {
        renderCardsGridContent(setObj);
      } else {
        syncTileVisualState(tile, updated);
      }
    }, LONG_PRESS_MS);
    activePressTimer = pressTimer;
  });

  tile.addEventListener('pointermove', (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const dx = Math.abs(e.clientX - startX);
    const dy = Math.abs(e.clientY - startY);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      cancelPress();
    }
  });

  tile.addEventListener('pointerup', (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    cancelPress();
  });

  tile.addEventListener('pointercancel', cancelPress);
  tile.addEventListener('pointerleave', () => {
    if (pressTimer) cancelPress();
  });

  tile.addEventListener('click', (e) => {
    if (suppressNextClick || longPressTriggered) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClick = false;
      longPressTriggered = false;
      return;
    }

    const latestCard = getCardsForSet(setObj.id).find((c) => c.id === card.id) || card;
    openCardDetailModal(latestCard, setObj, {
      onChange: () => {
        updateLiveHeaderStats(setObj.id);
        renderCardsGridContent(setObj);
      },
      onToast: notify
    });
  });

  tile.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tile.click();
    }
  });
}

function renderCardsGridContent(setObj) {
  const container = document.getElementById('carteCardsContainer');
  if (!container) return;

  const allCards = getCardsForSet(setObj.id);
  const filtered = getFilteredCards(allCards);

  if (allCards.length === 0) {
    container.innerHTML = `
      <div class="carte-empty-state compact">
        <h3>Questa raccolta è ancora vuota</h3>
        <p>Aggiungi carte manualmente con il pulsante "+ Aggiungi Carta" qui sopra.</p>
      </div>
    `;
    return;
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="carte-empty-state compact">
        <h3>Nessuna carta corrisponde ai filtri</h3>
        <p>Prova a rimuovere la ricerca o a cambiare i filtri di stato, rarità o lingua.</p>
      </div>
    `;
    return;
  }

  const isBinder = viewState.viewMode === 'binder';
  container.innerHTML = '';

  if (isBinder) {
    const totalPages = Math.max(1, Math.ceil(filtered.length / BINDER_PAGE_SIZE));
    if (viewState.binderPage > totalPages) viewState.binderPage = totalPages;
    if (viewState.binderPage < 1) viewState.binderPage = 1;

    const startIdx = (viewState.binderPage - 1) * BINDER_PAGE_SIZE;
    const pageCards = filtered.slice(startIdx, startIdx + BINDER_PAGE_SIZE);

    const binderWrap = document.createElement('div');
    binderWrap.className = 'carte-binder-wrapper';

    const grid = document.createElement('div');
    grid.className = 'carte-grid is-binder';

    pageCards.forEach((card) => {
      grid.appendChild(createCardTileElement(card, setObj));
    });

    for (let i = pageCards.length; i < BINDER_PAGE_SIZE; i++) {
      const slot = document.createElement('div');
      slot.className = 'carte-binder-empty-slot';
      grid.appendChild(slot);
    }

    const pager = document.createElement('div');
    pager.className = 'carte-binder-pager';
    pager.innerHTML = `
      <button type="button" class="carte-btn carte-btn-secondary carte-pager-btn" id="cartePrevPageBtn" ${viewState.binderPage <= 1 ? 'disabled' : ''}>‹ Pagina prec.</button>
      <span class="carte-pager-indicator">Pagina <strong>${viewState.binderPage}</strong> di ${totalPages}</span>
      <button type="button" class="carte-btn carte-btn-secondary carte-pager-btn" id="carteNextPageBtn" ${viewState.binderPage >= totalPages ? 'disabled' : ''}>Pagina succ. ›</button>
    `;

    binderWrap.appendChild(grid);
    binderWrap.appendChild(pager);
    container.appendChild(binderWrap);

    pager.querySelector('#cartePrevPageBtn')?.addEventListener('click', () => {
      if (viewState.binderPage > 1) {
        viewState.binderPage -= 1;
        renderCardsGridContent(setObj);
      }
    });

    pager.querySelector('#carteNextPageBtn')?.addEventListener('click', () => {
      if (viewState.binderPage < totalPages) {
        viewState.binderPage += 1;
        renderCardsGridContent(setObj);
      }
    });
  } else {
    const grid = document.createElement('div');
    grid.className = 'carte-grid is-continuous';
    const frag = document.createDocumentFragment();
    filtered.forEach((card) => {
      frag.appendChild(createCardTileElement(card, setObj));
    });
    grid.appendChild(frag);
    container.appendChild(grid);
  }
}
