(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.FlightView=api;
})(globalThis,function () {
  'use strict';

  function createCamera() {
    let following=false,waitingForRebound=false;

    function launch(ball) {
      following=!ball.held && ball.vz>0;
      waitingForRebound=!ball.held && ball.vz<0;
    }
    function reset() {
      const changed=following || waitingForRebound;
      following=false;
      waitingForRebound=false;
      return changed;
    }
    function onImpact() {
      if (!waitingForRebound) return;
      waitingForRebound=false;
      following=true;
    }
    function view(width,height,ball,armView=false) {
      const scale=Math.min(width/2,height/1.26);
      const home=height-0.18*scale;
      // A bounded velocity offset gives the camera lag without frame-rate dependence.
      // Ease the offset to zero at the apex so the ball briefly floats at center.
      const vz=ball.vz;
      const lag=0.18*(vz/Math.hypot(vz,9))*(Math.abs(vz)/Math.hypot(vz,1.25));
      const target=height*(0.5-lag)+ball.z*scale;
      const originY=following && !armView ? Math.max(home,target) : home;
      return {scale,originX:width/2,originY};
    }
    function drawTrail(ctx,ball,center,radius,color,floorY) {
      if (!following || ball.held || Math.abs(ball.vz)<=1) return;
      const speed=Math.hypot(ball.vx,ball.vz);
      const strength=Math.min(1,(Math.abs(ball.vz)-1)/16);
      const dx=-ball.vx/speed, dy=ball.vz/speed;
      const clearance=dy>0 ? (floorY-center.y-radius*.7)/dy : Infinity;
      const length=Math.min(radius*(1+7*strength),clearance);
      if (length<=radius) return;

      ctx.save();
      ctx.translate(center.x,center.y);
      ctx.rotate(Math.atan2(dy,dx));
      const light=ctx.createLinearGradient(0,0,length,0);
      light.addColorStop(0,color);
      light.addColorStop(.45,color+'80');
      light.addColorStop(1,color+'00');
      ctx.fillStyle=light;
      // Nested, translucent tapers soften the edge without a blur filter.
      const opacity=Math.sqrt(strength)*Math.min(1,length/radius-1);
      for (let i=0;i<6;i++) {
        const w=radius*(.96-i*.13);
        ctx.globalAlpha=.12*opacity;
        ctx.beginPath();
        ctx.moveTo(0,-w);
        ctx.bezierCurveTo(length*.3,-w,length*.65,-w*.15,length,0);
        ctx.bezierCurveTo(length*.65,w*.15,length*.3,w,0,w);
        ctx.fill();
      }
      ctx.restore();
    }
    return {launch,reset,onImpact,view,drawTrail,get following(){return following;}};
  }

  function createImpact() {
    let hit=null;
    function start(x,z,speed) {
      if (speed<1) return;
      hit={x,z,age:0,strength:Math.min(1,speed/12)};
    }
    function advance(dt) {
      if (hit && (hit.age+=dt)>=.22) hit=null;
    }
    function draw(ctx,view,radius,color) {
      if (!hit) return 0;
      const {x,z,age,strength}=hit;
      const progress=age/.22;
      const spread=radius*(.8+2.8*(1-(1-progress)**2)*strength);
      ctx.save();
      ctx.strokeStyle=color;
      ctx.lineWidth=Math.max(1,radius*.12);
      ctx.globalAlpha=.42*strength*(1-progress)**2;
      ctx.beginPath();
      ctx.ellipse(view.originX+x*view.scale,view.originY-z*view.scale,
        spread,spread*.18,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
      // Brief compression, then a smaller stretch as the ball leaves the floor.
      const t=Math.min(1,age/.12);
      return strength*.19*Math.cos(t*Math.PI*1.5)*(1-t)**2;
    }
    return {start,advance,draw};
  }

  function createGraffiti(entries=[],makeImage=()=>new Image()) {
    const images=new Map();
    const placements=[];
    for (const entry of entries) {
      if (!entry) continue;
      const {src,heightMm,xMm=0,widthMm}=entry;
      if (typeof src!=='string' || !src.trim() ||
          ![heightMm,xMm,widthMm].every(Number.isFinite) || widthMm<=0) continue;
      if (!images.has(src)) {
        const image=makeImage();
        image.src=src;
        images.set(src,image);
      }
      placements.push({image:images.get(src),heightMm,xMm,widthMm});
    }

    return function drawGraffiti(ctx,{originX,originY,scale},width,height) {
      const pxPerMm=scale/1000;
      for (const {image,heightMm,xMm,widthMm} of placements) {
        if (!image.complete || !image.naturalWidth || !image.naturalHeight) continue;
        const w=widthMm*pxPerMm, h=w*image.naturalHeight/image.naturalWidth;
        const left=originX+xMm*pxPerMm-w/2;
        const top=originY-heightMm*pxPerMm-h/2;
        if (top>=height || top+h<=0 || left>=width || left+w<=0) continue;
        ctx.drawImage(image,left,top,w,h);
      }
    };
  }

  return {createCamera,createImpact,createGraffiti};
});
