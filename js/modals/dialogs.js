import { escapeHtml } from '../scanner.js';
import { cleanVolumeNumber } from '../ui.js';

export function setupAutocomplete(inputEl, listEl, getOptionsFn, onSelectFn) {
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

export function showCustomSeriesDeleteDialog(seriesTitle, itemsList) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop active';
    backdrop.style.zIndex = '10005';

    const rowsHtml = itemsList.map((it, idx) => {
      const cleanNum = cleanVolumeNumber(it.number);
      const isSteam = /steam|tempo di gioco/i.test(it.privateComment || '');
      const dateStr = it.createdAt ? new Date(it.createdAt).toLocaleDateString('it-IT') : '';
      const metaParts = [];
      if (cleanNum) metaParts.push(`#${cleanNum}`);
      if (it.rating !== null && it.rating !== undefined && !it.unplayed) metaParts.push(`Voto: ${it.rating}`);
      if (isSteam) metaParts.push('Steam');
      if (dateStr) metaParts.push(dateStr);

      return `
        <div style="display:flex; align-items:center; gap:10px; padding:8px 10px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:10px;">
          <div style="width:36px; height:50px; border-radius:6px; overflow:hidden; background:#1e293b; flex-shrink:0; display:flex; align-items:center; justify-content:center; font-size:0.65rem; color:#94a3b8;">
            ${it.coverUrl ? `<img src="${escapeHtml(it.coverUrl)}" style="width:100%; height:100%; object-fit:cover;" alt="">` : '—'}
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:0.84rem; font-weight:700; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${escapeHtml(it.title)}
            </div>
            <div style="font-size:0.72rem; color:#94a3b8;">
              ${escapeHtml(metaParts.join(' • ') || 'Scheda singola')}
            </div>
            ${it.privateComment ? `<div style="font-size:0.7rem; color:#38bdf8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(it.privateComment)}</div>` : ''}
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button type="button" class="btn-secondary" data-edit-idx="${idx}" style="padding:5px 8px; font-size:0.72rem;">Modifica</button>
            <button type="button" class="btn-danger" data-del-idx="${idx}" style="padding:5px 8px; font-size:0.72rem;">Elimina</button>
          </div>
        </div>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div class="modal-card" style="max-width: 480px;">
        <div class="modal-header">
          <h3>Gestisci schede (${itemsList.length})</h3>
          <button type="button" class="close-btn" id="seriesDeleteCloseBtn">&times;</button>
        </div>
        <p style="font-size: 0.84rem; color: #cbd5e1; margin-bottom: 0.85rem; line-height: 1.4;">
          Il gruppo <strong>"${escapeHtml(seriesTitle)}"</strong> contiene ${itemsList.length} schede. Scegli quale modificare o eliminare:
        </p>
        <div style="display: flex; flex-direction: column; gap: 0.55rem; max-height: 45vh; overflow-y: auto; padding-right: 4px;">
          ${rowsHtml}
        </div>
        <div class="modal-actions" style="margin-top: 1rem; display:flex; gap:8px; justify-content:space-between;">
          <button type="button" class="btn-danger" id="deleteAllSeriesBtn" style="flex:1;">Elimina tutte (${itemsList.length})</button>
          <button type="button" class="btn-secondary" id="seriesDeleteCancelBtn">Annulla</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const cleanup = (result) => {
      backdrop.remove();
      resolve(result);
    };

    backdrop.querySelectorAll('[data-edit-idx]').forEach(btn => {
      btn.onclick = () => cleanup({ action: 'EDIT', item: itemsList[Number(btn.dataset.editIdx)] });
    });

    backdrop.querySelectorAll('[data-del-idx]').forEach(btn => {
      btn.onclick = () => cleanup({ action: 'DELETE_ONE', item: itemsList[Number(btn.dataset.delIdx)] });
    });

    backdrop.querySelector('#deleteAllSeriesBtn').onclick = () => cleanup({ action: 'ALL' });
    backdrop.querySelector('#seriesDeleteCancelBtn').onclick = () => cleanup(null);
    backdrop.querySelector('#seriesDeleteCloseBtn').onclick = () => cleanup(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(null);
    };
  });
}
