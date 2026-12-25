(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.MotionInterpolation=api;
})(globalThis,function () {
  'use strict';
  function createJointAnimator(onFrame, options = {}) {
    const duration=options.durationMs ?? 180;
    const clock=options.clock ?? (()=>performance.now());
    const requestFrame=options.requestFrame ?? (callback=>requestAnimationFrame(callback));
    const cancelFrame=options.cancelFrame ?? (id=>cancelAnimationFrame(id));
    if (!(duration>0)) throw new RangeError('durationMs must be positive');
    let current=null,target=null,frameId=null;
    const motions=new Map();

    function interpolate(time) {
      for (const [name,motion] of motions) {
        const t=Math.max(0,Math.min(1,(time-motion.start)/motion.duration));
        if (t===1) {
          current[name]=motion.to;
          motions.delete(name);
        } else {
          const eased=t*t*(3-2*t);
          current[name]=motion.from+(motion.to-motion.from)*eased;
        }
      }
      return motions.size>0;
    }
    function tick(time) {
      frameId=null;
      const moving=interpolate(time);
      onFrame({...current});
      if(moving) frameId=requestFrame(tick);
    }
    function setTarget(angles, motionDuration=duration) {
      if(!angles || !Object.keys(angles).length ||
          Object.values(angles).some(value=>!Number.isFinite(value)))
        throw new RangeError('Joint angles must be finite');
      if(!Number.isFinite(motionDuration) || motionDuration<=0)
        throw new RangeError('Motion duration must be positive');
      const next={...angles};
      if(current===null) {
        current=next;
        target=next;
        onFrame({...current});
        return;
      }
      const now=clock();
      if(frameId!==null) interpolate(now);
      for (const name of Object.keys(current)) {
        if (!(name in next)) {
          delete current[name];
          motions.delete(name);
        }
      }
      for (const [name,value] of Object.entries(next)) {
        if (!(name in current)) current[name]=value;
        if (target[name]===value) continue;
        if (current[name]===value) motions.delete(name);
        else motions.set(name,{from:current[name],to:value,start:now,duration:motionDuration});
      }
      target=next;
      if(!motions.size) {
        if(frameId!==null) cancelFrame(frameId);
        frameId=null;
        current=next;
        onFrame({...current});
        return;
      }
      if(frameId===null) frameId=requestFrame(tick);
    }
    function retime(names,motionDuration) {
      if(!Array.isArray(names) || !Number.isFinite(motionDuration) || motionDuration<=0)
        throw new RangeError('Motion duration must be positive');
      if(current===null) return;
      const now=clock();
      if(frameId!==null) interpolate(now);
      for(const name of names) {
        const motion=motions.get(name);
        if(!motion) continue;
        const progress=Math.max(0,Math.min(1,(now-motion.start)/motion.duration));
        motion.start=now-progress*motionDuration;
        motion.duration=motionDuration;
      }
      if(!motions.size && frameId!==null) {
        cancelFrame(frameId);
        frameId=null;
        onFrame({...current});
      }
    }
    function reset() {
      if (frameId!==null) cancelFrame(frameId);
      frameId=null;
      motions.clear();
      current=target=null;
    }
    return {setTarget,retime,reset,getCurrent:()=>current===null?null:{...current}};
  }
  return {createJointAnimator};
});
