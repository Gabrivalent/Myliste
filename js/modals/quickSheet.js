import {
  appData,
  state,
  saveData,
  pushHistoryAction
} from '../state.js';

import {
  syncItemToSupabase,
  deleteItemFromSupabase
} from '../supabase.js';

import {
  getCategoryColor,
  cleanVolumeNumber,
  getCoverFallbackText,
  renderRatingRingHtml
} from '../ui.js';

import {
  escapeHtml,
  searchCoverByTitle
} from '../scanner.js';
import { openMangaShelf3D } from '../shelf.js';
import {
  showCustomConfirm,
  showCustomPrompt,
  showCustomSeriesDeleteDialog
} from './dialogs.js';

let callbacks = {
  renderList: () => {},
  showToastNotice: () => {},
  deleteItemWithUndo: () => {},
  openEditModal: () => {}
};

const quickActionModalBackdrop = document.getElementById('quickActionModalBackdrop');
const closeQuickSheetBtn = document.getElementById('closeQuickSheetBtn');
const quickSheetTopBar = document.getElementById('quickSheetTopBar');
const quickSheetCoverWrap = document.getElementById('quickSheetCoverWrap');
const quickSheetTitle = document.getElementById('quickSheetTitle');
const quickSheetSubtitle = document.getElementById('quickSheetSubtitle');
const quickSheetRingWrap = document.getElementById('quickSheetRingWrap');
const quickStatusPills = document.getElementById('quickStatusPills');
const quickRatingSlider = document.getElementById('quickRatingSlider');
const quickRatingNumber = document.getElementById('quickRatingNumber');
const quickVolMinusBtn = document.getElementById('quickVolMinusBtn');
const quickVolValue = document.getElementById('quickVolValue');
const quickVolPlusBtn = document.getElementById('quickVolPlusBtn');
const quickChapMinusBtn = document.getElementById('quickChapMinusBtn');
const quickChapValue = document.getElementById('quickChapValue');
const quickChapPlusBtn = document.getElementById('quickChapPlusBtn');
const quickPrivateCommentInput = document.getElementById('quickPrivateCommentInput');
const quickEditCoverBtn = document.getElementById('quickEditCoverBtn');
const quickOpenShelfBtn = document.getElementById('quickOpenShelfBtn');
const quickOpenFullEditBtn = document.getElementById('quickOpenFullEditBtn');
const quickDeleteBtn = document.getElementById('quickDeleteBtn');

let quickCommentTimer = null;

