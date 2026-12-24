const assert=require('node:assert/strict');
const {createHeightRecord}=require('../src/height_record');

const record=createHeightRecord();
const ball=(mm,vz,bestMm)=>({z:0.035+mm/1000,radius:0.035,vz,
  peakHeight:bestMm/1000,held:false,magnet:false});

assert.equal(record.update(0,ball(1199,2,1199)).badgeMm,null);
assert.equal(record.update(100,ball(1200,2,1200)).badgeMm,1200);
assert.equal(record.update(200,ball(1450,1,1450)).badgeMm,1450);
const peak=record.update(300,ball(1498,-0.1,1500));
assert.equal(peak.badgeMm,peak.bestMm);
assert.equal(peak.badgeMm,1500);
assert.equal(record.update(2699,ball(100,0,1500)).badgeMm,1500);
assert.equal(record.update(2700,ball(100,0,1500)).badgeMm,null);
assert.equal(record.update(2800,ball(1499,1,1500)).badgeMm,null);
assert.equal(record.update(2900,ball(1501,1,1501)).badgeMm,1501);

console.log('Height record threshold, live count, peak freeze, and hold OK');
