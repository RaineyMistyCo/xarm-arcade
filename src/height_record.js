(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.HeightRecord=api;
})(globalThis,function () {
  'use strict';

  function medalFor(mm,previousMm) {
    if (mm<=1200) return null;
    if (mm>previousMm) return 'gold';
    if (mm*10>=previousMm*8) return 'silver';
    if (mm*10>=previousMm*6) return 'bronze';
    return null;
  }

  function createHeightRecord(options={}) {
    const holdMs=options.holdMs??4000;
    let flight=null,badge=null;

    function startThrow(ball) {
      badge=null;
      // Freeze the comparison before the physics loop updates the live record.
      flight=ball.vz===0 ? null : {
        previousMm:Math.round(ball.peakHeight*1000),peakMm:0,
        waitingForRebound:ball.vz<0
      };
    }

    function update(time,ball) {
      const currentMm=Math.max(0,Math.round((ball.z-ball.radius)*1000));
      const bestMm=Math.max(0,Math.round(ball.peakHeight*1000));
      if (flight) {
        // A downward release starts its first ascent after hitting the floor.
        if (ball.vz>0) flight.waitingForRebound=false;
        if (!flight.waitingForRebound && !ball.held && !ball.attracted) {
          flight.peakMm=Math.max(flight.peakMm,currentMm);
          const medal=medalFor(flight.peakMm,flight.previousMm);
          if (medal) badge={medal,mm:flight.peakMm,hideAt:Infinity};
        }
        // End at the first apex, on capture, or if the ball settles without rising.
        if (ball.held || ball.attracted || ball.vz===0 ||
            (!flight.waitingForRebound && ball.vz<0)) {
          if (badge) badge.hideAt=time+holdMs;
          flight=null;
        }
      }
      if (badge && time>=badge.hideAt) badge=null;
      return {currentMm,bestMm,badgeMm:badge?.mm??null,medal:badge?.medal??null};
    }

    function reset() {
      flight=null;
      badge=null;
    }
    return {startThrow,update,reset};
  }

  return {createHeightRecord};
});
