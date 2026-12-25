(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.FlightView=api;
})(globalThis,function () {
  'use strict';

  function createCamera() {
    let following=false;

    function launch(ball) {
      following=!ball.held && ball.vz>0;
    }
    function reset() {
      const changed=following;
      following=false;
      return changed;
    }
    function view(width,height,ball) {
      const scale=Math.min(width/2,height/1.26);
      const home=height-0.18*scale;
      // A bounded velocity offset gives the camera lag without frame-rate dependence.
      // Ease the offset to zero at the apex so the ball briefly floats at center.
      const vz=ball.vz;
      const lag=0.18*(vz/Math.hypot(vz,9))*(Math.abs(vz)/Math.hypot(vz,1.25));
      const target=height*(0.5-lag)+ball.z*scale;
      const originY=following ? Math.max(home,target) : home;
      return {scale,originX:width/2,originY};
    }
    function drawTrail(ctx,ball,center,radius,color,floorY) {
      if (!following || ball.held || Math.abs(ball.vz)<=1) return;
      const speed=Math.hypot(ball.vx,ball.vz);
      const strength=Math.min(1,(Math.abs(ball.vz)-1)/16);
      ctx.save();
      ctx.fillStyle=color;
      for (let i=0;i<3;i++) {
        const opacity=Math.min(1,strength*3-i);
        if (opacity<=0) break;
        const distance=radius*(1.5+i*(1+strength));
        const x=center.x-distance*ball.vx/speed;
        const y=center.y+distance*ball.vz/speed;
        const dotRadius=radius*(0.6-i*0.15);
        if (y+dotRadius>floorY) break;
        ctx.globalAlpha=opacity*(0.35-i*0.11);
        ctx.beginPath();
        ctx.arc(x,y,dotRadius,0,2*Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }
    return {launch,reset,view,drawTrail};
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

  return {createCamera,createGraffiti};
});
