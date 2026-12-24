const assert=require('node:assert/strict');
const {createJointAnimator}=require('../src/motion_interpolation');
let time=0,nextId=1;
const queued=new Map(),frames=[];
const animator=createJointAnimator(angles=>frames.push({...angles}),{
  durationMs:180,
  clock:()=>time,
  requestFrame:callback=>{const id=nextId++;queued.set(id,callback);return id;},
  cancelFrame:id=>queued.delete(id)
});
function frame(at) {
  time=at;
  const [id,callback]=queued.entries().next().value;
  queued.delete(id);
  callback(time);
}
animator.setTarget({joint2:0,joint3:0,joint5:0});
assert.equal(frames.length,1);
assert.equal(queued.size,0);
animator.setTarget({joint2:2,joint3:0,joint5:0});
assert.equal(queued.size,1);
frame(90);
assert.equal(frames.at(-1).joint2,1);
animator.setTarget({joint2:4,joint3:0,joint5:0});
assert.equal(animator.getCurrent().joint2,1);
assert.equal(queued.size,1);
frame(180);
assert.equal(frames.at(-1).joint2,2.5);
frame(270);
assert.equal(frames.at(-1).joint2,4);
assert.equal(queued.size,0);
animator.setTarget({joint2:6,joint3:0,joint5:0});
frame(360);
assert.equal(frames.at(-1).joint2,5);
animator.setTarget({joint2:6,joint3:0,joint5:1});
frame(450);
assert.equal(frames.at(-1).joint2,6);
assert.equal(frames.at(-1).joint5,0.5);
frame(540);
assert.equal(frames.at(-1).joint5,1);
animator.setTarget({joint2:8,joint3:0,joint5:1},360);
frame(630);
assert.equal(frames.at(-1).joint2,6.3125);
animator.retime(['joint2'],90);
frame(697.5);
assert.equal(frames.at(-1).joint2,8);
assert.throws(()=>animator.retime(['joint2'],0),RangeError);
assert.throws(()=>animator.setTarget({joint2:NaN}),RangeError);
console.log('Joint animation interpolation and retargeting OK');
