(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.J5Wheel=api;
})(globalThis,function () {
  'use strict';
  function attachWheelSelection(elements, options) {
    const {count,homeLevel,getLevel,setLevel}=options;
    if (!Number.isInteger(count) || count<2 || !Number.isInteger(homeLevel) ||
        homeLevel<0 || homeLevel>=count) throw new RangeError('Invalid J5 wheel configuration');
    let remainder=0;
    function onWheel(event) {
      if (event.ctrlKey || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return;
      event.preventDefault();
      const units=event.deltaY/(event.deltaMode===1?3:event.deltaMode===2?1:100);
      if (!Number.isFinite(units) || units===0) return;
      options.onInput?.();
      if (remainder && Math.sign(remainder)!==Math.sign(units)) remainder=0;
      remainder+=units;
      const steps=Math.trunc(remainder);
      if (!steps) return;
      remainder-=steps;
      const current=getLevel();
      const start=current===null ? homeLevel : current;
      const next=Math.max(0,Math.min(count-1,start-steps));
      if (next!==current) setLevel(next);
    }
    for(const element of elements) element.addEventListener('wheel',onWheel,{passive:false});
    return () => {
      for(const element of elements) element.removeEventListener('wheel',onWheel);
    };
  }
  return {attachWheelSelection};
});
