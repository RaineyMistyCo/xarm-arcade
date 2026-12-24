(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.Tilt=api;
})(globalThis,function () {
  'use strict';

  // Project gravity onto the screen's horizontal axis, including landscape.
  function response(beta,gamma,angle) {
    if (![beta,gamma,angle].every(Number.isFinite)) return 0;
    const rad=Math.PI/180;
    const right=Math.sin(gamma*rad)*Math.cos(beta*rad);
    const down=Math.sin(beta*rad);
    const slope=right*Math.cos(angle*rad)+down*Math.sin(angle*rad);
    const degrees=Math.asin(Math.min(1,Math.abs(slope)))/rad;
    const amount=Math.min(1,Math.max(0,(degrees-5)/23));
    return Math.sign(slope)*amount*amount;
  }

  function createReader(win) {
    const sensor=win.DeviceOrientationEvent;
    if (!sensor || !win.navigator.maxTouchPoints) return ()=>0;
    let value=0;
    function listen() {
      win.addEventListener('deviceorientation',event=>{
        const angle=win.screen.orientation?.angle ?? win.orientation ?? 0;
        value=response(event.beta,event.gamma,angle);
      });
      win.document.addEventListener('visibilitychange',()=>{value=0;});
    }
    if (typeof sensor.requestPermission==='function') {
      // Touch release gives browsers requiring permission a user gesture.
      win.addEventListener('pointerup',async ()=>{
        try {
          if (await sensor.requestPermission()==='granted') listen();
        } catch {
          // Sensor access is optional. Grid controls remain available.
        }
      },{capture:true,once:true});
    } else listen();
    return ()=>value;
  }

  return {response,createReader};
});
