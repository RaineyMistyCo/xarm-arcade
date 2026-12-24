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
      // Translate the world vertically, keeping the playfield width unchanged.
      const originY=following ? Math.max(home,height*0.54+ball.z*scale) : home;
      return {scale,originX:width/2,originY};
    }
    return {launch,reset,view};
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
