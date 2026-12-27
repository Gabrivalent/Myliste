import {
  supabaseClient,
  currentUser,
  initAuth,
  setCloudStatus,
  syncItemToSupabase,
  deleteItemFromSupabase,
  setupRealtimeSubscriptions,
  formatRowToItem,
  flushSyncQueue
} from './supabase.js';

import {
  openCheckerModal,
  stopCheckerModal,
  resetCheckerPreview,
  escapeHtml,
  getLastScanCategory,
  setLastScanCategory,
  searchCoverByTitle
} from './scanner.js';

import {
  getCategoryColor,
  getTodayString,
  getDateStatus,
  getMonthYearTitle,
  calculateMissingGaps,
  cleanVolumeNumber,
  formatDisplayTitle,
  getCoverFallbackText,
  renderRatingRingHtml
} from './ui.js';

import {
  appData,
  state,
  saveData,
  pushHistoryAction,
  generateUniqueId,
  getCurrentSortMode,
  setCurrentSortMode,
  executeUndo,
  executeRedo,
  SORT_LABELS
} from './state.js';

import { initShelfModule } from './shelf.js';

import {
  initModals,
  openCreateModal,
  openCreateModalWithTitle,
  openEditModal,
  openQuickActionSheet,
  closeQuickActionSheet,
  closeModal,
  closeBatchModal,
  openBatchModal,
  openFullHistoryModal,
  closeSettingsModal,
  handleDeletePossedutiPrompt
} from './modals.js';

const TRASH_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    <line x1="10" y1="11" x2="10" y2="17"></line>
    <line x1="14" y1="11" x2="14" y2="17"></line>
  </svg>
