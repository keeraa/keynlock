import * as THREE from 'three';
import { t } from '../i18n.js';

const STORAGE_KEY = 'keynlock-lair-visual-v1';
const TILE_COLOURS = new Set(['sage', 'ochre', 'slate']);
const DEFAULTS = Object.freeze({
  'paint-saturation': 100, 'paint-contrast': 100, 'paint-scale': 100, 'paint-grain': 13,
  'metal-finish': 'original', 'metal-roughness': 50, 'metal-metalness': 65,
  wallpaper: 'tile', 'wall-tile': 'sage', 'outline-enabled': true, 'outline-width': 65,
  'dust-enabled': true, 'dust-density': 65, 'window-light': 20, 'light-mist': 0, 'night-lighting': false,
  'quality-mode': 'auto', 'fps-cap': false,
});

function readSettings(controls, allowedPapers) {
  const state = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const { input } of controls) {
        if (!(input.id in saved)) continue;
        if (input.type === 'checkbox' && typeof saved[input.id] === 'boolean') state[input.id] = saved[input.id];
        else if (input.tagName === 'SELECT' && [...input.options].some(option => option.value === saved[input.id])) state[input.id] = saved[input.id];
        else if (input.type === 'range' && Number.isFinite(Number(saved[input.id]))) {
          state[input.id] = THREE.MathUtils.clamp(Number(saved[input.id]), Number(input.min), Number(input.max));
        }
      }
      if (allowedPapers.has(saved.wallpaper)) state.wallpaper = saved.wallpaper;
      if (TILE_COLOURS.has(saved['wall-tile'])) state['wall-tile'] = saved['wall-tile'];
    }
  } catch { /* Private mode can prohibit storage; live controls still work. */ }
  return state;
}

/** Connect the settings panel to the room's appearance and the renderer. */
export function mountVisualSettings({ visual, room, quality = null, setNight = null, outlines, grain, onOpenChange = () => {} }) {
  const panel = document.querySelector('#lair-visual-panel');
  const toggle = document.querySelector('#lair-visual-toggle');
  const controls = [...panel.querySelectorAll('[data-visual-setting]')].map(input => ({
    input, output: panel.querySelector(`#${input.id}-output`),
  }));
  const papers = [...panel.querySelectorAll('[data-wallpaper]')];
  let state = readSettings(controls, new Set(papers.map(button => button.dataset.wallpaper)));
  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* optional */ }
  };
  function refreshControls(previous) {
    for (const { input, output } of controls) {
      if (state[input.id] === previous[input.id]) continue;
      if (input.type === 'checkbox') input.checked = state[input.id];
      else input.value = state[input.id];
      if (output) output.textContent = `${state[input.id]}%`;
    }
    if (state.wallpaper !== previous.wallpaper) {
      for (const button of papers) button.setAttribute('aria-pressed', String(button.dataset.wallpaper === state.wallpaper));
    }
  }

  function apply(previous) {
    const changed = (...keys) => keys.some(key => state[key] !== previous[key]);
    if (changed('paint-saturation', 'paint-contrast', 'paint-scale')) {
      visual.setPaintSettings({
        saturation: state['paint-saturation'], contrast: state['paint-contrast'], scale: state['paint-scale'],
      });
    }
    if (changed('metal-roughness', 'metal-metalness', 'metal-finish')) {
      visual.setMetalSettings({
        roughness: state['metal-roughness'], metalness: state['metal-metalness'], palette: state['metal-finish'],
      });
    }
    if (changed('wall-tile')) visual.setTileColour?.(state['wall-tile']);
    if (changed('wallpaper')) room.setRightWallpaper(state.wallpaper);
    if (changed('dust-enabled')) room.ambientParticles.setEnabled(state['dust-enabled']);
    if (changed('dust-density')) room.ambientParticles.setDensity(state['dust-density'] / 100);
    if (changed('window-light')) room.windowLight?.setStrength(state['window-light'] / 100);
    if (changed('night-lighting')) setNight?.(state['night-lighting']);
    if (changed('quality-mode')) quality?.setMode(state['quality-mode']);
    if (changed('fps-cap')) quality?.setFpsCap(state['fps-cap']);
    if (changed('outline-enabled')) outlines.setEnabled(state['outline-enabled']);
    if (changed('outline-width')) outlines.setWidth(state['outline-width']);
    if (changed('light-mist')) outlines.setMist(state['light-mist']);
    if (changed('paint-grain')) grain.style.opacity = `${state['paint-grain'] / 100}`;
  }

  function update(patch) {
    const previous = state;
    state = { ...state, ...patch };
    apply(previous);
    refreshControls(previous);
    persist();
  }

  for (const { input } of controls) {
    input.addEventListener('input', () => {
      const value = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
      update({ [input.id]: value });
    });
  }
  for (const paper of papers) paper.addEventListener('click', () => update({ wallpaper: paper.dataset.wallpaper }));
  const closeButton = document.querySelector('#lair-visual-close');
  const setOpen = open => {
    if (open === !panel.hidden) return;
    const restoreFocus = !open && panel.contains(document.activeElement);
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    onOpenChange(open);
    if (open) closeButton.focus({ preventScroll: true });
    else if (restoreFocus) toggle.focus({ preventScroll: true });
  };
  const close = () => setOpen(false);
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  closeButton.addEventListener('click', close);
  panel.querySelector('#visual-reset').addEventListener('click', () => update(DEFAULTS));
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) close();
  });
  // What auto (or the chosen level) is drawing right now.
  const levelNames = { high: t('Высокое'), medium: t('Среднее'), low: t('Низкое'), minimal: t('Минимальное') };
  const qualityNow = document.querySelector('#quality-now');
  quality?.subscribe(current => {
    if (!qualityNow) return;
    const ratio = Math.round(current.pixelRatio * 100) / 100;
    qualityNow.textContent = `${levelNames[current.level]} · ${ratio}×`;
  });
  apply({});
  refreshControls({});
  /** The lab's «Фон мастерской»: the right wall in that tile colour (saved). */
  function setWallTile(colour) {
    if (!TILE_COLOURS.has(colour)) return;
    update({ 'wall-tile': colour, wallpaper: 'tile' });
  }
  return { setOpen, close, isOpen: () => !panel.hidden, state: () => ({ ...state }), setWallTile };
}
