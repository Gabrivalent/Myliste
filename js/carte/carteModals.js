import {
  createCardSet,
  updateCardSet,
  deleteCardSet,
  addCardToSet,
  updateCard,
  deleteCard,
  getCardHighResUrl,
  getCardThumbUrl,
  getGamesSummary
} from './carteData.js';

import {
  CARD_LANGUAGES,
  CARD_CONDITIONS,
  PRESET_GAMES,
  CARD_PROVIDERS,
  getProvidersList,
  getVariantsForGame,
  enrichTcgdexRarities,
  parseImportedSetJson
} from './carteProviders.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getModalHost() {
  let host = document.getElementById('carteModalHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'carteModalHost';
    document.body.appendChild(host);
  }
  return host;
}

export function closeAllCarteModals() {
  const host = document.getElementById('carteModalHost');
  if (host) host.innerHTML = '';
}

function mountBackdrop(html, onClose) {
  const host = getModalHost();
  const backdrop = document.createElement('div');
  backdrop.className = 'carte-modal-backdrop active';
  backdrop.innerHTML = html;
  host.appendChild(backdrop);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      close();
    }
  };

  const close = () => {
    window.removeEventListener('keydown', handleKeyDown);
    backdrop.remove();
    if (onClose) onClose();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  window.addEventListener('keydown', handleKeyDown);
  return { backdrop, close };
}

export function showCarteConfirm(title, message, confirmLabel = 'Conferma', isDanger = true) {
  return new Promise((resolve) => {
    const { backdrop, close } = mountBackdrop(`
      <div class="carte-modal-card carte-confirm-card" role="dialog" aria-modal="true">
        <div class="carte-modal-header">
          <h3>${esc(title)}</h3>
          <button type="button" class="carte-close-btn" data-action="cancel" aria-label="Chiudi">&times;</button>
        </div>
        <p class="carte-confirm-msg">${esc(message)}</p>
        <div class="carte-modal-footer">
          <button type="button" class="carte-btn carte-btn-secondary" data-action="cancel">Annulla</button>
          <button type="button" class="carte-btn ${isDanger ? 'carte-btn-danger' : 'carte-btn-primary'}" data-action="ok">${esc(confirmLabel)}</button>
        </div>
      </div>
    `, () => resolve(false));

    const finish = (val) => {
      backdrop.remove();
      resolve(val);
    };

    backdrop.querySelector('[data-action="ok"]').addEventListener('click', () => finish(true));
    backdrop.querySelectorAll('[data-action="cancel"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        close();
        resolve(false);
      });
    });
  });
}

