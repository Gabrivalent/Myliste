import {
  appData,
  state,
  saveData,
  pushHistoryAction,
  generateUniqueId
} from './state.js';

import {
  syncItemToSupabase,
  syncBatchItemsToSupabase,
  deleteItemFromSupabase,
  syncCategoriesToSupabase,
  supabaseClient,
  currentUser
} from './supabase.js';

import {
  getCategoryColor,
  cleanVolumeNumber,
  formatDisplayTitle,
  getCoverFallbackText,
  renderRatingRingHtml
} from './ui.js';

import {
  getLastScanCategory,
  setLastScanCategory,
  escapeHtml,
  searchIsbnData,
  searchCoverByTitle
} from './scanner.js';

import { openMangaShelf3D } from './shelf.js';

const TRASH_SVG = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    <line x1="10" y1="11" x2="10" y2="17"></line>
    <line x1="14" y1="11" x2="14" y2="17"></line>
  </svg>
`;

let callbacks = {
  renderList: () => {},
  showToastNotice: () => {},
  updateCategoryDropdown: () => {},
  updateFilterBarChips: () => {},
  deleteItemWithUndo: () => {},
  syncPurchasedWithPosseduti: () => {},
  rollbackPurchasedFromPosseduti: () => {},
  initApp: () => {}
};

function setupAutocomplete(inputEl, listEl, getOptionsFn, onSelectFn) {
  if (!inputEl || !listEl) return;

  const renderOptions = () => {
    const query = inputEl.value.trim().toLowerCase();
    const allOptions = getOptionsFn();
    const matches = allOptions.filter(opt => opt.toLowerCase().includes(query)).slice(0, 12);

    listEl.innerHTML = '';
    if (matches.length === 0) {
      listEl.classList.remove('open');
      return;
    }

    matches.forEach(opt => {
      const li = document.createElement('li');
      li.className = 'autocomplete-item';
      li.textContent = opt;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        inputEl.value = opt;
        listEl.classList.remove('open');
        if (onSelectFn) onSelectFn(opt);
      });
      listEl.appendChild(li);
    });

    listEl.classList.add('open');
  };

  inputEl.addEventListener('focus', renderOptions);
  inputEl.addEventListener('input', renderOptions);
  inputEl.addEventListener('blur', () => {
    setTimeout(() => listEl.classList.remove('open'), 150);
  });
}

export function showCustomConfirm(message, confirmLabel = 'Conferma', isDanger = true) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop active';
    backdrop.style.zIndex = '10005';

    backdrop.innerHTML = `
      <div class="modal-card" style="max-width: 380px;">
        <div class="modal-header">
          <h3>Conferma operazione</h3>
          <button type="button" class="close-btn" id="customConfirmCloseBtn">&times;</button>
        </div>
        <p style="font-size: 0.88rem; color: #cbd5e1; line-height: 1.5; margin: 0.5rem 0 1.25rem;">
          ${escapeHtml(message)}
        </p>
        <div class="modal-actions" style="margin-top: 0;">
          <button type="button" class="btn-secondary" id="customConfirmCancelBtn">Annulla</button>
          <button type="button" class="${isDanger ? 'btn-danger' : 'btn-primary'}" id="customConfirmOkBtn">${confirmLabel}</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const cleanup = (value) => {
      backdrop.remove();
      resolve(value);
    };

    backdrop.querySelector('#customConfirmOkBtn').onclick = () => cleanup(true);
    backdrop.querySelector('#customConfirmCancelBtn').onclick = () => cleanup(false);
    backdrop.querySelector('#customConfirmCloseBtn').onclick = () => cleanup(false);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(false);
    };
  });
}

export function showCustomPrompt(title, message, defaultValue = '', placeholder = '') {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop active';
    backdrop.style.zIndex = '10005';

    backdrop.innerHTML = `
      <div class="modal-card" style="max-width: 380px;">
        <div class="modal-header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="close-btn" id="customPromptCloseBtn">&times;</button>
        </div>
        <p style="font-size: 0.85rem; color: #94a3b8; margin-bottom: 0.75rem;">
          ${escapeHtml(message)}
        </p>
        <div class="input-group">
          <input type="text" id="customPromptInput" value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off">
        </div>
        <div class="modal-actions" style="margin-top: 1rem;">
          <button type="button" class="btn-secondary" id="customPromptCancelBtn">Annulla</button>
          <button type="button" class="btn-primary" id="customPromptOkBtn">Salva</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    const input = backdrop.querySelector('#customPromptInput');
    input.focus();
    input.select();

    const cleanup = (value) => {
      backdrop.remove();
      resolve(value);
    };

    backdrop.querySelector('#customPromptOkBtn').onclick = () => cleanup(input.value.trim());
    backdrop.querySelector('#customPromptCancelBtn').onclick = () => cleanup(null);
    backdrop.querySelector('#customPromptCloseBtn').onclick = () => cleanup(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(null);
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') cleanup(input.value.trim());
      if (e.key === 'Escape') cleanup(null);
    };
  });
}

export function showCustomSeriesDeleteDialog(seriesTitle, maxNumber, count) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop active';
    backdrop.style.zIndex = '10005';

    backdrop.innerHTML = `
      <div class="modal-card" style="max-width: 420px;">
        <div class="modal-header">
          <h3>Elimina da Posseduti</h3>
          <button type="button" class="close-btn" id="seriesDeleteCloseBtn">&times;</button>
        </div>
        <p style="font-size: 0.86rem; color: #cbd5e1; margin-bottom: 1.1rem; line-height: 1.4;">
          Scegli come procedere per l'opera <strong>"${escapeHtml(seriesTitle)}"</strong>:
        </p>
        <div style="display: flex; flex-direction: column; gap: 0.6rem;">
          <button type="button" class="btn-secondary" id="deleteOnlyLastBtn" style="padding: 0.75rem; text-align: left; display: flex; flex-direction: column; gap: 2px;">
            <strong style="color: #fff;">Elimina solo l'ultimo volume</strong>
            <span style="font-size: 0.74rem; color: #94a3b8;">Cancella solo ${maxNumber ? '#' + maxNumber : 'il volume singolo'}</span>
          </button>
          <button type="button" class="btn-danger" id="deleteAllSeriesBtn" style="padding: 0.75rem; text-align: left; display: flex; flex-direction: column; gap: 2px;">
            <strong>Elimina tutti i ${count} volumi</strong>
            <span style="font-size: 0.74rem; color: rgba(255,255,255,0.8);">Rimuove l'intera serie dalla collezione</span>
          </button>
        </div>
        <div class="modal-actions" style="margin-top: 1rem;">
          <button type="button" class="btn-secondary" id="seriesDeleteCancelBtn" style="width: 100%;">Annulla</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const cleanup = (choice) => {
      backdrop.remove();
      resolve(choice);
    };

    backdrop.querySelector('#deleteOnlyLastBtn').onclick = () => cleanup('LAST');
    backdrop.querySelector('#deleteAllSeriesBtn').onclick = () => cleanup('ALL');
    backdrop.querySelector('#seriesDeleteCancelBtn').onclick = () => cleanup(null);
    backdrop.querySelector('#seriesDeleteCloseBtn').onclick = () => cleanup(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(null);
    };
  });
}

