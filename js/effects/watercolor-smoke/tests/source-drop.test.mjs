import test from 'node:test';
import assert from 'node:assert/strict';
import { createSourceDrop } from '../source-drop.js';

test('impact happens once at contact, including when a frame crosses the contact time', () => {
  let impacts = 0,
    ends = 0,
    pose;
  const drop = createSourceDrop({
    onPose: (...value) => {
      pose = value;
    },
    onImpact: () => impacts++,
    onEnd: () => ends++,
  });
  drop.play();
  assert.equal(drop.active, true);
  assert.ok(pose[0] > 0);
  drop.step(0.4);
  assert.equal(impacts, 0);
  drop.step(0.2);
  assert.equal(impacts, 1);
  drop.step(2);
  assert.equal(impacts, 1);
  assert.equal(ends, 1);
  assert.equal(drop.active, false);
  assert.deepEqual(pose, [0, 0, 1]);
});

test('cancel prevents impact and a fresh drop can run again', () => {
  let impacts = 0;
  const drop = createSourceDrop({
    onPose() {},
    onImpact() {
      impacts++;
    },
  });
  drop.play();
  drop.step(0.2);
  drop.cancel();
  drop.step(2);
  assert.equal(impacts, 0);
  drop.play();
  drop.step(2);
  drop.step(2);
  assert.equal(impacts, 1);
  assert.throws(() => drop.step(-1), RangeError);
});
