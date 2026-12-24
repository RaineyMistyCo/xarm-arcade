const assert=require('node:assert/strict');
const {attachWheelSelection}=require('../src/j5_wheel');
const elements=Array.from({length:3},()=>({
  listeners:new Map(),
  addEventListener(name,fn){this.listeners.set(name,fn);},
  removeEventListener(name){this.listeners.delete(name);}
}));
let level=null,prevented=false;
const detach=attachWheelSelection(elements,{
  count:20,homeLevel:10,getLevel:()=>level,setLevel:value=>{level=value;}
});
function wheel(element,deltaY,extras={}) {
  prevented=false;
  element.listeners.get('wheel')({
    deltaY,deltaX:0,deltaMode:0,ctrlKey:false,
    preventDefault(){prevented=true;},...extras
  });
}
wheel(elements[0],100);
assert.equal(level,9);
assert.equal(prevented,true);
wheel(elements[1],-100);
assert.equal(level,10);
for(let i=0;i<4;i++) wheel(elements[2],25);
assert.equal(level,9);
wheel(elements[0],100,{ctrlKey:true});
assert.equal(level,9);
assert.equal(prevented,false);
for(let i=0;i<30;i++) wheel(elements[0],-100);
assert.equal(level,19);
for(let i=0;i<30;i++) wheel(elements[1],100);
assert.equal(level,0);
detach();
assert.equal(elements[0].listeners.has('wheel'),false);
console.log('J5 wheel selection OK');
