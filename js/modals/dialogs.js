import { escapeHtml } from '../scanner.js';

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
