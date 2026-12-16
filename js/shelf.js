import { appData, saveData, pushHistoryAction, generateUniqueId, ensureItemInVoti } from './state.js';
import { syncItemToSupabase, deleteItemFromSupabase } from './supabase.js';
import { getCategoryColor, cleanVolumeNumber } from './ui.js';
import { escapeHtml } from './scanner.js';
import { showCustomConfirm } from './modals.js';

const shelfModalBackdrop = document.getElementById('shelfModalBackdrop');
const closeShelfModalBtn = document.getElementById('closeShelfModalBtn');
const shelfSeriesTitle = document.getElementById('shelfSeriesTitle');
const shelfCategoryTag = document.getElementById('shelfCategoryTag');
const shelfSpineContainer = document.getElementById('shelfSpineContainer');
const shelfVolumeInspector = document.getElementById('shelfVolumeInspector');

let onEditItemCallback = null;
let onDataChangedCallback = null;
let onToastNoticeCallback = null;

let currentShelfSeries = '';
let currentShelfCategory = 'Generale';
let selectedVolumeKey = null;

export function initShelfModule({ onEditItem, onDataChanged, onToastNotice }) {
  onEditItemCallback = onEditItem;
  onDataChangedCallback = onDataChanged;
  onToastNoticeCallback = onToastNotice;

  if (closeShelfModalBtn) {
    closeShelfModalBtn.addEventListener('click', closeShelfModal);
  }
  if (shelfModalBackdrop) {
    shelfModalBackdrop.addEventListener('click', (e) => {
      if (e.target === shelfModalBackdrop) closeShelfModal();
    });
  }
}

export function closeShelfModal() {
  if (shelfModalBackdrop) {
    shelfModalBackdrop.classList.remove('active');
  }
  selectedVolumeKey = null;
  if (shelfVolumeInspector) {
    shelfVolumeInspector.style.display = 'none';
    shelfVolumeInspector.innerHTML = '';
  }
}

export function openMangaShelf3D(seriesTitle, category) {
  if (!shelfModalBackdrop || !shelfSpineContainer) return;

  currentShelfSeries = seriesTitle;
  currentShelfCategory = category || 'Generale';
  selectedVolumeKey = null;

  shelfSeriesTitle.textContent = seriesTitle;
  shelfCategoryTag.textContent = currentShelfCategory;
  shelfCategoryTag.style.color = getCategoryColor(currentShelfCategory);

  renderShelfSpines();
  shelfModalBackdrop.classList.add('active');
}

