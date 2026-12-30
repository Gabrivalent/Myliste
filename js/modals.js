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