const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelBtn = document.getElementById('cancelBtn');
const openModalBtn = document.getElementById('openModalBtn');
const itemForm = document.getElementById('itemForm');
const editItemId = document.getElementById('editItemId');
const formDeleteBtn = document.getElementById('formDeleteBtn');
const itemTitle = document.getElementById('itemTitle');
const titleAutocompleteList = document.getElementById('titleAutocompleteList');
const itemGroupName = document.getElementById('itemGroupName');
const groupAutocompleteList = document.getElementById('groupAutocompleteList');
const targetSet = document.getElementById('targetSet');
const categorySelect = document.getElementById('categorySelect');
const purchasesFields = document.getElementById('purchasesFields');
const dateGroupWrapper = document.getElementById('dateGroupWrapper');
const itemDate = document.getElementById('itemDate');
const itemNumber = document.getElementById('itemNumber');
const itemNumberLabel = document.getElementById('itemNumberLabel');
const itemCoverUrl = document.getElementById('itemCoverUrl');
const variantGroupWrapper = document.getElementById('variantGroupWrapper');
const itemVariantCheckbox = document.getElementById('itemVariantCheckbox');
const completedGroupWrapper = document.getElementById('completedGroupWrapper');
const itemCompletedCheckbox = document.getElementById('itemCompletedCheckbox');
const itemReadCheckbox = document.getElementById('itemReadCheckbox');
const ratingInputGroup = document.getElementById('ratingInputGroup');
const itemScoreInput = document.getElementById('itemScoreInput');
const itemUnplayedCheckbox = document.getElementById('itemUnplayedCheckbox');
const itemPrivateComment = document.getElementById('itemPrivateComment');

let itemIsbnInput = document.getElementById('itemIsbn');
let fetchIsbnBtn = document.getElementById('fetchIsbnBtn');

function ensureIsbnFieldExists() {
  if (itemIsbnInput) return;
  itemIsbnInput = document.getElementById('itemIsbn');
  if (itemIsbnInput) return;

  const isbnGroup = document.createElement('div');
  isbnGroup.className = 'input-group';
  isbnGroup.id = 'isbnInputGroupWrapper';
  isbnGroup.innerHTML = `
    <label for="itemIsbn" style="display:flex; justify-content:space-between; align-items:center;">
      <span>Codice ISBN</span>
      <span style="font-size:0.72rem; color:var(--text-dim);">Opzionale (10 o 13 cifre)</span>
    </label>
    <div style="display:flex; gap:6px;">
      <input type="text" id="itemIsbn" placeholder="es. 9788891234567" style="flex:1;">
      <button type="button" id="fetchIsbnBtn" class="btn-secondary" style="padding:0 12px; font-size:0.8rem; white-space:nowrap;" title="Cerca informazioni da ISBN">
        Cerca Info
      </button>
    </div>
  `;

  if (itemTitle && itemTitle.parentElement) {
    itemTitle.parentElement.insertAdjacentElement('afterend', isbnGroup);
    itemIsbnInput = document.getElementById('itemIsbn');
    fetchIsbnBtn = document.getElementById('fetchIsbnBtn');

    fetchIsbnBtn.addEventListener('click', async () => {
      const code = itemIsbnInput.value.replace(/[-\s]/g, '').trim();
      if (!code) {
        callbacks.showToastNotice('Inserisci un codice ISBN prima di cercare');
        return;
      }
      fetchIsbnBtn.disabled = true;
      fetchIsbnBtn.textContent = 'Ricerca...';
      try {
        const result = await searchIsbnData(code);
        if (result && result.title) {
          itemTitle.value = result.title;
          if (result.volume && !itemNumber.value) {
            itemNumber.value = cleanVolumeNumber(result.volume);
          }
          if (result.coverUrl && itemCoverUrl && !itemCoverUrl.value) {
            itemCoverUrl.value = result.coverUrl;
          }
          if (result.category && !categorySelect.value) {
            categorySelect.value = result.category;
            updateFormCategoryContext(result.category);
          }
          callbacks.showToastNotice(`Trovato: "${result.title}"`);
        } else if (result && result.coverUrl && itemCoverUrl && !itemCoverUrl.value) {
          itemCoverUrl.value = result.coverUrl;
          callbacks.showToastNotice('Copertina recuperata da ISBN');
        } else {
          callbacks.showToastNotice('Nessun dato trovato per questo ISBN');
        }
      } catch (err) {
        callbacks.showToastNotice('Errore durante la ricerca ISBN');
      } finally {
        fetchIsbnBtn.disabled = false;
        fetchIsbnBtn.textContent = 'Cerca Info';
      }
    });
  }
}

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

const batchModalBackdrop = document.getElementById('batchModalBackdrop');
const openBatchTopBtn = document.getElementById('openBatchTopBtn');
const closeBatchModalBtn = document.getElementById('closeBatchModalBtn');
const cancelBatchBtn = document.getElementById('cancelBatchBtn');
const batchItemForm = document.getElementById('batchItemForm');
const batchTitle = document.getElementById('batchTitle');
const batchStartVol = document.getElementById('batchStartVol');
const batchEndVol = document.getElementById('batchEndVol');
const batchTargetSet = document.getElementById('batchTargetSet');
const batchCategorySelect = document.getElementById('batchCategorySelect');
const existingTitlesListBatch = document.getElementById('existingTitlesListBatch');

