import { appData, saveData, pushHistoryAction, generateUniqueId, ensureItemInVoti } from './state.js';
import { syncItemToSupabase, deleteItemFromSupabase } from './supabase.js';
import { getCategoryColor, cleanVolumeNumber, calculateMissingGaps } from './ui.js';
import { escapeHtml } from './scanner.js';
import { showCustomConfirm, showCustomPrompt } from './modals.js';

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
let selectedVolumeId = null;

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
  selectedVolumeId = null;
  if (shelfVolumeInspector) {
    shelfVolumeInspector.style.display = 'none';
    shelfVolumeInspector.innerHTML = '';
  }
}

export function openMangaShelf3D(seriesTitle, category) {
  if (!shelfModalBackdrop || !shelfSpineContainer) return;

  currentShelfSeries = seriesTitle;
  currentShelfCategory = category || 'Generale';
  selectedVolumeId = null;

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

  const regularVols = ownedSeriesVolumes
    .filter(v => !v.isVariant)
    .sort((a, b) => (parseInt(cleanVolumeNumber(a.number), 10) || 0) - (parseInt(cleanVolumeNumber(b.number), 10) || 0));

  const variantVols = ownedSeriesVolumes
    .filter(v => v.isVariant)
    .sort((a, b) => (parseInt(cleanVolumeNumber(a.number), 10) || 0) - (parseInt(cleanVolumeNumber(b.number), 10) || 0));

  const hasMissing = calculateMissingGaps(regularVols).length > 0;
  const hintEl = shelfModalBackdrop.querySelector('.shelf-hint-text');
  if (hintEl) {
    hintEl.innerHTML = hasMissing
      ? `<span style="color: #fbbf24; font-weight: 700;">⚠️ Mancano alcuni volumi nella serie.</span> Tocca un volume per gestirlo o aggiungi un nuovo numero.`
      : `Tocca un volume sullo scaffale per gestirlo oppure aggiungi un nuovo numero.`;
  }

  const spineColor = getCategoryColor(currentShelfCategory);

  regularVols.forEach(item => {
    const cleanNum = cleanVolumeNumber(item.number);
    const spine = document.createElement('div');
    spine.className = `manga-spine ${selectedVolumeId === item.id ? 'selected-spine' : ''}`;
    spine.style.backgroundColor = spineColor;

    spine.innerHTML = `
      <span class="spine-vol-num">${cleanNum ? '#' + escapeHtml(cleanNum) : 'U'}</span>
      <span class="spine-title-vertical">${escapeHtml(currentShelfSeries)}</span>
      <span class="spine-footer-tag">${item.isRead ? 'LETTO' : (cleanNum ? 'VOL' : 'UNICO')}</span>
    `;

    spine.addEventListener('click', () => {
      selectedVolumeId = item.id;
      renderShelfSpines();
      renderVolumeInspector(item);
    });

    shelfSpineContainer.appendChild(spine);
  });

  if (variantVols.length > 0) {
    if (regularVols.length > 0) {
      const sep = document.createElement('div');
      sep.className = 'shelf-variant-separator';
      sep.title = 'Edizioni Variant';
      shelfSpineContainer.appendChild(sep);
    }

    variantVols.forEach(vItem => {
      const cleanNum = cleanVolumeNumber(vItem.number);
      const vSpine = document.createElement('div');
      vSpine.className = `manga-spine foil-hologram ${selectedVolumeId === vItem.id ? 'selected-spine' : ''}`;
      vSpine.style.backgroundColor = '#1e2230';

      vSpine.innerHTML = `
        <span class="spine-vol-num" style="border-color: #fbbf24; color: #fbbf24;">#${escapeHtml(cleanNum || 'V')}</span>
        <span class="spine-title-vertical">${escapeHtml(currentShelfSeries)}</span>
        <span class="spine-footer-tag" style="color:#fbbf24;">★ VAR</span>
      `;

      vSpine.addEventListener('click', () => {
        selectedVolumeId = vItem.id;
        renderShelfSpines();
        renderVolumeInspector(vItem);
      });

      shelfSpineContainer.appendChild(vSpine);
    });
  }

  // Pulsante rapido sul ripiano per aggiungere un volume qualsiasi ai Posseduti o agli Acquisti
  const addSlot = document.createElement('div');
  addSlot.className = 'manga-spine missing-ghost';
  addSlot.title = 'Aggiungi un volume di questa serie';
  addSlot.innerHTML = `
    <span class="spine-vol-num" style="border-color: #38bdf8; color: #38bdf8;">+</span>
    <span class="spine-ghost-label" style="color: #38bdf8;">Aggiungi</span>
    <span class="spine-footer-tag" style="color: #38bdf8;">VOL</span>
  `;
  addSlot.addEventListener('click', () => {
    selectedVolumeId = null;
    renderShelfSpines();
    renderQuickAddInspector();
  });
  shelfSpineContainer.appendChild(addSlot);

  if (!selectedVolumeId && shelfVolumeInspector && shelfVolumeInspector.dataset.mode !== 'quickadd') {
    shelfVolumeInspector.style.display = 'none';
  }
}

