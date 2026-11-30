import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three-core.js';
import { createLockState } from '../src/js/state/lock-state.js';
import { createPinPuzzleRules } from '../src/js/gameplay/pin-rules.js';
import { createPinPuzzleController } from '../src/js/gameplay/pin-controller.js';
import { pinPuzzleModes } from '../src/js/gameplay/modes.js';

function fixture({unlimitedTools}={}) {
  const state = createLockState([-.9, -.5, -.1, .3]);
  let pinXs = [-.9, -.5, -.1, .3];
  let puzzle = null;
  let resetCount = 0;
  let openedCount = 0;
  let renderCount = 0;
  let controlsCount = 0;
  let message = '';
  let time = 1000;
  const cues=[];
  let seed = 81671;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rules = createPinPuzzleRules({ THREE, rand, getPuzzle: () => puzzle });
  const pinKey = { rig: { visible: true }, blade: { geometry: { dispose() {} } } };
  const pickRig = { visible: false };
  const tensionRig = { visible: false };
  const controller = createPinPuzzleController({
    THREE, performance: { now: () => time }, onPinCue: cue=>cues.push(cue),
    state, pinPuzzleModes,
    getPuzzle: () => puzzle, setPuzzle: value => { puzzle = value; },
    getPinXs: () => pinXs,
    setPinCount: count => { pinXs = Array.from({ length: count }, (_, i) => -.9 + .4 * i); },
    pinKey, pickRig, tensionRig,
    makeKeyProfile: () => ({ dispose() {} }),
    restoreShackle() {},
    resetPicking: () => {
      resetCount++;
      state.pinSet = Array(pinXs.length).fill(false);
      state.pinLifts = Array(pinXs.length).fill(0);
    },
    status: text => { message = text; }, rand,
    ...rules,
    renderPuzzle: () => { renderCount++; },
    updateControls: () => { controlsCount++; },
    setMode: mode => {
      state.mode=mode;
      if(mode==='pin')controller.startPinPuzzle(state.pinSetup.type,state.pinSetup.level);
    },unlimitedTools,
    attemptShackleOpen: () => { openedCount++; },
  });
  return { controller, state, pinKey, pickRig, tensionRig,cues,
    advance(seconds,frameStep=seconds){
      time+=seconds*1000;
      controller.tickPinPuzzle(frameStep,time);
    },
    elapse(seconds){time+=seconds*1000;},
    getPuzzle: () => puzzle, getXs: () => pinXs,
    get counters() { return { resetCount, openedCount, renderCount, controlsCount, message }; } };
}

test('a pin challenge command from another mechanism preserves the requested puzzle and level',()=>{
  const f=fixture();
  f.state.mode='disc';
  f.controller.startPinPuzzle('pinflight',3);
  assert.equal(f.state.mode,'pin');
  assert.deepEqual(f.state.pinSetup,{type:'pinflight',level:3});
  assert.equal(f.getPuzzle().type,'pinflight');
  assert.equal(f.getPuzzle().count,6);
});

test('controller starts each of the 24 pin puzzle variations with synchronized controls', () => {
  const f = fixture();
  for (const [type, settings] of Object.entries(pinPuzzleModes)) {
    for (let level = 1; level <= 3; level++) {
      f.controller.startPinPuzzle(type, level);
      const current = f.getPuzzle();
      assert.equal(current.type, type);
      assert.equal(current.level, level);
      assert.equal(current.count, settings.counts[level - 1]);
      assert.equal(f.getXs().length, current.count);
      assert.equal(f.state.pickTargetX, f.getXs()[current.selected]);
      assert.equal(f.state.picking, true);
      assert.ok(current.count <= 6);
      assert.equal(f.pickRig.visible, true);
      assert.equal(f.pinKey.rig.visible, false);
      assert.equal(f.tensionRig.visible, true);
      assert.equal(f.state.insertTarget, 1);
      assert.ok(f.counters.message.includes(settings.name));
    }
  }
  assert.equal(f.counters.resetCount, 24);
  assert.ok(f.counters.renderCount >= 24);
  assert.ok(f.counters.controlsCount >= 24);
});

