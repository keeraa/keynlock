import * as THREE from 'three';
import { createLivingPainting } from '../../js/effects/living-painting/index.js';
const $ = (s) => document.querySelector(s),
  sheet = $('#sheet'),
  canvas = $('canvas'),
  status = $('#status');
for (const event of ['error', 'unhandledrejection'])
  window.addEventListener(event, (e) => {
    const message = e.reason?.message || e.message || 'Не удалось запустить демо';
    $('#error').textContent = message;
    status.textContent = 'Демо не запущено';
  });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const effect = createLivingPainting({
  THREE,
  renderer,
  width: sheet.clientWidth,
  height: sheet.clientHeight,
  count: 22000,
});
effect.setOptions({ size: 7, motion: 6 });
let paused = matchMedia('(prefers-reduced-motion:reduce)').matches,
  reveal = null,
  frameId,
  previous = performance.now(),
  loading = 0,
  pointerDown = false,
  last = null;
const abort = new AbortController();
const signal = abort.signal;
function resize() {
  renderer.setSize(sheet.clientWidth, sheet.clientHeight, false);
  effect.resize(sheet.clientWidth, sheet.clientHeight);
}
const observer = new ResizeObserver(resize);
observer.observe(sheet);
resize();
async function loadImage(blobOrURL, name) {
  const token = ++loading;
  status.textContent = 'Готовим мазки…';
  $('#error').textContent = '';
  let bitmap;
  try {
    const blob =
      typeof blobOrURL === 'string'
        ? await fetch(blobOrURL).then((r) => {
            if (!r.ok) throw new Error('Не удалось загрузить картину');
            return r.blob();
          })
        : blobOrURL;
    if (blob.size > 25 * 1024 * 1024) throw new Error('Выберите изображение меньше 25 МБ');
    bitmap = await createImageBitmap(blob);
    if (token !== loading) return;
    const sample = document.createElement('canvas'),
      scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    sample.width = Math.max(1, Math.round(bitmap.width * scale));
    sample.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, sample.width, sample.height);
    effect.setImage(ctx.getImageData(0, 0, sample.width, sample.height));
    sheet.style.aspectRatio = `${bitmap.width}/${bitmap.height}`;
    sheet.style.width = `min(100%, calc(68vh * ${bitmap.width / bitmap.height}))`;
    resize();
    $('#image-name').textContent = name;
    status.textContent = 'Картина жива · проведите по ней мышью';
    document.body.dataset.loadedImage = name;
  } catch (e) {
    if (token === loading) {
      $('#error').textContent = e.message;
      status.textContent = 'Изображение не загружено';
    }
  } finally {
    bitmap?.close();
  }
}
async function loadTitle() {
  const token = ++loading;
  const load = async (name) => {
    const response = await fetch('../../assets/branding/' + name);
    if (!response.ok) throw new Error('Не удалось загрузить заставку KEYNLOCK');
    return createImageBitmap(await response.blob());
  };
  const images = await Promise.allSettled([load('boot-background.jpg'), load('logo-01.png')]);
  try {
    if (token !== loading) return;
    const [background, logo] = images.map((result) => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    const title = document.createElement('canvas');
    title.width = 640;
    title.height = 360;
    const ctx = title.getContext('2d');
    const scale = Math.max(640 / background.width, 360 / background.height);
    const w = background.width * scale,
      h = background.height * scale;
    ctx.drawImage(background, (640 - w) / 2, (360 - h) / 2, w, h);
    const logoWidth = 380,
      logoHeight = (logo.height * logoWidth) / logo.width;
    ctx.drawImage(logo, (640 - logoWidth) / 2, (360 - logoHeight) / 2, logoWidth, logoHeight);
    effect.setImage(ctx.getImageData(0, 0, 640, 360));
    sheet.style.aspectRatio = '16/9';
    sheet.style.width = 'min(100%, calc(68vh * 16 / 9))';
    resize();
    $('#image-name').textContent = 'Заставка KEYNLOCK';
    $('#error').textContent = '';
    document.body.dataset.loadedImage = 'KEYNLOCK';
    status.textContent = 'Заставка KEYNLOCK';
  } catch (error) {
    $('#error').textContent = error.message;
  } finally {
    for (const image of images) if (image.status === 'fulfilled') image.value.close();
  }
}
$('#opacity').oninput = () => {
  const transparency = Number($('#opacity').value);
  effect.setOptions({ opacity: 1 - transparency / 100 });
  $('#opacity-out').value = transparency + '%';
};
function preset() {
  if ($('#preset').value === 'keynlock') return loadTitle();
  return loadImage(
    `../../art-archive/catalog/images/${$('#preset').value}.webp`,
    $('#preset').selectedOptions[0].textContent,
  );
}
$('#preset').onchange = preset;
$('#image').onchange = () => {
  const file = $('#image').files[0];
  if (file) loadImage(file, file.name);
};
for (const event of ['dragenter', 'dragover'])
  sheet.addEventListener(
    event,
    (e) => {
      e.preventDefault();
      sheet.classList.add('dragging');
    },
    { signal },
  );
for (const event of ['dragleave', 'drop'])
  sheet.addEventListener(
    event,
    (e) => {
      e.preventDefault();
      sheet.classList.remove('dragging');
      if (event === 'drop' && e.dataTransfer.files[0])
        loadImage(e.dataTransfer.files[0], e.dataTransfer.files[0].name);
    },
    { signal },
  );
for (const id of ['size', 'motion', 'speed', 'count']) {
  const input = $('#' + id),
    update = () => {
      let value = Number(input.value);
      if (id === 'speed') value /= 100;
      effect.setOptions({ [id]: value });
      $('#' + id + '-out').value = value;
    };
  input.addEventListener(id === 'count' ? 'change' : 'input', update, { signal });
}
$('#progress').oninput = () => {
  reveal = null;
  effect.setProgress(Number($('#progress').value) / 100);
  $('#progress-out').value = $('#progress').value + '%';
};
$('#reveal').onclick = () => {
  reveal = 0;
  paused = false;
  $('#pause').textContent = 'Пауза';
  $('#pause').setAttribute('aria-pressed', 'false');
  effect.setProgress(0);
  $('#progress').value = 0;
  $('#progress-out').value = '0%';
};
$('#pause').onclick = () => {
  paused = !paused;
  $('#pause').setAttribute('aria-pressed', String(paused));
  $('#pause').textContent = paused ? 'Продолжить' : 'Пауза';
};
$('#original').onchange = () => effect.setOptions({ original: $('#original').checked ? 1 : 0 });
function point(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 0) return;
    pointerDown = true;
    last = point(e);
    canvas.setPointerCapture(e.pointerId);
  },
  { signal },
);
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (!pointerDown) return;
    const p = point(e);
    effect.pointer({ ...p, dx: (p.x - last.x) * 8, dy: (p.y - last.y) * 8 });
    last = p;
  },
  { signal },
);
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(
    name,
    () => {
      pointerDown = false;
    },
    { signal },
  );