export function openCardDetailModal(card, setObj, callbacks = {}) {
  const highResUrl = getCardHighResUrl(card);
  const totalInSet = setObj?.total_cards || '';
  const numDisplay = card.number
    ? `#${card.number}${totalInSet && !String(card.number).includes('/') ? `/${totalInSet}` : ''}`
    : '';
  const setLabel = setObj ? `${setObj.name}${setObj.code ? ` (${setObj.code})` : ''}` : '';
  const variants = [...getVariantsForGame(setObj?.game)];
  if (card.variant && !variants.includes(card.variant)) {
    variants.unshift(card.variant);
  }

  let draftOwned = Boolean(card.owned);
  let draftQuantity = draftOwned ? Math.max(1, Number(card.quantity) || 1) : 0;
  let draftLanguage = card.language || 'IT';
  let draftVariant = card.variant || variants[0] || 'Normal';
  let draftCondition = card.condition || 'NM';

  const { backdrop, close } = mountBackdrop(`
    <div class="carte-modal-card carte-detail-modal" role="dialog" aria-modal="true">
      <div class="carte-detail-header">
        <div class="carte-detail-header-info">
          <div class="carte-detail-meta-pill">
            <span>${esc(setObj?.game || 'Carte')}</span>
            ${numDisplay ? `<span class="carte-dot">•</span><span>${esc(numDisplay)}</span>` : ''}
            ${card.rarity ? `<span class="carte-dot">•</span><span class="carte-rarity-accent">${esc(card.rarity)}</span>` : ''}
          </div>
          <h2 class="carte-detail-title">${esc(card.name)}</h2>
          <p class="carte-detail-sub">Espansione: ${esc(setLabel)}</p>
        </div>
        <button type="button" class="carte-close-btn" id="carteDetailCloseBtn" aria-label="Chiudi">&times;</button>
      </div>

      <div class="carte-detail-body">
        <div class="carte-detail-visual-col">
          <div class="carte-detail-img-frame ${draftOwned ? 'is-owned' : 'is-missing'}" id="carteDetailImgFrame">
            ${highResUrl
              ? `<img src="${esc(highResUrl)}" alt="${esc(card.name)}" decoding="async" referrerpolicy="no-referrer" id="carteDetailImg">`
              : `<div class="carte-img-placeholder"><span>${esc(card.name)}</span></div>`}
          </div>
          <div class="carte-detail-status-badge ${draftOwned ? 'owned' : 'missing'}" id="carteDetailStatusBadge">
            ${draftOwned ? '✓ POSSEDUTA' : 'MANCANTE'}
          </div>
          <div class="carte-detail-caption" id="carteDetailCaption">
            ${card.rarity ? `Rarità: ${esc(card.rarity)} • ` : ''}Lingua: ${esc(draftLanguage)}${card.external_id ? ` • ID: ${esc(card.external_id)}` : ''}
          </div>
        </div>

        <div class="carte-detail-controls-col">
          <div class="carte-field-block">
            <label class="carte-field-label">Stato possesso</label>
            <div class="carte-segmented-toggle" id="carteOwnedToggle">
              <button type="button" class="carte-seg-btn ${draftOwned ? 'active owned' : ''}" data-owned="true">Posseduta</button>
              <button type="button" class="carte-seg-btn ${!draftOwned ? 'active missing' : ''}" data-owned="false">Mancante</button>
            </div>
          </div>

          <div class="carte-two-col-row">
            <div class="carte-field-block">
              <label class="carte-field-label">Quantità in collezione</label>
              <div class="carte-qty-stepper">
                <button type="button" class="carte-qty-btn" id="carteQtyMinus" aria-label="Diminuisci quantità">-</button>
                <span class="carte-qty-val" id="carteQtyVal">${draftQuantity}</span>
                <button type="button" class="carte-qty-btn" id="carteQtyPlus" aria-label="Aumenta quantità">+</button>
              </div>
            </div>

            <div class="carte-field-block">
              <label class="carte-field-label">Lingua</label>
              <div class="carte-pills-row" id="carteLangPills">
                ${CARD_LANGUAGES.map((l) => `
                  <button type="button" class="carte-pill-btn ${l.code === draftLanguage ? 'active' : ''}" data-lang="${esc(l.code)}" title="${esc(l.name)}">
                    <span>${l.flag}</span><span>${esc(l.label)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="carte-field-block">
            <label class="carte-field-label">Versione / Variante</label>
            <div class="carte-pills-row" id="carteVariantPills">
              ${variants.map((v) => `
                <button type="button" class="carte-pill-btn ${v === draftVariant ? 'active' : ''}" data-variant="${esc(v)}">${esc(v)}</button>
              `).join('')}
            </div>
          </div>

          <div class="carte-field-block">
            <label class="carte-field-label">Condizione</label>
            <div class="carte-pills-row" id="carteCondPills">
              ${CARD_CONDITIONS.map((c) => `
                <button type="button" class="carte-pill-btn ${c.code === draftCondition ? 'active' : ''}" data-cond="${esc(c.code)}">${esc(c.label)}</button>
              `).join('')}
            </div>
          </div>

          <div class="carte-field-block">
            <label class="carte-field-label" for="carteDetailNotes">Nota personale</label>
            <textarea id="carteDetailNotes" class="carte-textarea" rows="3" placeholder="Edizione, graffi, sleeve, dove l'hai trovata...">${esc(card.notes || '')}</textarea>
          </div>
        </div>
      </div>

      <div class="carte-modal-footer carte-detail-footer">
        <button type="button" class="carte-btn carte-btn-danger" id="carteDeleteBtn">Elimina Carta</button>
        <div class="carte-footer-right">
          <button type="button" class="carte-btn carte-btn-secondary" id="carteCancelBtn">Annulla</button>
          <button type="button" class="carte-btn carte-btn-primary" id="carteSaveBtn">Salva Modifiche</button>
        </div>
      </div>
    </div>
  `);

  const imgFrame = backdrop.querySelector('#carteDetailImgFrame');
  const statusBadge = backdrop.querySelector('#carteDetailStatusBadge');
  const captionEl = backdrop.querySelector('#carteDetailCaption');
  const qtyValEl = backdrop.querySelector('#carteQtyVal');
  const notesEl = backdrop.querySelector('#carteDetailNotes');

  const syncVisuals = () => {
    imgFrame.classList.toggle('is-owned', draftOwned);
    imgFrame.classList.toggle('is-missing', !draftOwned);
    statusBadge.classList.toggle('owned', draftOwned);
    statusBadge.classList.toggle('missing', !draftOwned);
    statusBadge.textContent = draftOwned ? '✓ POSSEDUTA' : 'MANCANTE';
    qtyValEl.textContent = String(draftQuantity);

    backdrop.querySelectorAll('#carteOwnedToggle .carte-seg-btn').forEach((btn) => {
      const isBtnOwned = btn.dataset.owned === 'true';
      btn.classList.toggle('active', isBtnOwned === draftOwned);
      btn.classList.toggle('owned', isBtnOwned && draftOwned);
      btn.classList.toggle('missing', !isBtnOwned && !draftOwned);
    });

    captionEl.textContent = `${card.rarity ? `Rarità: ${card.rarity} • ` : ''}Lingua: ${draftLanguage}${card.external_id ? ` • ID: ${card.external_id}` : ''}`;
  };

  backdrop.querySelector('#carteDetailCloseBtn').addEventListener('click', close);
  backdrop.querySelector('#carteCancelBtn').addEventListener('click', close);

  backdrop.querySelectorAll('#carteOwnedToggle .carte-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftOwned = btn.dataset.owned === 'true';
      if (draftOwned && draftQuantity <= 0) draftQuantity = 1;
      if (!draftOwned) draftQuantity = 0;
      syncVisuals();
    });
  });

  backdrop.querySelector('#carteQtyMinus').addEventListener('click', () => {
    draftQuantity = Math.max(0, draftQuantity - 1);
    draftOwned = draftQuantity > 0;
    syncVisuals();
  });

  backdrop.querySelector('#carteQtyPlus').addEventListener('click', () => {
    draftQuantity = draftQuantity + 1;
    draftOwned = true;
    syncVisuals();
  });

  backdrop.querySelectorAll('#carteLangPills .carte-pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftLanguage = btn.dataset.lang;
      backdrop.querySelectorAll('#carteLangPills .carte-pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      syncVisuals();
    });
  });

  backdrop.querySelectorAll('#carteVariantPills .carte-pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftVariant = btn.dataset.variant;
      backdrop.querySelectorAll('#carteVariantPills .carte-pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  backdrop.querySelectorAll('#carteCondPills .carte-pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftCondition = btn.dataset.cond;
      backdrop.querySelectorAll('#carteCondPills .carte-pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  backdrop.querySelector('#carteSaveBtn').addEventListener('click', async () => {
    const saveBtn = backdrop.querySelector('#carteSaveBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Salvataggio...';

    await updateCard(card.id, card.set_id, {
      owned: draftOwned,
      quantity: draftOwned ? Math.max(1, draftQuantity) : 0,
      language: draftLanguage,
      variant: draftVariant,
      condition: draftCondition,
      notes: notesEl.value.trim()
    });

    close();
    if (callbacks.onChange) callbacks.onChange();
    if (callbacks.onToast) callbacks.onToast(`"${card.name}" aggiornata`);
  });

  backdrop.querySelector('#carteDeleteBtn').addEventListener('click', async () => {
    const ok = await showCarteConfirm(
      'Elimina Carta',
      `Vuoi rimuovere "${card.name}" da questa espansione? L'operazione non è reversibile.`,
      'Elimina',
      true
    );
    if (!ok) return;

    await deleteCard(card.id, card.set_id);
    close();
    if (callbacks.onChange) callbacks.onChange();
    if (callbacks.onToast) callbacks.onToast(`"${card.name}" rimossa`);
  });
}