const statsModalBackdrop = document.getElementById('statsModalBackdrop');
const openStatsBtn = document.getElementById('openStatsBtn');
const closeStatsBtn = document.getElementById('closeStatsBtn');
const statTotalItems = document.getElementById('statTotalItems');
const statTotalOwned = document.getElementById('statTotalOwned');
const statAverageRating = document.getElementById('statAverageRating');
const statCompleteRate = document.getElementById('statCompleteRate');
const statsCatList = document.getElementById('statsCatList');

const fullHistoryModalBackdrop = document.getElementById('fullHistoryModalBackdrop');
const closeFullHistoryModalBtn = document.getElementById('closeFullHistoryModalBtn');
const fullHistoryModalList = document.getElementById('fullHistoryModalList');

const settingsModalBackdrop = document.getElementById('settingsModalBackdrop');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const settingsTitle = document.getElementById('settingsTitle');
const settingsBackBtn = document.getElementById('settingsBackBtn');
const settingsMainView = document.getElementById('settingsMainView');
const settingsAccountView = document.getElementById('settingsAccountView');
const settingsCategoriesView = document.getElementById('settingsCategoriesView');
const settingsExportView = document.getElementById('settingsExportView');
const settingsImportView = document.getElementById('settingsImportView');
const settingsResetView = document.getElementById('settingsResetView');
const goToAccountBtn = document.getElementById('goToAccountBtn');
const goToCategoriesBtn = document.getElementById('goToCategoriesBtn');
const goToExportBtn = document.getElementById('goToExportBtn');
const goToImportBtn = document.getElementById('goToImportBtn');
const goToResetBtn = document.getElementById('goToResetBtn');
const manageCatList = document.getElementById('manageCatList');
const newCatManageInput = document.getElementById('newCatManageInput');
const addCatManageBtn = document.getElementById('addCatManageBtn');
const confirmExportBtn = document.getElementById('confirmExportBtn');
const exportAcquisti = document.getElementById('exportAcquisti');
const exportPosseduti = document.getElementById('exportPosseduti');
const exportListe = document.getElementById('exportListe');
const triggerImportBtn = document.getElementById('triggerImportBtn');
const importJsonFileInput = document.getElementById('importJsonFileInput');
const cancelResetBtn = document.getElementById('cancelResetBtn');
const confirmFactoryResetBtn = document.getElementById('confirmFactoryResetBtn');

let quickCommentTimer = null;

export function initModals(appCallbacks) {
  callbacks = { ...callbacks, ...appCallbacks };

  ensureIsbnFieldExists();

  setupAutocomplete(
    itemTitle,
    titleAutocompleteList,
    () => [...new Set(appData.items.map(i => i.title).filter(Boolean))].sort(),
    (selectedTitle) => {
      const matched = appData.items.find(i => i.title.toLowerCase() === selectedTitle.toLowerCase());
      if (matched && matched.category) {
        categorySelect.value = matched.category;
        updateFormCategoryContext(matched.category);
      }
      if (matched && matched.groupName && itemGroupName && !itemGroupName.value) {
        itemGroupName.value = matched.groupName;
      }
    }
  );

  setupAutocomplete(
    itemGroupName,
    groupAutocompleteList,
    () => [...new Set(appData.items.map(i => (i.groupName || '').trim()).filter(Boolean))].sort(),
    null
  );

  if (openModalBtn) openModalBtn.addEventListener('click', openCreateModal);
  if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }

  if (targetSet) {
    targetSet.addEventListener('change', (e) => adjustModalFields(e.target.value));
  }

  if (itemUnplayedCheckbox) {
    itemUnplayedCheckbox.addEventListener('change', (e) => {
      if (e.target.checked) {
        itemScoreInput.value = '';
        itemScoreInput.disabled = true;
        itemScoreInput.placeholder = 'Da iniziare';
      } else {
        itemScoreInput.disabled = false;
        itemScoreInput.placeholder = 'es. 85';
      }
    });
  }

  if (itemTitle) {
    itemTitle.addEventListener('input', (e) => {
      const val = e.target.value;
      const matched = appData.items.find(i => i.title.toLowerCase() === val.trim().toLowerCase());
      if (matched && matched.category) {
        categorySelect.value = matched.category;
        updateFormCategoryContext(matched.category);
      }
      const numberMatch = val.match(/^(.*?)\s+#?(\d+)$/);
      if (numberMatch && !itemNumber.value) {
        itemNumber.value = numberMatch[2];
      }
    });
  }

  if (categorySelect) {
    categorySelect.addEventListener('change', async (e) => {
      if (e.target.value === '__NEW_CATEGORY__') {
        const newCat = await showCustomPrompt('Nuova Categoria', 'Inserisci il nome della nuova categoria:', '', 'es. Seinen, Artbook...');
        if (newCat) {
          const cleanName = newCat.trim();
          if (!appData.categories.includes(cleanName)) {
            appData.categories.push(cleanName);
            syncCategoriesToSupabase(appData.categories);
          }
          setLastScanCategory(cleanName);
          populateFormCategories(cleanName);
          callbacks.updateCategoryDropdown();
          updateFormCategoryContext(cleanName);
        } else {
          populateFormCategories(appData.categories[0]);
          updateFormCategoryContext(appData.categories[0]);
        }
        return;
      }
      setLastScanCategory(e.target.value);
      updateFormCategoryContext(e.target.value);
    });
  }

  if (formDeleteBtn) {
    formDeleteBtn.addEventListener('click', async () => {
      const idToEdit = editItemId.value;
      if (!idToEdit) return;
      const item = appData.items.find(i => i.id == idToEdit);
      if (!item) return;
      const confirmed = await showCustomConfirm(`Vuoi davvero eliminare definitivamente "${formatDisplayTitle(item)}"?`);
      if (confirmed) {
        closeModal();
        callbacks.deleteItemWithUndo(item);
      }
    });
  }

  if (itemForm) {
    itemForm.addEventListener('submit', handleSingleItemSubmit);
  }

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
      const nextUrl = await showCustomPrompt(
        'Copertina',
        'Incolla l\'URL dell\'immagine di copertina (lascia vuoto per rimuoverla):',
        item.coverUrl || '',
        'https://...'
      );
      if (nextUrl === null) return;
      const prev = { ...item };
      item.coverUrl = nextUrl.trim();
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
      openEditModal(item);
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

  if (openBatchTopBtn) openBatchTopBtn.addEventListener('click', openBatchModal);
  if (closeBatchModalBtn) closeBatchModalBtn.addEventListener('click', closeBatchModal);
  if (cancelBatchBtn) cancelBatchBtn.addEventListener('click', closeBatchModal);
  if (batchModalBackdrop) {
    batchModalBackdrop.addEventListener('click', (e) => {
      if (e.target === batchModalBackdrop) closeBatchModal();
    });
  }
  if (batchItemForm) {
    batchItemForm.addEventListener('submit', handleBatchSubmit);
  }

  if (openStatsBtn) openStatsBtn.addEventListener('click', openStatsModal);
  if (closeStatsBtn) closeStatsBtn.addEventListener('click', () => statsModalBackdrop.classList.remove('active'));
  if (statsModalBackdrop) {
    statsModalBackdrop.addEventListener('click', (e) => {
      if (e.target === statsModalBackdrop) statsModalBackdrop.classList.remove('active');
    });
  }

  if (closeFullHistoryModalBtn && fullHistoryModalBackdrop) {
    closeFullHistoryModalBtn.addEventListener('click', () => fullHistoryModalBackdrop.classList.remove('active'));
    fullHistoryModalBackdrop.addEventListener('click', (e) => {
      if (e.target === fullHistoryModalBackdrop) fullHistoryModalBackdrop.classList.remove('active');
    });
  }

  if (openSettingsBtn) openSettingsBtn.addEventListener('click', openSettingsModal);
  if (closeSettingsBtn) closeSettingsBtn.addEventListener('click', closeSettingsModal);
  if (settingsBackBtn) settingsBackBtn.addEventListener('click', () => showSettingsView('main'));
  if (goToAccountBtn) goToAccountBtn.addEventListener('click', () => showSettingsView('account'));
  if (goToCategoriesBtn) goToCategoriesBtn.addEventListener('click', () => showSettingsView('categories'));
  if (goToExportBtn) goToExportBtn.addEventListener('click', () => showSettingsView('export'));
  if (goToImportBtn) goToImportBtn.addEventListener('click', () => showSettingsView('import'));
  if (goToResetBtn) goToResetBtn.addEventListener('click', () => showSettingsView('reset'));
  if (settingsModalBackdrop) {
    settingsModalBackdrop.addEventListener('click', (e) => {
      if (e.target === settingsModalBackdrop) closeSettingsModal();
    });
  }
  if (addCatManageBtn) addCatManageBtn.addEventListener('click', handleAddCategory);
  if (confirmExportBtn) confirmExportBtn.addEventListener('click', handleExportJson);
  if (triggerImportBtn) triggerImportBtn.addEventListener('click', () => importJsonFileInput.click());
  if (importJsonFileInput) importJsonFileInput.addEventListener('change', handleImportJson);
  if (cancelResetBtn) cancelResetBtn.addEventListener('click', () => showSettingsView('main'));
  if (confirmFactoryResetBtn) confirmFactoryResetBtn.addEventListener('click', handleFactoryReset);
}