test('free inspection derives four to six real pin chambers from difficulty',()=>{
  const f=fixture();
  for(const level of [1,2,3]){
    f.controller.startPinPuzzle('free',level);
    assert.equal(f.getPuzzle(),null);
    assert.equal(f.getXs().length,level+3);
    assert.equal(f.state.picking,true);
    assert.deepEqual(f.state.pinSetup,{type:'free',level});
  }
});

test('controller applies penalties, completion and resets cleanly to free inspection', () => {
  const f = fixture();
  f.controller.startPinPuzzle('sequence', 1);
  const game = f.getPuzzle();
  f.controller.puzzleDamage('Неверная попытка');
  assert.equal(game.picks, Infinity);
  assert.equal(game.failures, 1);
  assert.equal(game.error, true);
  assert.ok(f.counters.message.includes('запас инструментов ∞'));
  f.state.insertP = 1;
  game.values = game.targets.slice();
  assert.equal(f.controller.puzzleComplete(), true);
  assert.equal(game.completed, true);
  assert.equal(f.state.turnTarget, 1);
  assert.equal(f.state.unlockTarget, 1);
  assert.equal(f.controller.puzzleComplete(), false);
  f.controller.startPinPuzzle('free');
  assert.equal(f.getPuzzle(), null);
  assert.equal(f.state.picking, true);
  assert.equal(f.pickRig.visible, true);
  assert.equal(f.pinKey.rig.visible, false);
});

test('pinflight controller advances each physical pin from launch to timed catch', () => {
  const f = fixture();
  f.controller.startPinPuzzle('pinflight', 3);
  f.state.insertP = 1;
  const game = f.getPuzzle();
  assert.equal(game.count, 6);
  assert.equal(f.controller.pinPuzzleAction(), true);
  assert.equal(game.phases[0].phase, 'up');
  f.advance(game.phases[0].up + .005,.04);
  assert.equal(game.phases[0].phase, 'apex');
  assert.deepEqual(f.cues,['window']);
  f.advance(.02);
  assert.deepEqual(f.cues,['window'],'an open catch window only sounds once');
  assert.equal(f.controller.pinPuzzleAction(), true);
  assert.equal(game.phases[0].phase, 'fixed');
  assert.equal(game.fixed[0], true);
  assert.equal(game.motion[0], 1);
  assert.equal(game.selected, 1);
  assert.equal(f.state.pickTargetX, f.getXs()[1]);
  assert.deepEqual(f.cues,['window','fixed']);
});

test('a miss leaves previous catches in place, even when input arrives between frames',()=>{
  const f=fixture();
  f.controller.startPinPuzzle('pinflight',2);
  f.state.insertP=1;
  const game=f.getPuzzle(),[first,second]=game.phases;
  f.controller.pinPuzzleAction();
  f.elapse(first.up+.035);
  assert.equal(f.controller.pinPuzzleAction(),true,'catch uses real time before the next render');
  f.controller.pinPuzzleAction();
  f.elapse(second.up*.5);
  assert.equal(f.controller.pinPuzzleAction(),false);
  assert.match(game.feedback,/Рано/);
  assert.equal(game.fixed[0],true);
  assert.equal(game.motion[0],1);
  f.controller.pinPuzzleAction();
  f.advance(second.up+.01);
  f.elapse(second.window);
  assert.equal(f.controller.pinPuzzleAction(),false);
  assert.match(game.feedback,/Поздно/);
  assert.equal(game.fixed[0],true);
  assert.equal(game.failures,2);
});

