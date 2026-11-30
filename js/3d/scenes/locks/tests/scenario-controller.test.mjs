import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../src/vendor/three-core.js';
import { createScenarioController } from '../src/js/runtime/scenario-controller.js';

function fixture(search) {
  const history = [];
  const state = { mode:'pin',pinSetup:{type:'free',level:1} };
  const game = { value: null };
  let pins = 4;
  const camera={position:new Vector3(-2.88,.03,13.32)};
  const controls={target:new Vector3(-1.67,.45,0),update(){history.push('camera');}};
  const window = { location: { search, pathname: '/demo' },
    history: { replaceState(_a, _b, uri) { history.push(uri); } } };
  const rng = { reset(value) { history.push(`seed:${value}`); } };
  const controller = createScenarioController({ window, camera, controls,
    rng, state, getPinXs: () => Array(pins).fill(0), getPinPuzzle: () => game.value,
    dispatch(command) {
      if (command.type === 'mode') {
        history.push(`mode:${command.mode}:${state.pinSetup.type}`);
        state.mode = command.mode;
        game.value = null;
      } else if (command.type === 'pin-count') {
        pins = command.count; history.push(`pins:${pins}`);
      } else if (command.type === 'puzzle-start') {
        pins = (command.puzzle==='free'?[4,5,6]:[4,5,5])[command.level - 1];
        state.pinSetup={type:command.puzzle,level:command.level};
        game.value = command.puzzle==='free'?null:{ type: command.puzzle, level: command.level };
        history.push(`puzzle:${command.puzzle}:${command.level}`);
      }
    },
  });
  return { history, state, controller, camera, controls };
}

test('shareable scenarios start correct games and preserve seeded state and view', () => {
  const f = fixture('?scenario=symbolpins&level=2&pins=7&seed=9981&view=front&debug=1');
  const applied = f.controller.loadFromUrl();
  assert.deepEqual(applied, { mode: 'pin', puzzle: 'symbolpins', level: 2,
    pins: 5, seed: 9981, view: 'front' });
  assert.ok(f.history.includes('seed:9981'));
  assert.ok(f.history.includes('mode:pin:free'));
  assert.ok(f.history.includes('puzzle:symbolpins:2'));
  assert.equal(f.camera.position.z, 8.4);
  assert.equal(f.controller.current().pins, 5);
  f.controller.apply({ mode: 'disc', puzzle: 'free', seed: 42, view: 'side' }, { updateUrl: true });
  assert.equal(f.state.mode, 'disc');
  assert.equal(f.camera.position.x,-10.4);
  assert.equal(f.camera.position.z,3.35);
  assert.ok(f.history.at(-1).includes('scenario=disc'));
  assert.ok(f.history.at(-1).includes('debug=1'));
});

test('regular launch does not recreate the default game or random sequence', () => {
  const f = fixture('');
  assert.equal(f.controller.loadFromUrl().mode, 'pin');
  assert.deepEqual(f.history, []);
  f.controller.setView('top');
  assert.equal(f.controller.current().view, 'top');
  f.controller.setView('default');
  assert.deepEqual(f.camera.position.toArray(),[-2.88,.03,13.32]);
  assert.deepEqual(f.controls.target.toArray(),[-1.67,.45,0]);
});

test('legacy six-pin free scenarios synchronize the visible difficulty to level three',()=>{
  const f=fixture('?scenario=free&pins=6&seed=97461');
  const applied=f.controller.loadFromUrl();
  assert.equal(applied.pins,6);
  assert.equal(applied.level,3);
  assert.ok(f.history.includes('puzzle:free:3'));
});