export function updateFormCategoryContext(category) {
  const isComicOrManga = /manga|comic|fumett/i.test(category);
  const isMediaOrMovie = /film|serie|videogioc/i.test(category);

  if (variantGroupWrapper) {
    variantGroupWrapper.style.display = isComicOrManga ? 'block' : 'none';
    if (!isComicOrManga && itemVariantCheckbox) {
      itemVariantCheckbox.checked = false;
    }
  }

  if (itemNumberLabel && itemNumber) {
    if (isMediaOrMovie) {
      itemNumberLabel.textContent = 'Piattaforma / Formato';
      itemNumber.placeholder = 'es. PC, PS5, Blu-Ray...';
    } else {
      itemNumberLabel.textContent = 'Numero / Vol.';
      itemNumber.placeholder = 'Es. 15 (o vuoto se unico)';
    }
  }
}

export function populateFormCategories(selectedCategory = null) {
  const chosenCat = selectedCategory || getLastScanCategory('Manga');
  categorySelect.innerHTML = appData.categories
    .map(c => `<option value="${escapeHtml(c)}" ${c === chosenCat ? 'selected' : ''}>${escapeHtml(c)}</option>`)
    .join('') + `<option value="__NEW_CATEGORY__">+ Nuova categoria...</option>`;
}

export function adjustModalFields(set) {
  purchasesFields.style.display = 'flex';
  dateGroupWrapper.style.display = (set === 'Acquisti') ? 'flex' : 'none';
  completedGroupWrapper.style.display = (set === 'Acquisti' || set === 'Posseduti') ? 'block' : 'none';
  ratingInputGroup.style.display = (set === 'Posseduti') ? 'block' : 'none';
}

export function openCreateModal() {
  openCreateModalWithTitle('');
}

export function openCreateModalWithTitle(initialTitle) {
  ensureIsbnFieldExists();
  modalTitle.textContent = 'Nuovo Elemento';
  editItemId.value = '';
  itemForm.reset();
  formDeleteBtn.style.display = 'none';

  if (itemIsbnInput) itemIsbnInput.value = '';
  if (itemCoverUrl) itemCoverUrl.value = '';
  if (itemGroupName) itemGroupName.value = '';
  if (itemPrivateComment) itemPrivateComment.value = '';

  itemScoreInput.disabled = false;
  itemScoreInput.placeholder = 'es. 85';
  if (itemVariantCheckbox) itemVariantCheckbox.checked = false;
  if (itemReadCheckbox) itemReadCheckbox.checked = false;

  const defaultCat = getLastScanCategory((state.activeCategory !== 'Tutte') ? state.activeCategory : (appData.categories[0] || 'Manga'));
  populateFormCategories(defaultCat);
  updateFormCategoryContext(defaultCat);

  const defaultSet = state.activeSet === 'Voti' ? 'Posseduti' : state.activeSet;
  targetSet.value = defaultSet;
  adjustModalFields(defaultSet);

  if (initialTitle) itemTitle.value = initialTitle;

  modalBackdrop.classList.add('active');
  itemTitle.focus();
}

