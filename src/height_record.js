(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.HeightRecord=api;
})(globalThis,function () {
  'use strict';

  function createHeightRecord(options={}) {
    const thresholdMm=options.thresholdMm??1200;
    const holdMs=options.holdMs??2400;
    let finishedMm=0,celebration=null;

    function update(time,ball) {
      const currentMm=Math.max(0,Math.round((ball.z-ball.radius)*1000));
      const bestMm=Math.max(0,Math.round(ball.peakHeight*1000));
      const rising=!ball.held && !ball.magnet && ball.vz>0;
      if (rising && currentMm>=thresholdMm && currentMm>finishedMm &&
          (!celebration || celebration.hideAt!==null)) {
        celebration={mm:bestMm,hideAt:null};
      }
      if (celebration) {
        if (celebration.hideAt===null) {
          celebration.mm=Math.max(celebration.mm,bestMm);
          if (!rising) {
            celebration.hideAt=time+holdMs;
            finishedMm=celebration.mm;
          }
        }
        if (celebration.hideAt!==null && time>=celebration.hideAt)
          celebration=null;
      }
      return {currentMm,bestMm,badgeMm:celebration?.mm??null};
    }

    return {update};
  }

  return {createHeightRecord};
});
