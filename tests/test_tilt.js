const assert=require('node:assert/strict');
const test=require('node:test');
const {response,createReader}=require('../src/tilt');
const {createBallPhysics}=require('../src/ball_physics');

test('tilt dead zone, gentle response and screen rotation',()=>{
  assert.equal(response(null,30,0),0);
  assert.equal(response(0,4,0),0);
  assert.ok(response(0,10,0)>0 && response(0,10,0)<0.35);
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

function phone(sensors) {
  const events={};
  const addEventListener=(name,fn)=>{events[name]=fn;};
  const button={hidden:true,dataset:{},addEventListener};
  const win={navigator:{maxTouchPoints:1},...sensors,screen:{orientation:{angle:0}},
    document:{addEventListener},addEventListener,setTimeout:()=>{}};
  return {events,button,win,read:createReader(win,button)};
}

test('permission can be retried and valid readings dismiss the button',async()=>{
  assert.equal(createReader({})(),0);
  let permission='denied';
  const {events,button,read}=phone({
    DeviceOrientationEvent:{requestPermission:async()=>permission}
  });
  assert.equal(button.hidden,false);
  await events.click();
  assert.equal(button.dataset.error,'denied');
  assert.equal(events.deviceorientation,undefined);
  assert.equal(read(),0);
  permission='granted';
  await events.click();
  events.deviceorientation({beta:null,gamma:null});
  assert.equal(button.hidden,false);
  events.deviceorientation({beta:0,gamma:45});
  assert.equal(button.hidden,true);
  assert.equal(read(),1);
  events.visibilitychange();
  assert.equal(read(),0);
});

test('motion data can roll the ball when orientation readings are missing',async()=>{
  for (const sign of [-1,1]) {
    const {events,button,read}=phone({
      DeviceMotionEvent:{requestPermission:async()=>'granted'}
    });
    await events.click();
    for (let i=0;i<20;i++)
      events.devicemotion({accelerationIncludingGravity:{x:-4*sign,y:0,z:9*sign}});
    assert.equal(button.hidden,true);
    assert.ok(read()>0.9);
  }
});

test('moderate tilt moves the ball visibly without changing the speed limit',()=>{
  const {events,read}=phone({DeviceOrientationEvent:{}});
  events.deviceorientation({beta:55,gamma:15});
  const ball=createBallPhysics({x:0});
  for(let i=0;i<60;i++) ball.step(1/60,null,undefined,read());
  assert.ok(ball.state.x>0.02 && ball.state.x<0.04);
  assert.ok(ball.state.vx<0.16);
  events.devicemotion({accelerationIncludingGravity:{x:5,y:0,z:8}});
  assert.equal(read(),response(55,15,0));
});

test('iPhone requests motion on tap and keeps the same direction across vertical',async()=>{
  let requests=0;
  const {events,win,read,button}=phone({
    DeviceMotionEvent:{requestPermission:async()=>{requests++;return 'granted';}},
    DeviceOrientationEvent:{requestPermission:async()=>'denied'},
    navigator:{userAgent:'iPhone',maxTouchPoints:5}
  });
  assert.equal(requests,0);
  await events.click();
  assert.equal(requests,1);
  function roll(x,y,z) {
    for (let i=0;i<30;i++) {
      events.devicemotion({accelerationIncludingGravity:{x:x+1,y,z},acceleration:{x:1,y:0,z:0}});
      events.deviceorientation({beta:90,gamma:0});
    }
    return read();
  }
  assert.ok(roll(3,-9,-1)>0.6);
  assert.ok(roll(3,-9,1)>0.6);
  assert.ok(roll(-3,-9,0)<-0.6);
  assert.equal(button.hidden,true);
  win.screen.orientation.angle=90;
  assert.ok(roll(9,-3,0)>0.6);
  win.screen.orientation.angle=270;
  assert.ok(roll(-9,3,0)>0.6);
});