export function openEditModal(item) {
  ensureIsbnFieldExists();
  modalTitle.textContent = 'Modifica Elemento';
  editItemId.value = item.id;
  formDeleteBtn.style.display = 'inline-flex';

  populateFormCategories(item.category || 'Generale');
  updateFormCategoryContext(item.category || 'Generale');

  itemTitle.value = item.title;
  if (itemGroupName) itemGroupName.value = item.groupName || '';
  const normalizedSet = item.set === 'Voti' ? 'Posseduti' : item.set;
  targetSet.value = normalizedSet;
  adjustModalFields(normalizedSet);

  if (itemIsbnInput) itemIsbnInput.value = item.isbn || '';
  if (itemCoverUrl) itemCoverUrl.value = item.coverUrl || '';
  if (itemPrivateComment) itemPrivateComment.value = item.privateComment || '';

  itemDate.value = item.date || '';
  itemNumber.value = cleanVolumeNumber(item.number);
  itemCompletedCheckbox.checked = Boolean(item.completed);
  if (itemReadCheckbox) itemReadCheckbox.checked = Boolean(item.isRead);
  if (itemVariantCheckbox) itemVariantCheckbox.checked = Boolean(item.isVariant);

  itemUnplayedCheckbox.checked = Boolean(item.unplayed);
  if (item.unplayed) {
    itemScoreInput.value = '';
    itemScoreInput.disabled = true;
    itemScoreInput.placeholder = 'Da iniziare';
  } else {
    itemScoreInput.disabled = false;
    itemScoreInput.value = (item.rating !== null && item.rating !== undefined) ? item.rating : '';
    itemScoreInput.placeholder = 'es. 85';
  }

  modalBackdrop.classList.add('active');
}

export function closeModal() {
  modalBackdrop.classList.remove('active');
  itemForm.reset();
  editItemId.value = '';
  if (itemIsbnInput) itemIsbnInput.value = '';
  if (titleAutocompleteList) titleAutocompleteList.classList.remove('open');
  if (groupAutocompleteList) groupAutocompleteList.classList.remove('open');
}

async function handleSingleItemSubmit(e) {
  e.preventDefault();

  const idToEdit = editItemId.value;
  let title = itemTitle.value.trim();
  const groupName = itemGroupName ? itemGroupName.value.trim() : '';
  const set = targetSet.value;
  let category = categorySelect.value;
  const isbn = itemIsbnInput ? itemIsbnInput.value.replace(/[-\s]/g, '').trim() || null : null;
  let coverUrl = itemCoverUrl ? itemCoverUrl.value.trim() : '';
  const privateComment = itemPrivateComment ? itemPrivateComment.value.trim() : '';

  if (!category || category === '__NEW_CATEGORY__') category = 'Generale';
  setLastScanCategory(category);

  if (!coverUrl && title && set !== 'Acquisti') {
    const foundCover = await searchCoverByTitle(title, category);
    if (foundCover) {
      coverUrl = foundCover;
    }
  }

  const isComicOrManga = /manga|comic|fumett/i.test(category);
  const isVariantChecked = isComicOrManga && itemVariantCheckbox ? itemVariantCheckbox.checked : false;
  const isReadChecked = itemReadCheckbox ? itemReadCheckbox.checked : false;

  const rawNum = itemNumber.value.trim();
  const numInTitleMatch = title.match(/^(.*?)\s+#?(\d+)$/);
  if (numInTitleMatch && rawNum === numInTitleMatch[2]) {
    title = numInTitleMatch[1];
  }

  const number = cleanVolumeNumber(rawNum) || null;
  const date = (set === 'Acquisti') ? (itemDate.value || null) : null;
  const completed = (set === 'Acquisti' || set === 'Posseduti') ? itemCompletedCheckbox.checked : false;

  let rating = null;
  let unplayed = false;

  if (set === 'Posseduti') {
    unplayed = itemUnplayedCheckbox.checked;
    if (!unplayed && itemScoreInput.value !== '') {
      let scoreNum = parseInt(itemScoreInput.value, 10);
      if (isNaN(scoreNum)) scoreNum = 0;
      if (scoreNum < 0) scoreNum = 0;
      if (scoreNum > 100) scoreNum = 100;
      rating = scoreNum;
    }
  }

  let finalItem = null;

  if (idToEdit) {
    const existing = appData.items.find(i => i.id == idToEdit);
    if (existing) {
      const prev = { ...existing };
      existing.title = title;
      existing.groupName = groupName;
      existing.set = set;
      existing.category = category;
      existing.date = date;
      existing.number = number;
      existing.isbn = isbn;
      existing.coverUrl = coverUrl;
      existing.completed = completed;
      existing.isRead = isReadChecked;
      existing.rating = rating;
      existing.unplayed = unplayed;
      existing.isVariant = isVariantChecked;
      existing.privateComment = privateComment;
      finalItem = existing;
      pushHistoryAction({ type: 'UPDATE', prev, next: { ...existing } });

      appData.items.forEach(other => {
        if (other.id !== existing.id && other.title.trim().toLowerCase() === title.toLowerCase() && (other.category || 'Generale') === category) {
          other.groupName = groupName;
        }
      });
    }
  } else {
    finalItem = {
      id: generateUniqueId(),
      title,
      groupName,
      set,
      category,
      date,
      number,
      isbn,
      coverUrl,
      completed,
      isRead: isReadChecked,
      rating,
      unplayed,
      isVariant: isVariantChecked,
      purchased: set === 'Posseduti',
      missingGapNotice: null,
      readingChapter: '',
      privateComment,
      createdAt: new Date().toISOString()
    };
    appData.items.unshift(finalItem);
    pushHistoryAction({ type: 'INSERT', data: { ...finalItem } });
  }

  saveData();
  if (finalItem) syncItemToSupabase(finalItem, saveData);
  closeModal();
  callbacks.updateCategoryDropdown();

  if (state.activeSet !== set) {
    state.activeSet = set;
    localStorage.setItem('pref_set', state.activeSet);
    document.querySelectorAll('#setTabs .nav-item-btn').forEach(b => {
      const isSelected = b.dataset.set === set;
      b.classList.toggle('active', isSelected);
      b.setAttribute('aria-selected', String(isSelected));
    });
    callbacks.updateFilterBarChips();
  }

  callbacks.renderList();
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

  quickSheetTitle.textContent = item.title;
  const cleanNum = cleanVolumeNumber(series.maxNumber || item.number);
  if (quickSheetSubtitle) {
    quickSheetSubtitle.textContent = cleanNum ? `#${cleanNum}` : '';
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
  callbacks.showToastNotice(`"${item.title}" aggiornato al Vol. #${nextNum}`);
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

  const choice = await showCustomSeriesDeleteDialog(title, series.maxNumber, count);

  if (choice === 'LAST') {
    callbacks.deleteItemWithUndo(series.representativeItem);
  } else if (choice === 'ALL') {
    pushHistoryAction({ type: 'DELETE', data: [...series.allVolumes] });
    const idsToDelete = series.allVolumes.map(v => v.id);
    appData.items = appData.items.filter(i => !idsToDelete.includes(i.id));
    saveData();
    for (const id of idsToDelete) await deleteItemFromSupabase(id);
    callbacks.renderList();
    callbacks.showToastNotice(`Cancellata l'intera serie "${title}"`);
  }
}

export function openBatchModal() {
  batchItemForm.reset();
  batchStartVol.value = 1;
  batchEndVol.value = 10;
  batchTargetSet.value = (state.activeSet === 'Posseduti' || state.activeSet === 'Acquisti') ? state.activeSet : 'Posseduti';

  const defaultCat = getLastScanCategory(state.activeCategory !== 'Tutte' ? state.activeCategory : 'Manga');
  batchCategorySelect.innerHTML = '';
  appData.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    if (cat === defaultCat) opt.selected = true;
    batchCategorySelect.appendChild(opt);
  });

  const uniqueTitles = [...new Set(appData.items.map(i => i.title))];
  existingTitlesListBatch.innerHTML = '';
  uniqueTitles.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t;
    existingTitlesListBatch.appendChild(opt);
  });

  batchModalBackdrop.classList.add('active');
  batchTitle.focus();
}