export function initQuickSheetModal(appCallbacks) {
  callbacks = { ...callbacks, ...appCallbacks };

  if (closeQuickSheetBtn) closeQuickSheetBtn.addEventListener('click', closeQuickActionSheet);
  if (quickActionModalBackdrop) {
    quickActionModalBackdrop.addEventListener('click', (e) => {
      if (e.target === quickActionModalBackdrop) closeQuickActionSheet();
    });
  }

  if (quickStatusPills) {
    quickStatusPills.querySelectorAll('.quick-status-pill').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!state.currentActiveSeries) return;
        const item = state.currentActiveSeries.representativeItem;
        const status = btn.dataset.status;
        const prev = { ...item };

        if (status === 'Completato') {
          item.completed = true;
          item.isRead = true;
          item.unplayed = false;
        } else if (status === 'In corso') {
          item.completed = false;
          item.isRead = false;
          item.unplayed = false;
        } else if (status === 'Da iniziare') {
          item.completed = false;
          item.isRead = false;
          item.unplayed = true;
        }

        pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
        saveData();
        syncQuickSheetVisuals(item);
        callbacks.renderList();
        await syncItemToSupabase(item, saveData);
      });
    });
  }

  if (quickRatingSlider) {
    quickRatingSlider.addEventListener('input', () => {
      if (!state.currentActiveSeries) return;
      const val = parseInt(quickRatingSlider.value, 10);
      if (quickRatingNumber) quickRatingNumber.value = val;
      if (quickSheetRingWrap) quickSheetRingWrap.innerHTML = renderRatingRingHtml(val, false);
    });
    quickRatingSlider.addEventListener('change', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      const val = Math.max(0, Math.min(100, parseInt(quickRatingSlider.value, 10) || 0));
      const prev = { ...item };
      item.rating = val;
      item.unplayed = false;
      pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
      saveData();
      syncQuickSheetVisuals(item);
      callbacks.renderList();
      await syncItemToSupabase(item, saveData);
    });
  }

  if (quickRatingNumber) {
    quickRatingNumber.addEventListener('change', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      const prev = { ...item };
      if (quickRatingNumber.value === '') {
        item.rating = null;
      } else {
        const val = Math.max(0, Math.min(100, parseInt(quickRatingNumber.value, 10) || 0));
        item.rating = val;
        item.unplayed = false;
      }
      pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
      saveData();
      syncQuickSheetVisuals(item);
      callbacks.renderList();
      await syncItemToSupabase(item, saveData);
    });
  }

  if (quickPrivateCommentInput) {
    quickPrivateCommentInput.addEventListener('input', () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      item.privateComment = quickPrivateCommentInput.value;
      saveData();
      if (quickCommentTimer) clearTimeout(quickCommentTimer);
      quickCommentTimer = setTimeout(async () => {
        callbacks.renderList();
        await syncItemToSupabase(item, saveData);
      }, 450);
    });
  }

  if (quickEditCoverBtn) {
    quickEditCoverBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      const inputVal = await showCustomPrompt(
        'Copertina',
        'Scrivi il titolo ufficiale per cercare la copertina online, oppure incolla un URL https://... (vuoto per rimuoverla):',
        item.title || '',
        'es. Cyberpunk 2077 o https://...'
      );
      if (inputVal === null) return;

      const trimmed = inputVal.trim();
      let newCoverUrl = '';

      if (!trimmed) {
        newCoverUrl = '';
      } else if (/^https?:\/\//i.test(trimmed)) {
        newCoverUrl = trimmed;
      } else {
        callbacks.showToastNotice(`Ricerca copertina per "${trimmed}"...`);
        const foundCover = await searchCoverByTitle(trimmed, item.category || 'Generale');
        if (!foundCover) {
          callbacks.showToastNotice(`Nessuna copertina trovata per "${trimmed}"`);
          return;
        }
        newCoverUrl = foundCover;
      }

      const prev = { ...item };
      item.coverUrl = newCoverUrl;
      pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
      saveData();
      syncQuickSheetVisuals(item);
      callbacks.renderList();
      await syncItemToSupabase(item, saveData);
      callbacks.showToastNotice('Copertina aggiornata');
    });
  }

  if (quickVolPlusBtn) {
    quickVolPlusBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      await updateVolumeStep(item.id, 1);
      const updatedClean = cleanVolumeNumber(item.number);
      quickVolValue.textContent = updatedClean ? `#${updatedClean}` : 'Singolo';
    });
  }

  if (quickVolMinusBtn) {
    quickVolMinusBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      await updateVolumeStep(item.id, -1);
      const updatedClean = cleanVolumeNumber(item.number);
      quickVolValue.textContent = updatedClean ? `#${updatedClean}` : 'Singolo';
    });
  }

  if (quickChapPlusBtn) {
    quickChapPlusBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      await updateChapterStep(item.id, 1);
      quickChapValue.textContent = item.readingChapter || '0';
    });
  }

  if (quickChapMinusBtn) {
    quickChapMinusBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      await updateChapterStep(item.id, -1);
      quickChapValue.textContent = item.readingChapter || '0';
    });
  }

  if (quickOpenShelfBtn) {
    quickOpenShelfBtn.addEventListener('click', () => {
      if (!state.currentActiveSeries) return;
      const title = state.currentActiveSeries.representativeItem.title;
      const cat = state.currentActiveSeries.representativeItem.category;
      closeQuickActionSheet();
      openMangaShelf3D(title, cat);
    });
  }

  if (quickOpenFullEditBtn) {
    quickOpenFullEditBtn.addEventListener('click', () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      closeQuickActionSheet();
      callbacks.openEditModal(item);
    });
  }

  if (quickDeleteBtn) {
    quickDeleteBtn.addEventListener('click', () => {
      if (!state.currentActiveSeries) return;
      const s = state.currentActiveSeries;
      closeQuickActionSheet();
      handleDeletePossedutiPrompt(s);
    });
  }
}

function getItemLogicalStatus(item) {
  if (item.completed || item.isRead) return 'Completato';
  if (item.unplayed) return 'Da iniziare';
  return 'In corso';
}

function syncQuickSheetVisuals(item) {
  const catColor = getCategoryColor(item.category || 'Generale');
  if (quickSheetTopBar) quickSheetTopBar.style.background = catColor;

  if (quickSheetCoverWrap) {
    if (item.coverUrl) {
      quickSheetCoverWrap.innerHTML = `<img src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" onerror="this.remove();">`;
    } else {
      quickSheetCoverWrap.innerHTML = `<span class="bento-cover-fallback">${escapeHtml(getCoverFallbackText(item))}</span>`;
    }
  }

  if (quickSheetRingWrap) {
    quickSheetRingWrap.innerHTML = renderRatingRingHtml(item.rating, item.unplayed);
  }

  const activeStatus = getItemLogicalStatus(item);
  if (quickStatusPills) {
    quickStatusPills.querySelectorAll('.quick-status-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === activeStatus);
    });
  }

  const numericScore = (item.rating !== null && item.rating !== undefined && !isNaN(Number(item.rating))) ? Number(item.rating) : 0;
  if (quickRatingSlider) quickRatingSlider.value = numericScore;
  if (quickRatingNumber) quickRatingNumber.value = (item.rating !== null && item.rating !== undefined) ? item.rating : '';
}

