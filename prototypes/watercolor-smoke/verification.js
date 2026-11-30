// Loaded only for ?verify=...; normal previews do not import profiling/readback code.
import { createGpuProfiler } from './gpu-profiler.js';
import { VERSION } from '../../js/effects/watercolor-smoke/index.js';
const MODES = ['paper', 'smoke', 'wash'];
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * p)] || 0;
};
export async function createVerification({
  mode,
  renderer,
  getEffect,
  getAppearance,
  getSize,
  select,
  emit,
  scene,
  camera,
}) {
  let done = false,
    steps = 0,
    lastDraw = 0,
    index = 0,
    releaseAge = 0,
    start = 0;
  let samples = [],
    cadence = [],
    cpu = [],
    draws = [];
  const results = [],
    performance = mode === 'performance',
    variants = mode === 'variants',
    impact = mode === 'impact',
    trail = mode === 'trail';
  const material = /^(material|burst)-(paper|smoke|wash)$/.test(mode);
  const capture = /^capture-(paper|smoke|wash)$/.test(mode);
  const cases = performance
    ? MODES.map((mode) => ({ mode }))
    : variants
      ? MODES.flatMap((mode) => [123456, 123456, 987654].map((seed) => ({ mode, seed })))
      : impact
        ? MODES.flatMap((mode) => [0, 1].map((impact) => ({ mode, impact })))
        : [];
  const profiler = performance ? createGpuProfiler(renderer) : null;
  if (performance) renderer.info.autoReset = false;
  function reset() {
    steps = 0;
    lastDraw = 0;
    samples = [];
    cadence = [];
    cpu = [];
    draws = [];
    releaseAge = 0;
  }
  function write(name, value) {
    document.body.dataset[name] = typeof value === 'string' ? value : JSON.stringify(value);
  }
  function complete(name, passed, extra) {
    done = true;
    write(name + 'Check', { version: VERSION, passed, ...extra });
    write(name + 'Complete', String(passed));
  }
  function fail(error) {
    done = true;
    write('verificationError', error.message);
    for (const name of ['variants', 'impact', 'material', 'trail'])
      write(name + 'Complete', 'false');
  }
  async function advance() {
    const c = cases[index];
    await select(c.mode);
    getEffect().clear();
    emit(c.seed ?? 123456, c.impact ?? 0);
    profiler?.reset();
  }
  function recordVariant() {
    results.push({ ...cases[index], field: getEffect().inspect() });
    if (++index < cases.length) {
      advance().catch(fail);
      return;
    }
    const signature = (r) =>
      JSON.stringify({
        mass: r.field.mass,
        sides: r.field.sides,
        fixedMass: r.field.fixedMass,
        water: r.field.water,
      });
    const checks = MODES.map((mode) => {
      const [a, b, c] = results.filter((r) => r.mode === mode);
      return {
        mode,
        replayMatches: signature(a) === signature(b),
        newSeedChangesField: signature(a) !== signature(c),
        obstaclesClear: [a, b, c].every((r) => r.field.keyMass === 0),
        finite: [a, b, c].every((r) => r.field.nonFinite === 0),
      };
    });
    done = true;
    write('variantCheck', {
      version: VERSION,
      passed: checks.every(
        (c) => c.replayMatches && c.newSeedChangesField && c.obstaclesClear && c.finite,
      ),
      checks,
      results,
    });
    write(
      'variantsComplete',
      String(
        checks.every(
          (c) => c.replayMatches && c.newSeedChangesField && c.obstaclesClear && c.finite,
        ),
      ),
    );
  }
  function recordImpact() {
    results.push({
      ...cases[index],
      releaseAgeAtHalfSecond: releaseAge,
      field: getEffect().inspect(),
    });
    if (++index < cases.length) {
      advance().catch(fail);
      return;
    }
    const checks = MODES.map((mode) => {
      const [normal, hit] = results.filter((r) => r.mode === mode);
      return {
        mode,
        faster40Percent:
          Math.abs(hit.releaseAgeAtHalfSecond / normal.releaseAgeAtHalfSecond - 1.4) < 0.025,
        compact: hit.field.meanEdgeDistance < 0.09,
        spreads: hit.field.meanEdgeDistance >= normal.field.meanEdgeDistance * 0.95,
        paintPresent: hit.field.mass > 0,
        safe: [normal, hit].every((r) => r.field.nonFinite === 0 && r.field.keyMass === 0),
        allSides: hit.field.sides.every((v) => v > 0),
      };
    });
    complete(
      'impact',
      checks.every(
        (c) =>
          c.faster40Percent && c.compact && c.spreads && c.paintPresent && c.safe && c.allSides,
      ),
      { checks, results },
    );
  }
  function recordPerformance() {
    const times = profiler.finish(),
      { width, height } = getSize();
    results.push({
      ...cases[index],
      width,
      height,
      seed: 123456,
      timingType: profiler.type,
      samples: times.length,
      gpuP50: percentile(times, 0.5),
      gpuP95: percentile(times, 0.95),
      cpuP50: percentile(cpu, 0.5),
      cpuP95: percentile(cpu, 0.95),
      frameP95: percentile(cadence, 0.95),
      drawCalls: percentile(draws, 0.5),
      textures: renderer.info.memory.textures,
      field: getEffect().inspect(),
    });
    if (++index < cases.length) {
      advance().catch(fail);
      return;
    }
    done = true;
    write('performanceCheck', { version: VERSION, results });
    write('performanceComplete', 'true');
  }
  function recordMaterial() {
    samples.push(getEffect().inspect());
    write('materialReady', 'true');
    if (steps !== 720) return;
    const first = samples[0],
      last = samples.at(-1),
      paper = getAppearance() === 'paper';
    const safe = samples.every((s) => s.nonFinite === 0 && s.keyMass === 0);
    const passed =
      safe &&
      (paper
        ? samples.every((s) => s.fixedLoss === 0) &&
          first.visibleCoverage > 0 &&
          last.visibleCoverage < first.visibleCoverage * 0.01
        : samples.every((s) => s.detailMass > 0) &&
          last.mass < first.mass * 0.3 &&
          last.detailMass < first.detailMass * 0.3 &&
          Math.abs(last.meanDetailRadius - first.meanDetailRadius) > 0.005);
    complete('material', passed, { mode: getAppearance(), samples });
  }
  function recordTrail() {
    samples.push(getEffect().inspect());
    if (steps !== 900) return;
    const first = samples[0],
      last = samples.at(-1);
    complete(
      'trail',
      first.mass > 0 &&
        first.visibleCoverage > 0 &&
        samples.every((s) => s.nonFinite === 0 && s.keyMass === 0 && s.fixedLoss === 0) &&
        last.visibleCoverage < first.visibleCoverage * 0.001 &&
        last.mobileMass === 0 &&
        last.water === 0,
      { samples },
    );
  }
  function recordDrying() {
    samples.push(getEffect().inspect());
    const paper = getEffect().model === 'paper',
      first = samples[0],
      last = samples.at(-1);
    const passed =
      samples.length === 6 &&
      samples.every((s) => s.nonFinite === 0 && s.keyMass === 0) &&
      (paper
        ? samples.every((s) => s.fixedLoss === 0) &&
          samples[3].fixedMass > first.fixedMass &&
          last.visibleCoverage < first.visibleCoverage * 0.001 &&
          last.water < first.water * 0.1 &&
          last.mobileMass < first.mobileMass * 0.1
        : last.mass < first.mass * 0.03);
    write('check', {
      version: VERSION,
      model: paper ? 'paper' : 'smoke',
      samples,
      passed,
      cadence: {
        fps: Math.round(1000 / (percentile(cadence, 0.5) || 1)),
        p95: percentile(cadence, 0.95),
      },
    });
    if (samples.length === 6) {
      done = true;
      write('complete', String(passed));
    }
  }
  const controller = {
    get done() {
      return done;
    },
    reset,
    beginFrame() {
      if (performance) {
        renderer.info.reset();
        profiler.begin(steps >= 30);
        start = globalThis.performance.now();
      }
    },
    endFrame(now) {
      if (done) return;
      const measured = steps >= 30;
      if (performance) {
        if (measured) {
          cpu.push(globalThis.performance.now() - start);
          draws.push(renderer.info.render.calls);
        }
        profiler.end(measured);
      }
      if (lastDraw && steps > 30) {
        cadence.push(now - lastDraw);
        if (cadence.length > 600) cadence.shift();
      }
      lastDraw = now;
      steps++;
      if (impact && steps === 30) releaseAge = getEffect().inspect().age;
      if (capture && steps === 90) {
        done = true;
        write('captureCheck', {version: VERSION, mode:getAppearance(), seed:123456, steps, field:getEffect().inspect()});
        write('captureComplete', 'true');
      } else if (variants && steps === 90) recordVariant();
      else if (impact && steps === 90) recordImpact();
      else if (performance && steps === 180) recordPerformance();
      else if (material && [90, 180, 360, 720].includes(steps)) recordMaterial();
      else if (trail && [90, 420, 900].includes(steps)) recordTrail();
      else if (
        !cases.length &&
        !material &&
        !trail &&
        [90, 240, 420, 660, 1200, 1800].includes(steps)
      )
        recordDrying();
    },
    status() {
      if(capture) return `2.13.0 · ${getAppearance()} · кадр 90`;
      return performance
        ? `Замер: ${index} / 3`
        : variants
          ? `Проверка вариантов: ${index} / 9`
          : impact
            ? `Проверка выплеска: ${index} / 6`
            : `Проверка: ${steps}`;
    },
    dispose() {
      profiler?.dispose();
    },
  };
  if (mode === 'lifecycle') {
    const { runLifecycle } = await import('./lifecycle-check.js');
    const report = await runLifecycle({
      renderer,
      effect: getEffect(),
      scene,
      camera,
      ...getSize(),
    });
    complete(mode, report.passed, report);
    return controller;
  }
  if (cases.length) await advance();
  else if (capture) {
    await select(mode.replace('capture-', ''));
    getEffect().clear();
    emit(123456);
  } else if (material) {
    await select(mode.replace(/^(material|burst)-/, ''));
    getEffect().clear();
    emit(123456, mode.startsWith('burst-') ? 1 : 0);
  } else if (trail) {
    getEffect().clear();
    for (const [i, x] of [0.2, 0.5, 0.8].entries())
      getEffect().emitSpot({ x, y: 0.16, radius: 22 + i * 9, seed: 123456 + i });
  }
  return controller;
}
