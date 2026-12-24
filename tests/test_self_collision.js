const assert=require('node:assert/strict');
const {findContacts}=require('../src/self_collision');
const names=['base','link1','link2','link3','link4','link5','link6'];
const cube=[];
for(const x of [-0.1,0.1])
  for(const y of [-0.1,0.1])
    for(const z of [-0.1,0.1]) cube.push([x,y,z]);
const data={hulls:Object.fromEntries(names.map(name=>[name,[cube]]))};
function parts(offsets) {
  return names.map((name,i)=>({name,origin:[offsets[i],0,0],quat:[1,0,0,0]}));
}
assert.deepEqual(findContacts(parts([0,5,0.15,15,20,25,30]),data),
  [['base','link2']]);
assert.deepEqual(findContacts(parts([0,0.15,10,15,20,25,30]),data),[]);
assert.deepEqual(findContacts(parts([0,5,10,15,20,25,30]),data),[]);

const model=require('../data/model_data');
const sim=require('../src/simulator').createSimulator(model);
const collision=require('../data/collision_data');
assert.ok(Array.isArray(findContacts(sim.poseRadians().parts,collision)));
console.log('Convex collision mesh narrow phase OK');
