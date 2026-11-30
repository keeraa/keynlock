import * as THREE from '../3d/scenes/city/vendor/three.js';
import { createMarbling, marblingBrushRadius } from '../effects/watercolor-marbling/index.mjs';

const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sweepDuration = 445;
const outsideViewport = 0.28;
const restScale = 1.025;
const palette = ['#3453a6', '#118f86', '#bc3669', '#db6350', '#d69a39', '#774eaa'];
const colors = {
  mainMenuContinue: 1,
  mainMenuNew: 2,
  mainMenuSave: 3,
  mainMenuLoad: 0,
  mainMenuSettings: 5,
};
const panelButtons = new Set(['mainMenuSettings', 'mainMenuSave', 'mainMenuLoad']);
const wait = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

export function createMenuMotion(loader) {
  const canvas = loader.querySelector('#mainMenuMarbling');
  const backdrop = canvas.parentElement;
  let renderer, marbling, frame = 0, lastTime, stroke;
  let rainTimer, rain, rainLoading;
  let washVisibility = 1;
  let unsupported = false;
  const reduced = () => systemMotion.matches ||
    document.documentElement.classList.contains('reduce-motion');

  function resize() {
    if (!renderer) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(1, 1800 / width, 1100 / height);
    renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
    marbling.render();
  }

  function tick(now) {
    frame = 0;
    if (document.hidden || !marbling || reduced()) return;
    const dt = lastTime === undefined ? 0 : Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (stroke) {
      const { start, end, y, lift, color, radius } = stroke;
      const progress = Math.min(1, (now - stroke.startedAt) / sweepDuration);
      const sweep = progress * progress * (3 - 2 * progress);
      const x = start + (end - start) * sweep;
      const curve = Math.sin(sweep * Math.PI * 2) + 0.3 * Math.sin(sweep * Math.PI * 6);
      const point = [x, y - curve * lift];
      marbling.sweep(stroke.last, point, color, radius);
      stroke.last = point;
      if (progress === 1) stroke = null;
    }
    const raining = rain?.active;
    const wash = raining ? rain.step(dt, canvas) : undefined;
    if (wash) {
      const visibility = stroke ? 0.38 : 1;
      washVisibility += (visibility - washVisibility) * (1 - Math.exp(-dt * (stroke ? 15 : 4)));
      wash.opacity *= washVisibility;
    } else {
      washVisibility = 1;
    }
    if (raining && !rain.active) scheduleRain(16500);
    if (marbling.step(dt) || raining) marbling.render(wash);
    if (marbling.moving || stroke || rain?.active) frame = requestAnimationFrame(tick);
    else lastTime = undefined;
  }

  function wake() {
    if (!frame && marbling && !reduced() && !document.hidden) {
      lastTime = undefined;
      frame = requestAnimationFrame(tick);
    }
  }

  async function startRain() {
    if (!renderer || reduced() || document.hidden) return;
    if (marbling.moving || stroke) {
      scheduleRain(450);
      return;
    }
    const currentRenderer = renderer;
    if (!rain) {
      try {
        rainLoading ??= import('./main-menu-rain.mjs').then(({ createMenuRain }) => {
          if (renderer === currentRenderer) return createMenuRain(THREE, renderer, backdrop, palette);
        });
        const effect = await rainLoading;
        if (renderer !== currentRenderer) {
          effect?.dispose();
          return;
        }
        rain = effect;
      } catch {
        return;
      }
    }
    if (reduced() || document.hidden) return;
    rain.start();
    wake();
  }

  function scheduleRain(delay = 16500) {
    clearTimeout(rainTimer);
    if (!marbling || reduced() || document.hidden) return;
    rainTimer = setTimeout(startRain, delay);
  }

  function syncMotion() {
    if (document.hidden || reduced()) {
      cancelAnimationFrame(frame);
      clearTimeout(rainTimer);
      frame = 0;
      stroke = undefined;
      if (rain?.active) {
        rain.stop();
        marbling.render();
      }
      return;
    }
    if (marbling) {
      scheduleRain();
      wake();
    }
  }

  function deactivate() {
    cancelAnimationFrame(frame);
    clearTimeout(rainTimer);
    frame = 0;
    rain?.dispose();
    rain = rainLoading = stroke = undefined;
    window.removeEventListener('resize', resize);
    systemMotion.removeEventListener('change', syncMotion);
    document.removeEventListener('visibilitychange', syncMotion);
    canvas.classList.remove('is-ready');
    marbling?.dispose();
    renderer?.dispose();
    marbling = renderer = undefined;
  }

  return {
    activate() {
      if (renderer || unsupported) return;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
        marbling = createMarbling(THREE, renderer, 1344, 600, {
          motionDuration: 16, settlingDecay: 0.982, simulationHz: 60,
          colors: palette,
          seedPoints: [[0.25, 0.37], [0.41, 0.26], [0.54, 0.47], [0.68, 0.22],
            [0.61, 0.70], [0.48, 0.79], [0.70, 0.56], [0.35, 0.63],
            [0.64, 0.49], [0.55, 0.63], [0.47, 0.53], [0.79, 0.78]],
        });
        marbling.reset(8322);
        resize();
        canvas.classList.add('is-ready');
        window.addEventListener('resize', resize);
        systemMotion.addEventListener('change', syncMotion);
        document.addEventListener('visibilitychange', syncMotion);
        syncMotion();
      } catch {
        deactivate();
        unsupported = true;
      }
    },
    async move(trigger, forward, action) {
      const animate = !reduced();
      const changesPanel = !forward || panelButtons.has(trigger?.id);
      if (animate && changesPanel) loader.classList.add('mainMenuPanelOutgoing');
      if (animate && trigger && marbling) {
        const rect = trigger.getBoundingClientRect();
        const viewport = loader.getBoundingClientRect();
        const surface = canvas.getBoundingClientRect();
        // The resting camera shows more of the bath than the closeups.
        // Use its bounds so the brush tips stay outside both views.
        const halfSpan = viewport.width * (0.5 + outsideViewport) / (canvas.clientWidth * restScale);
        const visibleBrushScale = Math.min(1, Math.min(viewport.height, viewport.width / 1.6) / (canvas.clientHeight * restScale));
        const start = 0.5 + (forward ? -halfSpan : halfSpan);
        const y = (rect.top + rect.height * 0.64 - surface.top) / surface.height;
        stroke = {
          start,
          end: 1 - start,
          y,
          lift: 18 / surface.height,
          radius: marblingBrushRadius * visibleBrushScale,
          color: palette[forward ? (colors[trigger.id] ?? 1) : 3],
          startedAt: performance.now(),
          last: [start, y],
        };
        trigger.style.setProperty('--main-menu-ink', stroke.color);
        trigger.classList.add('mainMenuSweepActive');
        loader.classList.add('mainMenuSweeping');
        wake();
        await wait(sweepDuration * 0.61);
      }
      loader.classList.toggle('mainMenuCloseup', forward);
      loader.classList.toggle('mainMenuSettingsCloseup', forward && trigger?.id === 'mainMenuSettings');
      if (animate) await wait(changesPanel ? 85 : 210);
      loader.classList.remove('mainMenuPanelOutgoing');
      try {
        await action();
        if (animate && changesPanel) await wait(145);
      } finally {
        trigger?.classList.remove('mainMenuSweepActive');
        trigger?.style.removeProperty('--main-menu-ink');
        loader.classList.remove('mainMenuSweeping');
      }
    },
    syncMotion,
    deactivate,
  };
}