function frame(now) {
  frameId = requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - previous) / 1000));
  previous = now;
  if (document.hidden) return;
  if (!paused) {
    effect.step(dt);
    if (reveal !== null) {
      reveal = Math.min(1, reveal + dt / 9);
      const eased = reveal * reveal * (3 - 2 * reveal);
      effect.setProgress(eased);
      $('#progress').value = Math.round(eased * 100);
      $('#progress-out').value = Math.round(eased * 100) + '%';
      if (reveal === 1) reveal = null;
    }
  }
  effect.render();
}
window.addEventListener(
  'pagehide',
  (event) => {
    if (event.persisted) return;
    loading++;
    cancelAnimationFrame(frameId);
    abort.abort();
    observer.disconnect();
    effect.dispose();
    renderer.dispose();
  },
  false,
);
await preset();
if (new URLSearchParams(location.search).has('verify')) {
  try {
    const { verifyLiving } = await import('./verify.js');
    const report = await verifyLiving(effect, renderer);
    document.body.dataset.verification = JSON.stringify(report);
    status.textContent = report.passed ? 'Проверки картины пройдены' : 'Ошибка проверки';
    effect.render();
  } catch (e) {
    $('#error').textContent = e.message;
    document.body.dataset.verificationError = e.stack;
  }
} else {
  frameId = requestAnimationFrame(frame);
}
