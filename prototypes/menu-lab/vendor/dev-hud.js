// SIKISI · dev-hud — development overlay for any Three.js scene: frame time, FPS, draw calls,
// triangles and memory, plus WHERE the triangles go (grouped, sorted, with bars).
//
//   const hud = createDevHud({ renderer, scene });
//   renderer.setAnimationLoop(() => hud.measure(() => composer.render()));   // or renderer.render(scene, camera)
//
// Groups: object.userData.hudGroup (inherited by children), else the top-level child of the scene by name.
// Shown automatically on localhost / *.local / ?debug; toggle with the ` (Ё) key. Zero cost when hidden.

const STYLE = `.sikisi-hud{position:fixed;top:0;left:0;right:0;z-index:99999;font:11px/1.35 ui-monospace,Menlo,monospace;color:#ece4d4;
  background:rgba(14,13,12,.86);border-bottom:1px solid #2a2623;padding:5px 10px;display:flex;gap:18px;align-items:flex-start;pointer-events:none;backdrop-filter:blur(4px)}
.sikisi-hud b{color:#fff;font-weight:600}.sikisi-hud .warn{color:#e2734f}.sikisi-hud .ok{color:#7fbf8c}.sikisi-hud .k{color:#8f877a}
.sikisi-hud .groups{display:grid;grid-template-columns:auto 120px auto auto;gap:1px 8px;align-items:center}
.sikisi-hud .bar{height:6px;background:#2a2623;border-radius:3px;overflow:hidden}.sikisi-hud .bar i{display:block;height:100%;background:#c4442a}
.sikisi-hud .spark{display:block;width:120px;height:26px}`;

const trisOf = (geometry, cache) => {
  let n = cache.get(geometry);
  if (n === undefined) { const idx = geometry.index, pos = geometry.attributes?.position; n = Math.floor((idx ? idx.count : pos ? pos.count : 0) / 3); cache.set(geometry, n); }
  return n;
};
const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' K' : String(n);

/**
 * @param {{renderer:any, scene:any, visible?:boolean, budgetMs?:number, groupsEvery?:number}} o
 *   budgetMs   frame budget that turns numbers red (16.7 ≈ 60 FPS)
 *   groupsEvery seconds between triangle breakdowns (scene traversal)
 */
export function createDevHud({ renderer, scene, visible, budgetMs = 16.7, groupsEvery = .5 }) {
  const auto = /^(localhost|127\.|192\.168\.|\[::1\])|\.local$/.test(location.hostname) || new URLSearchParams(location.search).has('debug');
  let shown = visible ?? auto;
  const style = document.createElement('style'); style.textContent = STYLE; document.head.appendChild(style);
  const el = document.createElement('div'); el.className = 'sikisi-hud'; el.hidden = !shown; document.body.appendChild(el);
  const onKey = (e) => { if (e.key === '`' || e.key === 'ё' || e.key === 'Ё') { shown = !shown; el.hidden = !shown; } };
  addEventListener('keydown', onKey);

  const frames = new Float32Array(240); let head = 0, filled = 0, last = performance.now();
  const triCache = new WeakMap(); let groups = [], groupsAt = 0, sceneTris = 0;
  let info = { calls: 0, triangles: 0 };

  function breakdown() {
    const map = new Map(); sceneTris = 0;
    const walk = (o, group) => {
      if (!o.visible) return;
      const g = o.userData?.hudGroup || group;
      if ((o.isMesh || o.isSkinnedMesh) && o.geometry) {
        const t = trisOf(o.geometry, triCache) * (o.isInstancedMesh ? o.count : 1);
        const e = map.get(g) || { name: g, tris: 0, meshes: 0, instanced: 0 }; e.tris += t; e.meshes++; if (o.isInstancedMesh) e.instanced += o.count;
        map.set(g, e); sceneTris += t;
      }
      for (const c of o.children) walk(c, g);
    };
    for (const c of scene.children) walk(c, c.userData?.hudGroup || c.name || c.type);
    groups = [...map.values()].sort((a, b) => b.tris - a.tris);
  }

  function draw() {
    const n = Math.min(filled, frames.length), list = [];
    for (let i = 0; i < n; i++) list.push(frames[i]);
    list.sort((a, b) => a - b);
    const median = list[Math.floor(n * .5)] || 0, p99 = list[Math.min(n - 1, Math.floor(n * .99))] || 0, slow = list.filter(x => x > 50).length;
    const mem = renderer.info.memory, cls = (v, b) => v > b ? 'warn' : 'ok';
    // Frame-time sparkline (last 120 frames).
    let path = ''; const w = 120, h = 26, k = Math.min(n, 120);
    for (let i = 0; i < k; i++) { const v = frames[(head - k + i + frames.length) % frames.length]; path += `${i ? 'L' : 'M'}${(i / 119 * w).toFixed(1)},${(h - Math.min(1, v / (budgetMs * 3)) * h).toFixed(1)}`; }
    const budgetY = (h - h / 3).toFixed(1);
    const top = groups.slice(0, 6), max = top[0]?.tris || 1;
    el.innerHTML = `<div><span class="k">кадр</span> <b class="${cls(median, budgetMs)}">${median.toFixed(1)} мс</b> · <span class="k">FPS</span> <b>${median ? Math.round(1000 / median) : '—'}</b><br>
        <span class="k">p99</span> <b class="${cls(p99, budgetMs * 2)}">${p99.toFixed(1)} мс</b> · <span class="k">&gt;50 мс</span> <b class="${slow ? 'warn' : 'ok'}">${slow}</b>
        <svg class="spark" viewBox="0 0 ${w} ${h}"><line x1="0" x2="${w}" y1="${budgetY}" y2="${budgetY}" stroke="#2a2623"/><path d="${path}" fill="none" stroke="#7fbf8c" stroke-width="1"/></svg></div>
      <div><span class="k">вызовы</span> <b class="${cls(info.calls, 300)}">${info.calls}</b><br><span class="k">треугольники кадра</span> <b>${fmt(info.triangles)}</b><br>
        <span class="k">в сцене</span> <b>${fmt(sceneTris)}</b></div>
      <div><span class="k">геометрии</span> <b>${mem.geometries}</b><br><span class="k">текстуры</span> <b>${mem.textures}</b><br><span class="k">программы</span> <b>${renderer.info.programs?.length ?? '—'}</b></div>
      <div class="groups">${top.map(g => `<span>${g.name}</span><span class="bar"><i style="width:${(g.tris / max * 100).toFixed(0)}%"></i></span><b>${fmt(g.tris)}</b><span class="k">${Math.round(g.tris / (sceneTris || 1) * 100)}% · ${g.meshes} меш${g.instanced ? ` · ${g.instanced} инст.` : ''}</span>`).join('')}</div>`;
  }

  let drawAt = 0;
  return {
    /** Wraps one frame's rendering: counts every pass (outline, blur…) together, then updates the overlay. */
    measure(renderFrame) {
      if (!shown) { renderFrame(); return; }
      const prev = renderer.info.autoReset; renderer.info.autoReset = false; renderer.info.reset();
      renderFrame();
      info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      renderer.info.autoReset = prev;
      const now = performance.now(); frames[head] = now - last; last = now; head = (head + 1) % frames.length; filled++;
      if (now - groupsAt > groupsEvery * 1000) { breakdown(); groupsAt = now; }
      if (now - drawAt > 250) { draw(); drawAt = now; }
    },
    setVisible(v) { shown = !!v; el.hidden = !shown; },
    dispose() { removeEventListener('keydown', onKey); el.remove(); style.remove(); },
  };
}
