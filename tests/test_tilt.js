const assert=require('node:assert/strict');
const test=require('node:test');
const {response,createReader}=require('../src/tilt');
const {createBallPhysics}=require('../src/ball_physics');

test('tilt dead zone, gentle response and screen rotation',()=>{
  assert.equal(response(null,30,0),0);
  for (const degrees of [-15,-14,-10,0,10,14,15]) assert.equal(response(0,degrees,0),0);
  assert.ok(response(0,16,0)>0 && response(0,16,0)<0.01);
  assert.equal(response(0,55,0),1);
  assert.equal(response(0,-55,0),-1);
  assert.equal(response(0,55,180),-1);
  assert.equal(response(55,0,90),1);
  assert.equal(response(55,0,-90),-1);
});

test('full tilt reaches three times the previous speed and friction stops it',()=>{
  for (const direction of [-1,1]) {
    const ball=createBallPhysics({x:0});
    ball.setBounds(-5,5);
    for (let i=0;i<120;i++) ball.step(1/60,null,undefined,direction);
    assert.ok(ball.state.x*direction>1.9 && ball.state.x*direction<2.1);
    assert.ok(ball.state.vx*direction>1.15 && ball.state.vx*direction<1.21);
    assert.equal(ball.state.peakHeight,0);
    for (let i=0;i<180;i++) ball.step(1/60,null);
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
  const button={hidden:true,dataset:{},setAttribute(k,v){this[k]=v;},addEventListener(type,fn){this[type]=fn;}};
  const win={navigator:{maxTouchPoints:1},...sensors,screen:{orientation:{angle:0}},
    document:{addEventListener},addEventListener,removeEventListener(type){delete events[type];},
    setTimeout:fn=>{events.timeout=fn;return 1;},clearTimeout(){delete events.timeout;}};
  return {events,button,win,read:createReader(win,button)};
}

test('permission can be retried and valid readings keep the toggle visible',async()=>{
  assert.equal(createReader({})(),0);
  let permission='denied';
  const {events,button,read}=phone({
    DeviceOrientationEvent:{requestPermission:async()=>permission}
  });
  await button.click();
  assert.equal(button.hidden,false);
  assert.equal(button.dataset.error,'denied');
  assert.equal(events.deviceorientation,undefined);
  assert.equal(read(),0);
  permission='granted';
  await button.click();
  events.deviceorientation({beta:null,gamma:null});
  assert.equal(button.hidden,false);
  events.deviceorientation({beta:0,gamma:55});
  assert.equal(button.hidden,false);
  assert.equal(read(),1);
  events.visibilitychange();
  assert.equal(read(),0);
});

test('motion data can roll the ball when orientation readings are missing',async()=>{
  for (const sign of [-1,1]) {
    const {events,button,read}=phone({
      DeviceMotionEvent:{requestPermission:async()=>'granted'}
    });
    await button.click();
    for (let i=0;i<20;i++)
      events.devicemotion({accelerationIncludingGravity:{x:-8*sign,y:0,z:5*sign}});
    assert.equal(button.hidden,false);
    assert.ok(read()>0.9);
  }
});

test('moderate tilt moves the ball gently',()=>{
  const {events,read,button}=phone({DeviceOrientationEvent:{}});
  button.click();
  events.deviceorientation({beta:55,gamma:29});
  const ball=createBallPhysics({x:0});
  for(let i=0;i<60;i++) ball.step(1/60,null,undefined,read());
  assert.ok(ball.state.x>0 && ball.state.x<0.015);
  assert.ok(ball.state.vx<0.16);
  events.devicemotion({accelerationIncludingGravity:{x:5,y:0,z:8}});
  assert.equal(read(),response(55,29,0));
});

test('iPhone requests motion permission on tap and keeps the same direction across vertical',async()=>{
  let requests=0;
  const {events,win,read,button}=phone({
    DeviceMotionEvent:{requestPermission:async()=>{requests++;return 'granted';}},
    DeviceOrientationEvent:{requestPermission:async()=>'denied'},
    navigator:{userAgent:'iPhone',maxTouchPoints:5}
  });
  assert.equal(requests,0);
  await button.click();
  assert.equal(button.hidden,false);
  assert.equal(requests,1);
  function roll(x,y,z) {
    for (let i=0;i<30;i++) {
      events.devicemotion({accelerationIncludingGravity:{x:x+1,y,z},acceleration:{x:1,y:0,z:0}});
      events.deviceorientation({beta:90,gamma:0});
    }
    return read();
  }
  assert.equal(roll(2,-9,-1),0);
  assert.ok(roll(3,-9,-1)>0.025);
  assert.ok(roll(3,-9,1)>0.025);
  assert.ok(roll(-3,-9,0)<-0.025);
  assert.equal(button.hidden,false);
  win.screen.orientation.angle=90;
  assert.ok(roll(9,-3,0)>0.025);
  win.screen.orientation.angle=270;
  assert.ok(roll(-9,3,0)>0.025);
});

test('ground speed increases past 22 degrees even while controlling the arm',()=>{
  for (const sign of [-1,1]) {
    let previous=0;
    for (const degrees of [6,8,10,11,15,16,22,30,40,50]) {
      const ball=createBallPhysics({x:0});
      const tcp=[0,0,0.6];
      ball.setMagnet(true,tcp);
      for (let i=0;i<60;i++)
        ball.step(1/60,tcp,undefined,response(0,degrees*sign,0));
      const speed=sign*ball.state.vx;
      if (degrees<=15) assert.equal(ball.state.x,0);
      else assert.ok(speed>previous && sign*ball.state.x>0);
      assert.equal(ball.state.held,false);
      assert.equal(ball.state.magnet,true);
      previous=speed;
    }
  }
});

test('rolling into the active gripper stops tilt control until release',()=>{
  const ball=createBallPhysics({x:0});
  const tcp=[0.25,0,0.035];
  ball.setMagnet(true,tcp);
  for(let i=0;i<120;i++) ball.step(1/60,tcp,undefined,1);
  assert.equal(ball.state.held,true);
  ball.step(0.05,tcp,undefined,-1);
  assert.equal(ball.state.x,tcp[0]);
  assert.equal(ball.state.vx,0);
});

test('equal increases in tilt produce larger speed gains at steep angles',()=>{
  const speeds=[10,20,30,40,50].map(degrees=>{
    const ball=createBallPhysics({x:0});
    for(let i=0;i<60;i++) ball.step(1/60,null,undefined,response(0,degrees,0));
    return ball.state.vx;
  });
  assert.equal(speeds[0],0);
  assert.ok(speeds[1]>0 && speeds[1]<0.15);
  for(let i=2;i<speeds.length;i++)
    assert.ok(speeds[i]-speeds[i-1]>speeds[i-1]-speeds[i-2]);
});

test('tilt starts off, stops listening when disabled and can be enabled again',async()=>{
  const {events,button,read}=phone({DeviceOrientationEvent:{}});
  assert.equal(button.hidden,false);
  assert.equal(events.deviceorientation,undefined);
  assert.equal(events.touchend,undefined);
  assert.equal(events.click,undefined);
  assert.equal(read(),0);
  for (let i=0;i<2;i++) {
    await button.click();
    assert.equal(button['aria-pressed'],'true');
    events.deviceorientation({beta:0,gamma:55});
    assert.equal(read(),1);
    assert.equal(events.timeout,undefined);
    await button.click();
    assert.equal(button['aria-pressed'],'false');
    assert.equal(button.hidden,false);
    assert.equal(events.deviceorientation,undefined);
    assert.equal(events.devicemotion,undefined);
    assert.equal(read(),0);
  }
});

test('missing sensor data turns tilt off and allows a retry',async()=>{
  const {events,button}=phone({DeviceOrientationEvent:{}});
  await button.click();
  events.timeout();
  assert.equal(button['aria-pressed'],'false');
  assert.equal(button.dataset.error,'unavailable');
  await button.click();
  events.deviceorientation({beta:0,gamma:0});
  assert.equal(button.dataset.error,undefined);
  assert.equal(button['aria-pressed'],'true');
});
