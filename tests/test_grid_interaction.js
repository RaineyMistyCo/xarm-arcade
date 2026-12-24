const assert = require('node:assert/strict');
const {attachDragSelection,pointerToLevels} = require('../src/grid_interaction');

const first={left:100,right:110,top:200,bottom:210};
const last={left:290,right:300,top:390,bottom:400};
assert.deepEqual(pointerToLevels(105,205,first,last,20),{j2:0,j3:19});
assert.deepEqual(pointerToLevels(295,395,first,last,20),{j2:19,j3:0});
assert.deepEqual(pointerToLevels(200,300,first,last,20),{j2:9.5,j3:9.5});
assert.deepEqual(pointerToLevels(0,500,first,last,20),{j2:19,j3:19});

const cells = [0, 1].map(j3 => ({
  dataset: {j2:'4', j3:String(j3)},
  closest(selector) { return selector === '.cell' ? this : null; }
}));
const handlers = new Map();
let captured = null;
const matrix = {
  contains: cell => cells.includes(cell),
  addEventListener: (name, fn) => handlers.set(name, fn),
  removeEventListener: name => handlers.delete(name),
  setPointerCapture: id => { captured = id; },
  hasPointerCapture: id => captured === id,
  releasePointerCapture: id => { if (captured === id) captured = null; }
};
const selected = [];
attachDragSelection(matrix, (j2,j3) => selected.push([j2,j3]),
  x => cells[x] || null);
const fire = (name,x,button=0,buttons=1,pointerType='mouse',pointerId=7) => {
  let prevented=false;
  handlers.get(name)({pointerId,pointerType,button,buttons,clientX:x,clientY:0,
    isPrimary:true,preventDefault:()=>{prevented=true;}});
  return prevented;
};

fire('pointerdown',0,2,2);
assert.deepEqual(selected,[]);
fire('pointerdown',0);
assert.deepEqual(selected,[[4,0]]);
assert.equal(captured,7);
fire('pointermove',1);
fire('pointermove',1);
fire('pointermove',9);
assert.deepEqual(selected,[[4,0],[4,1]]);
fire('pointerup',9,0,0);
assert.equal(captured,null);
fire('pointermove',0);
assert.deepEqual(selected,[[4,0],[4,1]]);
fire('pointerdown',0);
fire('pointermove',1,0,0);
assert.equal(captured,null);
assert.deepEqual(selected,[[4,0],[4,1],[4,0]]);
assert.equal(fire('pointerdown',0,0,1,'touch',8),true);
assert.equal(captured,8);
fire('pointermove',1,0,0,'touch',8);
fire('pointerup',1,0,0,'touch',8);
assert.equal(captured,null);
assert.deepEqual(selected,[[4,0],[4,1],[4,0],[4,0],[4,1]]);

const surfaceHandlers=new Map(),taps=[],drags=[],holds=[];
const surface={...matrix,
  getBoundingClientRect:()=>({left:0,right:20,top:0,bottom:20}),
  addEventListener:(name,fn)=>surfaceHandlers.set(name,fn),
  removeEventListener:name=>surfaceHandlers.delete(name)};
attachDragSelection(surface,(j2,j3)=>taps.push([j2,j3]),
  x=>x===0 ? cells[0] : null,event=>drags.push([event.type,event.clientX]),
  (active,event)=>holds.push([active,event.type]));
function surfaceFire(type,x,pointerType='touch') {
  surfaceHandlers.get(type)({type,pointerId:9,pointerType,button:0,buttons:1,
    clientX:x,clientY:0,isPrimary:true,preventDefault:()=>{}});
}
surfaceFire('pointerdown',0);
surfaceFire('pointermove',8);
surfaceFire('pointermove',15);
surfaceFire('pointerup',15);
assert.deepEqual(taps,[[4,0]]);
assert.deepEqual(drags,[['pointermove',8],['pointermove',15],['pointerup',15]]);
assert.deepEqual(holds,[[true,'pointerdown'],[false,'pointerup']]);
surfaceFire('pointerdown',5);
assert.deepEqual(drags.at(-1),['pointerdown',5]);
surfaceFire('pointercancel',5);
assert.deepEqual(holds.at(-1),[false,'pointercancel']);
console.log('Grid drag selection OK');
