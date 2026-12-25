(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.BallPhysics=api;
})(globalThis,function () {
  'use strict';
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

  function createBallPhysics(options={}) {
    const radius=options.radius??0.035;
    let minX=options.minX??-1;
    let maxX=options.maxX??1;
    const magnetRange=options.magnetRange??0.14;
    const attachRange=options.attachRange??0.075;
    const floorBreakDepth=options.floorBreakDepth??0.08;
    if (!(radius>0) || !(minX+2*radius<maxX) ||
        !(attachRange>0 && attachRange<magnetRange) || !(floorBreakDepth>=0))
      throw new RangeError('Invalid ball physics dimensions');

    const state={
      x:options.x??0.3,z:options.z??radius,
      vx:options.vx??0,vz:options.vz??0,
      radius,held:false,magnet:false,attracted:false,peakHeight:0
    };
    function surfaceAt(x) {
      const cornerRadius=0.08;
      const leftDistance=x-minX,rightDistance=maxX-x;
      const distance=Math.min(leftDistance,rightDistance);
      if (distance<cornerRadius) {
        const t=1-clamp(distance/cornerRadius,0,1);
        const root=Math.sqrt(Math.max(0,1-t*t));
        const direction=leftDistance<rightDistance ? -1 : 1;
        return {height:cornerRadius*(1-root),slope:direction*t/Math.max(root,0.001)};
      }
      return {height:0,slope:0};
    }
    function groundHeight(x) {return surfaceAt(x).height;}
    function setBounds(left,right) {
      if (!Number.isFinite(left) || !Number.isFinite(right) || left+2*radius>=right)
        throw new RangeError('Invalid ball field bounds');
      if (left===minX && right===maxX) return;
      minX=left;maxX=right;
      state.x=clamp(state.x,minX+radius,maxX-radius);
      state.z=Math.max(state.z,groundHeight(state.x)+radius);
    }
    function targetPoint(tcp) {
      if (!tcp || !Number.isFinite(tcp[0]) || !Number.isFinite(tcp[2])) return null;
      const x=clamp(tcp[0],minX+radius,maxX-radius);
      return {x,z:Math.max(groundHeight(x)+radius,tcp[2])};
    }
    function attach(target,velocity) {
      state.held=true;
      state.x=target.x;
      state.z=target.z;
      state.vx=velocity?.x??0;
      state.vz=velocity?.z??0;
    }
    function validVelocity(velocity) {
      const x=velocity?.x,z=velocity?.z;
      return Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x,z)<=300 ? {x,z} : {x:0,z:0};
    }
    function setMagnet(active,tcp,velocity={x:0,z:0}) {
      if (!active) {
        if (state.held) {
          const release=validVelocity(velocity);
          state.vx=release.x;
          state.vz=release.z;
        }
        state.held=false;
        state.magnet=false;
        return 'released';
      }
      state.magnet=true;
      const target=targetPoint(tcp);
      if (!state.held && target && tcp[2]>=-floorBreakDepth &&
          Math.hypot(target.x-state.x,target.z-state.z)<=attachRange)
        attach(target,velocity);
      return state.held ? 'held' : 'attracting';
    }
    function step(dt,tcp,velocity={x:0,z:0},tilt=0) {
      if (!Number.isFinite(dt) || dt<=0) return state;
      state.attracted=false;
      const elapsed=Math.min(dt,0.05);
      const count=Math.max(1,Math.ceil(elapsed/(1/120)));
      const h=elapsed/count;
      const target=targetPoint(tcp);
      const roll=Number.isFinite(tilt) ? clamp(tilt,-1,1) : 0;
      for (let i=0;i<count;i++) {
        if (state.held && target && tcp[2]<-floorBreakDepth) {
          state.held=false;
          state.z=groundHeight(state.x)+radius;
          state.vx=validVelocity(velocity).x;
          state.vz=0;
        }
        if (state.held && target) {
          attach(target,velocity);
          continue;
        }
        if (state.held && !target) state.held=false;
        if (state.magnet && target && tcp[2]>=-floorBreakDepth) {
          const dx=target.x-state.x,dz=target.z-state.z;
          const distance=Math.hypot(dx,dz);
          if (distance<=attachRange) {
            attach(target,velocity);
            continue;
          }
          if (distance<magnetRange) {
            state.attracted=true;
            const proximity=1-distance/magnetRange;
            const acceleration=1400*proximity**4;
            state.vx+=acceleration*dx/distance*h;
            state.vz+=acceleration*dz/distance*h;
          }
        }
        // Held balls already skipped this step. Keep rolling while the magnet searches.
        // Ground friction balances full tilt at about 1.2 m/s.
        if (roll && state.z<=groundHeight(state.x)+radius+1e-6 && Math.abs(state.vz)<0.01)
          state.vx+=roll*3.75*h;
        state.vz-=9.81*h;
        state.vx*=Math.exp(-0.12*h);
        state.x+=state.vx*h;
        state.z+=state.vz*h;
        if (state.x<minX+radius) {
          state.x=minX+radius;
          state.vx=Math.abs(state.vx)*0.78;
        } else if (state.x>maxX-radius) {
          state.x=maxX-radius;
          state.vx=-Math.abs(state.vx)*0.78;
        }
        const surface=surfaceAt(state.x);
        if (state.z<surface.height+radius) {
          state.z=surface.height+radius;
          const normalLength=Math.hypot(surface.slope,1);
          const nx=-surface.slope/normalLength,nz=1/normalLength;
          const normalSpeed=state.vx*nx+state.vz*nz;
          if (normalSpeed<0) {
            const bounce=normalSpeed< -0.25 ? 0.62 : 0;
            if (bounce) options.onImpact?.(state.x,surface.height,-normalSpeed);
            state.vx-=(1+bounce)*normalSpeed*nx;
            state.vz-=(1+bounce)*normalSpeed*nz;
          }
          state.vx*=Math.exp(-3*h);
        }
      }
      if (!state.held && !state.attracted)
        state.peakHeight=Math.max(state.peakHeight,state.z-radius);
      return state;
    }
    return {state,step,setMagnet,setBounds,groundHeight,magnetRange,
      get minX() {return minX;},get maxX() {return maxX;}};
  }
  return {createBallPhysics};
});