export function closeBatchModal() {
  batchModalBackdrop.classList.remove('active');
  batchItemForm.reset();
}

async function handleBatchSubmit(e) {
  e.preventDefault();

  const title = batchTitle.value.trim();
  const start = parseInt(batchStartVol.value, 10);
  const end = parseInt(batchEndVol.value, 10);
  const set = batchTargetSet.value;
  const cat = batchCategorySelect.value || 'Generale';
  setLastScanCategory(cat);

  if (!title) return;
  if (isNaN(start) || isNaN(end) || start > end) {
    alert('Intervallo non valido: il volume iniziale deve essere minore o uguale al volume finale.');
    return;
  }

  let autoCover = '';
  if (set === 'Posseduti') {
    autoCover = await searchCoverByTitle(title, cat);
  }

  const createdItems = [];
  for (let v = start; v <= end; v++) {
    createdItems.push({
      id: generateUniqueId(),
      title,
      groupName: '',
      set,
      category: cat,
      date: null,
      number: String(v),
      isbn: null,
      coverUrl: autoCover,
      rating: null,
      unplayed: set === 'Posseduti',
      purchased: set === 'Posseduti',
      completed: false,
      isRead: false,
      isVariant: false,
      missingGapNotice: null,
      readingChapter: '',
      privateComment: '',
      createdAt: new Date().toISOString()
    });
  }

  appData.items.unshift(...createdItems);
  pushHistoryAction({ type: 'INSERT', data: createdItems.map(i => ({ ...i })) });
  saveData();
  closeBatchModal();

  await syncBatchItemsToSupabase(createdItems);
  callbacks.showToastNotice(`Aggiunti ${createdItems.length} volumi di "${title}"!`);
  callbacks.renderList();
}

export function openFullHistoryModal() {
  const modal = document.getElementById('fullHistoryModalBackdrop');
  if (!modal || !fullHistoryModalList) return;

  const sortedAll = [...appData.items].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  fullHistoryModalList.innerHTML = '';
  sortedAll.forEach(it => {
    const numClean = cleanVolumeNumber(it.number);
    const d = document.createElement('div');
    d.style.cssText = 'padding: 8px 12px; background: var(--bg-item-inner); border-radius: 8px; margin-bottom: 6px; border: 1px solid var(--border-card); display: flex; justify-content: space-between; align-items: center;';
    d.innerHTML = `
      <div>
        <strong style="color: #fff;">${escapeHtml(it.title)} ${numClean ? '#' + numClean : ''}</strong>
        <span style="font-size: 0.74rem; color: var(--text-dim); margin-left: 6px;">[${escapeHtml(it.set)}]</span>
      </div>
      <span style="font-size: 0.7rem; color: var(--accent-cyan);">${it.createdAt ? new Date(it.createdAt).toLocaleDateString('it-IT') : ''}</span>
    `;
    fullHistoryModalList.appendChild(d);
  });

  modal.classList.add('active');
}

export function openStatsModal() {
  const allItems = appData.items;
  const ownedItems = allItems.filter(i => i.set === 'Posseduti' || i.set === 'Voti');
  const scoredItems = allItems.filter(i => !i.unplayed && i.rating !== null && i.rating !== undefined);
  const gapsCount = ownedItems.filter(i => Boolean(i.missingGapNotice)).length;

  statTotalItems.textContent = allItems.length;
  statTotalOwned.textContent = ownedItems.length;

  if (scoredItems.length > 0) {
    const avg = Math.round(scoredItems.reduce((acc, curr) => acc + curr.rating, 0) / scoredItems.length);
    statAverageRating.textContent = `${avg}/100`;
  } else {
    statAverageRating.textContent = '-';
  }

  if (ownedItems.length > 0) {
    const completeRate = Math.round(((ownedItems.length - gapsCount) / ownedItems.length) * 100);
    statCompleteRate.textContent = `${completeRate}%`;
  } else {
    statCompleteRate.textContent = '100%';
  }

  statsCatList.innerHTML = '';
  const catStats = {};

  appData.categories.forEach(c => {
    catStats[c] = { ownedCount: 0, scores: [] };
  });

  ownedItems.forEach(i => {
    const c = i.category || 'Generale';
    if (!catStats[c]) catStats[c] = { ownedCount: 0, scores: [] };
    catStats[c].ownedCount++;
  });

  scoredItems.forEach(i => {
    const c = i.category || 'Generale';
    if (!catStats[c]) catStats[c] = { ownedCount: 0, scores: [] };
    catStats[c].scores.push(i.rating);
  });

  Object.entries(catStats).forEach(([cat, stat]) => {
    const row = document.createElement('div');
    row.className = 'stat-cat-row-detailed';

    const color = getCategoryColor(cat);
    const totalOwned = ownedItems.length || 1;
    const percent = Math.round((stat.ownedCount / totalOwned) * 100);

    let avgRatingText = 'N.D.';
    if (stat.scores.length > 0) {
      const avg = Math.round(stat.scores.reduce((a, b) => a + b, 0) / stat.scores.length);
      avgRatingText = `${avg}/100`;
    }

    row.innerHTML = `
      <div class="stat-cat-row-top">
        <span style="color: ${color}; font-weight: 700; font-size: 0.95rem;">${escapeHtml(cat)}</span>
        <span style="font-weight: 800; font-size: 0.95rem;">${stat.ownedCount} elementi</span>
      </div>
      <div class="stat-cat-progress-bg">
        <div class="stat-cat-progress-fill" style="width: ${percent}%; background-color: ${color};"></div>
      </div>
      <div class="stat-cat-meta-row">
        <span>${percent}% della collezione</span>
        <span>Media Voti: <strong style="color: var(--accent-cyan);">${avgRatingText}</strong></span>
      </div>
    `;
    statsCatList.appendChild(row);
  });

  statsModalBackdrop.classList.add('active');
}

