import {
  appData,
  saveData,
  pushHistoryAction,
  generateUniqueId
} from '../state.js';

import { syncItemToSupabase } from '../supabase.js';

import {
  getCategoryColor,
  getDateStatus,
  cleanVolumeNumber,
  formatDisplayTitle,
  getCoverFallbackText,
  renderRatingRingHtml
} from '../ui.js';

import { escapeHtml } from '../scanner.js';

export const TRASH_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    <line x1="10" y1="11" x2="10" y2="17"></line>
    <line x1="14" y1="11" x2="14" y2="17"></line>
  </svg>
`;

function hexToRgba(hex, alpha = 0.16) {
  const clean = String(hex || '#38bdf8').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 56;
  const g = parseInt(clean.substring(2, 4), 16) || 189;
  const b = parseInt(clean.substring(4, 6), 16) || 248;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildCoverHtml(item) {
  if (item.coverUrl) {
    return `<div class="bento-cover"><img src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" onerror="this.parentElement.innerHTML='<span class=\\'bento-cover-fallback\\'>${escapeHtml(getCoverFallbackText(item))}</span>';"></div>`;
  }
  return `<div class="bento-cover"><span class="bento-cover-fallback">${escapeHtml(getCoverFallbackText(item))}</span></div>`;
}

export function buildWatermarkText(item, maxNumberOverride = null) {
  const raw = maxNumberOverride !== null ? cleanVolumeNumber(maxNumberOverride) : cleanVolumeNumber(item.number);
  if (!raw) return '';
  if (/^\d+$/.test(raw)) return `#${raw}`;
  return raw.toUpperCase();
}

export function buildStatusPillsHtml(item, extraOptions = {}) {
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

export function createGroupSagaCard(saga, onOpenGroup) {
  const card = document.createElement('div');
  const catColor = getCategoryColor(saga.category || 'Generale');
  card.className = 'item-card bento-card';
  card.style.setProperty('--cat-accent', catColor);
  card.style.setProperty('--cat-accent-soft', hexToRgba(catColor, 0.16));

  const ringHtml = renderRatingRingHtml(saga.representativeItem.rating, saga.representativeItem.unplayed);
  const subTitles = saga.children.map(c => c.title).join(' · ');
  const totalVols = saga.totalVolumes || saga.children.reduce((acc, c) => acc + c.allVolumes.length, 0);
  const hasGaps = Boolean(saga.hasMissingGaps || saga.children.some(c => c.hasMissingGaps));

  card.innerHTML = `
    ${buildCoverHtml(saga.representativeItem)}
    <div class="bento-body">
      <div class="bento-title">${escapeHtml(saga.title)}</div>
      <div class="bento-status-row">
        <span class="bento-pill status-progress">${saga.children.length} serie · ${totalVols} vol.</span>
        ${hasGaps ? `<span class="bento-pill gap-warn">Mancano vol.</span>` : ''}
      </div>
      <div class="bento-comment">${escapeHtml(subTitles)}</div>
    </div>
    <div class="bento-right">
      ${ringHtml}
    </div>
    <span class="bento-watermark">×${saga.children.length}</span>
  `;

  card.addEventListener('click', () => {
    if (onOpenGroup) onOpenGroup(saga);
  });

  return card;
}

export function createPossedutiAggregatedCard(series, handlers) {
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
      await createDirectNextOwnedVolume(series, handlers);
    });
  }

  const delBtn = card.querySelector('.delete-card-btn');
  if (delBtn) {
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (handlers.onDeletePosseduti) handlers.onDeletePosseduti(series);
    });
  }

  card.addEventListener('click', () => {
    if (handlers.onOpenQuickSheet) handlers.onOpenQuickSheet(series);
  });

  return card;
}

async function createDirectNextOwnedVolume(series, handlers) {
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

  if (handlers.renderList) handlers.renderList();
  if (handlers.showToastNotice) handlers.showToastNotice(`Aggiunto "${newItem.title} #${nextNumber}" a Posseduti!`);
}

export function createItemCard(item, isCompact, handlers) {
  const card = document.createElement('div');
  card.dataset.id = item.id;
  const catName = escapeHtml(item.category || 'Generale');
  const catColor = getCategoryColor(item.category || 'Generale');
  const dateInfo = getDateStatus(item.date);
  const cleanNum = cleanVolumeNumber(item.number);

  /* ===== SEZIONE ACQUISTI: LAYOUT CLASSICO ===== */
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
        if (handlers.syncPurchasedWithPosseduti) handlers.syncPurchasedWithPosseduti(item);
      } else {
        if (handlers.rollbackPurchasedFromPosseduti) handlers.rollbackPurchasedFromPosseduti(item);
      }

      if (handlers.renderList) handlers.renderList();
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
        if (handlers.renderList) handlers.renderList();
        if (handlers.showToastNotice) handlers.showToastNotice(`"${newItem.title} #${nextNum}" aggiunto agli Acquisti!`);
      });
    }

    const delBtn = card.querySelector('.delete-card-btn');
    if (delBtn) {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const displayTitle = formatDisplayTitle(item);
        if (confirm(`Vuoi davvero eliminare "${displayTitle}"?`)) {
          if (handlers.deleteItemWithUndo) handlers.deleteItemWithUndo(item);
        }
      });
    }

    card.addEventListener('click', (e) => {
      if (e.target.closest('.check-btn') || e.target.closest('.quick-plus-btn') || e.target.closest('.delete-card-btn')) return;
      if (handlers.openEditModal) handlers.openEditModal(item);
    });

    return card;
  }

  /* ===== SEZIONE LISTE: STILE BENTO GLASS ===== */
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
        if (handlers.deleteItemWithUndo) handlers.deleteItemWithUndo(item);
      }
    });
  }

  card.addEventListener('click', (e) => {
    if (e.target.closest('.delete-card-btn')) return;
    if (handlers.openEditModal) handlers.openEditModal(item);
  });

  return card;
}
