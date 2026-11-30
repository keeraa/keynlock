import * as THREE from 'three';
import { createWatercolorStudio } from '../../js/effects/watercolor-studio/index.js';
import { mistDabs } from './watercolor-mist.js';
import { planPicture, samplePicture } from './watercolor-picture.js';
const $ = (s) => document.querySelector(s),
  sheet = $('#sheet'),
  canvas = $('canvas'),
  status = $('#status');
for (const event of ['error', 'unhandledrejection'])
  window.addEventListener(event, (e) => {
    const message =
      e.reason?.message || e.message || 'Не удалось запустить демо';
    $('#error').textContent = message;
    status.textContent = 'Демо не запущено';
  });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const PICTURE_SPEED = 2;
const studio = await createWatercolorStudio({
  THREE,
  renderer,
  width: sheet.clientWidth,
  height: sheet.clientHeight,
  resolution: 512,
  options: { stampCapacity: 24, dryingEdges: true },
});
const abort = new AbortController(),
  signal = abort.signal;
let tool = 'paint',
  color = '#369a93',
  down = false,
  last = null,
  strokes = 0,
  frameId,
  previous = performance.now(),
  dryUntil = 0;
let sprayCarry = 0;
const pictureSource = $('#picture-source');
const pictureButton = $('#picture-start');
const pictureInput = $('#picture-file');
const pictureOriginal = $('#picture-original');
const picturePreview = $('#picture-preview');
const pictureImage = picturePreview.querySelector('img');
let pictureJob, pictureFile;
function showPictureOriginal(show) {
  pictureOriginal.checked = show;
  picturePreview.hidden = !show;
  canvas.setAttribute('aria-hidden', String(show));
}
function setPictureOriginal(blob) {
  showPictureOriginal(false);
  if (pictureImage.hasAttribute('src')) {
    URL.revokeObjectURL(pictureImage.src);
    pictureImage.removeAttribute('src');
  }
  if (blob) pictureImage.src = URL.createObjectURL(blob);
  pictureOriginal.disabled = !blob;
}
pictureOriginal.onchange = () => showPictureOriginal(pictureOriginal.checked);

function stopPicture(message) {
  if (!pictureJob) return;
  if (pictureJob.reserve) {
    studio.setPictureReserve(null);
    pictureJob.reserve.dispose();
  }
  if (pictureJob.passes) {
    studio.clearPendingDabs();
    studio.setDrying(1);
  }
  pictureJob = null;
  pictureButton.textContent = 'Нарисовать акварелью';
  if (message) status.textContent = message;
}
pictureInput.onchange = () => {
  const file = pictureInput.files[0];
  pictureInput.value = '';
  if (!file) return;
  stopPicture();
  const option =
    pictureSource.querySelector('[value="file"]') ?? new Option('', 'file');
  option.textContent = file.name;
  if (!option.parentElement) pictureSource.add(option);
  pictureSource.value = 'file';
  pictureFile = file;
  $('#error').textContent = '';
  status.textContent = 'Картина выбрана · нажмите «Нарисовать акварелью»';
};
pictureButton.onclick = async () => {
  if (pictureJob) {
    stopPicture('Рисование остановлено · можно продолжить кистью');
    return;
  }
  const job = { passIndex: 0, cursor: 0, credit: 0, painted: 0 };
  pictureJob = job;
  pictureButton.textContent = 'Остановить';
  $('#error').textContent = '';
  status.textContent = 'Подбираем цвета и мазки…';
  try {
    const source = pictureSource.value;
    const blob =
      source === 'file'
        ? pictureFile
        : await fetch(`../../art-archive/catalog/images/${source}.webp`).then(
            (response) => {
              if (!response.ok) throw new Error('Не удалось загрузить картину');
              return response.blob();
            },
          );
    if (blob.size > 25 * 1024 * 1024)
      throw new Error('Выберите изображение меньше 25 МБ');
    const pixels = await samplePicture(blob);
    if (pictureJob !== job) return;
    const { passes, totalDabs, reserve, bounds } = planPicture(
      pixels,
      sheet.clientWidth,
      sheet.clientHeight,
    );
    if (!totalDabs) {
      stopPicture('В выбранной картине нет цветных участков для мазков');
      return;
    }
    studio.clear();
    setPictureOriginal(blob);
    dryUntil = 0;
    strokes = 0;
    studio.setDrying(1);
    studio.usePictureTones(true);
    job.reserve = new THREE.DataTexture(
      reserve,
      pixels.width,
      pixels.height,
      THREE.RedFormat,
    );
    job.reserve.minFilter = THREE.LinearFilter;
    job.reserve.magFilter = THREE.LinearFilter;
    job.reserve.needsUpdate = true;
    studio.setPictureReserve(job.reserve, bounds);
    job.passes = passes;
    job.totalDabs = totalDabs;
    job.height = sheet.clientHeight;
  } catch (error) {
    if (pictureJob !== job) return;
    stopPicture('Картина не загружена');
    $('#error').textContent = error.message;
  }
};
pictureSource.onchange = () => {
  stopPicture();
  status.textContent = 'Картина выбрана · нажмите «Нарисовать акварелью»';
};

