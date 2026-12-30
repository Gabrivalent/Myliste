import {
  appData,
  state,
  saveData,
  pushHistoryAction,
  generateUniqueId
} from '../state.js';

import {
  syncItemToSupabase,
  syncBatchItemsToSupabase,
  syncCategoriesToSupabase
} from '../supabase.js';

import {
  cleanVolumeNumber,
  formatDisplayTitle,
  getCategoryConfig
} from '../ui.js';

import {
  getLastScanCategory,
  setLastScanCategory,
  escapeHtml,
  searchIsbnData,
  searchCoverByTitle
} from '../scanner.js';

import {
  setupAutocomplete,
  showCustomConfirm,
  showCustomPrompt
} from './dialogs.js';

let callbacks = {
  renderList: () => {},
  showToastNotice: () => {},
  updateCategoryDropdown: () => {},
  updateFilterBarChips: () => {},
  deleteItemWithUndo: () => {}
};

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
const numberGroupWrapper = document.getElementById('numberGroupWrapper');
const itemDate = document.getElementById('itemDate');
const itemNumber = document.getElementById('itemNumber');
const itemNumberLabel = document.getElementById('itemNumberLabel');
const itemCoverUrl = document.getElementById('itemCoverUrl');
const itemCoverPreview = document.getElementById('itemCoverPreview');
const variantGroupWrapper = document.getElementById('variantGroupWrapper');
const itemVariantCheckbox = document.getElementById('itemVariantCheckbox');
const completedGroupWrapper = document.getElementById('completedGroupWrapper');
const itemCompletedCheckbox = document.getElementById('itemCompletedCheckbox');
const itemReadCheckbox = document.getElementById('itemReadCheckbox');
const itemReadLabel = document.getElementById('itemReadLabel');
const ratingInputGroup = document.getElementById('ratingInputGroup');
const itemScoreInput = document.getElementById('itemScoreInput');
const itemUnplayedCheckbox = document.getElementById('itemUnplayedCheckbox');
const itemPrivateComment = document.getElementById('itemPrivateComment');
const isbnInputGroupWrapper = document.getElementById('isbnInputGroupWrapper');
const itemIsbnInput = document.getElementById('itemIsbn');
const fetchIsbnBtn = document.getElementById('fetchIsbnBtn');
const startScanBtn = document.getElementById('startScanBtn');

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

let currentEditScope = 'single';
let currentEditSeriesItems = null;

function updateCoverPreview(url) {
  if (!itemCoverPreview) return;
  const trimmed = (url || '').trim();
  if (trimmed) {
    itemCoverPreview.innerHTML = `<img src="${escapeHtml(trimmed)}" alt="Anteprima copertina" onerror="this.remove();">`;
    itemCoverPreview.classList.add('has-img');
  } else {
    itemCoverPreview.innerHTML = `<span>Auto</span>`;
    itemCoverPreview.classList.remove('has-img');
  }
}

