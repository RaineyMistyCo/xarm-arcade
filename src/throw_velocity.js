(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.ThrowVelocity=api;
})(globalThis,function () {
  'use strict';

  function createThrowVelocitySampler() {
    const samples=[];
    const zero=()=>({x:0,z:0});
    function reset() {samples.length=0;}
    function push(time,x,z) {
      if (![time,x,z].every(Number.isFinite)) return false;
      const last=samples[samples.length-1];
      if (last) {
        const dt=(time-last.time)/1000;
        if (dt<=0) return false;
        if (dt>0.1) reset();
        else if (dt<0.004) return false;
        else if (Math.hypot(x-last.x,z-last.z)/dt>300) {
          reset();
          samples.push({time,x,z});
          return false;
        }
      }
      samples.push({time,x,z});
      while (samples.length>4 || time-samples[0].time>0.12*1000) samples.shift();
      return true;
    }
    function velocity(time) {
      if (!Number.isFinite(time) || samples.length<2) return zero();
      const first=samples[0],last=samples[samples.length-1];
      if (time<last.time || time-last.time>80) return zero();
      const dt=(last.time-first.time)/1000;
      if (dt<=0) return zero();
      const x=(last.x-first.x)/dt,z=(last.z-first.z)/dt;
      return Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x,z)<=300 ? {x,z} : zero();
    }
    return {reset,push,velocity};
  }
  return {createThrowVelocitySampler};
});