`;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('Service Worker non registrato:', err);
    });
  });
}

window.addEventListener('online', async () => {
  await flushSyncQueue();
  renderList();
});

const contentList = document.getElementById('contentList');
const categoryFilter = document.getElementById('categoryFilter');
const mobileCategoryFilter = document.getElementById('mobileCategoryFilter');
const setTabs = document.getElementById('setTabs');
const timeFilterRow = document.getElementById('timeFilterRow');
const toggleSortBtn = document.getElementById('toggleSortBtn');
const sortIndicatorText = document.getElementById('sortIndicatorText');
const autoFetchCoversBtn = document.getElementById('autoFetchCoversBtn');

const groupModalBackdrop = document.getElementById('groupModalBackdrop');
const closeGroupModalBtn = document.getElementById('closeGroupModalBtn');
const groupModalTopBar = document.getElementById('groupModalTopBar');
const groupModalTitle = document.getElementById('groupModalTitle');
const groupChildrenList = document.getElementById('groupChildrenList');

const seriesSearchInput = document.getElementById('seriesSearchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');

const purchasedSection = document.getElementById('purchasedSection');
const purchasedList = document.getElementById('purchasedList');
const togglePurchasedBtn = document.getElementById('togglePurchasedBtn');
const purchasedCount = document.getElementById('purchasedCount');
const chevronIcon = document.getElementById('chevronIcon');

const undoToast = document.getElementById('undoToast');
const undoToastMsg = document.getElementById('undoToastMsg');
const undoBtn = document.getElementById('undoBtn');

const toggleSidebarBtn = document.getElementById('toggleSidebarBtn');
const twitchSidebar = document.getElementById('twitchSidebar');

const mobileCenterScanBtn = document.getElementById('mobileCenterScanBtn');
const closeCheckerModalBtn = document.getElementById('closeCheckerModalBtn');
const checkerEditDetailsBtn = document.getElementById('checkerEditDetailsBtn');
const checkerManualDetailsPanel = document.getElementById('checkerManualDetailsPanel');
const scannerVariantGroupWrapper = document.getElementById('scannerVariantGroupWrapper');

const notificationsToggleCheckbox = document.getElementById('notificationsToggleCheckbox');
const moreActionsBtn = document.getElementById('moreActionsBtn');
const moreDropdownMenu = document.getElementById('moreDropdownMenu');
const historyMenuBtn = document.getElementById('historyDropdownBtn');

const authOverlay = document.getElementById('authOverlay');
const appContent = document.getElementById('appContent');
const accountUserEmail = document.getElementById('accountUserEmail');
const currentAccountDisplay = document.getElementById('currentAccountDisplay');
const loginForm = document.getElementById('loginForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');
const authErrorMsg = document.getElementById('authErrorMsg');
const logoutBtn = document.getElementById('logoutBtn');

let alphabetRailElement = null;
let isBatchFetchingCovers = false;

if (closeGroupModalBtn && groupModalBackdrop) {
  closeGroupModalBtn.addEventListener('click', () => groupModalBackdrop.classList.remove('active'));
  groupModalBackdrop.addEventListener('click', (e) => {
    if (e.target === groupModalBackdrop) groupModalBackdrop.classList.remove('active');
  });
}

function hexToRgba(hex, alpha = 0.16) {
  const clean = String(hex || '#38bdf8').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 56;
  const g = parseInt(clean.substring(2, 4), 16) || 189;
  const b = parseInt(clean.substring(4, 6), 16) || 248;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

if (toggleSidebarBtn && twitchSidebar) {
  toggleSidebarBtn.addEventListener('click', () => {
    twitchSidebar.classList.toggle('collapsed');
  });
}

function populateSelectOptions(selectEl, previous) {
  if (!selectEl) return;
  selectEl.innerHTML = '<option value="Tutte">Tutte le Categorie</option>';

  appData.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    if (cat === previous) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

export function updateCategoryDropdown() {
  const previous = state.activeCategory;
  populateSelectOptions(categoryFilter, previous);
  populateSelectOptions(mobileCategoryFilter, previous);

  if (!appData.categories.includes(state.activeCategory) && state.activeCategory !== 'Tutte') {
    state.activeCategory = 'Generale';
    if (categoryFilter) categoryFilter.value = 'Generale';
    if (mobileCategoryFilter) mobileCategoryFilter.value = 'Generale';
  }
}

function handleCategorySelectChange(newVal) {
  state.activeCategory = newVal;
  localStorage.setItem('pref_category', state.activeCategory);
  if (categoryFilter && categoryFilter.value !== newVal) categoryFilter.value = newVal;
  if (mobileCategoryFilter && mobileCategoryFilter.value !== newVal) mobileCategoryFilter.value = newVal;
  renderList();
}

if (categoryFilter) {
  categoryFilter.addEventListener('change', (e) => handleCategorySelectChange(e.target.value));
}

if (mobileCategoryFilter) {
  mobileCategoryFilter.addEventListener('change', (e) => handleCategorySelectChange(e.target.value));
}

toggleSortBtn.addEventListener('click', () => {
  let mode = getCurrentSortMode();
  if (state.activeSet === 'Posseduti') {
    const order = ['name', 'number', 'rating_desc', 'rating_asc'];
    const idx = order.indexOf(mode);
    mode = order[(idx + 1) % order.length];
  } else {
    if (mode === 'date') mode = 'name';
    else if (mode === 'name') mode = 'number';
    else mode = 'date';
  }

  setCurrentSortMode(mode);
  sortIndicatorText.textContent = SORT_LABELS[mode] || 'Per Data';
  renderList();
});

if (autoFetchCoversBtn) {
  autoFetchCoversBtn.addEventListener('click', async () => {
    if (moreDropdownMenu) moreDropdownMenu.classList.remove('open');
    if (isBatchFetchingCovers) return;

    const missingGroups = new Map();
    appData.items.forEach(item => {
      if (item.set === 'Acquisti' || item.coverUrl) return;
      const key = `${item.title.trim().toLowerCase()}|||${(item.category || 'Generale').trim().toLowerCase()}`;
      if (!missingGroups.has(key)) {
        missingGroups.set(key, { title: item.title, category: item.category || 'Generale', items: [] });
      }
      missingGroups.get(key).items.push(item);
    });

    const total = missingGroups.size;
    if (total === 0) {
      showToastNotice('Tutte le schede hanno già una copertina!');
      return;
    }

    isBatchFetchingCovers = true;
    let foundCount = 0;
    let doneCount = 0;

    for (const group of missingGroups.values()) {
      doneCount++;
      showToastNotice(`Ricerca copertine: ${doneCount}/${total} (${group.title})...`);
      const cover = await searchCoverByTitle(group.title, group.category);
      if (cover) {
        foundCount++;
        for (const it of group.items) {
          it.coverUrl = cover;
          await syncItemToSupabase(it, saveData);
        }
        saveData();
        renderList();
      }
      await new Promise(r => setTimeout(r, 380));
    }

    isBatchFetchingCovers = false;
    showToastNotice(`Fatto! Trovate ${foundCount} copertine su ${total}.`);
  });
}

setTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item-btn');
  if (!btn || !btn.dataset.set) return;

  document.querySelectorAll('#setTabs .nav-item-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
  });

  btn.classList.add('active');
  btn.setAttribute('aria-selected', 'true');
  state.activeSet = btn.dataset.set;
  state.activeTimeFilter = 'all';
  localStorage.setItem('pref_set', state.activeSet);
  localStorage.setItem('pref_time_filter', 'all');

  sortIndicatorText.textContent = SORT_LABELS[getCurrentSortMode()] || 'Per Data';
  updateFilterBarChips();
  renderList();
});

export function updateFilterBarChips() {
  if (state.activeSet === 'Acquisti') {
    timeFilterRow.style.display = 'flex';
    timeFilterRow.innerHTML = `
      <button class="time-chip ${state.activeTimeFilter === 'all' ? 'active' : ''}" data-filter="all" type="button">Tutti</button>
      <button class="time-chip ${state.activeTimeFilter === 'today' ? 'active' : ''}" data-filter="today" type="button">Oggi</button>
      <button class="time-chip ${state.activeTimeFilter === 'week' ? 'active' : ''}" data-filter="week" type="button">Questa Settimana</button>
      <button class="time-chip ${state.activeTimeFilter === 'month' ? 'active' : ''}" data-filter="month" type="button">Questo Mese</button>
      <button class="time-chip ${state.activeTimeFilter === 'nodate' ? 'active' : ''}" data-filter="nodate" type="button">Senza Data</button>
    `;
  } else if (state.activeSet === 'Posseduti') {
    timeFilterRow.style.display = 'flex';
    timeFilterRow.innerHTML = `
      <button class="time-chip ${state.activeTimeFilter === 'all' ? 'active' : ''}" data-filter="all" type="button">Tutti</button>
      <button class="time-chip ${state.activeTimeFilter === 'scored' ? 'active' : ''}" data-filter="scored" type="button">Valutati</button>
      <button class="time-chip ${state.activeTimeFilter === 'unplayed' ? 'active' : ''}" data-filter="unplayed" type="button">Da iniziare</button>
      <button class="time-chip ${state.activeTimeFilter === 'completed' ? 'active' : ''}" data-filter="completed" type="button">Completati</button>
      <button class="time-chip ${state.activeTimeFilter === 'unread' ? 'active' : ''}" data-filter="unread" type="button">In corso</button>
    `;
  } else if (state.activeSet === 'Liste') {
    timeFilterRow.style.display = 'flex';
    timeFilterRow.innerHTML = `
      <button class="time-chip ${state.activeTimeFilter === 'all' ? 'active' : ''}" data-filter="all" type="button">Tutti</button>
      <button class="time-chip ${state.activeTimeFilter === 'hasnum' ? 'active' : ''}" data-filter="hasnum" type="button">Con Numero #</button>
      <button class="time-chip ${state.activeTimeFilter === 'nonum' ? 'active' : ''}" data-filter="nonum" type="button">Generici</button>
    `;
  } else {
    timeFilterRow.style.display = 'none';
  }

  timeFilterRow.querySelectorAll('.time-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      timeFilterRow.querySelectorAll('.time-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      state.activeTimeFilter = chip.dataset.filter;
      localStorage.setItem('pref_time_filter', state.activeTimeFilter);
      renderList();
    });
  });
}

seriesSearchInput.addEventListener('input', (e) => {
  state.searchSeriesQuery = e.target.value.trim().toLowerCase();
  clearSearchBtn.style.display = state.searchSeriesQuery ? 'flex' : 'none';
  renderList();
});

clearSearchBtn.addEventListener('click', () => {
  seriesSearchInput.value = '';
  state.searchSeriesQuery = '';
  clearSearchBtn.style.display = 'none';
  renderList();
});

togglePurchasedBtn.addEventListener('click', () => {
  state.isPurchasedSectionOpen = !state.isPurchasedSectionOpen;
  localStorage.setItem('pref_purchased_open', state.isPurchasedSectionOpen);
  purchasedList.classList.toggle('open', state.isPurchasedSectionOpen);
  chevronIcon.classList.toggle('open', state.isPurchasedSectionOpen);
  togglePurchasedBtn.setAttribute('aria-expanded', String(state.isPurchasedSectionOpen));
});

function matchesActiveFilter(item) {
  if (state.activeTimeFilter === 'all') return true;

  if (state.activeSet === 'Acquisti') {
    if (state.activeTimeFilter === 'nodate') return !item.date;
    if (!item.date) return false;

    const todayStr = getTodayString();
    const [ty, tm, td] = todayStr.split('-').map(Number);
    const today = new Date(ty, tm - 1, td);
    today.setHours(0, 0, 0, 0);

    const [iy, im, id] = item.date.split('-').map(Number);
    const itemDateObj = new Date(iy, im - 1, id);
    itemDateObj.setHours(0, 0, 0, 0);

    if (state.activeTimeFilter === 'today') return item.date === todayStr;
    if (state.activeTimeFilter === 'month') return item.date.slice(0, 7) === todayStr.slice(0, 7);
    if (state.activeTimeFilter === 'week') {
      const currentDayOfWeek = today.getDay();
      const distanceToMonday = (currentDayOfWeek + 6) % 7;
      const monday = new Date(today);
      monday.setDate(today.getDate() - distanceToMonday);
      monday.setHours(0, 0, 0, 0);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      return itemDateObj >= monday && itemDateObj <= sunday;
    }
  } else if (state.activeSet === 'Posseduti') {
    if (state.activeTimeFilter === 'scored') return !item.unplayed && item.rating !== null && item.rating !== undefined;
    if (state.activeTimeFilter === 'unplayed') return Boolean(item.unplayed);
    if (state.activeTimeFilter === 'completed') return Boolean(item.completed || item.isRead);
    if (state.activeTimeFilter === 'unread') return !item.completed && !item.isRead && !item.unplayed;
  } else if (state.activeSet === 'Liste') {
    const hasNum = cleanVolumeNumber(item.number) !== '';
    if (state.activeTimeFilter === 'hasnum') return hasNum;
    if (state.activeTimeFilter === 'nonum') return !hasNum;
  }

  return true;
}

function sortItems(itemsArray) {
  const currentSortMode = getCurrentSortMode();

  return [...itemsArray].sort((a, b) => {
    if (currentSortMode === 'name') {
      return a.title.localeCompare(b.title);
    } else if (currentSortMode === 'rating_desc') {
      const scoreA = (a.unplayed || a.rating === null || a.rating === undefined) ? -1 : Number(a.rating);
      const scoreB = (b.unplayed || b.rating === null || b.rating === undefined) ? -1 : Number(b.rating);
      return scoreB - scoreA;
    } else if (currentSortMode === 'rating_asc') {
      const scoreA = (a.unplayed || a.rating === null || a.rating === undefined) ? 999 : Number(a.rating);
      const scoreB = (b.unplayed || b.rating === null || b.rating === undefined) ? 999 : Number(b.rating);
      return scoreA - scoreB;
    } else if (currentSortMode === 'number') {
      const numA = parseInt(cleanVolumeNumber(a.number), 10) || 0;
      const numB = parseInt(cleanVolumeNumber(b.number), 10) || 0;
      return numA - numB;
    } else {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date.localeCompare(b.date);
    }
  });
}

function createSectionDivider(label) {
  const div = document.createElement('div');
  div.className = 'section-group-divider';
  div.id = `group_section_${encodeURIComponent(label)}`;
  div.innerHTML = `
    <span class="section-group-badge">${escapeHtml(label)}</span>
    <span class="section-group-line"></span>
  `;
  return div;
}

function getGroupKeyForCard(item, sortMode) {
  if (sortMode === 'name') {
    const firstChar = (item.title || '').trim().charAt(0).toUpperCase();
    if (/[0-9]/.test(firstChar)) return '0 - 9';
    if (/[A-Z]/.test(firstChar)) return firstChar;
    return '#';
  }

  if (sortMode === 'rating_desc' || sortMode === 'rating_asc') {
    const ref = item.representativeItem || item;
    if (ref.unplayed || ref.rating === null || ref.rating === undefined) return 'Da iniziare';
    const score = Number(ref.rating);
    if (score >= 90) return '90 - 100';
    if (score >= 80) return '80 - 89';
    if (score >= 70) return '70 - 79';
    if (score >= 50) return '50 - 69';
    return 'Sotto 50';
  }

  if (sortMode === 'number') {
    const num = parseInt(cleanVolumeNumber(item.number || item.maxNumber || ''), 10);
    if (isNaN(num) || num <= 0) return 'Singolo / Altro';
    if (num <= 10) return '#1 - 10';
    if (num <= 25) return '#11 - 25';
    if (num <= 50) return '#26 - 50';
    return '#51+';
  }

  if (sortMode === 'date') {
    if (!item.date) return 'Senza Data';
    return getMonthYearTitle(item.date);
  }

  return '';
}

function updateAlphabetRail(presentGroups) {
  if (alphabetRailElement) {
    alphabetRailElement.remove();
    alphabetRailElement = null;
  }

  const isNameSort = getCurrentSortMode() === 'name';
  if (!isNameSort || !presentGroups || presentGroups.length <= 2) return;

  const rail = document.createElement('div');
  rail.className = 'alphabet-jump-rail';

  presentGroups.forEach(grp => {
    const letterBtn = document.createElement('div');
    letterBtn.className = 'alphabet-jump-letter';
    letterBtn.textContent = grp === '0 - 9' ? '#' : grp;
    letterBtn.title = `Salta a ${grp}`;

    letterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetEl = document.getElementById(`group_section_${encodeURIComponent(grp)}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    rail.appendChild(letterBtn);
  });

  document.body.appendChild(rail);
  alphabetRailElement = rail;
}