function paintPicture(dt) {
  const job = pictureJob;
  if (!job?.passes) return;
  let pass = job.passes[job.passIndex];
  if (pass?.dabs && job.activePass === pass && job.cursor === pass.dabs.length) {
    if (studio.pendingDabs) return;
    pass = job.passes[++job.passIndex];
  }
  if (!pass) {
    stopPicture('Картина написана · можно добавить мазки или снова смочить бумагу');
    return;
  }
  if (job.activePass !== pass) {
    // Global drying changes only after the preceding pass has been applied.
    studio.setDrying(pass.drying * PICTURE_SPEED);
    job.activePass = pass;
    job.cursor = 0;
    job.settleRemaining = pass.settle;
    status.textContent = pass.title;
  }
  if (pass.settle !== undefined) return;
  const queueBudget = 72;
  job.credit = Math.min(queueBudget, job.credit + dt * 496 * PICTURE_SPEED);
  const batch = Math.min(Math.floor(job.credit), queueBudget - studio.pendingDabs);
  const end = Math.min(pass.dabs.length, job.cursor + batch);
  const radiusScale = sheet.clientHeight / job.height;
  for (; job.cursor < end; job.cursor++, job.credit--, job.painted++) {
    const dab = pass.dabs[job.cursor];
    if (!studio.dab(radiusScale === 1 ? dab : { ...dab, radius: dab.radius * radiusScale }))
      return;
  }
  const message = `${pass.title} · ${Math.min(99, Math.floor(100 * job.painted / job.totalDabs))}%`;
  if (status.textContent !== message) status.textContent = message;
}

