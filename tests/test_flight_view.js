const assert=require('node:assert/strict');
const test=require('node:test');
const {createCamera,createGraffiti,createImpact}=require('../src/flight_view');

test('tracking preserves scale and returns continuously on descent across screen sizes',()=>{
  for (const [w,h] of [[375,240],[390,420],[800,560],[800,300]]) {
    const camera=createCamera();
    const ball={z:0.25,vz:20,held:false};
    const home=camera.view(w,h,ball);
    camera.launch(ball);
    assert.deepEqual(camera.view(w,h,ball),home);
    for (const [z,vz] of [[2,28],[20,20],[42,0],[20,-20],[2,-28]]) {
      ball.z=z;
      ball.vz=vz;
      const view=camera.view(w,h,ball);
      assert.equal(view.originX,home.originX);
      assert.equal(view.scale,home.scale);
      const y=(view.originY-z*view.scale)/h;
      assert.ok(y>=.32 && y<=.68);
      if (vz===0) assert.ok(Math.abs(y-.5)<1e-8);
      else assert.equal(Math.sign(.5-y),Math.sign(vz));
    }
    ball.z=.035;
    assert.deepEqual(camera.view(w,h,ball),home);
  }
});

test('arm preview returns to the current ball position even after crossing the apex',()=>{
  const camera=createCamera();
  const ball={z:12,vz:8,held:false};
  const home=camera.view(480,304,ball);
  camera.launch(ball);
  for (const vz of [8,0,-8]) {
    ball.vz=vz;
    assert.deepEqual(camera.view(480,304,ball,true),home);
    const view=camera.view(480,304,ball,false);
    const y=view.originY-ball.z*view.scale;
    assert.ok(vz>0 ? y<152 : vz<0 ? y>152 : y===152);
  }
  camera.reset();
  assert.deepEqual(camera.view(480,304,ball,false),home);
});

test('a downward release keeps the camera home until the rebound',()=>{
  const camera=createCamera();
  const ball={z:4,vz:2,held:false};
  const home=camera.view(480,304,ball);
  camera.launch(ball);
  assert.ok(camera.view(480,304,ball).originY>home.originY);
  assert.equal(camera.reset(),true);
  assert.deepEqual(camera.view(480,304,ball),home);
  camera.launch({...ball,vz:-1});
  assert.deepEqual(camera.view(480,304,ball),home);
  camera.launch({...ball,held:true});
  assert.deepEqual(camera.view(480,304,ball),home);
  camera.launch(ball);
  assert.ok(camera.view(480,304,ball).originY>home.originY);
});

test('graffiti stays at its world position, preserves aspect and loads once per source',()=>{
  const images=[],calls=[];
  const ctx={drawImage:(...args)=>calls.push(args)};
  const draw=createGraffiti([20000,42000].map(heightMm=>({
    src:'./fixture.png',heightMm,xMm:-250,widthMm:800
  })),()=>{
    const image={complete:false,naturalWidth:400,naturalHeight:200};
    images.push(image);
    return image;
  });
  assert.equal(images.length,1);
  const view={originX:200,originY:4200,scale:200};
  draw(ctx,view,400,300);
  assert.equal(calls.length,0);
  images[0].complete=true;
  for (const originY of [200,4200,4250,8600,4200])
    draw(ctx,{...view,originY},400,300);
  assert.deepEqual(calls.map(c=>c.slice(1)),[
    [70,160,160,80],[70,210,160,80],[70,160,160,80],[70,160,160,80]
  ]);
});

test('empty configuration, malformed entries and missing images do not draw',()=>{
  const view={originX:100,originY:100,scale:100};
  createGraffiti()({},view,200,200);
  createGraffiti([null,{}, {src:'bad',heightMm:0,widthMm:500}],
    ()=>({complete:true,naturalWidth:0,naturalHeight:0}))({},view,200,200);
});

test('camera offset increases with speed and eases to rest at the apex',()=>{
  const camera=createCamera();
  camera.launch({vz:20});
  const y=vz=>camera.view(480,304,{z:10,vz}).originY-2400;
  assert.ok(y(20)<y(5) && y(5)<y(0));
  assert.ok(y(0)<y(-5) && y(-5)<y(-20));
  assert.ok(Math.abs(y(0.1)-y(-0.1))<0.2);
});

