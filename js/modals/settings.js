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
  syncCategoriesToSupabase,
  supabaseClient,
  currentUser
} from '../supabase.js';

import {
  getCategoryColor,
  cleanVolumeNumber
} from '../ui.js';

import { escapeHtml } from '../scanner.js';
import { showCustomConfirm, showCustomPrompt } from './dialogs.js';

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
  initApp: () => {}
};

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
const syncSteamLibraryBtn = document.getElementById('syncSteamLibraryBtn');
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

export function initSettingsModals(appCallbacks) {
  callbacks = { ...callbacks, ...appCallbacks };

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
  if (syncSteamLibraryBtn) syncSteamLibraryBtn.addEventListener('click', handleManualSteamSync);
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

  ensureCsvExportButton();
}

async function handleManualSteamSync() {
  if (!syncSteamLibraryBtn) return;
  syncSteamLibraryBtn.disabled = true;
  const titleEl = syncSteamLibraryBtn.querySelector('.menu-item-title');
  const descEl = syncSteamLibraryBtn.querySelector('.menu-item-desc');
  const origTitle = titleEl ? titleEl.textContent : '';
  const origDesc = descEl ? descEl.textContent : '';
  if (titleEl) titleEl.textContent = 'Sincronizzazione in corso...';
  if (descEl) descEl.textContent = 'Recupero libreria da Steam...';

  try {
    const res = await fetch('https://weathered-salad-0133.valentegabriele00.workers.dev/?steam_library=1');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const games = data?.games || [];

    if (!games.length) {
      callbacks.showToastNotice('Nessun gioco trovato nella libreria Steam.');
      return;
    }

    localStorage.setItem('myliste_last_steam_sync', String(Date.now()));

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
      callbacks.updateCategoryDropdown();
      callbacks.renderList();
      await syncBatchItemsToSupabase(newItems);
      callbacks.showToastNotice(`Importati ${newItems.length} nuovi giochi da Steam!`);
    } else {
      callbacks.showToastNotice('Tutti i giochi Steam sono già presenti in collezione.');
    }
  } catch (err) {
    console.error('Errore sync Steam:', err);
    callbacks.showToastNotice('Errore durante la sincronizzazione con Steam.');
  } finally {
    syncSteamLibraryBtn.disabled = false;
    if (titleEl) titleEl.textContent = origTitle;
    if (descEl) descEl.textContent = origDesc;
  }
}

function ensureCsvExportButton() {
  if (!confirmExportBtn || document.getElementById('confirmExportCsvBtn')) return;
  const csvBtn = document.createElement('button');
  csvBtn.type = 'button';
  csvBtn.id = 'confirmExportCsvBtn';
  csvBtn.className = 'btn-secondary';
  csvBtn.style.width = '100%';
  csvBtn.textContent = 'Scarica Export CSV (Excel)';
  csvBtn.addEventListener('click', handleExportCsv);

  confirmExportBtn.parentElement.style.flexDirection = 'column';
  confirmExportBtn.parentElement.appendChild(csvBtn);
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

  const buckets = [
    { label: '90-100', color: '#22c55e', count: 0 },
    { label: '80-89', color: '#84cc16', count: 0 },
    { label: '70-79', color: '#facc15', count: 0 },
    { label: '50-69', color: '#f97316', count: 0 },
    { label: '< 50', color: '#ef4444', count: 0 }
  ];

  scoredItems.forEach(i => {
    const r = Number(i.rating);
    if (r >= 90) buckets[0].count++;
    else if (r >= 80) buckets[1].count++;
    else if (r >= 70) buckets[2].count++;
    else if (r >= 50) buckets[3].count++;
    else buckets[4].count++;
  });

  if (scoredItems.length > 0) {
    const maxBucket = Math.max(...buckets.map(b => b.count), 1);
    const distWrap = document.createElement('div');
    distWrap.style.cssText = 'margin-bottom: 1rem; padding: 10px 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px;';
    distWrap.innerHTML = `
      <div style="font-size:0.78rem; font-weight:700; color:#94a3b8; margin-bottom:8px;">Distribuzione Voti</div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${buckets.map(b => {
          const w = Math.round((b.count / maxBucket) * 100);
          return `
            <div style="display:flex; align-items:center; gap:8px; font-size:0.74rem;">
              <span style="width:46px; color:#cbd5e1; font-weight:600;">${b.label}</span>
              <div style="flex:1; height:8px; background:rgba(255,255,255,0.08); border-radius:6px; overflow:hidden;">
                <div style="width:${w}%; height:100%; background:${b.color}; border-radius:6px;"></div>
              </div>
              <span style="width:24px; text-align:right; color:#94a3b8; font-weight:700;">${b.count}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
    statsCatList.appendChild(distWrap);
  }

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
    settingsTitle.textContent = 'Esporta Backup';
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

function getSelectedExportSets() {
  const selectedSets = [];
  if (exportAcquisti.checked) selectedSets.push('Acquisti');
  if (exportPosseduti.checked) {
    selectedSets.push('Posseduti');
    selectedSets.push('Voti');
  }
  if (exportListe.checked) selectedSets.push('Liste');
  return selectedSets;
}

function handleExportJson() {
  const selectedSets = getSelectedExportSets();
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
    appVersion: '5.2',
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

function handleExportCsv() {
  const selectedSets = getSelectedExportSets();
  if (selectedSets.length === 0) {
    alert('Seleziona almeno una sezione da esportare.');
    return;
  }

  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = ['Titolo', 'Gruppo', 'Sezione', 'Categoria', 'Numero', 'Data', 'Voto', 'Completato', 'Letto', 'Variant', 'ISBN', 'Nota'];
  const rows = appData.items
    .filter(item => selectedSets.includes(item.set))
    .map(item => [
      item.title,
      item.groupName || '',
      item.set === 'Voti' ? 'Posseduti' : item.set,
      item.category || 'Generale',
      cleanVolumeNumber(item.number) || '',
      item.date || '',
      item.rating ?? '',
      item.completed ? 'Si' : 'No',
      item.isRead ? 'Si' : 'No',
      item.isVariant ? 'Si' : 'No',
      item.isbn || '',
      item.privateComment || ''
    ].map(csvCell).join(','));

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const now = new Date();
  const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  link.href = url;
  link.download = `myliste_${dateFormatted}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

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