const colors = [
  ['#369a93', 'Бирюзовый'],
  ['#4b91c6', 'Синий'],
  ['#cc6389', 'Розовый'],
  ['#e47b62', 'Коралловый'],
  ['#e2b64e', 'Охра'],
  ['#6d9c65', 'Зелёный'],
  ['#9680c4', 'Сиреневый'],
];
for (const [hex, name] of colors) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.setProperty('--color', hex);
  b.setAttribute('aria-label', name);
  b.setAttribute('aria-pressed', String(hex === color));
  b.onclick = () => {
    color = hex;
    $('#palette')
      .querySelectorAll('button')
      .forEach((el) => el.setAttribute('aria-pressed', String(el === b)));
  };
  $('#palette').append(b);
}
for (const b of document.querySelectorAll('[data-tool]'))
  b.onclick = () => {
    tool = b.dataset.tool;
    const spraying = tool === 'spray';
    $('#spray-settings').hidden = !spraying;
    $('#brush-size').hidden = spraying;
    $('#brush').parentElement.hidden = spraying || tool === 'mist';
    if (spraying)
      status.textContent = 'Взмахните кистью по листу для направленных брызг';
    if (tool === 'mist')
      status.textContent = 'Распылите воду по краю цвета, чтобы смягчить переход';
    document
      .querySelectorAll('[data-tool]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el === b)));
  };
for (const id of ['size', 'strength', 'water'])
  $('#' + id).oninput = () =>
    ($('#' + id + '-out').value =
      $('#' + id).value + (id === 'size' ? '' : '%'));
function resize() {
  const w = sheet.clientWidth,
    h = sheet.clientHeight;
  renderer.setSize(w, h, false);
  studio.resize(w, h);
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(sheet);
resize();
function point(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    pressure: e.pointerType === 'pen' ? e.pressure || 0.2 : 1,
  };
}
function spraySegment(from, to, width, height, elapsed) {
  const dx = (to.x - from.x) * width;
  const dy = (to.y - from.y) * height;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return;
  const ux = dx / distance;
  const uy = dy / distance;
  const angle = Math.atan2(-uy, ux);
  const flick = Math.min(1, distance / Math.max(6, elapsed) / 1.2);
  const size = Number($('#drop-size').value);
  const density = Number($('#drop-count').value) / 4;
  const spread = Number($('#drop-spread').value);
  const water = Number($('#water').value) / 100;
  const strength = Number($('#strength').value) / 75;
  const spacing = 9;
  for (let at = spacing - sprayCarry; at <= distance; at += spacing) {
    const count = Math.floor(density + Math.random());
    for (let i = 0; i < count; i++) {
      const across = (Math.random() - Math.random()) * spread * 0.7;
      const along = at + (Math.random() - 0.5) * (8 + spread * flick * 0.7);
      const x = from.x + (ux * along - uy * across) / width;
      const y = from.y + (uy * along + ux * across) / height;
      if (x < 0 || x > 1 || y < 0 || y > 1) continue;
      const mass = Math.random() ** 3.6;
      if (!studio.dab({
        x, y, color, angle,
        brush: 'drop',
        breadth: 1 / (1 + (0.2 + mass * 0.95) * flick),
        radius: 0.65 + size * mass * 0.67,
        water: water * (0.18 + mass * 0.32),
        strength: strength * (0.67 + mass * 0.26),
      })) break;
    }
  }
  sprayCarry = (sprayCarry + distance) % spacing;
}
function mist(point, width, height) {
  const radius = Number($('#size').value) * 1.4;
  const water = Number($('#water').value) / 100;
  for (const { dx, dy, ...style } of mistDabs(radius, water, 11)) {
    const x = point.x + dx / width;
    const y = point.y + dy / height;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) studio.dab({ x, y, ...style });
  }
}
function dab(p) {
  studio.dab({
    ...p,
    tool,
    color,
    brush: $('#brush').value,
    radius: Number($('#size').value),
    water: Number($('#water').value) / 100,
    strength: Number($('#strength').value) / 100,
  });
}
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stopPicture();
    canvas.setPointerCapture(e.pointerId);
    down = true;
    last = point(e);
    last.time = e.timeStamp;
    sprayCarry = 0;
    if (tool === 'mist') mist(last, canvas.clientWidth, canvas.clientHeight);
    else if (tool !== 'spray') dab(last);
    strokes++;
  },
  { signal },
);
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (!down) return;
    const p = point(e),
      r = canvas.getBoundingClientRect();
    p.time = e.timeStamp;
    const distance = Math.hypot(
      (p.x - last.x) * r.width,
      (p.y - last.y) * r.height,
    );
    if (tool === 'spray') {
      spraySegment(last, p, r.width, r.height, p.time - last.time);
      last = p;
      return;
    }
    if (tool === 'mist') {
      const spacing = Math.max(8, Number($('#size').value) * 0.65);
      const count = Math.floor(distance / spacing);
      const start = last;
      for (let i = 1; i <= count; i++) {
        const t = i * spacing / distance;
        last = {
          x: start.x + (p.x - start.x) * t,
          y: start.y + (p.y - start.y) * t,
          time: p.time,
        };
        mist(last, r.width, r.height);
      }
      return;
    }
    const steps = Math.min(
      40,
      Math.max(1, Math.ceil(distance / (Number($('#size').value) * 0.3))),
    );
    for (let i = 1; i <= steps; i++)
      dab({
        x: last.x + ((p.x - last.x) * i) / steps,
        y: last.y + ((p.y - last.y) * i) / steps,
        pressure: p.pressure,
        angle:
          Math.atan2((p.y - last.y) * r.height, (p.x - last.x) * r.width) +
          Math.PI / 2,
      });
    last = p;
  },
  { signal },
);
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(
    name,
    () => {
      down = false;
      last = null;
    },
    { signal },
  );
