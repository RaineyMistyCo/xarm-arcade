(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.Trajectory=api;
})(globalThis,function () {
  'use strict';

  function createTrajectory(options={}) {
    const minDistance=options.minDistance ?? 0;
    if (!(minDistance>=0)) throw new RangeError('minDistance must be nonnegative');
    const segments=[];
    let enabled=false;

    function validPoint(point) {
      return Array.isArray(point) && point.length>=3 &&
        Number.isFinite(point[0]) && Number.isFinite(point[2]);
    }
    function record(point) {
      if (!enabled || !validPoint(point)) return false;
      const sample=[point[0],point[2]];
      if (!segments.length) {
        segments.push([sample]);
        return true;
      }
      const segment=segments.at(-1);
      const last=segment.at(-1);
      const distance=Math.hypot(sample[0]-last[0],sample[1]-last[1]);
      if (distance===0 || distance<minDistance)
        return false;
      segment.push(sample);
      return true;
    }
    function enable(point) {
      if (enabled) return;
      enabled=true;
      if (validPoint(point)) segments.push([[point[0],point[2]]]);
    }
    function disable() { enabled=false; }
    function clear(point) {
      segments.length=0;
      if (enabled && validPoint(point)) segments.push([[point[0],point[2]]]);
    }
    return {enable,disable,clear,record,get enabled(){return enabled;},get segments(){return segments;}};
  }
  return {createTrajectory};
});