function renderShelfSpines() {
  if (!shelfSpineContainer) return;
  shelfSpineContainer.innerHTML = '';

  const ownedSeriesVolumes = appData.items.filter(i =>
    i.set === 'Posseduti' &&
    i.title.trim().toLowerCase() === currentShelfSeries.trim().toLowerCase()
  );

  const acquistiSeriesVolumes = appData.items.filter(i =>
    i.set === 'Acquisti' &&
    !i.purchased &&
    i.title.trim().toLowerCase() === currentShelfSeries.trim().toLowerCase()
  );

  const regularVols = ownedSeriesVolumes.filter(v => !v.isVariant);
  const variantVols = ownedSeriesVolumes.filter(v => v.isVariant);

  const ownedNumbersMap = new Map();
  const singleVolItems = [];

  regularVols.forEach(it => {
    const cleanNum = cleanVolumeNumber(it.number);
    const n = parseInt(cleanNum, 10);
    if (!isNaN(n) && n > 0) {
      ownedNumbersMap.set(n, it);
    } else {
      singleVolItems.push(it);
    }
  });

  const acquistiNumbersMap = new Map();
  acquistiSeriesVolumes.forEach(it => {
    const cleanNum = cleanVolumeNumber(it.number);
    const n = parseInt(cleanNum, 10);
    if (!isNaN(n) && n > 0 && !ownedNumbersMap.has(n)) {
      acquistiNumbersMap.set(n, it);
    }
  });

  const allNums = [...ownedNumbersMap.keys(), ...acquistiNumbersMap.keys()].sort((a, b) => a - b);
  const spineColor = getCategoryColor(currentShelfCategory);

  if (allNums.length === 0 && singleVolItems.length > 0) {
    singleVolItems.forEach((item, idx) => {
      const key = `single_${item.id}`;
      const spine = document.createElement('div');
      spine.className = `manga-spine ${selectedVolumeKey === key ? 'selected-spine' : ''}`;
      spine.style.backgroundColor = spineColor;
      spine.innerHTML = `
        <span class="spine-vol-num">U</span>
        <span class="spine-title-vertical">${escapeHtml(currentShelfSeries)}</span>
        <span class="spine-footer-tag">UNICO</span>
      `;
      spine.addEventListener('click', () => {
        selectedVolumeKey = key;
        renderShelfSpines();
        renderVolumeInspector({
          status: 'owned',
          volNumber: null,
          item
        });
      });
      shelfSpineContainer.appendChild(spine);
    });
  } else {
    const minVol = allNums.length > 0 ? Math.min(1, allNums[0]) : 1;
    const maxVol = allNums.length > 0 ? Math.max(...allNums) : 1;

    for (let v = minVol; v <= maxVol; v++) {
      const ownedItem = ownedNumbersMap.get(v);
      const acquistiItem = acquistiNumbersMap.get(v);
      const key = `reg_${v}`;

      if (ownedItem) {
        const spine = document.createElement('div');
        spine.className = `manga-spine ${selectedVolumeKey === key ? 'selected-spine' : ''}`;
        spine.style.backgroundColor = spineColor;

        spine.innerHTML = `
          <span class="spine-vol-num">#${v}</span>
          <span class="spine-title-vertical">${escapeHtml(currentShelfSeries)}</span>
          <span class="spine-footer-tag">${ownedItem.isRead ? 'LETTO' : 'VOL'}</span>
        `;

        spine.addEventListener('click', () => {
          selectedVolumeKey = key;
          renderShelfSpines();
          renderVolumeInspector({
            status: 'owned',
            volNumber: v,
            item: ownedItem
          });
        });

        shelfSpineContainer.appendChild(spine);
      } else if (acquistiItem) {
        const acqSpine = document.createElement('div');
        acqSpine.className = `manga-spine in-acquisti-ghost ${selectedVolumeKey === key ? 'selected-spine' : ''}`;
        acqSpine.title = `Volume #${v} già in lista Acquisti`;

        acqSpine.innerHTML = `
          <span class="spine-vol-num" style="border-color: #38bdf8; color: #38bdf8;">#${v}</span>
          <span class="spine-ghost-label">In Acquisti</span>
          <span class="spine-footer-tag" style="color:#38bdf8;">LISTA</span>
        `;

        acqSpine.addEventListener('click', () => {
          selectedVolumeKey = key;
          renderShelfSpines();
          renderVolumeInspector({
            status: 'acquisti',
            volNumber: v,
            item: acquistiItem
          });
        });

        shelfSpineContainer.appendChild(acqSpine);
      } else {
        const ghost = document.createElement('div');
        ghost.className = `manga-spine missing-ghost ${selectedVolumeKey === key ? 'selected-spine' : ''}`;
        ghost.title = `Volume #${v} mancante`;

        ghost.innerHTML = `
          <span class="spine-vol-num" style="border-color: #f59e0b; color: #f59e0b;">#${v}</span>
          <span class="spine-ghost-label">Mancante</span>
          <span class="spine-footer-tag" style="color:#fbbf24;">+</span>
        `;

        ghost.addEventListener('click', () => {
          selectedVolumeKey = key;
          renderShelfSpines();
          renderVolumeInspector({
            status: 'missing',
            volNumber: v,
            item: null
          });
        });

        shelfSpineContainer.appendChild(ghost);
      }
    }
  }

  if (variantVols.length > 0) {
    const sep = document.createElement('div');
    sep.className = 'shelf-variant-separator';
    sep.title = 'Edizioni Variant';
    shelfSpineContainer.appendChild(sep);

    variantVols.forEach(vItem => {
      const key = `var_${vItem.id}`;
      const vSpine = document.createElement('div');
      vSpine.className = `manga-spine foil-hologram ${selectedVolumeKey === key ? 'selected-spine' : ''}`;
      vSpine.style.backgroundColor = '#1e2230';

      vSpine.innerHTML = `
        <span class="spine-vol-num" style="border-color: #fbbf24; color: #fbbf24;">#${escapeHtml(cleanVolumeNumber(vItem.number) || 'V')}</span>
        <span class="spine-title-vertical">${escapeHtml(currentShelfSeries)}</span>
        <span class="spine-footer-tag" style="color:#fbbf24;">★ VAR</span>
      `;

      vSpine.addEventListener('click', () => {
        selectedVolumeKey = key;
        renderShelfSpines();
        renderVolumeInspector({
          status: 'owned',
          volNumber: cleanVolumeNumber(vItem.number) || null,
          item: vItem,
          isVariant: true
        });
      });

      shelfSpineContainer.appendChild(vSpine);
    });
  }

  if (!selectedVolumeKey && shelfVolumeInspector) {
    shelfVolumeInspector.style.display = 'none';
  }
}

