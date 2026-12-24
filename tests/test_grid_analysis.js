const assert=require('node:assert/strict');
const simulator=require('../src/simulator').createSimulator(require('../data/model_data'));
const collision=require('../src/self_collision');
const data=require('../data/collision_data');
const grid=require('../src/grid_analysis').createGridAnalysis(simulator,collision,data);

for(const j5 of [null,15]) {
  const metrics=grid.forJ5(j5);
  assert.equal(metrics.length,400);
  assert.equal(grid.forJ5(j5),metrics);
  for(let index=0;index<400;index++) {
    const j2=Math.floor(index/20),j3=index%20;
    const pose=j5===null
      ? simulator.poseRadians({joint2:simulator.levelAngle(2,j2),
        joint3:simulator.levelAngle(3,j3)})
      : simulator.pose({j2,j3,j5});
    assert.equal(metrics[index].lowest,pose.minMovingZ);
    assert.deepEqual(metrics[index].contacts,collision.findContacts(pose.parts,data));
  }
}
console.log('Grid classification unchanged after extraction');