export function initItemFormModal(appCallbacks) {
  callbacks = { ...callbacks, ...appCallbacks };

  if (fetchIsbnBtn && itemIsbnInput) {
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
            updateCoverPreview(result.coverUrl);
          }
          if (result.category && !categorySelect.value) {
            categorySelect.value = result.category;
            updateFormCategoryContext(result.category);
          }
          callbacks.showToastNotice(`Trovato: "${result.title}"`);
        } else if (result && result.coverUrl && itemCoverUrl && !itemCoverUrl.value) {
          itemCoverUrl.value = result.coverUrl;
          updateCoverPreview(result.coverUrl);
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

  if (itemCoverUrl) {
    itemCoverUrl.addEventListener('input', () => updateCoverPreview(itemCoverUrl.value));
  }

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
      const cfg = getCategoryConfig(categorySelect.value);
      const numberMatch = val.match(/^(.*?)\s+#?(\d+)$/);
      if (cfg.showFormVolume && numberMatch && !itemNumber.value) {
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
}

export function updateFormCategoryContext(category) {
  const cfg = getCategoryConfig(category);

  if (variantGroupWrapper) {
    variantGroupWrapper.style.display = cfg.showVariant ? '' : 'none';
    if (!cfg.showVariant && itemVariantCheckbox) {
      itemVariantCheckbox.checked = false;
    }
  }

  if (numberGroupWrapper) {
    numberGroupWrapper.style.display = cfg.showFormVolume ? 'flex' : 'none';
    if (!cfg.showFormVolume && itemNumber) {
      itemNumber.value = '';
    }
  }

  if (itemNumberLabel && itemNumber) {
    itemNumberLabel.textContent = cfg.volumeLabel;
    itemNumber.placeholder = cfg.volumePlaceholder;
  }

  if (itemReadLabel) {
    itemReadLabel.textContent = cfg.readLabel;
  }

  if (isbnInputGroupWrapper) {
    isbnInputGroupWrapper.style.display = cfg.showIsbn ? '' : 'none';
  }

  if (startScanBtn) {
    startScanBtn.style.display = cfg.showIsbn ? 'inline-flex' : 'none';
  }

  adjustPurchasesRowVisibility();
}

function adjustPurchasesRowVisibility() {
  if (!purchasesFields) return;
  const dateVisible = dateGroupWrapper && dateGroupWrapper.style.display !== 'none';
  const numVisible = numberGroupWrapper && numberGroupWrapper.style.display !== 'none';
  purchasesFields.style.display = (dateVisible || numVisible) ? 'flex' : 'none';
}

export function populateFormCategories(selectedCategory = null) {
  const chosenCat = selectedCategory || getLastScanCategory('Manga');
  categorySelect.innerHTML = appData.categories
    .map(c => `<option value="${escapeHtml(c)}" ${c === chosenCat ? 'selected' : ''}>${escapeHtml(c)}</option>`)
    .join('') + `<option value="__NEW_CATEGORY__">+ Nuova categoria...</option>`;
}

export function adjustModalFields(set) {
  if (dateGroupWrapper) {
    dateGroupWrapper.style.display = (set === 'Acquisti') ? 'flex' : 'none';
  }
  if (completedGroupWrapper) {
    completedGroupWrapper.style.display = (set === 'Acquisti' || set === 'Posseduti') ? '' : 'none';
  }
  if (ratingInputGroup) {
    ratingInputGroup.style.display = (set === 'Posseduti') ? '' : 'none';
  }
  adjustPurchasesRowVisibility();
}

export function openCreateModal() {
  openCreateModalWithTitle('');
}

export function openCreateModalWithTitle(initialTitle) {
  currentEditScope = 'single';
  currentEditSeriesItems = null;
  modalTitle.textContent = 'Nuovo Elemento';
  editItemId.value = '';
  itemForm.reset();
  formDeleteBtn.style.display = 'none';

  if (itemIsbnInput) itemIsbnInput.value = '';
  if (itemCoverUrl) itemCoverUrl.value = '';
  updateCoverPreview('');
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

export function openEditModal(item, options = {}) {
  const scope = options.scope || 'single';
  currentEditScope = scope;
  currentEditSeriesItems = (scope === 'series' && options.series && Array.isArray(options.series.allVolumes))
    ? options.series.allVolumes
    : null;

  modalTitle.textContent = (scope === 'series' && currentEditSeriesItems && currentEditSeriesItems.length > 1)
    ? `Modifica Serie (${currentEditSeriesItems.length} vol.)`
    : 'Modifica Elemento';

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
  updateCoverPreview(item.coverUrl || '');
  if (itemPrivateComment) itemPrivateComment.value = item.privateComment || '';

  itemDate.value = normalizedSet === 'Acquisti' ? (item.date || '') : '';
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
  currentEditScope = 'single';
  currentEditSeriesItems = null;
  if (itemIsbnInput) itemIsbnInput.value = '';
  updateCoverPreview('');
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
  const cfg = getCategoryConfig(category);
  const isbn = (cfg.showIsbn && itemIsbnInput) ? itemIsbnInput.value.replace(/[-\s]/g, '').trim() || null : null;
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

  const isVariantChecked = cfg.showVariant && itemVariantCheckbox ? itemVariantCheckbox.checked : false;
  const isReadChecked = itemReadCheckbox ? itemReadCheckbox.checked : false;

  const rawNum = cfg.showFormVolume ? itemNumber.value.trim() : '';
  const numInTitleMatch = title.match(/^(.*?)\s+#?(\d+)$/);
  if (cfg.showFormVolume && numInTitleMatch && rawNum === numInTitleMatch[2]) {
    title = numInTitleMatch[1];
  }

  const number = cfg.showFormVolume ? (cleanVolumeNumber(rawNum) || null) : null;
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

  let itemsToSync = [];

  if (idToEdit) {
    const existing = appData.items.find(i => i.id == idToEdit);
    if (existing) {
      const prev = { ...existing };

      if (currentEditScope === 'series' && currentEditSeriesItems && currentEditSeriesItems.length > 1) {
        currentEditSeriesItems.forEach(vol => {
          vol.title = title;
          vol.category = category;
          vol.groupName = groupName;
          vol.coverUrl = coverUrl;
          vol.rating = rating;
          vol.completed = completed;
          vol.isRead = isReadChecked;
          vol.unplayed = unplayed;
          vol.privateComment = privateComment;
          if (vol.set === 'Posseduti' || vol.set === 'Voti') {
            vol.date = null;
          }
        });

        existing.set = set;
        existing.date = date;
        existing.number = number;
        existing.isbn = isbn;
        existing.isVariant = isVariantChecked;
        if (set === 'Posseduti') {
          existing.purchased = true;
          existing.date = null;
        }

        itemsToSync = [...currentEditSeriesItems];
        if (!itemsToSync.some(v => v.id === existing.id)) {
          itemsToSync.push(existing);
        }
      } else {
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
        if (set === 'Posseduti') {
          existing.purchased = true;
          existing.date = null;
        }
        itemsToSync = [existing];
      }

      pushHistoryAction({ type: 'UPDATE', prev, next: { ...existing } });
    }
  } else {
    const finalItem = {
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
    itemsToSync = [finalItem];
  }

  saveData();
  if (itemsToSync.length > 1) {
    syncBatchItemsToSupabase(itemsToSync);
  } else if (itemsToSync.length === 1) {
    syncItemToSupabase(itemsToSync[0], saveData);
  }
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