function buildCoverHtml(item) {
  if (item.coverUrl) {
    return `<div class="bento-cover"><img src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" onerror="this.parentElement.innerHTML='<span class=\\'bento-cover-fallback\\'>${escapeHtml(getCoverFallbackText(item))}</span>';"></div>`;
  }
  return `<div class="bento-cover"><span class="bento-cover-fallback">${escapeHtml(getCoverFallbackText(item))}</span></div>`;
}

function buildWatermarkText(item, maxNumberOverride = null) {
  const raw = maxNumberOverride !== null ? cleanVolumeNumber(maxNumberOverride) : cleanVolumeNumber(item.number);
  if (!raw) return '';
  if (/^\d+$/.test(raw)) return `#${raw}`;
  return raw.toUpperCase();
}

function buildStatusPillsHtml(item, extraOptions = {}) {
  const pills = [];

  if (item.completed || item.isRead) {
    pills.push(`<span class="bento-pill status-done">Completato</span>`);
  } else if (item.unplayed) {
    pills.push(`<span class="bento-pill status-pending">Da iniziare</span>`);
  } else {
    pills.push(`<span class="bento-pill status-progress">In corso</span>`);
  }

  if (item.readingChapter) {
    pills.push(`<span class="bento-pill">Cap. ${escapeHtml(item.readingChapter)}</span>`);
  } else if (extraOptions.hasMissingGaps) {
    pills.push(`<span class="bento-pill gap-warn">Mancano vol.</span>`);
  }

  return pills.slice(0, 2).join('');
}

export function renderList() {
  contentList.innerHTML = '';
  purchasedList.innerHTML = '';

  let filtered = [];
  if (state.activeSet === 'Posseduti') {
    filtered = appData.items.filter(item => item.set === 'Posseduti' || item.set === 'Voti');
  } else {
    filtered = appData.items.filter(item => item.set === state.activeSet);
  }

  if (state.activeCategory !== 'Tutte' && state.activeCategory !== 'Generale') {
    filtered = filtered.filter(item => item.category === state.activeCategory);
  }

  if (state.searchSeriesQuery) {
    filtered = filtered.filter(item =>
      item.title.toLowerCase().includes(state.searchSeriesQuery) ||
      (item.groupName && item.groupName.toLowerCase().includes(state.searchSeriesQuery))
    );
  }

  if (state.activeSet === 'Acquisti') {
    renderPurchasesLayout(filtered);
  } else if (state.activeSet === 'Posseduti') {
    renderPossedutiAggregatedLayout(filtered);
  } else {
    purchasedSection.style.display = 'none';
    renderStandardLayout(filtered);
  }
}

