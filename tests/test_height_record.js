const assert=require('node:assert/strict');
const test=require('node:test');
const {createHeightRecord}=require('../src/height_record');

const ball=(mm,vz,bestMm)=>({z:0.035+mm/1000,radius:0.035,vz,
  peakHeight:bestMm/1000,held:false,magnet:false});

test('all medals require more than 1200 mm, without suppressing records',()=>{
  for (const [previous,medal] of [[0,'gold'],[1300,'silver'],[2000,'bronze']]) {
    const record=createHeightRecord();
    record.startThrow(ball(0,2,previous));
    for (const mm of [1199,1200,1201]) {
      const best=Math.max(previous,mm);
      const result=record.update(mm,ball(mm,1,best));
      assert.equal(result.bestMm,best);
      assert.equal(result.medal,mm===1201 ? medal : null);
      assert.equal(result.badgeMm,mm===1201 ? mm : null);
    }
  }
});

test('a single ascent upgrades at 60%, 80% and strictly above the old record',()=>{
  const record=createHeightRecord();
  record.startThrow(ball(0,2,2500));
  for (const [mm,medal] of [[1499,null],[1500,'bronze'],[1750,'bronze'],[1999,'bronze'],
      [2000,'silver'],[2500,'silver'],[2501,'gold'],[2630,'gold']]) {
    const result=record.update(mm,ball(mm,1,Math.max(mm,2500)));
    assert.equal(result.medal,medal);
    assert.equal(result.badgeMm,medal ? mm : null);
  }
});

test('lower throws show their own peak, freeze for four seconds and ignore bounces',()=>{
  for (const [mm,medal] of [[1201,'bronze'],[1800,'silver'],[2100,'gold']]) {
    const record=createHeightRecord();
    const best=Math.max(2000,mm);
    record.startThrow(ball(0,2,2000));
    record.update(100,ball(mm,1,best));
    const peak=record.update(300,ball(mm-2,-0.1,best));
    assert.equal(peak.medal,medal);
    assert.equal(peak.bestMm,best);
    assert.equal(peak.badgeMm,mm);
    assert.equal(record.update(4299,ball(300,1,best)).badgeMm,mm);
    assert.equal(record.update(4300,ball(400,1,best)).medal,null);
    assert.equal(record.update(4400,ball(1900,1,best)).medal,null);
  }
});

test('a quick rethrow clears the old badge and uses the latest record',()=>{
  const record=createHeightRecord();
  record.startThrow(ball(0,2,1000));
  record.update(100,ball(2000,1,2000));
  record.update(200,ball(1999,-1,2000));
  record.startThrow(ball(0,2,2000));
  assert.equal(record.update(300,ball(1100,1,2000)).medal,null);
  assert.equal(record.update(400,ball(1300,1,2000)).medal,'bronze');
  record.startThrow(ball(0,0,2000));
  assert.equal(record.update(500,ball(1800,1,2000)).medal,null);
});

test('a downward throw scores its first rebound against the pre-release record',()=>{
  const {createBallPhysics}=require('../src/ball_physics');
  const physics=createBallPhysics({x:0,z:0.5});
  const record=createHeightRecord();
  const tcp=[0,0,0.5];
  physics.state.peakHeight=2.5;
  assert.equal(physics.setMagnet(true,tcp),'held');
  physics.setMagnet(false,tcp,{x:0,z:-12});
  record.startThrow(physics.state);
  const medals=new Set();
  let result;
  for (let frame=1;frame<=120;frame++) {
    const state=physics.step(1/60,null);
    result=record.update(frame*1000/60,state);
    if (frame===1) {
      assert.ok(state.vz<0);
      assert.equal(result.medal,null);
    }
    if (result.medal) medals.add(result.medal);
  }
  assert.ok(result.bestMm>2900);
  assert.equal(result.badgeMm,result.bestMm);
  assert.deepEqual([...medals],['bronze','silver','gold']);
});

test('a cancelled downward throw cannot award a later unrelated ascent',()=>{
  for (const stop of [{held:true},{attracted:true},{vz:0}]) {
    const record=createHeightRecord();
    record.startThrow(ball(500,-12,2000));
    record.update(10,{...ball(100,-12,2000),...stop});
    assert.equal(record.update(500,ball(3000,1,3000)).medal,null);
  }
});