test('catch windows get shorter across three difficulties and expire after a delayed frame',()=>{
  const f=fixture();
  f.state.insertP=1;
  const windows=[];
  for(const level of [1,2,3]){
    f.controller.startPinPuzzle('pinflight',level);
    f.state.insertP=1;
    const phase=f.getPuzzle().phases[0];
    windows.push(phase.window);
    f.controller.pinPuzzleAction();
    f.advance(phase.up+phase.window+.01,.04);
    assert.equal(phase.phase,'down','the real-time window expires in spite of a capped physics step');
  }
  assert.ok(windows[0]>windows[1]&&windows[1]>windows[2]);
  assert.deepEqual(f.cues,[],'a skipped window never plays a stale cue');
});

test('timing puzzles navigate horizontally and advance after fixing a pin', () => {
  const f=fixture();
  for(const type of ['tension','resonance']){
    f.controller.startPinPuzzle(type,1);
    f.state.insertP=1;
    const game=f.getPuzzle();
    f.controller.puzzleSelectPin(2);
    assert.equal(game.selected,2,`${type} must permit manual pin selection`);
    assert.equal(f.state.pickTargetX,f.getXs()[2]);
    game.needle=type==='tension'?game.bandCenter:50;
    assert.equal(f.controller.pinPuzzleAction(),true);
    assert.equal(game.fixed[2],true);
    assert.equal(game.selected,3,'selection advances to the next unlocked chamber');
    assert.equal(f.state.pickTargetX,f.getXs()[3]);
    f.controller.puzzleSelectPin(2);
    const picks=game.picks;
    assert.equal(f.controller.pinPuzzleAction(),false,'cannot fix the same pin twice');
    assert.equal(game.picks,picks,'already fixed pin is harmless');
  }
});

test('isolated pin ticker advances timing puzzles and respects pause and deadlines', () => {
  const f = fixture();
  f.controller.startPinPuzzle('tension', 2);
  f.state.insertP = 1;
  const tension = f.getPuzzle();
  f.controller.tickPinPuzzle(.4);
  assert.ok(tension.elapsed >= .4);
  assert.ok(tension.needle >= 0 && tension.needle <= 100);
  f.state.insertTarget = 0;
  const stopped = tension.elapsed;
  f.controller.tickPinPuzzle(2);
  assert.equal(tension.elapsed, stopped);

  f.controller.startPinPuzzle('resonance', 1);
  f.state.insertP = 1;
  const resonance = f.getPuzzle();
  f.controller.tickPinPuzzle(.25);
  assert.ok(resonance.needle >= 4 && resonance.needle <= 96);

  f.controller.startPinPuzzle('springtumblers', 3);
  f.state.insertP = 1;
  const spring = f.getPuzzle();
  f.controller.tickPinPuzzle(15);
  assert.equal(spring.failures, 1);
  assert.equal(spring.picks, Infinity);

  f.controller.startPinPuzzle('symbolpins', 1);
  f.state.insertP = 1;
  const symbols = f.getPuzzle();
  f.controller.tickPinPuzzle(60);
  assert.equal(symbols.expired, true);
  assert.ok(f.counters.message.includes('Время вышло'));
});

test('unlimited playtest tools survive repeated failures and slider stops after an error',()=>{
  const f=fixture();
  f.controller.startPinPuzzle('sequence',1);
  const game=f.getPuzzle();
  for(let i=0;i<12;i++)f.controller.puzzleDamage('Неверная попытка');
  assert.equal(game.picks,Infinity);
  assert.equal(game.failures,12);
  assert.equal(game.over,false);
  f.controller.startPinPuzzle('classic',1);
  const classic=f.getPuzzle();
  classic.selected=0;
  classic.values[0]=5;
  classic.values[1]=7;
  f.controller.puzzleSetSlider(7);
  assert.equal(classic.failures,1,'a failed slider move must stop even with ∞ tools');
});

test('finite tool inventory remains available when testing mode is switched off',()=>{
  const f=fixture({unlimitedTools:false});
  f.controller.startPinPuzzle('sequence',1);
  const game=f.getPuzzle();
  for(let i=0;i<3;i++)f.controller.puzzleDamage('Неверная попытка');
  assert.equal(game.picks,0);
  assert.equal(game.over,true);
});