$('#wet').onchange = () => studio.showWet($('#wet').checked);
$('#dry').onclick = () => {
  stopPicture();
  dryUntil = performance.now() + 1800;
  studio.setDrying(35);
  status.textContent = 'Бумага сохнет…';
};
$('#clear').onclick = () => {
  stopPicture();
  studio.clear();
  setPictureOriginal(null);
  studio.usePictureTones(false);
  strokes = 0;
  status.textContent = 'Чистый лист · выберите краску или воду';
};
function example() {
  stopPicture();
  studio.clear();
  setPictureOriginal(null);
  studio.usePictureTones(false);
  strokes = 0;
  for (let i = 0; i < 7; i++) {
    studio.dab({
      x: 0.33 + i * 0.04,
      y: 0.43,
      radius: 54,
      color: '#4b91c6',
      water: 1.3,
      strength: 0.65,
      seed: 100 + i,
    });
    studio.dab({
      x: 0.43 + i * 0.04,
      y: 0.49,
      radius: 54,
      color: '#cc6389',
      water: 1.3,
      strength: 0.65,
      seed: 200 + i,
    });
  }
  status.textContent = 'Синий + розовый · вода переносит пигмент';
}
$('#example').onclick = example;
function frame(now) {
  frameId = requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - previous) / 1000));
  previous = now;
  if (document.hidden) return;
  if (dryUntil && now > dryUntil) {
    dryUntil = 0;
    studio.setDrying(1);
    status.textContent = 'Слой высох · попробуйте кисть «Вода»';
  }
  paintPicture(dt);
  const steps = studio.step(dt);
  if (pictureJob?.activePass?.settle !== undefined) {
    pictureJob.settleRemaining -= steps * PICTURE_SPEED / 60;
    if (pictureJob.settleRemaining <= 0) {
      pictureJob.activePass = null;
      pictureJob.passIndex++;
    }
  }
  studio.render();
  if (down)
    status.textContent =
      tool === 'spray'
        ? 'Брызги впитываются в бумагу'
        : tool === 'mist'
          ? 'Водяной туман смягчает переходы'
          : tool === 'water'
            ? 'Вода возвращает пигмент в движение'
            : tool === 'lift'
              ? 'Снимаем пигмент с бумаги'
              : `Рисуем · ${strokes} мазков`;
}
window.addEventListener(
  'pagehide',
  (event) => {
    if (event.persisted) return;
    stopPicture();
    setPictureOriginal(null);
    cancelAnimationFrame(frameId);
    abort.abort();
    resizeObserver.disconnect();
    studio.dispose();
    renderer.dispose();
  },
  false,
);
if (new URLSearchParams(location.search).has('verify')) {
  try {
    const { verifyWatercolor } = await import('./verify.js');
    const report = await verifyWatercolor(studio, renderer);
    document.body.dataset.verification = JSON.stringify(report);
    status.textContent = report.passed
      ? 'Проверки акварели пройдены'
      : 'Ошибка проверки';
    studio.render();
  } catch (e) {
    $('#error').textContent = e.message;
    document.body.dataset.verificationError = e.stack;
  }
} else {
  example();
  frameId = requestAnimationFrame(frame);
}
