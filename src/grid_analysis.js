(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.GridAnalysis=api;
})(globalThis,function () {
  'use strict';
  function createGridAnalysis(simulator, selfCollision, collisionData) {
    const count=simulator.count;
    const cache=new Map();
    function forJ5(j5) {
      if (!cache.has(j5)) {
        const metrics=Array.from({length:count*count},(_,index)=>{
          const j2=Math.floor(index/count),j3=index%count;
          const pose=j5===null
            ? simulator.poseRadians({
              joint2:simulator.levelAngle(2,j2),
              joint3:simulator.levelAngle(3,j3)
            })
            : simulator.pose({j2,j3,j5});
          return {lowest:pose.minMovingZ,
            contacts:selfCollision.findContacts(pose.parts,collisionData)};
        });
        cache.set(j5,metrics);
      }
      return cache.get(j5);
    }
    return {forJ5};
  }
  return {createGridAnalysis};
});
