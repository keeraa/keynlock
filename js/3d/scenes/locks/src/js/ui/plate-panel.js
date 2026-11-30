import { PLATE_TARGET } from '../gameplay/plate-rules.js';

/** Read-only plate rendering; all clicks travel through typed game actions. */
export function createPlatePanelUI({ document, $, puzzle }) {
  function render() {
    const {model}=puzzle;
    const ready = puzzle.isSolved();
    const count = model.plates.filter(plate => plate.position === PLATE_TARGET).length;
    $('plateProgress').textContent = `${count}/${model.plateCount} выставлены`;
    $('plateCountValue').textContent = String(model.plateCount);
    document.querySelectorAll('#plateCountPicker button').forEach(button => {
      const active = Number(button.dataset.plateCount) === model.plateCount;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed',String(active));
    });
    $('plateFeedback').textContent = model.feedback;
    $('plateOpenButton').disabled = !ready;
    $('plateOpenButton').textContent = ready ? 'Открыть дужку' : `Выставь все ${model.plateCount} пластин`;
  }

  render();
  return { render };
}