export function showSettingsView(viewName) {
  settingsMainView.style.display = (viewName === 'main') ? 'block' : 'none';
  settingsAccountView.style.display = (viewName === 'account') ? 'block' : 'none';
  settingsCategoriesView.style.display = (viewName === 'categories') ? 'block' : 'none';
  settingsExportView.style.display = (viewName === 'export') ? 'block' : 'none';
  settingsImportView.style.display = (viewName === 'import') ? 'block' : 'none';
  settingsResetView.style.display = (viewName === 'reset') ? 'block' : 'none';

  if (viewName === 'main') {
    settingsTitle.textContent = 'Impostazioni';
    settingsBackBtn.style.display = 'none';
  } else if (viewName === 'account') {
    settingsTitle.textContent = 'Account Supabase';
    settingsBackBtn.style.display = 'flex';
  } else if (viewName === 'categories') {
    settingsTitle.textContent = 'Gestione Categorie';
    settingsBackBtn.style.display = 'flex';
    renderManageCategoriesList();
  } else if (viewName === 'export') {
    settingsTitle.textContent = 'Esporta Backup JSON';
    settingsBackBtn.style.display = 'flex';
  } else if (viewName === 'import') {
    settingsTitle.textContent = 'Importa Backup JSON';
    settingsBackBtn.style.display = 'flex';
  } else if (viewName === 'reset') {
    settingsTitle.textContent = 'Ripristino di Fabbrica';
    settingsBackBtn.style.display = 'flex';
  }
}

export function openSettingsModal() {
  showSettingsView('main');
  settingsModalBackdrop.classList.add('active');
}

export function closeSettingsModal() {
  settingsModalBackdrop.classList.remove('active');
}

export function renderManageCategoriesList() {
  manageCatList.innerHTML = '';

  appData.categories.forEach(cat => {
    const li = document.createElement('li');
    li.className = 'manage-cat-item';
    const color = getCategoryColor(cat);

    li.innerHTML = `
      <div class="cat-item-left">
        <span class="cat-color-dot" style="background-color: ${color};"></span>
        <span class="cat-name-display">${escapeHtml(cat)}</span>
      </div>
      <div class="cat-actions">
        <button class="icon-btn edit-cat-btn" title="Rinomina" aria-label="Rinomina categoria ${escapeHtml(cat)}">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
          </svg>
        </button>
        ${cat !== 'Generale' ? `
        <button class="icon-btn delete-cat-btn" title="Elimina" aria-label="Elimina categoria ${escapeHtml(cat)}">
          ${TRASH_SVG}
        </button>` : ''}
      </div>
    `;

    li.querySelector('.edit-cat-btn').addEventListener('click', async () => {
      const newName = await showCustomPrompt('Rinomina Categoria', `Inserisci il nuovo nome per "${cat}":`, cat, 'Nuovo nome...');
      if (newName && newName !== cat) {
        const cleanName = newName.trim();
        const idx = appData.categories.indexOf(cat);
        if (idx !== -1) appData.categories[idx] = cleanName;
        appData.items.forEach(i => {
          if (i.category === cat) {
            i.category = cleanName;
            syncItemToSupabase(i, saveData);
          }
        });
        if (state.activeCategory === cat) state.activeCategory = cleanName;

        saveData();
        syncCategoriesToSupabase(appData.categories);
        callbacks.updateCategoryDropdown();
        renderManageCategoriesList();
        callbacks.renderList();
      }
    });

    const delBtn = li.querySelector('.delete-cat-btn');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        const confirmed = await showCustomConfirm(`Eliminare la categoria "${cat}"? I volumi associati torneranno a "Generale".`);
        if (confirmed) {
          appData.categories = appData.categories.filter(c => c !== cat);
          appData.items.forEach(i => {
            if (i.category === cat) {
              i.category = 'Generale';
              syncItemToSupabase(i, saveData);
            }
          });
          if (state.activeCategory === cat) state.activeCategory = 'Generale';

          saveData();
          syncCategoriesToSupabase(appData.categories);
          callbacks.updateCategoryDropdown();
          renderManageCategoriesList();
          callbacks.renderList();
        }
      });
    }

    manageCatList.appendChild(li);
  });
}

function handleAddCategory() {
  const newName = newCatManageInput.value.trim();
  if (!newName) return;

  if (appData.categories.includes(newName)) {
    alert('Questa categoria esiste già.');
    return;
  }

  appData.categories.push(newName);
  newCatManageInput.value = '';
  saveData();
  syncCategoriesToSupabase(appData.categories);
  callbacks.updateCategoryDropdown();
  renderManageCategoriesList();
  callbacks.renderList();
}

