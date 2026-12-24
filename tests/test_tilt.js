const assert=require('node:assert/strict');
const test=require('node:test');
const {response,createReader}=require('../src/tilt');
const {createBallPhysics}=require('../src/ball_physics');

test('tilt dead zone, gentle response and screen rotation',()=>{
  assert.equal(response(null,30,0),0);
  assert.equal(response(0,4,0),0);
  assert.ok(response(0,10,0)>0 && response(0,10,0)<0.06);
  assert.equal(response(0,45,0),1);
  assert.equal(response(0,-45,0),-1);
  assert.equal(response(0,45,180),-1);
  assert.equal(response(45,0,90),1);
  assert.equal(response(45,0,-90),-1);
});

test('tilt moves a resting ball slowly and friction stops it',()=>{
  for (const direction of [-1,1]) {
    const ball=createBallPhysics({x:0});
    for (let i=0;i<120;i++) ball.step(1/60,null,undefined,direction);
    assert.ok(ball.state.x*direction>0.2 && ball.state.x*direction<0.32);
    assert.ok(Math.abs(ball.state.vx)<=0.16);
    assert.equal(ball.state.peakHeight,0);
    for (let i=0;i<120;i++) ball.step(1/60,null);
    assert.ok(Math.abs(ball.state.vx)<0.001);
  }
});

test('tilt leaves flight, bounces and magnetic pickup unchanged',()=>{
  for (const initial of [{z:1,vx:1},{vz:2},{z:0.04,vz:-2},{x:0.03}]) {
    const pair=[createBallPhysics(initial),createBallPhysics(initial)];
    const tcp=[0,0,0.035];
    if (initial.x) pair.forEach(ball=>ball.setMagnet(true,tcp));
    pair.forEach((ball,i)=>ball.step(0.05,tcp,undefined,i));
    assert.deepEqual(pair[0].state,pair[1].state);
  }
});

test('permission is optional and hidden tabs reset tilt',async()=>{
  assert.equal(createReader({})(),0);
  for (const permission of ['granted','denied']) {
    const events={};
    const addEventListener=(name,fn)=>{events[name]=fn;};
    const read=createReader({
      DeviceOrientationEvent:{requestPermission:async()=>permission},
      navigator:{maxTouchPoints:1},screen:{orientation:{angle:0}},
      document:{addEventListener},addEventListener
    });
    assert.equal(read(),0);
    assert.equal(events.deviceorientation,undefined);
    await events.pointerup();
    if (permission==='granted') {
      events.deviceorientation({beta:0,gamma:45});
      assert.equal(read(),1);
      events.visibilitychange();
    } else assert.equal(events.deviceorientation,undefined);
    assert.equal(read(),0);
  }
});
