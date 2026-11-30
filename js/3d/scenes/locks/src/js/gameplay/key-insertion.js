// @ts-check
/** @typedef {import('./actions.js').GameActionDependencies} GameActionDependencies */
/** @param {GameActionDependencies} deps @param {number} direction */
export function applyKeyInsertion({ state, status, updateButtons, resetPicking }, direction) {
  if (state.picking) {
    if (!state.insertTarget && direction > 0) {
      state.insertTarget = 1;
      status('Отмычка входит в скважину'); updateButtons();
    } else if (!state.insertTarget) status('Сначала вставь отмычку');
    return;
  }
  state.insertTarget = direction > 0 ? 1 : 0;
  if (!state.insertTarget) { state.turnTarget = 0; state.unlockTarget = 0; resetPicking(); }
  status(direction > 0 ? 'Ключ движется внутрь замочной скважины' :
    'Ключ выходит из замочной скважины');
  updateButtons();
}