function renderVolumeInspector({ status, volNumber, item, isVariant = false }) {
  if (!shelfVolumeInspector) return;

  const volLabel = volNumber ? `Vol. #${volNumber}` : 'Volume Singolo';
  const variantTag = isVariant ? ' · ★ Variant' : '';

  let statusPill = '';
  let subText = '';
  let buttonsHtml = '';

  if (status === 'owned' && item) {
    statusPill = `<span class="shelf-status-pill owned">Posseduto</span>`;
    subText = `Presente nella tua collezione${item.isRead ? ' · Letto' : ''}`;
    buttonsHtml = `
      <button type="button" class="shelf-act-btn add-acquisti" id="shelfAddAcquistiBtn">+ Copia in Acquisti</button>
      <button type="button" class="shelf-act-btn edit-vol" id="shelfEditVolBtn">✏️ Modifica</button>
      <button type="button" class="shelf-act-btn del-vol" id="shelfDeleteVolBtn">🗑️ Elimina</button>
    `;
  } else if (status === 'acquisti' && item) {
    statusPill = `<span class="shelf-status-pill acquisti">In Acquisti</span>`;
    subText = 'Già presente nella lista degli acquisti da fare';
    buttonsHtml = `
      <button type="button" class="shelf-act-btn add-owned" id="shelfMoveToOwnedBtn">✓ Sposta in Posseduti</button>
      <button type="button" class="shelf-act-btn edit-vol" id="shelfEditVolBtn">✏️ Modifica</button>
      <button type="button" class="shelf-act-btn del-vol" id="shelfDeleteVolBtn">🗑️ Elimina</button>
    `;
  } else {
    statusPill = `<span class="shelf-status-pill missing">Mancante</span>`;
    subText = 'Questo numero manca nella sequenza dello scaffale';
    buttonsHtml = `
      <button type="button" class="shelf-act-btn add-owned" id="shelfDirectOwnedBtn">+ Aggiungi a Posseduti</button>
      <button type="button" class="shelf-act-btn add-acquisti" id="shelfDirectAcquistiBtn">+ Aggiungi ad Acquisti</button>
    `;
  }

  shelfVolumeInspector.innerHTML = `
    <div class="shelf-inspector-info">
      <div class="shelf-inspector-title">
        <span>${escapeHtml(currentShelfSeries)} — ${escapeHtml(volLabel)}${variantTag}</span>
        ${statusPill}
      </div>
      <span class="shelf-inspector-sub">${subText}</span>
    </div>
    <div class="shelf-inspector-actions">
      ${buttonsHtml}
    </div>
  `;

  shelfVolumeInspector.style.display = 'flex';

  const addAcquistiBtn = shelfVolumeInspector.querySelector('#shelfAddAcquistiBtn');
  if (addAcquistiBtn) {
    addAcquistiBtn.addEventListener('click', () => {
      createVolumeInSet('Acquisti', volNumber);
    });
  }

  const directAcquistiBtn = shelfVolumeInspector.querySelector('#shelfDirectAcquistiBtn');
  if (directAcquistiBtn) {
    directAcquistiBtn.addEventListener('click', () => {
      createVolumeInSet('Acquisti', volNumber);
    });
  }

  const directOwnedBtn = shelfVolumeInspector.querySelector('#shelfDirectOwnedBtn');
  if (directOwnedBtn) {
    directOwnedBtn.addEventListener('click', () => {
      createVolumeInSet('Posseduti', volNumber);
    });
  }

  const moveToOwnedBtn = shelfVolumeInspector.querySelector('#shelfMoveToOwnedBtn');
  if (moveToOwnedBtn && item) {
    moveToOwnedBtn.addEventListener('click', async () => {
      const prev = { ...item };
      item.set = 'Posseduti';
      item.purchased = true;
      pushHistoryAction({ type: 'UPDATE', prev, next: { ...item } });
      saveData();
      await syncItemToSupabase(item, saveData);
      ensureItemInVoti(item.title, item.category);
      selectedVolumeKey = null;
      renderShelfSpines();
      if (onDataChangedCallback) onDataChangedCallback();
      if (onToastNoticeCallback) onToastNoticeCallback(`"${currentShelfSeries} #${volNumber}" spostato in Posseduti!`);
    });
  }

  const editBtn = shelfVolumeInspector.querySelector('#shelfEditVolBtn');
  if (editBtn && item) {
    editBtn.addEventListener('click', () => {
      closeShelfModal();
      if (onEditItemCallback) onEditItemCallback(item);
    });
  }

  const delBtn = shelfVolumeInspector.querySelector('#shelfDeleteVolBtn');
  if (delBtn && item) {
    delBtn.addEventListener('click', async () => {
      const label = volNumber ? `${currentShelfSeries} #${volNumber}` : currentShelfSeries;
      const confirmed = await showCustomConfirm(`Vuoi eliminare "${label}" da ${item.set}?`);
      if (!confirmed) return;

      pushHistoryAction({ type: 'DELETE', data: { ...item } });
      appData.items = appData.items.filter(i => i.id !== item.id);
      saveData();
      await deleteItemFromSupabase(item.id);
      selectedVolumeKey = null;
      renderShelfSpines();
      if (onDataChangedCallback) onDataChangedCallback();
      if (onToastNoticeCallback) onToastNoticeCallback(`"${label}" eliminato!`);
    });
  }
}

async function createVolumeInSet(targetSet, volNumber) {
  const newItem = {
    id: generateUniqueId(),
    title: currentShelfSeries,
    set: targetSet,
    category: currentShelfCategory || 'Generale',
    date: null,
    number: volNumber ? String(volNumber) : null,
    isbn: null,
    rating: null,
    unplayed: false,
    purchased: targetSet === 'Posseduti',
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

  if (targetSet === 'Posseduti') {
    ensureItemInVoti(newItem.title, newItem.category);
  }

  selectedVolumeKey = null;
  renderShelfSpines();
  if (onDataChangedCallback) onDataChangedCallback();
  if (onToastNoticeCallback) {
    const numStr = volNumber ? ` #${volNumber}` : '';
    onToastNoticeCallback(`"${currentShelfSeries}${numStr}" aggiunto a ${targetSet}!`);
  }
}