function renderPurchasesLayout(items) {
  const timeFiltered = items.filter(matchesActiveFilter);
  const activeItems = timeFiltered.filter(i => !i.purchased);
  const purchasedItems = timeFiltered.filter(i => i.purchased);

  if (purchasedItems.length > 0) {
    purchasedSection.style.display = 'block';
    purchasedCount.textContent = purchasedItems.length;
    const purchasedFrag = document.createDocumentFragment();
    sortItems(purchasedItems).forEach(item => {
      purchasedFrag.appendChild(createItemCard(item, true));
    });
    purchasedList.appendChild(purchasedFrag);
  } else {
    purchasedSection.style.display = 'none';
  }

  if (activeItems.length === 0 && purchasedItems.length === 0) {
    updateAlphabetRail([]);
    if (state.searchSeriesQuery) {
      contentList.innerHTML = `
        <div class="empty-state-box">
          <span>Nessun elemento trovato per "${escapeHtml(state.searchSeriesQuery)}".</span>
          <button type="button" class="quick-add-search-btn" id="quickAddSearchedBtn">
            + Aggiungi "${escapeHtml(state.searchSeriesQuery)}" agli Acquisti
          </button>
        </div>
      `;
      document.getElementById('quickAddSearchedBtn').addEventListener('click', () => {
        openCreateModalWithTitle(state.searchSeriesQuery);
      });
    } else {
      contentList.innerHTML = `<div class="empty-state-box">Nessun elemento presente con questi filtri.</div>`;
    }
    return;
  }

  const sortedActive = sortItems(activeItems);
  const currentMode = getCurrentSortMode();
  let currentGroup = null;
  const groupsList = [];
  const fragment = document.createDocumentFragment();

  sortedActive.forEach(item => {
    const groupKey = getGroupKeyForCard(item, currentMode);
    if (groupKey && groupKey !== currentGroup) {
      currentGroup = groupKey;
      groupsList.push(currentGroup);
      fragment.appendChild(createSectionDivider(currentGroup));
    }
    fragment.appendChild(createItemCard(item, false));
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}

function renderPossedutiAggregatedLayout(items) {
  purchasedSection.style.display = 'none';
  const filtered = items.filter(matchesActiveFilter);

  if (filtered.length === 0) {
    updateAlphabetRail([]);
    contentList.innerHTML = `<div class="empty-state-box">Nessun elemento posseduto con questi filtri.</div>`;
    return;
  }

  const currentMode = getCurrentSortMode();
  const seriesMap = new Map();

  filtered.forEach(item => {
    const key = `${item.title.trim().toLowerCase()}|||${(item.category || 'Generale').trim().toLowerCase()}`;
    if (!seriesMap.has(key)) {
      seriesMap.set(key, []);
    }
    seriesMap.get(key).push(item);
  });

  const aggregatedSeriesList = [];

  seriesMap.forEach((vols) => {
    const regularVols = vols.filter(v => !v.isVariant);
    regularVols.sort((a, b) => (parseInt(cleanVolumeNumber(a.number), 10) || 0) - (parseInt(cleanVolumeNumber(b.number), 10) || 0));

    const ratedItem = vols.find(v => v.rating !== null && v.rating !== undefined && !v.unplayed);
    const highestVolItem = regularVols.length > 0 ? regularVols[regularVols.length - 1] : vols[0];

    if (ratedItem && (highestVolItem.rating === null || highestVolItem.rating === undefined)) {
      highestVolItem.rating = ratedItem.rating;
      highestVolItem.unplayed = false;
    }

    const coverItem = vols.find(v => v.coverUrl);
    if (coverItem && !highestVolItem.coverUrl) {
      highestVolItem.coverUrl = coverItem.coverUrl;
    }

    const groupItem = vols.find(v => v.groupName && v.groupName.trim());
    const resolvedGroupName = groupItem ? groupItem.groupName.trim() : '';

    const missingGaps = calculateMissingGaps(regularVols);
    const maxNumClean = cleanVolumeNumber(highestVolItem.number);

    aggregatedSeriesList.push({
      representativeItem: highestVolItem,
      title: highestVolItem.title,
      groupName: resolvedGroupName,
      maxNumber: maxNumClean,
      allVolumes: vols,
      regularVolumes: regularVols,
      regularCount: regularVols.length,
      hasMissingGaps: missingGaps.length > 0
    });
  });

  /* ===== ACCORPAMENTO MATRIOSCA PER GRUPPO / SAGA ===== */
  const displayEntries = [];
  const sagaMap = new Map();

  aggregatedSeriesList.forEach(series => {
    if (series.groupName) {
      const gKey = `${series.groupName.toLowerCase()}|||${(series.representativeItem.category || 'Generale').toLowerCase()}`;
      if (!sagaMap.has(gKey)) {
        sagaMap.set(gKey, {
          isGroup: true,
          title: series.groupName,
          category: series.representativeItem.category || 'Generale',
          children: []
        });
      }
      sagaMap.get(gKey).children.push(series);
    } else {
      displayEntries.push({ isGroup: false, title: series.title, series });
    }
  });

  sagaMap.forEach(saga => {
    if (saga.children.length === 1) {
      displayEntries.push({ isGroup: false, title: saga.children[0].title, series: saga.children[0] });
    } else {
      const scores = saga.children
        .map(c => c.representativeItem)
        .filter(i => !i.unplayed && i.rating !== null && i.rating !== undefined)
        .map(i => Number(i.rating));
      const avgRating = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
      const firstCover = saga.children.find(c => c.representativeItem.coverUrl)?.representativeItem.coverUrl || '';
      saga.representativeItem = {
        title: saga.title,
        category: saga.category,
        coverUrl: firstCover,
        rating: avgRating,
        unplayed: avgRating === null
      };
      displayEntries.push(saga);
    }
  });

  displayEntries.sort((a, b) => {
    if (currentMode === 'name') {
      return a.title.localeCompare(b.title);
    }
    const refA = a.isGroup ? a.representativeItem : a.series.representativeItem;
    const refB = b.isGroup ? b.representativeItem : b.series.representativeItem;
    if (currentMode === 'rating_desc') {
      const sA = (refA.unplayed || refA.rating === null || refA.rating === undefined) ? -1 : Number(refA.rating);
      const sB = (refB.unplayed || refB.rating === null || refB.rating === undefined) ? -1 : Number(refB.rating);
      return sB - sA;
    }
    if (currentMode === 'rating_asc') {
      const sA = (refA.unplayed || refA.rating === null || refA.rating === undefined) ? 999 : Number(refA.rating);
      const sB = (refB.unplayed || refB.rating === null || refB.rating === undefined) ? 999 : Number(refB.rating);
      return sA - sB;
    }
    const maxA = a.isGroup ? 0 : (parseInt(a.series.maxNumber, 10) || 0);
    const maxB = b.isGroup ? 0 : (parseInt(b.series.maxNumber, 10) || 0);
    return maxB - maxA;
  });

  let currentGroup = null;
  const groupsList = [];
  const fragment = document.createDocumentFragment();

  displayEntries.forEach(entry => {
    const groupKey = getGroupKeyForCard(entry.isGroup ? entry : entry.series, currentMode);
    if (groupKey && groupKey !== currentGroup) {
      currentGroup = groupKey;
      groupsList.push(currentGroup);
      fragment.appendChild(createSectionDivider(currentGroup));
    }
    if (entry.isGroup) {
      fragment.appendChild(createGroupSagaCard(entry));
    } else {
      fragment.appendChild(createPossedutiAggregatedCard(entry.series));
    }
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}

function createGroupSagaCard(saga) {
  const card = document.createElement('div');
  const catColor = getCategoryColor(saga.category || 'Generale');
  card.className = 'item-card bento-card';
  card.style.setProperty('--cat-accent', catColor);
  card.style.setProperty('--cat-accent-soft', hexToRgba(catColor, 0.16));

  const ringHtml = renderRatingRingHtml(saga.representativeItem.rating, saga.representativeItem.unplayed);
  const subTitles = saga.children.map(c => c.title).join(' · ');

  card.innerHTML = `
    ${buildCoverHtml(saga.representativeItem)}
    <div class="bento-body">
      <div class="bento-title">${escapeHtml(saga.title)}</div>
      <div class="bento-status-row">
        <span class="bento-pill status-progress">${saga.children.length} serie</span>
      </div>
      <div class="bento-comment">${escapeHtml(subTitles)}</div>
    </div>
    <div class="bento-right">
      ${ringHtml}
    </div>
    <span class="bento-watermark">×${saga.children.length}</span>
  `;

  card.addEventListener('click', () => {
    openGroupModal(saga);
  });

  return card;
}

function openGroupModal(saga) {
  if (!groupModalBackdrop || !groupChildrenList) return;
  const catColor = getCategoryColor(saga.category || 'Generale');
  if (groupModalTopBar) groupModalTopBar.style.background = catColor;
  if (groupModalTitle) groupModalTitle.textContent = saga.title;

  groupChildrenList.innerHTML = '';
  saga.children.forEach(series => {
    const childCard = createPossedutiAggregatedCard(series);
    childCard.addEventListener('click', () => {
      groupModalBackdrop.classList.remove('active');
    }, { capture: true });
    groupChildrenList.appendChild(childCard);
  });

  groupModalBackdrop.classList.add('active');
}

function createPossedutiAggregatedCard(series) {
  const item = series.representativeItem;
  const card = document.createElement('div');
  card.dataset.id = item.id;
  const catColor = getCategoryColor(item.category || 'Generale');

  card.className = 'item-card bento-card';
  card.style.setProperty('--cat-accent', catColor);
  card.style.setProperty('--cat-accent-soft', hexToRgba(catColor, 0.16));

  const watermarkText = buildWatermarkText(item, series.maxNumber);
  const statusPillsHtml = buildStatusPillsHtml(item, { hasMissingGaps: series.hasMissingGaps });
  const commentHtml = item.privateComment ? `<div class="bento-comment">${escapeHtml(item.privateComment)}</div>` : '';
  const ringHtml = renderRatingRingHtml(item.rating, item.unplayed);

  card.innerHTML = `
    ${buildCoverHtml(item)}
    <div class="bento-body">
      <div class="bento-title">${escapeHtml(item.title)}</div>
      <div class="bento-status-row">
        ${statusPillsHtml}
      </div>
      ${commentHtml}
    </div>
    <div class="bento-right">
      ${ringHtml}
      <div class="bento-hover-actions">
        ${series.maxNumber ? `<button type="button" class="quick-plus-btn" title="Aggiungi volume successivo">+1</button>` : ''}
        <button type="button" class="icon-btn delete-card-btn" title="Elimina" aria-label="Elimina">
          ${TRASH_SVG}
        </button>
      </div>
    </div>
    ${watermarkText ? `<span class="bento-watermark">${escapeHtml(watermarkText)}</span>` : ''}
  `;

  const plusBtn = card.querySelector('.quick-plus-btn');
  if (plusBtn) {
    plusBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await createDirectNextOwnedVolume(series);
    });
  }

  const delBtn = card.querySelector('.delete-card-btn');
  if (delBtn) {
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleDeletePossedutiPrompt(series);
    });
  }

  card.addEventListener('click', () => {
    openQuickActionSheet(series);
  });

  return card;
}