function handleExportJson() {
  const selectedSets = [];
  if (exportAcquisti.checked) selectedSets.push('Acquisti');
  if (exportPosseduti.checked) {
    selectedSets.push('Posseduti');
    selectedSets.push('Voti');
  }
  if (exportListe.checked) selectedSets.push('Liste');

  if (selectedSets.length === 0) {
    alert('Seleziona almeno una sezione da esportare.');
    return;
  }

  const exportedItems = appData.items
    .filter(item => selectedSets.includes(item.set))
    .map(item => ({
      id: item.id,
      title: item.title,
      groupName: item.groupName || '',
      targetSet: item.set === 'Voti' ? 'Posseduti' : item.set,
      category: item.category || 'Generale',
      date: item.date || null,
      number: cleanVolumeNumber(item.number) || null,
      isbn: item.isbn || null,
      coverUrl: item.coverUrl || '',
      completed: Boolean(item.completed),
      isRead: Boolean(item.isRead),
      rating: item.rating !== undefined ? item.rating : null,
      unplayed: Boolean(item.unplayed),
      isVariant: Boolean(item.isVariant),
      purchased: Boolean(item.purchased),
      missingGapNotice: item.missingGapNotice || null,
      readingChapter: item.readingChapter || '',
      privateComment: item.privateComment || '',
      createdAt: item.createdAt || new Date().toISOString()
    }));

  const exportPayload = {
    appVersion: '5.1',
    exportedAt: new Date().toISOString(),
    exportedBySet: [...new Set(selectedSets.map(s => s === 'Voti' ? 'Posseduti' : s))],
    categoriesList: appData.categories,
    itemsCount: exportedItems.length,
    items: exportedItems
  };

  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
  const downloadAnchor = document.createElement('a');
  const now = new Date();
  const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `myliste_${dateFormatted}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();

  closeSettingsModal();
}

function handleImportJson(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const importedData = JSON.parse(event.target.result);

      const itemsList = Array.isArray(importedData)
        ? importedData
        : (importedData && Array.isArray(importedData.items) ? importedData.items : null);

      if (!itemsList) {
        alert('Formato file non valido.');
        return;
      }

      if (importedData && Array.isArray(importedData.categoriesList)) {
        importedData.categoriesList.forEach(cat => {
          if (cat && !appData.categories.includes(cat)) {
            appData.categories.push(cat);
          }
        });
        syncCategoriesToSupabase(appData.categories);
      }

      let importedCount = 0;
      let skippedCount = 0;
      const newlyImported = [];

      for (const incoming of itemsList) {
        if (!incoming) continue;

        const title = (incoming.title || incoming.name || 'Senza Titolo').toString().trim();
        let target = incoming.targetSet || incoming.set || incoming.section || 'Acquisti';
        if (target === 'Voti') target = 'Posseduti';
        const category = (incoming.category || 'Generale').toString().trim();

        const rawIncNum = incoming.number !== undefined && incoming.number !== null
          ? String(incoming.number).trim()
          : (incoming.volume !== undefined && incoming.volume !== null ? String(incoming.volume).trim() : null);

        const incomingNumber = cleanVolumeNumber(rawIncNum) || null;
        const incomingIsVariant = Boolean(
          incoming.isVariant ||
          incoming.is_variant ||
          (rawIncNum && rawIncNum.toLowerCase().includes('variant'))
        );

        if (!appData.categories.includes(category)) {
          appData.categories.push(category);
        }

        const isDuplicate = appData.items.some(existing =>
          existing.title.toLowerCase() === title.toLowerCase() &&
          (existing.set === target || (existing.set === 'Voti' && target === 'Posseduti')) &&
          String(existing.number || '') === String(incomingNumber || '') &&
          !incomingIsVariant &&
          !existing.isVariant
        );

        if (isDuplicate) {
          skippedCount++;
          continue;
        }

        let incomingRating = null;
        if (incoming.rating !== undefined && incoming.rating !== null && incoming.rating !== '') {
          const num = Number(incoming.rating);
          if (!isNaN(num)) {
            incomingRating = num <= 5 ? num * 20 : Math.min(100, Math.max(0, num));
          }
        }

        const newItem = {
          id: generateUniqueId(),
          title,
          groupName: incoming.groupName || incoming.group_name || '',
          set: target,
          category,
          date: incoming.date || null,
          number: incomingNumber,
          isbn: incoming.isbn || null,
          coverUrl: incoming.coverUrl || incoming.cover_url || '',
          completed: Boolean(incoming.completed),
          isRead: Boolean(incoming.isRead || incoming.is_read),
          rating: incomingRating,
          unplayed: Boolean(incoming.unplayed),
          isVariant: incomingIsVariant,
          purchased: Boolean(incoming.purchased || target === 'Posseduti'),
          missingGapNotice: incoming.missingGapNotice || incoming.missing_gap_notice || null,
          readingChapter: incoming.readingChapter || incoming.reading_chapter || incoming.current_chapter || '',
          privateComment: incoming.privateComment || incoming.private_comment || incoming.notes || '',
          createdAt: incoming.createdAt || incoming.created_at || new Date().toISOString()
        };

        appData.items.unshift(newItem);
        newlyImported.push(newItem);
        importedCount++;
      }

      if (newlyImported.length > 0) {
        pushHistoryAction({ type: 'INSERT', data: newlyImported.map(i => ({ ...i })) });
        await syncBatchItemsToSupabase(newlyImported);
      }

      saveData();
      callbacks.updateCategoryDropdown();
      callbacks.renderList();
      closeSettingsModal();
      importJsonFileInput.value = '';

      callbacks.showToastNotice(`Importati ${importedCount} elementi (Saltati: ${skippedCount})`);
    } catch (err) {
      console.error("Errore import JSON:", err);
      alert('Errore durante la lettura del file: sintassi JSON non valida.');
    }
  };

  reader.readAsText(file);
}

async function handleFactoryReset() {
  const confirmed = await showCustomConfirm('Attenzione: questa operazione cancellerà permanentemente tutti gli elementi sia in locale che su Supabase. Continuare?', 'Sì, Cancella Tutto', true);
  if (!confirmed) return;

  localStorage.clear();
  appData.categories = ['Generale', 'Manga', 'Comics', 'Libri', 'Film', 'Serie TV', 'Videogiochi'];
  appData.items = [];
  saveData();

  if (supabaseClient && currentUser) {
    try {
      await supabaseClient.from('items').delete().neq('id', 0);
      await supabaseClient.from('categories').delete().neq('id', '');
    } catch (e) {
      console.error('Errore durante il reset su Supabase:', e);
    }
  }

  state.activeSet = 'Acquisti';
  state.activeCategory = 'Generale';
  state.activeTimeFilter = 'all';
  state.setSortModes = { Acquisti: 'date', Posseduti: 'name', Liste: 'name' };
  localStorage.setItem('pref_set_sort_modes', JSON.stringify(state.setSortModes));
  state.searchSeriesQuery = '';

  closeSettingsModal();
  callbacks.initApp();
  callbacks.showToastNotice('Dati ripristinati allo stato iniziale.');
}
