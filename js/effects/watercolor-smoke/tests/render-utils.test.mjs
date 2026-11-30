import assert from 'node:assert/strict';
import test from 'node:test';
import { createRendererGuard } from '../render-utils.js';

function fixture() {
  let allocations = 0;
  class Value {
    constructor(value = []) {
      this.value = value;
      allocations++;
    }
  }
  const state = {
    target: 'host-target',
    face: 2,
    mip: 1,
    color: [1, 0.5, 0.25],
    alpha: 0.3,
    viewport: [10, 20, 640, 480],
    scissor: [2, 4, 320, 240],
    scissorTest: true,
  };
  const renderer = {
    autoClear: false,
    xr: { enabled: true },
    getRenderTarget: () => state.target,
    getActiveCubeFace: () => state.face,
    getActiveMipmapLevel: () => state.mip,
    getClearAlpha: () => state.alpha,
    getScissorTest: () => state.scissorTest,
    setRenderTarget(target, face, mip) {
      Object.assign(state, { target, face, mip });
    },
    setScissorTest(value) {
      state.scissorTest = value;
    },
    setClearColor(color, alpha) {
      state.color = [...color.value];
      state.alpha = alpha;
    },
  };
  for (const [name, key] of [
    ['ClearColor', 'color'],
    ['Viewport', 'viewport'],
    ['Scissor', 'scissor'],
  ]) {
    renderer['get' + name] = (out) => {
      out.value = [...state[key]];
      return out;
    };
    if (name !== 'ClearColor')
      renderer['set' + name] = (value) => {
        state[key] = [...value.value];
      };
  }
  const snapshot = () =>
    structuredClone({ ...state, autoClear: renderer.autoClear, xr: renderer.xr.enabled });
  return {
    renderer,
    state,
    snapshot,
    allocations: () => allocations,
    preserve: createRendererGuard({ Color: Value, Vector4: Value }, renderer),
  };
}

test('restores the host target, viewport, clear and XR state after a failed pass', () => {
  const { renderer, state, snapshot, preserve } = fixture(),
    before = snapshot();
  const error = new Error('failed pass');
  assert.throws(
    () =>
      preserve(() => {
        assert.equal(renderer.autoClear, true);
        assert.equal(renderer.xr.enabled, false);
        assert.equal(state.scissorTest, false);
        Object.assign(state, {
          target: 'effect',
          face: 0,
          mip: 0,
          color: [0, 0, 0],
          alpha: 0,
          viewport: [0, 0, 128, 128],
          scissor: [0, 0, 1, 1],
        });
        throw error;
      }),
    (e) => e === error,
  );
  assert.deepEqual(snapshot(), before);
  assert.equal(
    preserve(() => 42),
    42,
  );
  assert.deepEqual(snapshot(), before);
});

test('nested passes restore their own state and reuse scratch objects across frames', () => {
  const { state, snapshot, preserve, allocations } = fixture(),
    before = snapshot();
  for (let i = 0; i < 20; i++)
    preserve(() => {
      state.color = [0.2, 0.3, 0.4];
      state.target = 'outer';
      state.viewport = [0, 0, 384, 384];
      const outer = snapshot();
      preserve(() => {
        state.color = [0, 0, 0];
        state.target = 'inner';
        state.viewport = [0, 0, 1, 1];
      });
      assert.deepEqual(snapshot(), outer);
    });
  assert.deepEqual(snapshot(), before);
  assert.equal(allocations(), 6);
});
