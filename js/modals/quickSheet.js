import {
  appData,
  state,
  saveData,
  pushHistoryAction
} from '../state.js';

import {
  syncItemToSupabase,
  syncBatchItemsToSupabase,
  deleteItemFromSupabase
} from '../supabase.js';

import {
  getCategoryColor,
  getCategoryConfig,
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

function getSeriesItems(series) {
  if (!series) return [];
  if (Array.isArray(series.allVolumes) && series.allVolumes.length > 0) {
    return series.allVolumes;
  }
  return series.representativeItem ? [series.representativeItem] : [];
}

async function applySharedUpdateToSeries(series, updaterFn, recordHistory = true) {
  const items = getSeriesItems(series);
  if (items.length === 0) return;

  const rep = series.representativeItem;
  const prevRep = { ...rep };

  items.forEach(it => updaterFn(it));

  if (recordHistory) {
    pushHistoryAction({ type: 'UPDATE', prev: prevRep, next: { ...rep } });
  }

  saveData();
  syncQuickSheetVisuals(rep);
  callbacks.renderList();

  if (items.length > 1) {
    await syncBatchItemsToSupabase(items);
  } else {
    await syncItemToSupabase(rep, saveData);
  }
}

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
        const status = btn.dataset.status;

        await applySharedUpdateToSeries(state.currentActiveSeries, (it) => {
          if (status === 'Completato') {
            it.completed = true;
            it.isRead = true;
            it.unplayed = false;
          } else if (status === 'In corso') {
            it.completed = false;
            it.isRead = false;
            it.unplayed = false;
          } else if (status === 'Da iniziare') {
            it.completed = false;
            it.isRead = false;
            it.unplayed = true;
          }
        });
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
      const val = Math.max(0, Math.min(100, parseInt(quickRatingSlider.value, 10) || 0));
      await applySharedUpdateToSeries(state.currentActiveSeries, (it) => {
        it.rating = val;
        it.unplayed = false;
      });
    });
  }

  if (quickRatingNumber) {
    quickRatingNumber.addEventListener('change', async () => {
      if (!state.currentActiveSeries) return;
      const rawVal = quickRatingNumber.value;
      await applySharedUpdateToSeries(state.currentActiveSeries, (it) => {
        if (rawVal === '') {
          it.rating = null;
        } else {
          it.rating = Math.max(0, Math.min(100, parseInt(rawVal, 10) || 0));
          it.unplayed = false;
        }
      });
    });
  }

  if (quickPrivateCommentInput) {
    quickPrivateCommentInput.addEventListener('input', () => {
      if (!state.currentActiveSeries) return;
      const newComment = quickPrivateCommentInput.value;
      const items = getSeriesItems(state.currentActiveSeries);
      items.forEach(it => {
        it.privateComment = newComment;
      });
      saveData();
      if (quickCommentTimer) clearTimeout(quickCommentTimer);
      quickCommentTimer = setTimeout(async () => {
        callbacks.renderList();
        if (items.length > 1) {
          await syncBatchItemsToSupabase(items);
        } else if (items[0]) {
          await syncItemToSupabase(items[0], saveData);
        }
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

      await applySharedUpdateToSeries(state.currentActiveSeries, (it) => {
        it.coverUrl = newCoverUrl;
      });
      callbacks.showToastNotice('Copertina aggiornata su tutta la serie');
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
      await updateChapterStep(item.id, 1, state.currentActiveSeries);
      quickChapValue.textContent = item.readingChapter || '0';
    });
  }

  if (quickChapMinusBtn) {
    quickChapMinusBtn.addEventListener('click', async () => {
      if (!state.currentActiveSeries) return;
      const item = state.currentActiveSeries.representativeItem;
      await updateChapterStep(item.id, -1, state.currentActiveSeries);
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
      const activeSeries = state.currentActiveSeries;
      const item = activeSeries.representativeItem;
      closeQuickActionSheet();
      callbacks.openEditModal(item, { scope: 'series', series: activeSeries });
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
  const cfg = getCategoryConfig(item.category);

  quickSheetTitle.textContent = item.title;
  const cleanNum = cleanVolumeNumber(series.maxNumber || item.number);
  if (quickSheetSubtitle) {
    if (!cfg.showVolume) {
      quickSheetSubtitle.textContent = item.category || '';
    } else {
      quickSheetSubtitle.textContent = cleanNum ? `#${cleanNum}` : (item.category || '');
    }
  }

  const steppersGrid = quickVolValue ? quickVolValue.closest('.quick-steppers-grid') : null;
  if (steppersGrid) {
    const showAnyStepper = cfg.showVolume || cfg.showChapter;
    steppersGrid.style.display = showAnyStepper ? '' : 'none';
    const boxes = steppersGrid.querySelectorAll('.quick-step-box');
    if (boxes.length >= 2) {
      boxes[0].style.display = cfg.showVolume ? '' : 'none';
      boxes[1].style.display = cfg.showChapter ? '' : 'none';
      const label0 = boxes[0].querySelector('.quick-step-label');
      const label1 = boxes[1].querySelector('.quick-step-label');
      if (label0) label0.textContent = cfg.volumeLabel;
      if (label1) label1.textContent = cfg.chapterLabel;
    }
  }

  quickVolValue.textContent = cleanNum ? `#${cleanNum}` : 'Singolo';
  quickChapValue.textContent = item.readingChapter || '0';
  if (quickPrivateCommentInput) {
    quickPrivateCommentInput.value = item.privateComment || '';
  }

  if (quickOpenShelfBtn) {
    quickOpenShelfBtn.style.display = cfg.showShelf3D ? 'flex' : 'none';
  }

  syncQuickSheetVisuals(item);
  quickActionModalBackdrop.classList.add('active');
}

export function closeQuickActionSheet() {
  quickActionModalBackdrop.classList.remove('active');
  state.currentActiveSeries = null;
}

export async function updateChapterStep(itemId, delta, series = null) {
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

  const targetItems = series ? getSeriesItems(series) : [item];
  targetItems.forEach(it => {
    it.readingChapter = updatedString;
  });

  pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });

  saveData();
  if (targetItems.length > 1) {
    await syncBatchItemsToSupabase(targetItems);
  } else {
    await syncItemToSupabase(item, saveData);
  }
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
    callbacks.openEditModal(result.item, { scope: 'single' });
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
