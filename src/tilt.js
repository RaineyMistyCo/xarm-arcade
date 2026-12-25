(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.Tilt=api;
})(globalThis,function () {
  'use strict';

  const rad=Math.PI/180;
  const deadZone=15,fullTilt=50;
  // Project gravity onto the screen's horizontal axis, including landscape.
  function fromGravity(right,down,angle) {
    const slope=right*Math.cos(angle*rad)+down*Math.sin(angle*rad);
    const degrees=Math.asin(Math.min(1,Math.abs(slope)))/rad;
    if (degrees<=deadZone) return 0;
    const t=Math.min(1,(degrees-deadZone)/(fullTilt-deadZone));
    // Retain fine control near level and put most of the gain at steep angles.
    return Math.sign(slope)*t*(0.25+0.75*t);
  }

  function response(beta,gamma,angle) {
    if (![beta,gamma,angle].every(Number.isFinite)) return 0;
    return fromGravity(Math.sin(gamma*rad)*Math.cos(beta*rad),Math.sin(beta*rad),angle);
  }

  function createReader(win,button) {
    const orientation=win.DeviceOrientationEvent;
    const motion=win.DeviceMotionEvent;
    if (!orientation && !motion) return ()=>0;
    const iphone=/iPhone|iPod/.test(win.navigator?.userAgent ?? '');
    const sensors=iphone ? [motion,orientation] : [orientation,motion];
    const permission=sensors.find(api=>typeof api?.requestPermission==='function');
    let value=0,receiving=false,listening=false,lastPrimary=-Infinity;
    const angle=()=>win.screen?.orientation?.angle ?? win.orientation ?? 0;

    function sample(next) {
      value=next;
      if (!receiving && button) button.hidden=true;
      receiving=true;
    }
    function listen() {
      if (listening) return;
      listening=true;
      win.addEventListener('deviceorientation',({beta,gamma})=>{
        if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
        if (iphone && Date.now()-lastPrimary<500) return;
        if (!iphone) lastPrimary=Date.now();
        sample(response(beta,gamma,angle()));
      });
      // iPhone exposes gravity directly after subtracting user acceleration.
      // Its direction must stay stable even when the screen passes vertical.
      win.addEventListener('devicemotion',({accelerationIncludingGravity:g,acceleration:a})=>{
        if ((!iphone && Date.now()-lastPrimary<500) || !g ||
            ![g.x,g.y,g.z].every(Number.isFinite)) return;
        const x=g.x-(a?.x??0), y=g.y-(a?.y??0), z=g.z-(a?.z??0);
        const length=Math.hypot(x,y,z);
        if (!Number.isFinite(length) || length<7 || length>13) return;
        if (iphone) lastPrimary=Date.now();
        const scale=(iphone || z<0 ? -1 : 1)/length;
        const next=fromGravity(-x*scale,y*scale,angle());
        sample(next===0 ? 0 : value+(next-value)*0.2);
      });
      win.document.addEventListener('visibilitychange',()=>{
        value=0;
        lastPrimary=-Infinity;
      });
    }

    function showRetry(reason) {
      if (!button || receiving) return;
      button.dataset.error=reason;
      button.hidden=false;
    }

    function firstGesture() {
      win.removeEventListener('touchend',firstGesture,true);
      win.removeEventListener('click',firstGesture,true);
      return enable(false);
    }

    async function enable(onLoad) {
      if (button) button.disabled=true;
      try {
        if (permission && await permission.requestPermission()!=='granted') {
          showRetry('denied');
          return;
        }
        if (button) delete button.dataset.error;
        listen();
        if (permission || win.navigator?.maxTouchPoints)
          win.setTimeout(()=>showRetry('unavailable'),2000);
      } catch (error) {
        // Safari can reuse an existing grant on load, but a prompt needs a gesture.
        if (onLoad && error.name==='NotAllowedError') {
          win.addEventListener('touchend',firstGesture,{capture:true,passive:true});
          win.addEventListener('click',firstGesture,true);
        } else showRetry('unavailable');
      } finally {
        if (button) button.disabled=false;
      }
    }
    button?.addEventListener('click',()=>enable(false));
    enable(true);
    return ()=>value;
  }

  return {response,createReader};
});