function renderQuickAddInspector() {
  if (!shelfVolumeInspector) return;
  shelfVolumeInspector.dataset.mode = 'quickadd';

  shelfVolumeInspector.innerHTML = `
    <div class="shelf-inspector-info">
      <div class="shelf-inspector-title">
        <span>Aggiungi volume di "${escapeHtml(currentShelfSeries)}"</span>
      </div>
      <span class="shelf-inspector-sub">Scegli se inserirlo tra i Posseduti o nella lista Acquisti</span>
    </div>
    <div class="shelf-inspector-actions">
      <button type="button" class="shelf-act-btn add-owned" id="shelfPromptOwnedBtn">+ Aggiungi a Posseduti</button>
      <button type="button" class="shelf-act-btn add-acquisti" id="shelfPromptAcquistiBtn">+ Aggiungi ad Acquisti</button>
    </div>
  `;

  shelfVolumeInspector.style.display = 'flex';

  shelfVolumeInspector.querySelector('#shelfPromptOwnedBtn').addEventListener('click', async () => {
    const num = await showCustomPrompt('Aggiungi a Posseduti', `Numero del volume di "${currentShelfSeries}" (lascia vuoto se singolo):`, '', 'es. 4');
    if (num === null) return;
    await createVolumeInSet('Posseduti', cleanVolumeNumber(num) || null);
  });

  shelfVolumeInspector.querySelector('#shelfPromptAcquistiBtn').addEventListener('click', async () => {
    const num = await showCustomPrompt('Aggiungi ad Acquisti', `Numero del volume di "${currentShelfSeries}" (lascia vuoto se singolo):`, '', 'es. 4');
    if (num === null) return;
    await createVolumeInSet('Acquisti', cleanVolumeNumber(num) || null);
  });
}

function renderVolumeInspector(item) {
  if (!shelfVolumeInspector) return;
  shelfVolumeInspector.dataset.mode = 'volume';

  const cleanNum = cleanVolumeNumber(item.number);
  const volLabel = cleanNum ? `Vol. #${cleanNum}` : 'Volume Singolo';
  const variantTag = item.isVariant ? ' · ★ Variant' : '';

  shelfVolumeInspector.innerHTML = `
    <div class="shelf-inspector-info">
      <div class="shelf-inspector-title">
        <span>${escapeHtml(currentShelfSeries)} — ${escapeHtml(volLabel)}${variantTag}</span>
        <span class="shelf-status-pill owned">Posseduto</span>
      </div>
      <span class="shelf-inspector-sub">Presente nella tua collezione${item.isRead ? ' · Letto' : ''}</span>
    </div>
    <div class="shelf-inspector-actions">
      <button type="button" class="shelf-act-btn add-owned" id="shelfDupOwnedBtn">+ Copia in Posseduti</button>
      <button type="button" class="shelf-act-btn add-acquisti" id="shelfAddAcquistiBtn">+ Aggiungi ad Acquisti</button>
      <button type="button" class="shelf-act-btn edit-vol" id="shelfEditVolBtn">✏️ Modifica</button>
      <button type="button" class="shelf-act-btn del-vol" id="shelfDeleteVolBtn">🗑️ Elimina</button>
    </div>
  `;

  shelfVolumeInspector.style.display = 'flex';

  shelfVolumeInspector.querySelector('#shelfDupOwnedBtn').addEventListener('click', () => {
    createVolumeInSet('Posseduti', cleanNum || null, Boolean(item.isVariant));
  });

  shelfVolumeInspector.querySelector('#shelfAddAcquistiBtn').addEventListener('click', () => {
    createVolumeInSet('Acquisti', cleanNum || null, Boolean(item.isVariant));
  });

  shelfVolumeInspector.querySelector('#shelfEditVolBtn').addEventListener('click', () => {
    closeShelfModal();
    if (onEditItemCallback) onEditItemCallback(item);
  });

  shelfVolumeInspector.querySelector('#shelfDeleteVolBtn').addEventListener('click', async () => {
    const label = cleanNum ? `${currentShelfSeries} #${cleanNum}` : currentShelfSeries;
    const confirmed = await showCustomConfirm(`Vuoi eliminare "${label}" da Posseduti?`);
    if (!confirmed) return;

    pushHistoryAction({ type: 'DELETE', data: { ...item } });
    appData.items = appData.items.filter(i => i.id !== item.id);
    saveData();
    await deleteItemFromSupabase(item.id);
    selectedVolumeId = null;
    shelfVolumeInspector.dataset.mode = '';
    renderShelfSpines();
    if (onDataChangedCallback) onDataChangedCallback();
    if (onToastNoticeCallback) onToastNoticeCallback(`"${label}" eliminato!`);
  });
}

async function createVolumeInSet(targetSet, volNumber, isVariant = false) {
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
    isVariant: isVariant,
    missingGapNotice: null,
    readingChapter: '',
    privateComment: '',
    createdAt: new Date().toISOString()
  };

  appData.items.unshift(newItem);
  pushHistoryAction({ type: 'INSERT', data: { ...newItem } });
  saveData();
  await syncItemToSupabase(newItem, saveData);

  if (targetSet === 'Posseduti' && !isVariant) {
    ensureItemInVoti(newItem.title, newItem.category);
  }

  selectedVolumeId = null;
  shelfVolumeInspector.dataset.mode = '';
  renderShelfSpines();
  if (onDataChangedCallback) onDataChangedCallback();
  if (onToastNoticeCallback) {
    const numStr = volNumber ? ` #${volNumber}` : '';
    onToastNoticeCallback(`"${currentShelfSeries}${numStr}" aggiunto a ${targetSet}!`);
  }
}