async function createDirectNextOwnedVolume(series) {
  const currentMax = parseInt(series.maxNumber, 10);
  const nextNumber = isNaN(currentMax) ? 1 : currentMax + 1;
  const item = series.representativeItem;

  const newItem = {
    id: generateUniqueId(),
    title: item.title,
    groupName: item.groupName || '',
    set: 'Posseduti',
    category: item.category || 'Generale',
    date: null,
    number: String(nextNumber),
    isbn: null,
    coverUrl: item.coverUrl || '',
    rating: null,
    unplayed: false,
    purchased: true,
    completed: false,
    isRead: false,
    isVariant: false,
    missingGapNotice: null,
    readingChapter: item.readingChapter || '',
    privateComment: '',
    createdAt: new Date().toISOString()
  };

  appData.items.unshift(newItem);
  pushHistoryAction({ type: 'INSERT', data: { ...newItem } });
  saveData();
  await syncItemToSupabase(newItem, saveData);

  renderList();
  showToastNotice(`Aggiunto "${newItem.title} #${nextNumber}" a Posseduti!`);
}

function createItemCard(item, isCompact) {
  const card = document.createElement('div');
  card.dataset.id = item.id;
  const catName = escapeHtml(item.category || 'Generale');
  const catColor = getCategoryColor(item.category || 'Generale');
  const dateInfo = getDateStatus(item.date);
  const cleanNum = cleanVolumeNumber(item.number);

  if (item.set === 'Acquisti') {
    const isVariant = Boolean(item.isVariant || (item.number && String(item.number).toLowerCase().includes('variant')));
    const statusClass = dateInfo.colorClass || '';
    const compactClass = isCompact ? 'compact-purchased' : '';
    card.className = `item-card ${statusClass} ${compactClass}`;

    const checkHtml = `
      <button type="button" class="check-btn ${item.purchased ? 'checked' : ''}" aria-label="${item.purchased ? 'Segna da comprare' : 'Segna come acquistato'}">
        <div class="custom-checkbox">
          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
            <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/>
          </svg>
        </div>
      </button>
    `;

    let dateBadgeHtml = '';
    if (item.date) {
      const badgeClass = dateInfo.badgeType === 'today' ? 'badge-today' :
                         dateInfo.badgeType === 'countdown' ? 'badge-countdown' : '';
      dateBadgeHtml = `<span class="date-badge ${badgeClass}">${escapeHtml(dateInfo.badgeText)}</span>`;
    }

    const plusNextHtml = (cleanNum && !isNaN(parseInt(cleanNum, 10)) && !item.completed)
      ? `<button type="button" class="quick-plus-btn" title="Aggiungi il volume successivo">+1</button>`
      : '';

    const mainValueHtml = cleanNum ? `<span class="item-num">#${escapeHtml(cleanNum)}</span>` : '';
    const completedHtml = item.completed ? `<span class="completed-badge">Fine</span>` : '';
    const foilBadgeHtml = isVariant ? `<span class="foil-sparkle-badge">★ Variant</span>` : '';

    card.innerHTML = `
      <div class="card-left-section">
        ${checkHtml}
        <div class="item-main-details">
          <div class="item-tags-row">
            <span class="item-tag-inline" style="color: ${catColor};">${catName}</span>
            ${completedHtml}
            ${foilBadgeHtml}
          </div>
          <span class="item-name">${escapeHtml(item.title)}</span>
        </div>
      </div>

      <div class="card-right-section">
        ${dateBadgeHtml}
        ${plusNextHtml}
        ${mainValueHtml}
        <button type="button" class="icon-btn delete-card-btn" title="Elimina volume" aria-label="Elimina volume">
          ${TRASH_SVG}
        </button>
      </div>
    `;

    card.querySelector('.check-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const prev = { ...item };
      item.purchased = !item.purchased;

      pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
      saveData();
      syncItemToSupabase(item, saveData);

      if (item.purchased) {
        syncPurchasedWithPosseduti(item);
      } else {
        rollbackPurchasedFromPosseduti(item);
      }

      renderList();
    });

    const plusBtn = card.querySelector('.quick-plus-btn');
    if (plusBtn) {
      plusBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const nextNum = (parseInt(cleanNum, 10) || 0) + 1;
        const newItem = {
          id: generateUniqueId(),
          title: item.title,
          groupName: item.groupName || '',
          set: 'Acquisti',
          category: item.category || 'Generale',
          date: null,
          number: String(nextNum),
          isbn: null,
          coverUrl: item.coverUrl || '',
          rating: null,
          unplayed: false,
          purchased: false,
          completed: false,
          isRead: false,
          isVariant: false,
          missingGapNotice: null,
          readingChapter: '',
          privateComment: '',
          createdAt: new Date().toISOString()
        };
        appData.items.unshift(newItem);
        pushHistoryAction({ type: 'INSERT', data: { ...newItem } });
        saveData();
        await syncItemToSupabase(newItem, saveData);
        renderList();
        showToastNotice(`"${newItem.title} #${nextNum}" aggiunto agli Acquisti!`);
      });
    }

    const delBtn = card.querySelector('.delete-card-btn');
    if (delBtn) {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const displayTitle = formatDisplayTitle(item);
        if (confirm(`Vuoi davvero eliminare "${displayTitle}"?`)) {
          deleteItemWithUndo(item);
        }
      });
    }

    card.addEventListener('click', (e) => {
      if (e.target.closest('.check-btn') || e.target.closest('.quick-plus-btn') || e.target.closest('.delete-card-btn')) return;
      openEditModal(item);
    });

    return card;
  }

  const compactClass = isCompact ? 'compact-purchased' : '';
  card.className = `item-card bento-card ${compactClass}`;
  card.style.setProperty('--cat-accent', catColor);
  card.style.setProperty('--cat-accent-soft', hexToRgba(catColor, 0.16));

  const watermarkText = buildWatermarkText(item);
  const commentHtml = item.privateComment ? `<div class="bento-comment">${escapeHtml(item.privateComment)}</div>` : '';
  const statusPillsHtml = buildStatusPillsHtml(item);

  card.innerHTML = `
    ${buildCoverHtml(item)}
    <div class="bento-body">
      <div class="bento-title">${escapeHtml(item.title)}</div>
      <div class="bento-status-row">
        ${statusPillsHtml}
      </div>
      ${commentHtml}
    </div>
    <div class="bento-right">
      ${renderRatingRingHtml(item.rating, item.unplayed)}
      <div class="bento-hover-actions">
        <button type="button" class="icon-btn delete-card-btn" title="Elimina" aria-label="Elimina">
          ${TRASH_SVG}
        </button>
      </div>
    </div>
    ${watermarkText ? `<span class="bento-watermark">${escapeHtml(watermarkText)}</span>` : ''}
  `;

  const delBtn = card.querySelector('.delete-card-btn');
  if (delBtn) {
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const displayTitle = formatDisplayTitle(item);
      if (confirm(`Vuoi davvero eliminare "${displayTitle}"?`)) {
        deleteItemWithUndo(item);
      }
    });
  }

  card.addEventListener('click', (e) => {
    if (e.target.closest('.delete-card-btn')) return;
    openEditModal(item);
  });

  return card;
}

