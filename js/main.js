import {
  supabaseClient,
  currentUser,
  initAuth,
  setCloudStatus,
  syncItemToSupabase,
  syncBatchItemsToSupabase,
  syncCategoriesToSupabase,
  deleteItemFromSupabase,
  setupRealtimeSubscriptions,
  formatRowToItem,
  flushSyncQueue
} from './supabase.js';

import {
  openCheckerModal,
  stopCheckerModal,
  resetCheckerPreview,
  getLastScanCategory,
  setLastScanCategory,
  searchCoverByTitle
} from './scanner.js';

import {
  getTodayString,
  cleanVolumeNumber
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

import {
  initListRenderer,
  renderList,
  updateFilterBarChips,
  closeGroupModal
} from './render/list.js';

import {
  mountCarteSection,
  unmountCarteSection,
  refreshCarteSection
} from './carte/carteView.js';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('Service Worker non registrato:', err);
    });
  });
}

window.addEventListener('online', async () => {
  await flushSyncQueue();
  if (state.activeSet === 'Carte') {
    await refreshCarteSection(true);
  } else {
    renderList();
  }
});

const categoryFilter = document.getElementById('categoryFilter');
const mobileCategoryFilter = document.getElementById('mobileCategoryFilter');
const setTabs = document.getElementById('setTabs');
const toggleSortBtn = document.getElementById('toggleSortBtn');
const sortIndicatorText = document.getElementById('sortIndicatorText');
const autoFetchCoversBtn = document.getElementById('autoFetchCoversBtn');

const topAppBar = document.querySelector('.top-app-bar');
const timeFilterRowEl = document.getElementById('timeFilterRow');
const contentListEl = document.getElementById('contentList');
const purchasedSectionEl = document.getElementById('purchasedSection');
const sidebarCategoryBlock = document.getElementById('sidebarCategoryBlock');
const openModalBtnEl = document.getElementById('openModalBtn');
const carteRoot = document.getElementById('carteRoot');

const seriesSearchInput = document.getElementById('seriesSearchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');

const purchasedList = document.getElementById('purchasedList');
const togglePurchasedBtn = document.getElementById('togglePurchasedBtn');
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

let isBatchFetchingCovers = false;

function applyActiveSectionLayout() {
  const isCarte = state.activeSet === 'Carte';
  const isLoggedIn = Boolean(appContent && appContent.style.display !== 'none');

  if (isCarte) {
    document.querySelector('.alphabet-jump-rail')?.remove();
    if (topAppBar) topAppBar.style.display = 'none';
    if (timeFilterRowEl) timeFilterRowEl.style.display = 'none';
    if (contentListEl) contentListEl.style.display = 'none';
    if (purchasedSectionEl) purchasedSectionEl.style.display = 'none';
    if (sidebarCategoryBlock) sidebarCategoryBlock.style.display = 'none';
    if (openModalBtnEl) openModalBtnEl.style.display = 'none';
    if (carteRoot) carteRoot.style.display = 'block';
    mountCarteSection({ onToast: showToastNotice });
  } else {
    unmountCarteSection();
    if (carteRoot) carteRoot.style.display = 'none';
    if (topAppBar) topAppBar.style.display = '';
    if (contentListEl) contentListEl.style.display = '';
    if (sidebarCategoryBlock) sidebarCategoryBlock.style.display = '';
    if (openModalBtnEl) openModalBtnEl.style.display = isLoggedIn ? 'flex' : 'none';
    updateFilterBarChips();
    renderList();
  }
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

if (categoryFilter) categoryFilter.addEventListener('change', (e) => handleCategorySelectChange(e.target.value));
if (mobileCategoryFilter) mobileCategoryFilter.addEventListener('change', (e) => handleCategorySelectChange(e.target.value));

if (toggleSortBtn) {
  toggleSortBtn.addEventListener('click', () => {
    let mode = getCurrentSortMode();
    if (state.activeSet === 'Posseduti') {
      const order = ['name', 'number', 'rating_desc', 'rating_asc'];
      mode = order[(order.indexOf(mode) + 1) % order.length];
    } else {
      if (mode === 'date') mode = 'name';
      else if (mode === 'name') mode = 'number';
      else mode = 'date';
    }
    setCurrentSortMode(mode);
    sortIndicatorText.textContent = SORT_LABELS[mode] || 'Per Data';
    renderList();
  });
}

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
      await new Promise(r => setTimeout(r, 450));
    }

    isBatchFetchingCovers = false;
    showToastNotice(`Fatto! Trovate ${foundCount} copertine su ${total}.`);
  });
}

