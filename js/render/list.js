import {
  appData,
  state,
  getCurrentSortMode
} from '../state.js';

import {
  getCategoryColor,
  getTodayString,
  getMonthYearTitle,
  calculateMissingGaps,
  cleanVolumeNumber
} from '../ui.js';

import { escapeHtml } from '../scanner.js';
import {
  createItemCard,
  createPossedutiAggregatedCard,
  createGroupSagaCard
} from './cards.js';

const contentList = document.getElementById('contentList');
const purchasedSection = document.getElementById('purchasedSection');
const purchasedList = document.getElementById('purchasedList');
const purchasedCount = document.getElementById('purchasedCount');
const timeFilterRow = document.getElementById('timeFilterRow');

const groupModalBackdrop = document.getElementById('groupModalBackdrop');
const closeGroupModalBtn = document.getElementById('closeGroupModalBtn');
const groupModalTopBar = document.getElementById('groupModalTopBar');
const groupModalTitle = document.getElementById('groupModalTitle');
const groupChildrenList = document.getElementById('groupChildrenList');

let alphabetRailElement = null;
let listHandlers = {};

export function initListRenderer(handlers) {
  listHandlers = { ...listHandlers, ...handlers };

  if (closeGroupModalBtn && groupModalBackdrop) {
    closeGroupModalBtn.addEventListener('click', () => groupModalBackdrop.classList.remove('active'));
    groupModalBackdrop.addEventListener('click', (e) => {
      if (e.target === groupModalBackdrop) groupModalBackdrop.classList.remove('active');
    });
  }
}

export function closeGroupModal() {
  if (groupModalBackdrop) groupModalBackdrop.classList.remove('active');
}

export function updateFilterBarChips() {
  if (!timeFilterRow) return;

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
      <button class="time-chip ${state.activeTimeFilter === 'gaps' ? 'active' : ''}" data-filter="gaps" type="button">Con buchi</button>
      <button class="time-chip ${state.activeTimeFilter === 'unrated_done' ? 'active' : ''}" data-filter="unrated_done" type="button">Completati senza voto</button>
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

function matchesSearchQuery(item, q) {
  if (!q) return true;
  return (
    (item.title && item.title.toLowerCase().includes(q)) ||
    (item.groupName && item.groupName.toLowerCase().includes(q)) ||
    (item.privateComment && item.privateComment.toLowerCase().includes(q)) ||
    (item.isbn && String(item.isbn).toLowerCase().includes(q)) ||
    (item.number && String(item.number).toLowerCase().includes(q))
  );
}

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
    if (state.activeTimeFilter === 'unrated_done') {
      return Boolean(item.completed || item.isRead) && (item.unplayed || item.rating === null || item.rating === undefined);
    }
    if (state.activeTimeFilter === 'gaps') return true;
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

export function renderList() {
  if (!contentList || !purchasedList) return;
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
    filtered = filtered.filter(item => matchesSearchQuery(item, state.searchSeriesQuery));
  }

  if (state.activeSet === 'Acquisti') {
    renderPurchasesLayout(filtered);
  } else if (state.activeSet === 'Posseduti') {
    renderPossedutiAggregatedLayout(filtered);
  } else {
    if (purchasedSection) purchasedSection.style.display = 'none';
    renderStandardLayout(filtered);
  }
}

function renderPurchasesLayout(items) {
  const timeFiltered = items.filter(matchesActiveFilter);
  const activeItems = timeFiltered.filter(i => !i.purchased);
  const purchasedItems = timeFiltered.filter(i => i.purchased);

  if (purchasedItems.length > 0 && purchasedSection) {
    purchasedSection.style.display = 'block';
    if (purchasedCount) purchasedCount.textContent = purchasedItems.length;
    const purchasedFrag = document.createDocumentFragment();
    sortItems(purchasedItems).forEach(item => {
      purchasedFrag.appendChild(createItemCard(item, true, listHandlers));
    });
    purchasedList.appendChild(purchasedFrag);
  } else if (purchasedSection) {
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
        if (listHandlers.openCreateModalWithTitle) listHandlers.openCreateModalWithTitle(state.searchSeriesQuery);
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
    fragment.appendChild(createItemCard(item, false, listHandlers));
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}

function renderPossedutiAggregatedLayout(items) {
  if (purchasedSection) purchasedSection.style.display = 'none';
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

  let aggregatedSeriesList = [];

  seriesMap.forEach((vols) => {
    const regularVols = vols.filter(v => !v.isVariant);
    const isMediaNoVol = vols.every(v => /videogioc|game|film/i.test(v.category || ''));

    // Per Videogiochi/Film dà priorità a quello con copertina / ore Steam o più recente;
    // per Manga/Libri/Serie ordina per numero di volume crescente
    if (isMediaNoVol) {
      regularVols.sort((a, b) => {
        const aSteam = /steam|tempo di gioco/i.test(a.privateComment || '') ? 1 : 0;
        const bSteam = /steam|tempo di gioco/i.test(b.privateComment || '') ? 1 : 0;
        if (aSteam !== bSteam) return aSteam - bSteam;
        const aCov = a.coverUrl ? 1 : 0;
        const bCov = b.coverUrl ? 1 : 0;
        if (aCov !== bCov) return aCov - bCov;
        return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      });
    } else {
      regularVols.sort((a, b) => (parseInt(cleanVolumeNumber(a.number), 10) || 0) - (parseInt(cleanVolumeNumber(b.number), 10) || 0));
    }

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

    const missingGaps = isMediaNoVol ? [] : calculateMissingGaps(regularVols);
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

  if (state.activeTimeFilter === 'gaps') {
    aggregatedSeriesList = aggregatedSeriesList.filter(s => s.hasMissingGaps);
    if (aggregatedSeriesList.length === 0) {
      updateAlphabetRail([]);
      contentList.innerHTML = `<div class="empty-state-box">Nessuna serie con volumi mancanti!</div>`;
      return;
    }
  }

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
      const totalVolumes = saga.children.reduce((acc, c) => acc + c.allVolumes.length, 0);
      const hasMissingGaps = saga.children.some(c => c.hasMissingGaps);
      saga.totalVolumes = totalVolumes;
      saga.hasMissingGaps = hasMissingGaps;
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
      fragment.appendChild(createGroupSagaCard(entry, openGroupModal));
    } else {
      fragment.appendChild(createPossedutiAggregatedCard(entry.series, listHandlers));
    }
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}

function openGroupModal(saga) {
  if (!groupModalBackdrop || !groupChildrenList) return;
  const catColor = getCategoryColor(saga.category || 'Generale');
  if (groupModalTopBar) groupModalTopBar.style.background = catColor;
  if (groupModalTitle) groupModalTitle.textContent = saga.title;

  groupChildrenList.innerHTML = '';
  saga.children.forEach(series => {
    const childCard = createPossedutiAggregatedCard(series, listHandlers);
    childCard.addEventListener('click', () => {
      groupModalBackdrop.classList.remove('active');
    }, { capture: true });
    groupChildrenList.appendChild(childCard);
  });

  groupModalBackdrop.classList.add('active');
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
    fragment.appendChild(createItemCard(item, false, listHandlers));
  });

  contentList.appendChild(fragment);
  updateAlphabetRail(groupsList);
}
