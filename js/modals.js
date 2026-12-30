import {
  showCustomConfirm,
  showCustomPrompt,
  showCustomSeriesDeleteDialog
} from './modals/dialogs.js';

import {
  initItemFormModal,
  openCreateModal,
  openCreateModalWithTitle,
  openEditModal,
  closeModal,
  openBatchModal,
  closeBatchModal,
  populateFormCategories,
  updateFormCategoryContext,
  adjustModalFields
} from './modals/itemForm.js';

import {
  initQuickSheetModal,
  openQuickActionSheet,
  closeQuickActionSheet,
  updateChapterStep,
  updateVolumeStep,
  handleDeletePossedutiPrompt
} from './modals/quickSheet.js';

import {
  initSettingsModals,
  openFullHistoryModal,
  openStatsModal,
  openSettingsModal,
  closeSettingsModal,
  showSettingsView,
  renderManageCategoriesList
} from './modals/settings.js';

export function initModals(appCallbacks) {
  initItemFormModal(appCallbacks);
  initQuickSheetModal({
    ...appCallbacks,
    openEditModal
  });
  initSettingsModals(appCallbacks);
}

export {
  showCustomConfirm,
  showCustomPrompt,
  showCustomSeriesDeleteDialog,
  openCreateModal,
  openCreateModalWithTitle,
  openEditModal,
  closeModal,
  openBatchModal,
  closeBatchModal,
  populateFormCategories,
  updateFormCategoryContext,
  adjustModalFields,
  openQuickActionSheet,
  closeQuickActionSheet,
  updateChapterStep,
  updateVolumeStep,
  handleDeletePossedutiPrompt,
  openFullHistoryModal,
  openStatsModal,
  openSettingsModal,
  closeSettingsModal,
  showSettingsView,
  renderManageCategoriesList
};

.item-form-modal-card {
  max-width: 680px !important;
  width: 95%;
}

.item-form-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.item-form-header .modal-header-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.item-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.15rem;
  align-items: start;
}

.item-form-col {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.item-rating-row {
  align-items: flex-end;
  gap: 0.6rem;
}

.status-pills-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.status-pill-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.45rem 0.8rem;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-dim, #94a3b8);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  transition: all 0.15s ease;
}

.status-pill-toggle input[type="checkbox"] {
  display: none;
}

.status-pill-toggle:has(input:checked) {
  background: rgba(56, 189, 248, 0.16);
  border-color: var(--accent-cyan, #38bdf8);
  color: var(--accent-cyan, #38bdf8);
}

.unplayed-pill {
  height: 38px;
  white-space: nowrap;
}

.item-cover-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.item-cover-thumb {
  width: 42px;
  height: 56px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.65rem;
  color: var(--text-dim, #94a3b8);
}

.item-cover-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item-form-footer-fields {
  margin-top: 1rem;
  padding-top: 0.9rem;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.isbn-inline-row {
  display: flex;
  gap: 0.5rem;
}

.item-form-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 1.15rem;
}

.item-form-actions-right {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

@media (max-width: 640px) {
  .item-form-grid {
    grid-template-columns: 1fr;
    gap: 0.85rem;
  }
}
