const assert = require('node:assert/strict');
const model = require('../data/model_data');
const sim = require('../src/simulator').createSimulator(model);

assert.equal(sim.count, 20);
assert.equal(sim.pointNumber(0, 19), 20);
assert.equal(sim.pointNumber(19, 0), 381);
assert.equal(sim.shownLevel(0), 19);
assert.equal(sim.shownLevel(19), 0);
assert.ok(sim.levelAngle(5, 0) > sim.levelAngle(5, 19));

const selected = sim.fromPoint(211, 15);
assert.deepEqual(selected.levels, {j2:10, j3:10, j5:15});
assert.deepEqual(selected.displayedLevels, {J2:9, J3:9, J5:15});
assert.ok(Math.abs(selected.j5Height - 0.640775284301241) < 1e-10);
assert.ok(Math.abs(selected.tcpHeight - 0.8777624503726827) < 1e-10);
assert.equal(selected.parts.length > 0, true);
const home = sim.poseRadians();
assert.equal(home.point, null);
assert.equal(home.levels, null);
assert.deepEqual(home.radians, {joint1:0,joint2:0,joint3:0,joint4:0,joint5:0,joint6:0});
assert.ok(Number.isFinite(home.j5Height));
const samePose = sim.poseRadians({
  joint2:sim.levelAngle(2,10),
  joint3:sim.levelAngle(3,10),
  joint5:sim.levelAngle(5,15)
}, {includeParts:false});
assert.ok(Math.abs(samePose.j5Height-selected.j5Height)<1e-10);
assert.ok(Math.abs(samePose.minMovingZ-selected.minMovingZ)<1e-10);
assert.throws(() => sim.poseRadians({joint2:NaN}), RangeError);

const sweep = sim.sweep(15);
assert.equal(sweep.length, 400);
assert.equal(sweep[0].point, 1);
assert.equal(sweep[399].point, 400);
assert.equal('parts' in sweep[0], false);
assert.throws(() => sim.fromPoint(0), RangeError);
assert.throws(() => sim.pose({j2:20,j3:0,j5:0}), RangeError);
console.log('Simulator mapping and experiment API OK');
