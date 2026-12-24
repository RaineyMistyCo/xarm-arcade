const assert=require('node:assert/strict');
const test=require('node:test');
const {createCamera,createGraffiti}=require('../src/flight_view');

test('tracking preserves scale and returns continuously on descent across screen sizes',()=>{
  for (const [w,h] of [[375,240],[390,420],[800,560],[800,300]]) {
    const camera=createCamera();
    const ball={z:0.25,vz:20,held:false};
    const home=camera.view(w,h,ball);
    camera.launch(ball);
    assert.deepEqual(camera.view(w,h,ball),home);
    for (const z of [2,20,42,20,2]) {
      ball.z=z;
      const view=camera.view(w,h,ball);
      assert.equal(view.originX,home.originX);
      assert.equal(view.scale,home.scale);
      assert.ok(Math.abs(view.originY-z*view.scale-h*.54)<1e-8);
    }
    ball.z=.035;
    assert.deepEqual(camera.view(w,h,ball),home);
  }
});

test('only a new upward release can restart a canceled camera',()=>{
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
