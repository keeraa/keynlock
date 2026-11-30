import * as THREE from 'three';
import { createWatercolorEffect, VERSION } from '../../js/effects/watercolor-smoke/index.js';

// Browser-only integration checks, deliberately outside the distributable effect.
export async function runLifecycle({ renderer, effect, scene, camera, width, height }) {
  const checks = [];
  const check = (name, passed, detail) =>
    checks.push({ name, passed, ...(detail ? { detail } : {}) });
  effect.render(); // Initialize the borrowed parchment before measuring ownership.
  const borrowed = effect.config.paperTexture;
  let borrowedDisposed = false;
  const onDispose = () => {
    borrowedDisposed = true;
  };
  borrowed?.addEventListener('dispose', onDispose);
  const hostTarget = new THREE.WebGLRenderTarget(16, 16);
  renderer.setRenderTarget(hostTarget);
  renderer.clear();
  const snapshot = () => ({
    target: renderer.getRenderTarget(),
    viewport: renderer.getViewport(new THREE.Vector4()).toArray(),
    scissor: renderer.getScissor(new THREE.Vector4()).toArray(),
    scissorTest: renderer.getScissorTest(),
    color: renderer.getClearColor(new THREE.Color()).getHex(),
    alpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear,
    xr: renderer.xr.enabled,
  });
  const original = snapshot();
  renderer.setViewport(1, 2, 12, 11);
  renderer.setScissor(2, 3, 9, 8);
  renderer.setScissorTest(true);
  renderer.setClearColor(0x245678, 0.37);
  renderer.autoClear = false;
  const sentinel = snapshot();
  const sameState = () => {
    const s = snapshot();
    return (
      s.target === sentinel.target &&
      Object.keys(s)
        .filter((k) => k !== 'target')
        .every((k) => JSON.stringify(s[k]) === JSON.stringify(sentinel[k]))
    );
  };
  const memory = () => ({ ...renderer.info.memory });
  const baseline = memory();
  try {
    for (let cycle = 0; cycle < 2; cycle++)
      for (const appearance of ['paper', 'smoke', 'wash']) {
        let fx;
        try {
          fx = await createWatercolorEffect({
            THREE,
            renderer,
            width,
            height,
            resolution: 128,
            options: { appearance, paperTexture: borrowed },
          });
          check(`${appearance}/${cycle}: constructor restores renderer`, sameState());
          check(`${appearance}/${cycle}: empty solver idles`, fx.step(1 / 60) === 0);
          fx.setObstacles(scene, camera);
          fx.emitRect({ x: 0.5, y: 0.5, width: 0.36, height: 0.4, seed: 123456 });
          for (let i = 0; i < 12; i++) fx.step(1 / 60);
          fx.render(hostTarget);
          const before = fx.inspect();
          try {
            fx.emitRect({ x: 0.5, y: 0.5, width: 0.3, height: 0.4, seed: -1 });
            check('invalid seed rejected', false);
          } catch {
            check(
              'invalid seed rejected without mutation',
              fx.seed === 123456 && fx.inspect().mass === before.mass,
            );
          }
          fx.resize(width * 0.9, height);
          fx.setObstacles(scene, camera);
          fx.render(hostTarget);
          check(`${appearance}/${cycle}: calls restore renderer`, sameState());
          check(`${appearance}/${cycle}: finite field`, before.nonFinite === 0 && before.mass > 0);
          fx.clear();
          check(
            `${appearance}/${cycle}: clear empties and idles`,
            fx.inspect().mass === 0 && fx.step(0.1) === 0,
          );
        } finally {
          fx?.dispose();
          fx?.dispose();
        }
        check(
          `${appearance}/${cycle}: resources released`,
          JSON.stringify(memory()) === JSON.stringify(baseline),
          { baseline, after: memory() },
        );
        for (const name of ['step', 'render', 'clear', 'inspect']) {
          let rejected = false;
          try {
            fx[name]();
          } catch {
            rejected = true;
          }
          check(`${appearance}/${cycle}: ${name} rejects disposed effect`, rejected);
        }
      }
    for (const appearance of ['paper', 'smoke', 'wash']) {
      const compile = renderer.compile;
      renderer.compile = () => {
        throw new Error('injected compilation failure');
      };
      try {
        await createWatercolorEffect({
          THREE,
          renderer,
          width,
          height,
          resolution: 128,
          options: { appearance, paperTexture: borrowed },
        });
        check(`${appearance}: constructor failure propagated`, false);
      } catch (error) {
        check(
          `${appearance}: constructor failure propagated`,
          error.message === 'injected compilation failure',
        );
      } finally {
        renderer.compile = compile;
      }
      check(
        `${appearance}: constructor failure releases resources`,
        JSON.stringify(memory()) === JSON.stringify(baseline),
      );
      check(`${appearance}: constructor failure restores renderer`, sameState());
    }
    check('borrowed parchment stays alive', !borrowedDisposed);
  } finally {
    renderer.setRenderTarget(null);
    renderer.setViewport(...original.viewport);
    renderer.setScissor(...original.scissor);
    renderer.setScissorTest(original.scissorTest);
    renderer.setClearColor(original.color, original.alpha);
    renderer.autoClear = original.autoClear;
    renderer.xr.enabled = original.xr;
    hostTarget.dispose();
    borrowed?.removeEventListener('dispose', onDispose);
  }
  return { version: VERSION, passed: checks.every((c) => c.passed), checks };
}