export function openSetEditorModal(existingSet = null, defaultGame = '', callbacks = {}) {
  const existingGames = [...new Set([...PRESET_GAMES, ...getGamesSummary().map((g) => g.game)])];
  const isEdit = Boolean(existingSet);

  const { backdrop, close } = mountBackdrop(`
    <div class="carte-modal-card carte-form-modal" role="dialog" aria-modal="true">
      <div class="carte-modal-header">
        <h3>${isEdit ? 'Modifica Espansione / Raccolta' : 'Nuova Raccolta Personalizzata'}</h3>
        <button type="button" class="carte-close-btn" id="carteSetCloseBtn" aria-label="Chiudi">&times;</button>
      </div>

      <form id="carteSetForm" class="carte-form-stack">
        <div class="carte-field-block">
          <label class="carte-field-label" for="carteSetGame">Serie / Gioco</label>
          <input type="text" id="carteSetGame" class="carte-input" list="carteGamesList" required placeholder="es. Pokémon TCG, Yu-Gi-Oh!, Magic..." value="${esc(existingSet?.game || defaultGame || '')}">
          <datalist id="carteGamesList">
            ${existingGames.map((g) => `<option value="${esc(g)}"></option>`).join('')}
          </datalist>
        </div>

        <div class="carte-two-col-row">
          <div class="carte-field-block">
            <label class="carte-field-label" for="carteSetName">Nome Raccolta / Espansione</label>
            <input type="text" id="carteSetName" class="carte-input" required placeholder="es. Preferite, 151, Scambi..." value="${esc(existingSet?.name || '')}">
          </div>
          <div class="carte-field-block">
            <label class="carte-field-label" for="carteSetCode">Codice (opzionale)</label>
            <input type="text" id="carteSetCode" class="carte-input" placeholder="es. SV3pt5, LOB" value="${esc(existingSet?.code || '')}">
          </div>
        </div>

        <div class="carte-field-block">
          <label class="carte-field-label" for="carteSetCover">URL Copertina / Logo (opzionale)</label>
          <input type="url" id="carteSetCover" class="carte-input" placeholder="https://..." value="${esc(existingSet?.cover_url || '')}">
        </div>

        <div class="carte-modal-footer carte-detail-footer">
          ${isEdit
            ? `<button type="button" class="carte-btn carte-btn-danger" id="carteDeleteSetBtn">Elimina Set</button>`
            : `<span></span>`}
          <div class="carte-footer-right">
            <button type="button" class="carte-btn carte-btn-secondary" id="carteSetCancelBtn">Annulla</button>
            <button type="submit" class="carte-btn carte-btn-primary" id="carteSetSaveBtn">${isEdit ? 'Salva' : 'Crea Raccolta'}</button>
          </div>
        </div>
      </form>
    </div>
  `);

  backdrop.querySelector('#carteSetCloseBtn').addEventListener('click', close);
  backdrop.querySelector('#carteSetCancelBtn').addEventListener('click', close);

  const form = backdrop.querySelector('#carteSetForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = backdrop.querySelector('#carteSetSaveBtn');
    saveBtn.disabled = true;

    const payload = {
      game: backdrop.querySelector('#carteSetGame').value.trim(),
      name: backdrop.querySelector('#carteSetName').value.trim(),
      code: backdrop.querySelector('#carteSetCode').value.trim(),
      cover_url: backdrop.querySelector('#carteSetCover').value.trim(),
      is_custom: isEdit ? existingSet.is_custom : true
    };

    try {
      if (isEdit) {
        await updateCardSet(existingSet.id, payload);
        close();
        if (callbacks.onSaved) callbacks.onSaved(existingSet.id);
        if (callbacks.onToast) callbacks.onToast('Espansione aggiornata');
      } else {
        const created = await createCardSet(payload, []);
        close();
        if (callbacks.onSaved) callbacks.onSaved(created.id, created);
        if (callbacks.onToast) callbacks.onToast(`Raccolta "${created.name}" creata`);
      }
    } catch (err) {
      saveBtn.disabled = false;
      if (callbacks.onToast) callbacks.onToast('Errore durante il salvataggio');
    }
  });

  const delBtn = backdrop.querySelector('#carteDeleteSetBtn');
  if (delBtn && existingSet) {
    delBtn.addEventListener('click', async () => {
      const ok = await showCarteConfirm(
        'Elimina Espansione',
        `Vuoi eliminare "${existingSet.name}" e tutte le carte al suo interno?`,
        'Elimina tutto',
        true
      );
      if (!ok) return;
      await deleteCardSet(existingSet.id);
      close();
      if (callbacks.onDeleted) callbacks.onDeleted(existingSet.id);
      if (callbacks.onToast) callbacks.onToast(`"${existingSet.name}" eliminata`);
    });
  }
}