function renderStandardLayout(items) {
  const filtered = items.filter(matchesActiveFilter);

  if (filtered.length === 0) {
    updateAlphabetRail([]);
    contentList.innerHTML = `<div class="empty-state-box">Nessun elemento presente in "${state.activeSet}".</div>`;
    return;
  }

  const sorted = sortItems(filtered);
  const currentMode = getCurrentSortMode();
  let currentGroup = null;
  const groupsList = [];
  const fragment = document.createDocumentFragment();

  sorted.forEach(item => {
    const groupKey = getGroupKeyForCard(item, currentMode);
    if (groupKey && groupKey !== currentGroup) {
      currentGroup = groupKey;
      groupsList.push(currentGroup);
      fragment.appendChild(createSectionDivider(currentGroup));
    }
    fragment.appendChild(createItemCard(item, false));
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}

export async function syncPurchasedWithPosseduti(purchasedItem) {
  const itemCategory = purchasedItem.category || 'Generale';
  const cleanNum = cleanVolumeNumber(purchasedItem.number);
  let coverUrl = purchasedItem.coverUrl || '';

  if (!coverUrl && purchasedItem.title) {
    coverUrl = await searchCoverByTitle(purchasedItem.title, itemCategory);
  }

  const newItem = {
    id: generateUniqueId(),
    title: purchasedItem.title,
    groupName: purchasedItem.groupName || '',
    set: 'Posseduti',
    category: itemCategory,
    date: null,
    number: cleanNum,
    isbn: purchasedItem.isbn || null,
    coverUrl,
    rating: null,
    unplayed: true,
    purchased: true,
    completed: Boolean(purchasedItem.completed),
    isRead: false,
    isVariant: Boolean(purchasedItem.isVariant),
    autoGeneratedFromPurchase: true,
    missingGapNotice: null,
    readingChapter: '',
    privateComment: '',
    createdAt: new Date().toISOString()
  };

  appData.items.unshift(newItem);
  syncItemToSupabase(newItem, saveData);

  showToastNotice(`"${purchasedItem.title}" aggiunto in Posseduti ${cleanNum ? '(Vol. #' + cleanNum + ')' : ''}`);
  saveData();
  renderList();
}

export function rollbackPurchasedFromPosseduti(uncheckItem) {
  const titleClean = uncheckItem.title.trim().toLowerCase();
  const itemCategory = uncheckItem.category || 'Generale';
  const cleanNum = cleanVolumeNumber(uncheckItem.number);

  const existingPosseduto = appData.items.find(
    i => i.set === 'Posseduti' &&
         i.title.trim().toLowerCase() === titleClean &&
         (i.category || 'Generale') === itemCategory &&
         cleanVolumeNumber(i.number) === cleanNum
  );

  if (existingPosseduto) {
    appData.items = appData.items.filter(i => i.id !== existingPosseduto.id);
    deleteItemFromSupabase(existingPosseduto.id);
    showToastNotice(`"${uncheckItem.title}" rimosso da Posseduti`);
  }

  saveData();
}

export function deleteItemWithUndo(item) {
  pushHistoryAction({ type: 'DELETE', data: { ...item } });
  state.deletedItemBuffer = { ...item };
  appData.items = appData.items.filter(i => i.id !== item.id);
  saveData();
  deleteItemFromSupabase(item.id);
  renderList();

  undoBtn.style.display = 'inline-block';
  undoToastMsg.textContent = `"${item.title}" eliminato`;
  undoToast.classList.add('show');

  if (state.undoTimeoutId) clearTimeout(state.undoTimeoutId);
  state.undoTimeoutId = setTimeout(() => {
    undoToast.classList.remove('show');
    state.deletedItemBuffer = null;
  }, 5000);
}

if (undoBtn) {
  undoBtn.addEventListener('click', () => {
    if (state.deletedItemBuffer) {
      appData.items.unshift(state.deletedItemBuffer);
      saveData();
      syncItemToSupabase(state.deletedItemBuffer, saveData);
      renderList();
      state.deletedItemBuffer = null;
      undoToast.classList.remove('show');
      if (state.undoTimeoutId) clearTimeout(state.undoTimeoutId);
    }
  });
}

export function showToastNotice(message) {
  undoToastMsg.textContent = message;
  undoBtn.style.display = 'none';
  undoToast.classList.add('show');

  if (state.undoTimeoutId) clearTimeout(state.undoTimeoutId);
  state.undoTimeoutId = setTimeout(() => {
    undoToast.classList.remove('show');
    undoBtn.style.display = 'inline-block';
  }, 4500);
}

async function handleFastScanAction(actionType, payload) {
  const targetSetSelect = document.getElementById('scannerTargetSetPreset');
  const targetSet = targetSetSelect ? targetSetSelect.value : 'Posseduti';

  const customTitle = document.getElementById('scannerCustomTitle');
  const customVol = document.getElementById('scannerCustomVol');
  const customCat = document.getElementById('scannerCustomCat');
  const customVariant = document.getElementById('scannerCustomVariant');

  if (actionType === 'BUY_EXISTING') {
    const prev = { ...payload };
    payload.purchased = true;
    pushHistoryAction({ type: 'UPDATE', prev, next: { ...payload } });
    saveData();
    syncItemToSupabase(payload, saveData);
    syncPurchasedWithPosseduti(payload);
    renderList();
    showToastNotice(`"${payload.title}" acquistato e spostato in Posseduti!`);
    resetCheckerPreview();
  } else if (actionType === 'ADD_NEW') {
    const finalTitle = (customTitle && customTitle.value.trim()) ? customTitle.value.trim() : payload.title;
    const finalVol = (customVol && customVol.value.trim()) ? cleanVolumeNumber(customVol.value.trim()) : cleanVolumeNumber(payload.number);
    const finalCat = (customCat && customCat.value) ? customCat.value : payload.category;

    setLastScanCategory(finalCat);

    let coverUrl = payload.coverUrl || '';
    if (!coverUrl && finalTitle && targetSet !== 'Acquisti') {
      coverUrl = await searchCoverByTitle(finalTitle, finalCat);
    }

    const isComicOrManga = /manga|comic|fumett/i.test(finalCat);
    const finalVariant = (isComicOrManga && customVariant) ? customVariant.checked : Boolean(payload.isVariant);

    const newItem = {
      id: generateUniqueId(),
      title: finalTitle,
      groupName: '',
      set: targetSet,
      category: finalCat || 'Generale',
      date: null,
      number: finalVol,
      isbn: payload.isbn || null,
      coverUrl,
      rating: null,
      unplayed: targetSet === 'Posseduti',
      purchased: targetSet === 'Posseduti',
      completed: false,
      isRead: false,
      isVariant: finalVariant,
      missingGapNotice: null,
      readingChapter: '',
      privateComment: '',
      createdAt: new Date().toISOString()
    };

    appData.items.unshift(newItem);
    pushHistoryAction({ type: 'INSERT', data: { ...newItem } });
    saveData();
    syncItemToSupabase(newItem, saveData);

    renderList();
    showToastNotice(`"${newItem.title}" aggiunto a ${targetSet}!`);
    resetCheckerPreview();
  }
}

function populateScannerCategories() {
  const customCat = document.getElementById('scannerCustomCat');
  if (!customCat) return;
  customCat.innerHTML = '';

  const rememberedCategory = getLastScanCategory(state.activeCategory !== 'Tutte' ? state.activeCategory : 'Manga');

  appData.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    if (cat === rememberedCategory) opt.selected = true;
    customCat.appendChild(opt);
  });

  const isComicOrManga = /manga|comic|fumett/i.test(customCat.value);
  if (scannerVariantGroupWrapper) {
    scannerVariantGroupWrapper.style.display = isComicOrManga ? 'flex' : 'none';
  }

  customCat.addEventListener('change', (e) => {
    setLastScanCategory(e.target.value);
    const isManga = /manga|comic|fumett/i.test(e.target.value);
    if (scannerVariantGroupWrapper) {
      scannerVariantGroupWrapper.style.display = isManga ? 'flex' : 'none';
    }
  });
}