export function openQuickActionSheet(series) {
  state.currentActiveSeries = series;
  const item = series.representativeItem;
  const cat = (item.category || '').toLowerCase();
  const isNoVolMedia = /videogioc|game|film/.test(cat);
  const isSeriesOrAnime = /serie|anime/.test(cat);

  quickSheetTitle.textContent = item.title;
  const cleanNum = cleanVolumeNumber(series.maxNumber || item.number);
  if (quickSheetSubtitle) {
    quickSheetSubtitle.textContent = isNoVolMedia
      ? (cleanNum || item.category || '')
      : (cleanNum ? `#${cleanNum}` : (item.category || ''));
  }

  // Adatta gli stepper in base alla categoria
  const steppersGrid = quickVolValue ? quickVolValue.closest('.quick-steppers-grid') : null;
  if (steppersGrid) {
    steppersGrid.style.display = isNoVolMedia ? 'none' : '';
    const labels = steppersGrid.querySelectorAll('.quick-step-label');
    if (isSeriesOrAnime && labels.length >= 2) {
      labels[0].textContent = 'Stagione';
      labels[1].textContent = 'Episodio';
    } else if (labels.length >= 2) {
      labels[0].textContent = 'Numero / Vol.';
      labels[1].textContent = 'Capitolo / Progresso';
    }
  }

  quickVolValue.textContent = cleanNum ? `#${cleanNum}` : 'Singolo';
  quickChapValue.textContent = item.readingChapter || '0';
  if (quickPrivateCommentInput) {
    quickPrivateCommentInput.value = item.privateComment || '';
  }

  if (quickOpenShelfBtn) {
    const isShelfCat = /manga|comic|fumett|libr/i.test(item.category || '');
    quickOpenShelfBtn.style.display = isShelfCat ? 'flex' : 'none';
  }

  syncQuickSheetVisuals(item);
  quickActionModalBackdrop.classList.add('active');
}

export function closeQuickActionSheet() {
  quickActionModalBackdrop.classList.remove('active');
  state.currentActiveSeries = null;
}

export async function updateChapterStep(itemId, delta) {
  const item = appData.items.find(i => i.id === itemId);
  if (!item) return;

  const prev = { ...item };
  const currentStr = String(item.readingChapter || '').trim();
  const currentNumMatch = currentStr.match(/\d+/);
  const currentVal = currentNumMatch ? parseInt(currentNumMatch[0], 10) : 0;
  const nextVal = Math.max(0, currentVal + delta);

  let updatedString = '';
  if (currentStr && isNaN(Number(currentStr))) {
    updatedString = currentStr.replace(/\d+/, String(nextVal));
  } else {
    updatedString = String(nextVal);
  }

  item.readingChapter = updatedString;
  pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });

  saveData();
  await syncItemToSupabase(item, saveData);
  callbacks.renderList();
}

export async function updateVolumeStep(itemId, delta) {
  const item = appData.items.find(i => i.id === itemId);
  if (!item) return;

  const prev = { ...item };
  const currentNum = parseInt(cleanVolumeNumber(item.number) || '0', 10);
  const nextNum = Math.max(1, (isNaN(currentNum) ? 0 : currentNum) + delta);

  item.number = String(nextNum);
  pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });

  saveData();
  await syncItemToSupabase(item, saveData);
  callbacks.renderList();
  callbacks.showToastNotice(`"${item.title}" aggiornato al #${nextNum}`);
}

export async function handleDeletePossedutiPrompt(series) {
  const title = series.representativeItem.title;
  const count = series.allVolumes.length;

  if (count <= 1) {
    const confirmed = await showCustomConfirm(`Vuoi eliminare definitivamente "${title}" dalla collezione?`);
    if (confirmed) {
      callbacks.deleteItemWithUndo(series.representativeItem);
    }
    return;
  }

  const result = await showCustomSeriesDeleteDialog(title, series.allVolumes);
  if (!result) return;

  if (result.action === 'EDIT' && result.item) {
    callbacks.openEditModal(result.item);
  } else if (result.action === 'DELETE_ONE' && result.item) {
    callbacks.deleteItemWithUndo(result.item);
  } else if (result.action === 'ALL') {
    pushHistoryAction({ type: 'DELETE', data: [...series.allVolumes] });
    const idsToDelete = series.allVolumes.map(v => v.id);
    appData.items = appData.items.filter(i => !idsToDelete.includes(i.id));
    saveData();
    for (const id of idsToDelete) await deleteItemFromSupabase(id);
    callbacks.renderList();
    callbacks.showToastNotice(`Cancellate tutte le ${count} schede di "${title}"`);
  }
}