export function openAddCardModal(setObj, callbacks = {}) {
  const variants = getVariantsForGame(setObj?.game);

  const { backdrop, close } = mountBackdrop(`
    <div class="carte-modal-card carte-form-modal" role="dialog" aria-modal="true">
      <div class="carte-modal-header">
        <h3>Aggiungi Carta a "${esc(setObj?.name || '')}"</h3>
        <button type="button" class="carte-close-btn" id="carteAddCloseBtn" aria-label="Chiudi">&times;</button>
      </div>

      <form id="carteAddCardForm" class="carte-form-stack">
        <div class="carte-two-col-row">
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardName">Nome Carta</label>
            <input type="text" id="addCardName" class="carte-input" required placeholder="es. Charizard ex">
          </div>
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardNumber">Numero</label>
            <input type="text" id="addCardNumber" class="carte-input" placeholder="es. 006/165">
          </div>
        </div>

        <div class="carte-two-col-row">
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardRarity">Rarità</label>
            <input type="text" id="addCardRarity" class="carte-input" placeholder="es. Ultra Rara, Secret...">
          </div>
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardLang">Lingua</label>
            <select id="addCardLang" class="carte-select">
              ${CARD_LANGUAGES.map((l) => `<option value="${esc(l.code)}">${l.flag} ${esc(l.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="carte-field-block">
          <label class="carte-field-label" for="addCardImg">URL Immagine Carta</label>
          <div class="carte-img-input-row">
            <div class="carte-mini-preview" id="addCardPreview"><span>IMG</span></div>
            <input type="url" id="addCardImg" class="carte-input" placeholder="https://...">
          </div>
        </div>

        <div class="carte-two-col-row">
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardVariant">Variante</label>
            <select id="addCardVariant" class="carte-select">
              ${variants.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}
            </select>
          </div>
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardCond">Condizione</label>
            <select id="addCardCond" class="carte-select">
              ${CARD_CONDITIONS.map((c) => `<option value="${esc(c.code)}">${esc(c.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="carte-two-col-row">
          <label class="carte-checkbox-pill">
            <input type="checkbox" id="addCardOwned">
            <span>Già posseduta</span>
          </label>
          <div class="carte-field-block">
            <label class="carte-field-label" for="addCardQty">Quantità</label>
            <input type="number" id="addCardQty" class="carte-input" min="0" value="0">
          </div>
        </div>

        <div class="carte-field-block">
          <label class="carte-field-label" for="addCardNotes">Nota personale</label>
          <textarea id="addCardNotes" class="carte-textarea" rows="2" placeholder="Opzionale..."></textarea>
        </div>

        <div class="carte-modal-footer">
          <button type="button" class="carte-btn carte-btn-secondary" id="carteAddCancelBtn">Annulla</button>
          <button type="submit" class="carte-btn carte-btn-primary" id="carteAddSubmitBtn">Aggiungi Carta</button>
        </div>
      </form>
    </div>
  `);

  const imgInput = backdrop.querySelector('#addCardImg');
  const preview = backdrop.querySelector('#addCardPreview');
  const ownedChk = backdrop.querySelector('#addCardOwned');
  const qtyInput = backdrop.querySelector('#addCardQty');

  imgInput.addEventListener('input', () => {
    const val = imgInput.value.trim();
    preview.innerHTML = val
      ? `<img src="${esc(val)}" alt="" referrerpolicy="no-referrer" onerror="this.remove();">`
      : '<span>IMG</span>';
  });

  ownedChk.addEventListener('change', () => {
    if (ownedChk.checked && Number(qtyInput.value) <= 0) qtyInput.value = '1';
    if (!ownedChk.checked) qtyInput.value = '0';
  });

  qtyInput.addEventListener('input', () => {
    ownedChk.checked = Number(qtyInput.value) > 0;
  });

  backdrop.querySelector('#carteAddCloseBtn').addEventListener('click', close);
  backdrop.querySelector('#carteAddCancelBtn').addEventListener('click', close);

  backdrop.querySelector('#carteAddCardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = backdrop.querySelector('#carteAddSubmitBtn');
    submitBtn.disabled = true;

    const isOwned = ownedChk.checked;
    const qty = isOwned ? Math.max(1, Number(qtyInput.value) || 1) : 0;

    try {
      await addCardToSet(setObj.id, {
        name: backdrop.querySelector('#addCardName').value.trim(),
        number: backdrop.querySelector('#addCardNumber').value.trim(),
        rarity: backdrop.querySelector('#addCardRarity').value.trim(),
        image_url: imgInput.value.trim(),
        language: backdrop.querySelector('#addCardLang').value,
        variant: backdrop.querySelector('#addCardVariant').value,
        condition: backdrop.querySelector('#addCardCond').value,
        owned: isOwned,
        quantity: qty,
        notes: backdrop.querySelector('#addCardNotes').value.trim()
      });

      close();
      if (callbacks.onAdded) callbacks.onAdded();
      if (callbacks.onToast) callbacks.onToast('Carta aggiunta alla raccolta');
    } catch (err) {
      submitBtn.disabled = false;
      if (callbacks.onToast) callbacks.onToast('Errore durante l\'aggiunta della carta');
    }
  });
}

export function openImportSetModal(defaultGame = '', callbacks = {}) {
  const providers = getProvidersList();
  let selectedProviderId = providers[0].id;
  if (defaultGame.toLowerCase().includes('yugi')) selectedProviderId = 'yugioh_ygoprodeck';
  else if (defaultGame.toLowerCase().includes('magic')) selectedProviderId = 'magic_scryfall';

  let loadedSets = [];
  let isBusy = false;

  let pendingImport = null;
  let previewOnlySecret = false;
  let previewSelectedRarities = new Set();
  let previewSearch = '';
  let previewExcludedIdx = new Set();
  let raritiesLoaded = false;

  const { backdrop, close } = mountBackdrop(`
    <div class="carte-modal-card carte-import-modal" role="dialog" aria-modal="true">
      <div class="carte-modal-header">
        <h3 id="carteImportModalTitle">Importa Espansione</h3>
        <button type="button" class="carte-close-btn" id="carteImportCloseBtn" aria-label="Chiudi">&times;</button>
      </div>

      <div id="carteImportSelectStep">
        <div class="carte-import-tabs">
          <button type="button" class="carte-tab-btn active" data-tab="api">Da API Online</button>
          <button type="button" class="carte-tab-btn" data-tab="json">Da File JSON</button>
        </div>

        <div id="carteImportApiPane" class="carte-import-pane">
          <div class="carte-two-col-row">
            <div class="carte-field-block">
              <label class="carte-field-label" for="carteProviderSelect">Gioco / Database</label>
              <select id="carteProviderSelect" class="carte-select">
                ${providers.map((p) => `<option value="${esc(p.id)}" ${p.id === selectedProviderId ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
            </div>
            <div class="carte-field-block" id="carteProviderLangWrap">
              <label class="carte-field-label" for="carteProviderLang">Lingua</label>
              <select id="carteProviderLang" class="carte-select"></select>
            </div>
          </div>

          <div class="carte-field-block">
            <input type="text" id="carteProviderSearch" class="carte-input" placeholder="Filtra espansioni per nome o codice (es. 151, LOB, Base)...">
          </div>

          <div class="carte-import-status" id="carteImportStatus" style="display: none;"></div>
          <div class="carte-provider-sets-list" id="carteProviderSetsList">
            <div class="carte-empty-inline">Caricamento espansioni...</div>
          </div>
        </div>

        <div id="carteImportJsonPane" class="carte-import-pane" style="display: none;">
          <p class="carte-help-text">Importa un file JSON esportato da Myliste oppure un elenco JSON di carte per creare subito una raccolta.</p>
          <div class="carte-two-col-row">
            <div class="carte-field-block">
              <label class="carte-field-label" for="carteJsonGame">Gioco (se non nel JSON)</label>
              <input type="text" id="carteJsonGame" class="carte-input" value="${esc(defaultGame || 'Pokémon TCG')}">
            </div>
            <div class="carte-field-block">
              <label class="carte-field-label" for="carteJsonName">Nome Set (se non nel JSON)</label>
              <input type="text" id="carteJsonName" class="carte-input" placeholder="es. Raccolta Custom">
            </div>
          </div>

          <input type="file" id="carteJsonFileInput" accept=".json,application/json" style="display: none;">
          <button type="button" class="carte-btn carte-btn-secondary" id="cartePickJsonBtn" style="width: 100%;">
            Scegli file .JSON dal dispositivo
          </button>

          <div class="carte-field-block">
            <label class="carte-field-label" for="carteJsonTextarea">Oppure incolla JSON</label>
            <textarea id="carteJsonTextarea" class="carte-textarea" rows="5" placeholder='[{"name":"Pikachu","number":"025/165","image_url":"https://..."}]'></textarea>
          </div>

          <div class="carte-modal-footer">
            <button type="button" class="carte-btn carte-btn-secondary" id="carteJsonCancelBtn">Annulla</button>
            <button type="button" class="carte-btn carte-btn-primary" id="carteJsonImportBtn">Importa JSON</button>
          </div>
        </div>
      </div>

      <div id="carteImportPreviewStep" style="display: none; flex-direction: column; gap: 0.75rem;">
        <div id="cartePreviewSummary" style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap;"></div>

        <div id="cartePreviewControls" style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;"></div>

        <div id="cartePreviewRaritiesWrap" style="display: none; flex-direction: column; gap: 0.4rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
            <span class="carte-field-label">Filtra per rarità:</span>
            <div style="display: flex; gap: 0.35rem;">
              <button type="button" class="carte-pill-btn" id="carteRarityAllBtn" style="padding: 2px 8px; font-size: 0.7rem;">Tutte</button>
              <button type="button" class="carte-pill-btn" id="carteRarityNoneBtn" style="padding: 2px 8px; font-size: 0.7rem;">Nessuna</button>
            </div>
          </div>
          <div id="cartePreviewRaritiesList" class="carte-pills-row"></div>
        </div>

        <div class="carte-import-status" id="cartePreviewStatus" style="display: none;"></div>

        <input type="text" id="cartePreviewSearch" class="carte-input" placeholder="Cerca carta nell'anteprima per nome o numero...">

        <div id="cartePreviewGrid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 0.5rem; max-height: 36vh; overflow-y: auto; padding-right: 4px;"></div>

        <div class="carte-modal-footer carte-detail-footer">
          <button type="button" class="carte-btn carte-btn-secondary" id="cartePreviewBackBtn">‹ Indietro</button>
          <button type="button" class="carte-btn carte-btn-primary" id="cartePreviewConfirmBtn">Salva Carte</button>
        </div>
      </div>
    </div>
  `);

  const modalTitle = backdrop.querySelector('#carteImportModalTitle');
  const selectStep = backdrop.querySelector('#carteImportSelectStep');
  const previewStep = backdrop.querySelector('#carteImportPreviewStep');

  const providerSelect = backdrop.querySelector('#carteProviderSelect');
  const langSelect = backdrop.querySelector('#carteProviderLang');
  const langWrap = backdrop.querySelector('#carteProviderLangWrap');
  const searchInput = backdrop.querySelector('#carteProviderSearch');
  const listEl = backdrop.querySelector('#carteProviderSetsList');
  const statusEl = backdrop.querySelector('#carteImportStatus');

  const previewSummary = backdrop.querySelector('#cartePreviewSummary');
  const previewControls = backdrop.querySelector('#cartePreviewControls');
  const previewRaritiesWrap = backdrop.querySelector('#cartePreviewRaritiesWrap');
  const previewRaritiesList = backdrop.querySelector('#cartePreviewRaritiesList');
  const previewStatus = backdrop.querySelector('#cartePreviewStatus');
  const previewSearchInput = backdrop.querySelector('#cartePreviewSearch');
  const previewGrid = backdrop.querySelector('#cartePreviewGrid');
  const previewConfirmBtn = backdrop.querySelector('#cartePreviewConfirmBtn');
  const previewBackBtn = backdrop.querySelector('#cartePreviewBackBtn');

  const setStatus = (msg, isError = false) => {
    if (!msg) {
      statusEl.style.display = 'none';
      statusEl.textContent = '';
      return;
    }
    statusEl.style.display = 'block';
    statusEl.className = `carte-import-status ${isError ? 'is-error' : ''}`;
    statusEl.textContent = msg;
  };

  const setPreviewStatus = (msg, isError = false) => {
    if (!msg) {
      previewStatus.style.display = 'none';
      previewStatus.textContent = '';
      return;
    }
    previewStatus.style.display = 'block';
    previewStatus.className = `carte-import-status ${isError ? 'is-error' : ''}`;
    previewStatus.textContent = msg;
  };

  const getFilteredIndices = () => {
    if (!pendingImport) return [];
    const hasRarityFilter = previewSelectedRarities.size > 0;
    const allRaritiesCount = new Set(pendingImport.cards.map((c) => c.rarity).filter(Boolean)).size;
    const q = previewSearch.trim().toLowerCase();

    return pendingImport.cards
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => {
        if (previewOnlySecret && !card.is_secret) return false;
        if (raritiesLoaded && allRaritiesCount > 0) {
          if (!hasRarityFilter) return false;
          if (card.rarity && !previewSelectedRarities.has(card.rarity)) return false;
          if (!card.rarity && previewSelectedRarities.size < allRaritiesCount) return false;
        }
        if (q) {
          const matchName = (card.name || '').toLowerCase().includes(q);
          const matchNum = (card.number || '').toLowerCase().includes(q);
          if (!matchName && !matchNum) return false;
        }
        return true;
      });
  };

  const getFinalCardsToSave = () => {
    if (!pendingImport) return [];
    const hasRarityFilter = previewSelectedRarities.size > 0;
    const allRaritiesCount = new Set(pendingImport.cards.map((c) => c.rarity).filter(Boolean)).size;

    return pendingImport.cards.filter((card, idx) => {
      if (previewExcludedIdx.has(idx)) return false;
      if (previewOnlySecret && !card.is_secret) return false;
      if (raritiesLoaded && allRaritiesCount > 0) {
        if (!hasRarityFilter) return false;
        if (card.rarity && !previewSelectedRarities.has(card.rarity)) return false;
        if (!card.rarity && previewSelectedRarities.size < allRaritiesCount) return false;
      }
      return true;
    });
  };

  const renderPreview = () => {
    if (!pendingImport) return;
    const cards = pendingImport.cards;
    const secretCount = cards.filter((c) => c.is_secret).length;
    const finalCards = getFinalCardsToSave();
    const visibleItems = getFilteredIndices();

    previewSummary.innerHTML = `
      <div>
        <div style="font-weight: 800; font-size: 0.96rem; color: #f8fafc;">${esc(pendingImport.set.name)}</div>
        <div style="font-size: 0.76rem; color: #94a3b8;">${esc(pendingImport.set.game)}${pendingImport.set.code ? ` • ${esc(pendingImport.set.code)}` : ''}${pendingImport.meta?.officialCount ? ` • Base: ${pendingImport.meta.officialCount}` : ''}</div>
      </div>
      <span class="carte-badge-code" style="font-size: 0.76rem; padding: 4px 10px;">${finalCards.length} / ${cards.length} selezionate</span>
    `;

    const canEnrich = Boolean(pendingImport.meta?.supportsRarityEnrich) && cards.some((c) => c.external_id && !c.rarity);
    previewControls.innerHTML = `
      ${secretCount > 0 ? `
        <button type="button" class="carte-filter-chip ${previewOnlySecret ? 'active' : ''}" id="carteToggleSecretBtn">
          Solo fuoriserie / alt (${secretCount})
        </button>
      ` : ''}
      ${canEnrich ? `
        <button type="button" class="carte-btn carte-btn-secondary carte-btn-sm" id="carteLoadRaritiesBtn" ${isBusy ? 'disabled' : ''}>
          Carica rarità esatte (TCGdex)
        </button>
      ` : ''}
    `;

    previewControls.querySelector('#carteToggleSecretBtn')?.addEventListener('click', () => {
      previewOnlySecret = !previewOnlySecret;
      previewExcludedIdx.clear();
      renderPreview();
    });

    previewControls.querySelector('#carteLoadRaritiesBtn')?.addEventListener('click', async () => {
      if (isBusy) return;
      isBusy = true;
      const btn = previewControls.querySelector('#carteLoadRaritiesBtn');
      if (btn) btn.disabled = true;
      setPreviewStatus('Caricamento rarità esatte in corso (0%)...');
      try {
        await enrichTcgdexRarities(pendingImport.cards, pendingImport.meta?.lang || 'it', (done, total) => {
          const pct = Math.round((done / total) * 100);
          setPreviewStatus(`Caricamento rarità esatte: ${done}/${total} (${pct}%)...`);
        });
        const foundRarities = [...new Set(pendingImport.cards.map((c) => c.rarity).filter(Boolean))];
        previewSelectedRarities = new Set(foundRarities);
        raritiesLoaded = foundRarities.length > 0;
        setPreviewStatus(raritiesLoaded ? `Trovate ${foundRarities.length} rarità! Spunta quelle che vuoi importare.` : 'Nessuna rarità aggiuntiva restituita da TCGdex.');
      } catch (err) {
        setPreviewStatus('Errore nel caricamento delle rarità.', true);
      } finally {
        isBusy = false;
        renderPreview();
      }
    });

    const uniqueRarities = [...new Set(cards.map((c) => c.rarity).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
    if (uniqueRarities.length > 0) {
      previewRaritiesWrap.style.display = 'flex';
      previewRaritiesList.innerHTML = uniqueRarities.map((r) => {
        const count = cards.filter((c) => c.rarity === r).length;
        const active = previewSelectedRarities.has(r);
        return `
          <button type="button" class="carte-pill-btn ${active ? 'active' : ''}" data-rarity-pill="${esc(r)}" style="padding: 3px 9px; font-size: 0.72rem;">
            ${esc(r)} (${count})
          </button>
        `;
      }).join('');

      previewRaritiesList.querySelectorAll('[data-rarity-pill]').forEach((pill) => {
        pill.addEventListener('click', () => {
          const r = pill.dataset.rarityPill;
          if (previewSelectedRarities.has(r)) previewSelectedRarities.delete(r);
          else previewSelectedRarities.add(r);
          renderPreview();
        });
      });
    } else {
      previewRaritiesWrap.style.display = 'none';
    }

    previewConfirmBtn.disabled = isBusy || finalCards.length === 0;
    previewConfirmBtn.textContent = `Salva ${finalCards.length} ${finalCards.length === 1 ? 'carta' : 'carte'}`;

    if (visibleItems.length === 0) {
      previewGrid.innerHTML = '<div class="carte-empty-inline" style="grid-column: 1 / -1;">Nessuna carta corrisponde ai filtri scelti.</div>';
      return;
    }

    const MAX_RENDER = 180;
    const toRender = visibleItems.slice(0, MAX_RENDER);
    previewGrid.innerHTML = toRender.map(({ card, idx }) => {
      const checked = !previewExcludedIdx.has(idx);
      const thumb = getCardThumbUrl(card);
      return `
        <div data-preview-idx="${idx}" style="position: relative; border-radius: 10px; overflow: hidden; background: #0d1017; border: 1.5px solid ${checked ? 'rgba(56, 189, 248, 0.75)' : 'rgba(255,255,255,0.08)'}; opacity: ${checked ? '1' : '0.42'}; filter: ${checked ? 'none' : 'grayscale(100%)'}; cursor: pointer;">
          <div style="aspect-ratio: 5 / 7; position: relative; background: #0d1017;">
            ${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;display:block;">` : ''}
            ${card.is_secret ? `<span style="position:absolute;top:4px;left:4px;padding:1px 5px;border-radius:5px;background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.6);color:#7dd3fc;font-size:0.58rem;font-weight:800;">ALT</span>` : ''}
            <span style="position:absolute;top:4px;right:4px;width:18px;height:18px;border-radius:50%;background:${checked ? '#38bdf8' : 'rgba(15,23,42,0.85)'};color:${checked ? '#0b1120' : '#94a3b8'};display:flex;align-items:center;justify-content:center;font-size:0.65rem;font-weight:800;">${checked ? '✓' : ''}</span>
          </div>
          <div style="padding: 3px 5px; font-size: 0.66rem; color: #e2e8f0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${card.number ? `<strong style="color:#38bdf8;">#${esc(card.number)}</strong> ` : ''}${esc(card.name)}
          </div>
        </div>
      `;
    }).join('') + (visibleItems.length > MAX_RENDER ? `<div class="carte-empty-inline" style="grid-column: 1 / -1; padding: 0.6rem;">Mostrate ${MAX_RENDER} di ${visibleItems.length} carte (verranno comunque salvate tutte le ${finalCards.length} selezionate).</div>` : '');

    previewGrid.querySelectorAll('[data-preview-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.previewIdx);
        if (previewExcludedIdx.has(idx)) previewExcludedIdx.delete(idx);
        else previewExcludedIdx.add(idx);
        renderPreview();
      });
    });
  };

  const openPreviewStep = (result) => {
    pendingImport = result;
    previewOnlySecret = false;
    previewSearch = '';
    previewExcludedIdx.clear();
    previewSearchInput.value = '';
    setPreviewStatus('');

    const foundRarities = [...new Set((result.cards || []).map((c) => c.rarity).filter(Boolean))];
    raritiesLoaded = foundRarities.length > 0;
    previewSelectedRarities = new Set(foundRarities);

    modalTitle.textContent = 'Filtra e Conferma Import';
    selectStep.style.display = 'none';
    previewStep.style.display = 'flex';
    renderPreview();
  };

  const populateLangOptions = () => {
    const provider = CARD_PROVIDERS[providerSelect.value];
    if (!provider || !provider.supportsLanguage) {
      langWrap.style.display = 'none';
      return;
    }
    langWrap.style.display = 'flex';
    langSelect.innerHTML = provider.languages
      .map((l) => `<option value="${esc(l.value)}" ${l.value === provider.defaultLanguage ? 'selected' : ''}>${esc(l.label)}</option>`)
      .join('');
  };

  const renderProviderSets = () => {
    const q = searchInput.value.trim().toLowerCase();
    const filtered = loadedSets.filter((s) =>
      !q ||
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.code && s.code.toLowerCase().includes(q))
    ).slice(0, 80);

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="carte-empty-inline">Nessuna espansione trovata.</div>';
      return;
    }

    listEl.innerHTML = filtered.map((s, idx) => `
      <div class="carte-provider-set-row">
        <div class="carte-provider-set-thumb">
          ${s.coverUrl ? `<img src="${esc(s.coverUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove();">` : `<span>${esc((s.code || s.name).slice(0, 4))}</span>`}
        </div>
        <div class="carte-provider-set-info">
          <div class="carte-provider-set-name">${esc(s.name)}</div>
          <div class="carte-provider-set-meta">
            ${s.code ? `<span>${esc(s.code)}</span>` : ''}
            ${s.cardCount ? `<span>• ${s.cardCount} carte</span>` : ''}
            ${s.releaseDate ? `<span>• ${esc(s.releaseDate)}</span>` : ''}
          </div>
        </div>
        <button type="button" class="carte-btn carte-btn-primary carte-btn-sm" data-import-idx="${idx}" ${isBusy ? 'disabled' : ''}>Scegli</button>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-import-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (isBusy) return;
        const chosen = filtered[Number(btn.dataset.importIdx)];
        if (!chosen) return;
        const provider = CARD_PROVIDERS[providerSelect.value];
        if (!provider) return;

        isBusy = true;
        btn.disabled = true;
        btn.textContent = '...';
        setStatus(`Caricamento anteprima di "${chosen.name}"...`);

        try {
          const result = await provider.fetchSetCards(chosen, (msg) => setStatus(msg));
          if (!result.cards || result.cards.length === 0) {
            throw new Error('Nessuna carta restituita per questa espansione.');
          }
          setStatus('');
          openPreviewStep(result);
        } catch (err) {
          console.error('Errore fetch set:', err);
          setStatus(`Errore caricamento: ${err.message || 'riprova tra poco'}`, true);
        } finally {
          isBusy = false;
          btn.disabled = false;
          btn.textContent = 'Scegli';
        }
      });
    });
  };

  const loadSetsForSelection = async () => {
    const provider = CARD_PROVIDERS[providerSelect.value];
    if (!provider) return;
    setStatus('');
    listEl.innerHTML = '<div class="carte-empty-inline">Caricamento elenco espansioni...</div>';
    try {
      loadedSets = await provider.fetchSets(langSelect.value || provider.defaultLanguage);
      renderProviderSets();
    } catch (err) {
      console.error('Errore fetch set provider:', err);
      listEl.innerHTML = `<div class="carte-empty-inline is-error">Impossibile caricare le espansioni (${esc(err.message || 'errore rete')}).</div>`;
    }
  };

  backdrop.querySelector('#carteImportCloseBtn').addEventListener('click', close);
  backdrop.querySelector('#carteJsonCancelBtn').addEventListener('click', close);

  previewBackBtn.addEventListener('click', () => {
    if (isBusy) return;
    modalTitle.textContent = 'Importa Espansione';
    previewStep.style.display = 'none';
    selectStep.style.display = 'block';
  });

  previewSearchInput.addEventListener('input', (e) => {
    previewSearch = e.target.value;
    renderPreview();
  });

  backdrop.querySelector('#carteRarityAllBtn').addEventListener('click', () => {
    if (!pendingImport) return;
    const allRarities = pendingImport.cards.map((c) => c.rarity).filter(Boolean);
    previewSelectedRarities = new Set(allRarities);
    renderPreview();
  });

  backdrop.querySelector('#carteRarityNoneBtn').addEventListener('click', () => {
    previewSelectedRarities.clear();
    renderPreview();
  });

  previewConfirmBtn.addEventListener('click', async () => {
    if (!pendingImport || isBusy) return;
    const cardsToSave = getFinalCardsToSave().map(({ is_secret, ...clean }) => clean);
    if (cardsToSave.length === 0) return;

    isBusy = true;
    previewConfirmBtn.disabled = true;
    previewConfirmBtn.textContent = 'Salvataggio...';
    setPreviewStatus(`Salvataggio di ${cardsToSave.length} carte su Supabase...`);

    try {
      const created = await createCardSet(pendingImport.set, cardsToSave);
      close();
      if (callbacks.onImported) callbacks.onImported(created);
      if (callbacks.onToast) callbacks.onToast(`Importate ${cardsToSave.length} carte di "${created.name}"`);
    } catch (err) {
      console.error('Errore salvataggio set:', err);
      setPreviewStatus(`Errore salvataggio: ${err.message || 'riprova tra poco'}`, true);
      isBusy = false;
      previewConfirmBtn.disabled = false;
      previewConfirmBtn.textContent = `Salva ${cardsToSave.length} carte`;
    }
  });

  backdrop.querySelectorAll('.carte-tab-btn').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      backdrop.querySelectorAll('.carte-tab-btn').forEach((b) => b.classList.toggle('active', b === tabBtn));
      backdrop.querySelector('#carteImportApiPane').style.display = target === 'api' ? 'flex' : 'none';
      backdrop.querySelector('#carteImportJsonPane').style.display = target === 'json' ? 'flex' : 'none';
    });
  });

  providerSelect.addEventListener('change', () => {
    populateLangOptions();
    loadSetsForSelection();
  });

  langSelect.addEventListener('change', loadSetsForSelection);
  searchInput.addEventListener('input', renderProviderSets);

  const fileInput = backdrop.querySelector('#carteJsonFileInput');
  const jsonTextarea = backdrop.querySelector('#carteJsonTextarea');

  backdrop.querySelector('#cartePickJsonBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      jsonTextarea.value = text;
      const nameInput = backdrop.querySelector('#carteJsonName');
      if (!nameInput.value.trim()) {
        nameInput.value = file.name.replace(/\.json$/i, '');
      }
    } catch {
      if (callbacks.onToast) callbacks.onToast('Impossibile leggere il file JSON');
    }
  });

  backdrop.querySelector('#carteJsonImportBtn').addEventListener('click', async () => {
    const raw = jsonTextarea.value.trim();
    if (!raw) return;
    const btn = backdrop.querySelector('#carteJsonImportBtn');
    btn.disabled = true;
    btn.textContent = 'Importazione...';

    try {
      const bundles = parseImportedSetJson(raw, {
        game: backdrop.querySelector('#carteJsonGame').value.trim(),
        name: backdrop.querySelector('#carteJsonName').value.trim()
      });

      let lastCreated = null;
      let totalImported = 0;
      for (const b of bundles) {
        lastCreated = await createCardSet(b.set, b.cards);
        totalImported += b.cards.length;
      }

      close();
      if (callbacks.onImported && lastCreated) callbacks.onImported(lastCreated);
      if (callbacks.onToast) callbacks.onToast(`Importati ${bundles.length} set (${totalImported} carte)`);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Importa JSON';
      if (callbacks.onToast) callbacks.onToast(err.message || 'JSON non valido');
    }
  });

  populateLangOptions();
  loadSetsForSelection();
}