function triggerFastScanner() {
  populateScannerCategories();
  const targetSetSelect = document.getElementById('scannerTargetSetPreset');
  if (targetSetSelect) {
    targetSetSelect.value = (state.activeSet === 'Acquisti' || state.activeSet === 'Posseduti') ? state.activeSet : 'Posseduti';
  }
  openCheckerModal(appData, state.activeCategory, handleFastScanAction);
}

if (mobileCenterScanBtn) mobileCenterScanBtn.addEventListener('click', triggerFastScanner);
if (closeCheckerModalBtn) closeCheckerModalBtn.addEventListener('click', stopCheckerModal);

if (checkerEditDetailsBtn && checkerManualDetailsPanel) {
  checkerEditDetailsBtn.addEventListener('click', () => {
    const isHidden = checkerManualDetailsPanel.style.display === 'none';
    checkerManualDetailsPanel.style.display = isHidden ? 'flex' : 'none';
    checkerEditDetailsBtn.textContent = isHidden ? 'Nascondi Dettagli' : 'Modifica Dettagli';
  });
}

function checkAndTriggerTodayNotifications() {
  if (!state.notificationsEnabled) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const todayStr = getTodayString();
  const lastNotifiedDate = localStorage.getItem('last_notified_date');

  if (lastNotifiedDate === todayStr) return;

  const todayReleases = appData.items.filter(
    i => i.set === 'Acquisti' && !i.purchased && i.date === todayStr
  );

  if (todayReleases.length > 0) {
    const titleText = todayReleases.length === 1
      ? `In uscita oggi: ${todayReleases[0].title} ${cleanVolumeNumber(todayReleases[0].number) ? '#' + cleanVolumeNumber(todayReleases[0].number) : ''}`
      : `Oggi ci sono ${todayReleases.length} uscite in programma!`;

    const bodyText = todayReleases.map(i => `${i.title} ${cleanVolumeNumber(i.number) ? '#' + cleanVolumeNumber(i.number) : ''}`).join(', ');

    try {
      new Notification(titleText, {
        body: bodyText,
        icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'><rect width='192' height='192' rx='40' fill='%230d0e12'/><circle cx='96' cy='96' r='48' fill='%2338bdf8'/></svg>"
      });
      localStorage.setItem('last_notified_date', todayStr);
    } catch (e) {}
  }
}