if (setTabs) {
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
    applyActiveSectionLayout();
  });
}

if (seriesSearchInput) {
  seriesSearchInput.addEventListener('input', (e) => {
    state.searchSeriesQuery = e.target.value.trim().toLowerCase();
    clearSearchBtn.style.display = state.searchSeriesQuery ? 'flex' : 'none';
    renderList();
  });
}

if (clearSearchBtn) {
  clearSearchBtn.addEventListener('click', () => {
    seriesSearchInput.value = '';
    state.searchSeriesQuery = '';
    clearSearchBtn.style.display = 'none';
    renderList();
  });
}

if (togglePurchasedBtn) {
  togglePurchasedBtn.addEventListener('click', () => {
    state.isPurchasedSectionOpen = !state.isPurchasedSectionOpen;
    localStorage.setItem('pref_purchased_open', state.isPurchasedSectionOpen);
    purchasedList.classList.toggle('open', state.isPurchasedSectionOpen);
    chevronIcon.classList.toggle('open', state.isPurchasedSectionOpen);
    togglePurchasedBtn.setAttribute('aria-expanded', String(state.isPurchasedSectionOpen));
  });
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
  if (scannerVariantGroupWrapper) scannerVariantGroupWrapper.style.display = isComicOrManga ? 'flex' : 'none';

  customCat.addEventListener('change', (e) => {
    setLastScanCategory(e.target.value);
    const isManga = /manga|comic|fumett/i.test(e.target.value);
    if (scannerVariantGroupWrapper) scannerVariantGroupWrapper.style.display = isManga ? 'flex' : 'none';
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
  if (localStorage.getItem('last_notified_date') === todayStr) return;

  const todayReleases = appData.items.filter(i => i.set === 'Acquisti' && !i.purchased && i.date === todayStr);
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
    if (state.activeSet === 'Carte') return;
    if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      if (e.shiftKey) executeRedo(renderList, showToastNotice);
      else executeUndo(renderList, showToastNotice);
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
      closeGroupModal();
    }
    return;
  }

  if (state.activeSet === 'Carte') {
    if (e.key === '/') {
      const carteSearch = document.getElementById('carteSearchInput');
      if (carteSearch) {
        e.preventDefault();
        carteSearch.focus();
      }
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
    closeGroupModal();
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

async function autoSyncSteamLibrary(force = false) {
  const LAST_SYNC_KEY = 'myliste_last_steam_sync';
  const COOLDOWN_MS = 12 * 60 * 60 * 1000;

  const lastSync = Number(localStorage.getItem(LAST_SYNC_KEY) || 0);
  if (!force && (Date.now() - lastSync) < COOLDOWN_MS) {
    return;
  }

  try {
    const res = await fetch('https://weathered-salad-0133.valentegabriele00.workers.dev/?steam_library=1');
    if (!res.ok) return;

    const data = await res.json();
    const games = data?.games || [];
    if (!games.length) return;

    localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));

    if (!appData.categories.includes('Videogiochi')) {
      appData.categories.push('Videogiochi');
      syncCategoriesToSupabase(appData.categories);
    }

    const existingTitles = new Set(
      appData.items
        .filter(i => /videogioc|game/i.test(i.category || ''))
        .map(i => (i.title || '').trim().toLowerCase())
    );

    const newItems = [];

    for (const game of games) {
      const cleanName = (game.name || '').trim();
      if (!cleanName || existingTitles.has(cleanName.toLowerCase())) continue;

      const isUnplayed = (game.playtimeMinutes || 0) === 0;
      const newItem = {
        id: generateUniqueId(),
        title: cleanName,
        groupName: '',
        set: 'Posseduti',
        category: 'Videogiochi',
        date: null,
        number: null,
        isbn: null,
        coverUrl: game.coverUrl || '',
        rating: null,
        unplayed: isUnplayed,
        purchased: true,
        completed: false,
        isRead: false,
        isVariant: false,
        missingGapNotice: null,
        readingChapter: '',
        privateComment: game.playtimeMinutes > 0
          ? `Tempo di gioco Steam: ${(game.playtimeMinutes / 60).toFixed(1)}h`
          : '',
        createdAt: new Date().toISOString()
      };

      appData.items.unshift(newItem);
      newItems.push(newItem);
      existingTitles.add(cleanName.toLowerCase());
    }

    if (newItems.length > 0) {
      saveData();
      updateCategoryDropdown();
      if (state.activeSet !== 'Carte') renderList();
      await syncBatchItemsToSupabase(newItems);
      showToastNotice(`Sincronizzati ${newItems.length} nuovi giochi da Steam!`);
    }
  } catch (err) {
    console.warn('Auto-sync Steam fallito:', err);
  }
}

async function fetchDataFromSupabase() {
  if (!supabaseClient || !currentUser) return;
  try {
    const { data: catData, error: catErr } = await supabaseClient.from('categories').select('name');
    if (!catErr && catData && catData.length > 0) {
      appData.categories = catData.map(c => c.name);
    }

    const { data: itemData, error: itemErr } = await supabaseClient.from('items').select('*');
    if (itemErr) throw itemErr;

    if (itemData) {
      appData.items = itemData.map(formatRowToItem);
    }

    setCloudStatus('online');
    saveData();
    updateCategoryDropdown();
    if (state.activeSet !== 'Carte') {
      renderList();
    }
    await flushSyncQueue();
    await refreshCarteSection(true);

    setTimeout(() => {
      autoSyncSteamLibrary(false);
    }, 2000);
  } catch (err) {
    console.error('Errore recupero dati Supabase:', err);
    setCloudStatus('error');
  }
}

function handleAuthSuccess(user) {
  if (authOverlay) authOverlay.style.display = 'none';
  if (appContent) appContent.style.display = 'flex';
  if (openModalBtnEl) openModalBtnEl.style.display = state.activeSet === 'Carte' ? 'none' : 'flex';

  if (accountUserEmail) accountUserEmail.textContent = user.email;
  if (currentAccountDisplay) currentAccountDisplay.textContent = user.email;

  fetchDataFromSupabase();
  setupRealtimeSubscriptions(appData, {
    onDataChange: () => {
      saveData();
      if (state.activeSet !== 'Carte') renderList();
    }
  });
  checkAndTriggerTodayNotifications();
}

function handleAuthLogout() {
  unmountCarteSection();
  if (authOverlay) authOverlay.style.display = 'flex';
  if (appContent) appContent.style.display = 'none';
  if (openModalBtnEl) openModalBtnEl.style.display = 'none';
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

  sortIndicatorText.textContent = SORT_LABELS[getCurrentSortMode()] || 'Per Data';

  if (state.isPurchasedSectionOpen) {
    purchasedList.classList.add('open');
    chevronIcon.classList.add('open');
    togglePurchasedBtn.setAttribute('aria-expanded', 'true');
  }

  updateCategoryDropdown();
  applyActiveSectionLayout();
}

initListRenderer({
  renderList,
  showToastNotice,
  openCreateModalWithTitle,
  openEditModal,
  openQuickActionSheet,
  onOpenQuickSheet: openQuickActionSheet,
  onDeletePosseduti: handleDeletePossedutiPrompt,
  deleteItemWithUndo,
  syncPurchasedWithPosseduti,
  rollbackPurchasedFromPosseduti
});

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