test('comet trail tapers, reverses, fades at the apex and clears on reset',()=>{
  const camera=createCamera();
  const ball={vx:3,vz:20,held:false};
  function draw(vz,floor=300) {
    const trail={curves:[],stops:[]};
    const ctx={save(){},restore(){},beginPath(){},fill(){},moveTo(){},translate(){},
      rotate(angle){trail.angle=angle;},
      createLinearGradient(x,y,length){
        trail.length=length;
        return {addColorStop:(offset,color)=>trail.stops.push([offset,color])};
      },
      bezierCurveTo(...points){trail.curves.push(points);}
    };
    camera.drawTrail(ctx,{...ball,vz},{x:100,y:100},10,'#fff1ad',floor);
    return trail;
  }
  assert.equal(draw(20).curves.length,0);
  camera.launch(ball);
  const fast=draw(20);
  assert.ok(Math.sin(fast.angle)>0 && Math.cos(fast.angle)<0);
  assert.ok(fast.curves.length>0);
  assert.deepEqual(fast.curves[0].slice(-2),[fast.length,0]);
  assert.deepEqual(fast.stops.at(-1),[1,'#fff1ad00']);
  assert.equal(draw(20,110).curves.length,0);
  assert.ok(draw(4).length<fast.length);
  assert.equal(draw(0).curves.length,0);
  assert.ok(Math.sin(draw(-20).angle)<0);
  camera.reset();
  assert.equal(draw(-20).curves.length,0);
});

test('impact ring stays at contact, expands and fades; squash releases before it ends',()=>{
  const impact=createImpact();
  const rings=[];
  const ctx={save(){},restore(){},beginPath(){},stroke(){},
    ellipse(x,y,width){rings.push({x,y,width,opacity:this.globalAlpha});}};
  const view={originX:200,originY:300,scale:200};
  const draw=()=>impact.draw(ctx,view,10,'#fff1ad');
  impact.start(0,0,.5);
  assert.equal(draw(),0);
  assert.equal(rings.length,0);
  impact.start(.25,0,12);
  assert.ok(draw()>0);
  impact.advance(.06);
  assert.ok(draw()<0);
  assert.ok(rings[1].width>rings[0].width && rings[1].opacity<rings[0].opacity);
  assert.ok(rings.every(r=>r.x===250 && r.y===300));
  impact.advance(.17);
  assert.equal(draw(),0);
  assert.equal(rings.length,2);
});

test('collision reports impact speed without changing the physics',()=>{
  const {createBallPhysics}=require('../src/ball_physics');
  const hits=[];
  const options={x:0.2,z:0.04,vz:-5};
  const ball=createBallPhysics({...options,onImpact:(...hit)=>hits.push(hit)});
  const control=createBallPhysics(options);
  ball.step(.05,null);
  control.step(.05,null);
  assert.deepEqual(ball.state,control.state);
  assert.equal(hits.length,1);
  assert.deepEqual(hits[0].slice(0,2),[.2,0]);
  assert.ok(hits[0][2]>5);
  const resting=createBallPhysics({onImpact:()=>assert.fail('resting impact')});
  resting.step(.05,null);
});

test('a downward slam follows the rebound through arm preview, apex and descent',()=>{
  const {createBallPhysics}=require('../src/ball_physics');
  const camera=createCamera();
  const ball=createBallPhysics({x:0,z:0.5,onImpact:camera.onImpact});
  const tcp=[0,0,0.5];
  ball.setMagnet(true,tcp);
  ball.setMagnet(false,tcp,{x:0,z:-12});
  const view=arm=>camera.view(480,304,ball.state,arm);
  const home=view(false);
  camera.launch(ball.state);
  const phases=new Set();
  for (let frame=0;frame<90;frame++) {
    const {z,vz}=ball.step(1/60,null);
    assert.deepEqual(view(true),home);
    const tracked=view(false);
    if (z>2) {
      phases.add(vz>0 ? 'up' : 'down');
      const y=tracked.originY-z*tracked.scale;
      assert.ok(y>0 && y<304);
    }
  }
  assert.deepEqual([...phases],['up','down']);
});

test('reset cancels a pending rebound',()=>{
  const camera=createCamera();
  const ball={z:3,vz:8,held:false};
  const home=camera.view(480,304,ball);
  camera.launch({vz:-12,held:false});
  camera.reset();
  camera.onImpact();
  assert.deepEqual(camera.view(480,304,ball),home);
});