if (notificationsToggleCheckbox) {
  notificationsToggleCheckbox.checked = state.notificationsEnabled;
  notificationsToggleCheckbox.addEventListener('change', async (e) => {
    if (e.target.checked) {
      if (!('Notification' in window)) {
        alert('Il tuo browser non supporta le notifiche native.');
        e.target.checked = false;
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        state.notificationsEnabled = true;
        localStorage.setItem('pref_notifications', 'true');
        showToastNotice('Notifiche native attivate!');
        checkAndTriggerTodayNotifications();
      } else {
        state.notificationsEnabled = false;
        localStorage.setItem('pref_notifications', 'false');
        e.target.checked = false;
        alert('Permesso per le notifiche negato nelle impostazioni.');
      }
    } else {
      state.notificationsEnabled = false;
      localStorage.setItem('pref_notifications', 'false');
      showToastNotice('Notifiche disattivate.');
    }
  });
}

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    if (e.key === 'z' || e.key === 'Z') {
      if (e.shiftKey) {
        e.preventDefault();
        executeRedo(renderList, showToastNotice);
      } else {
        e.preventDefault();
        executeUndo(renderList, showToastNotice);
      }
      return;
    } else if (e.key === 'y' || e.key === 'Y') {
      e.preventDefault();
      executeRedo(renderList, showToastNotice);
      return;
    }
  }

  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    if (e.key === 'Escape') {
      document.activeElement.blur();
      closeModal();
      closeBatchModal();
      stopCheckerModal();
      closeQuickActionSheet();
      closeSettingsModal();
      if (groupModalBackdrop) groupModalBackdrop.classList.remove('active');
    }
    return;
  }

  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    openCreateModal();
  } else if (e.key === 'b' || e.key === 'B') {
    e.preventDefault();
    openBatchModal();
  } else if (e.key === '/') {
    e.preventDefault();
    seriesSearchInput.focus();
  } else if (e.key === 'Escape') {
    closeModal();
    closeBatchModal();
    stopCheckerModal();
    closeQuickActionSheet();
    closeSettingsModal();
    if (groupModalBackdrop) groupModalBackdrop.classList.remove('active');
  }
});

if (moreActionsBtn && moreDropdownMenu) {
  moreActionsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    moreDropdownMenu.classList.toggle('open');
  });

  document.addEventListener('click', () => {
    moreDropdownMenu.classList.remove('open');
  });
}

if (historyMenuBtn) {
  historyMenuBtn.addEventListener('click', () => {
    if (moreDropdownMenu) moreDropdownMenu.classList.remove('open');
    openFullHistoryModal();
  });
}

async function fetchDataFromSupabase() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data: catData, error: catErr } = await supabaseClient
      .from('categories')
      .select('name');

    if (!catErr && catData && catData.length > 0) {
      appData.categories = catData.map(c => c.name);
    }

    const { data: itemData, error: itemErr } = await supabaseClient
      .from('items')
      .select('*');

    if (itemErr) throw itemErr;

    if (itemData) {
      appData.items = itemData.map(formatRowToItem);
    }

    setCloudStatus('online');
    saveData();
    updateCategoryDropdown();
    renderList();

    await flushSyncQueue();
  } catch (err) {
    console.error('Errore recupero dati Supabase:', err);
    setCloudStatus('error');
  }
}

function handleAuthSuccess(user) {
  if (authOverlay) authOverlay.style.display = 'none';
  if (appContent) appContent.style.display = 'flex';
  const openModalBtn = document.getElementById('openModalBtn');
  if (openModalBtn) openModalBtn.style.display = 'flex';

  if (accountUserEmail) accountUserEmail.textContent = user.email;
  if (currentAccountDisplay) currentAccountDisplay.textContent = user.email;

  fetchDataFromSupabase();
  setupRealtimeSubscriptions(appData, {
    onDataChange: () => {
      saveData();
      renderList();
    }
  });
  checkAndTriggerTodayNotifications();
}

function handleAuthLogout() {
  if (authOverlay) authOverlay.style.display = 'flex';
  if (appContent) appContent.style.display = 'none';
  const openModalBtn = document.getElementById('openModalBtn');
  if (openModalBtn) openModalBtn.style.display = 'none';
  setCloudStatus('offline');
}

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'Verifica in corso...';
    if (authErrorMsg) authErrorMsg.style.display = 'none';

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: loginEmail.value.trim(),
        password: loginPassword.value
      });
      if (error) throw error;
      loginForm.reset();
      handleAuthSuccess(data.user);
    } catch (err) {
      if (authErrorMsg) {
        authErrorMsg.textContent = err.message || 'Credenziali non valide.';
        authErrorMsg.style.display = 'block';
      }
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.textContent = 'Accedi';
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    if (confirm('Vuoi davvero disconnettere questo account?')) {
      closeSettingsModal();
      await supabaseClient.auth.signOut();
    }
  });
}

export function initApp() {
  if (state.activeSet === 'Voti') {
    state.activeSet = 'Posseduti';
    localStorage.setItem('pref_set', 'Posseduti');
  }

  document.querySelectorAll('#setTabs .nav-item-btn').forEach(b => {
    const isSelected = b.dataset.set === state.activeSet;
    b.classList.toggle('active', isSelected);
    b.setAttribute('aria-selected', String(isSelected));
  });

  updateFilterBarChips();
  sortIndicatorText.textContent = SORT_LABELS[getCurrentSortMode()] || 'Per Data';

  if (state.isPurchasedSectionOpen) {
    purchasedList.classList.add('open');
    chevronIcon.classList.add('open');
    togglePurchasedBtn.setAttribute('aria-expanded', 'true');
  }

  updateCategoryDropdown();
  renderList();
}

initShelfModule({
  onEditItem: (item) => openEditModal(item),
  onDataChanged: () => renderList(),
  onToastNotice: (msg) => showToastNotice(msg)
});

initModals({
  renderList,
  showToastNotice,
  updateCategoryDropdown,
  updateFilterBarChips,
  deleteItemWithUndo,
  syncPurchasedWithPosseduti,
  rollbackPurchasedFromPosseduti,
  initApp
});

initApp();

initAuth({
  onAuthSuccess: handleAuthSuccess,
  onAuthLogout: handleAuthLogout
});
