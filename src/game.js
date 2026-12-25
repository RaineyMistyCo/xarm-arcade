(() => {
  'use strict';
  const model = window.MODEL_DATA;
  if (!model) throw new Error('data/model_data.js could not be loaded.');

  const simulator = window.XArmSimulator.createSimulator(model);
  const count = simulator.count;
  const initialPose = {j2: null, j3: null, j5: null, dragPose:null};
  const state = {...initialPose};
  const {shownLevel} = simulator;
  const matrix = document.getElementById('matrix');
  const controls = document.getElementById('controls');
  const camera = window.FlightView.createCamera();
  const drawGraffiti = window.FlightView.createGraffiti(window.GRAFFITI);
  // Holding a control temporarily overrides the view, not the flight itself.
  const controlPointers=new Set();
  let armPreviewUntil=0;
  function previewArm() {
    armPreviewUntil=performance.now()+250;
    draw();
  }
  controls.addEventListener('pointerdown',event=>{
    controlPointers.add(event.pointerId);
    armPreviewUntil=0;
    draw();
  },true);
  function releaseView(event) {
    if (controlPointers.delete(event.pointerId)) draw();
  }
  // Release outside the controller and interrupted touches must also end the preview.
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    document.addEventListener(type,releaseView,true);
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) controlPointers.clear();
  });
  controls.addEventListener('keydown',event=>{
    if (event.key==='Enter' || event.key===' ') previewArm();
  },true);
  let pendingGridFrame=null,pendingGridDuration=140,lastDragSample=null;
  function clearPendingGridFrame() {
    if (pendingGridFrame!==null) cancelAnimationFrame(pendingGridFrame);
    pendingGridFrame=null;
  }
  function selectGridPose(j2, j3, event) {
    clearPendingGridFrame();
    lastDragSample=event?.type==='pointerdown' ?
      {pointerId:event.pointerId,time:event.timeStamp,j2,j3} : null;
    if (state.j2 === j2 && state.j3 === j3 && state.dragPose===null) return;
    state.dragPose=null;
    state.j2 = j2;
    state.j3 = j3;
    update();
  }
  function dragGridPose(event) {
    const first=gridButtons[0].button.getBoundingClientRect();
    const last=gridButtons.at(-1).button.getBoundingClientRect();
    const pose=window.GridInteraction.pointerToLevels(
      event.clientX,event.clientY,first,last,count);
    let duration=event.type==='pointerup' ? pendingGridDuration : 140;
    if (lastDragSample && lastDragSample.pointerId===event.pointerId) {
      const elapsed=event.timeStamp-lastDragSample.time;
      if (elapsed>0 && elapsed<160) {
        const distance=Math.hypot(pose.j2-lastDragSample.j2,pose.j3-lastDragSample.j3);
        if (distance>0.01)
          duration=Math.max(28,140/(1+distance*1000/elapsed/35));
      }
    }
    lastDragSample=event.type==='pointerup' ? null :
      {pointerId:event.pointerId,time:event.timeStamp,...pose};
    state.dragPose=pose;
    state.j2=Math.round(pose.j2);
    state.j3=Math.round(pose.j3);
    pendingGridDuration=duration;
    if (event.type==='pointerup') {
      clearPendingGridFrame();
      update(duration);
    } else if (pendingGridFrame===null) {
      pendingGridFrame=requestAnimationFrame(()=>{
        pendingGridFrame=null;
        update(pendingGridDuration);
      });
    }
  }
  const labels = document.getElementById('colLabels');
  labels.innerHTML = '<span></span>' + Array.from({length:count}, (_, col) => `<span>${col}</span>`).join('');
  const gridButtons = [];
  for (let row = 0; row < count; row++) {
    const line = document.createElement('div');
    line.className = 'matrix-row';
    line.innerHTML = `<span class="row-label">${shownLevel(row)}</span>`;
    for (let col = 0; col < count; col++) {
      const j3 = count - 1 - col;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'cell';
      button.dataset.j2 = String(row);
      button.dataset.j3 = String(j3);
      button.title = `J3 ${shownLevel(j3)} · J2 ${shownLevel(row)}`;
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', event=>{
        if (event.detail===0) selectGridPose(row,j3);
      });
      line.append(button);
      gridButtons.push({row, j3, button});
    }
    matrix.append(line);
  }
  window.GridInteraction.attachDragSelection(
    matrix,selectGridPose,undefined,dragGridPose,setGridMagnet);

  const j5List = document.getElementById('j5List');
  const j5Buttons = [];
  for (let level = count - 1; level >= 0; level--) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'j5-cell';
    button.textContent = String(level);
    button.title = `J5 ${level}`;
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', () => { state.j5 = level; update(); });
    j5List.append(button);
    j5Buttons.push({level, button});
  }

  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  // Resolve the CSS palette once, outside the animation loop.
  const styles = getComputedStyle(canvas);
  const token = name => styles.getPropertyValue('--' + name).trim();
  const palette = {
    page:token('page'), stage:token('stage'), surface:token('surface'),
    grid:token('grid'), line:token('line'), edge:token('edge'),
    steelDark:token('steel-dark'), steel:token('steel'), steelLight:token('steel-light'),
    text:token('text'), soft:token('soft'), accent:token('accent'),
    gold:token('gold'), goldDark:token('gold-dark'), goldLight:token('gold-light'),
    tcp:token('tcp'), contactEdge:token('contact-edge')
  };
  const colors = {
    base:palette.steel, link1:palette.steelLight, link2:palette.text,
    link3:palette.soft, link4:palette.steel, link5:palette.accent, link6:palette.soft
  };
  const font = token('font');
  const homeJ5Level=Array.from({length:count},(_,level)=>level)
    .reduce((best,level)=>Math.abs(simulator.levelAngle(5,level))<
      Math.abs(simulator.levelAngle(5,best)) ? level : best,0);
  window.J5Wheel.attachWheelSelection([canvas,matrix,j5List],{
    count,
    onInput:previewArm,
    homeLevel:homeJ5Level,
    getLevel:()=>state.j5,
    setLevel:level=>{state.j5=level;update();}
  });
  let currentGeometry;
  const impact=window.FlightView.createImpact();
  const ball=window.BallPhysics.createBallPhysics({
    onImpact(x,z,speed) {
      impact.start(x,z,speed);
      camera.onImpact();
    }
  });
  const initialBall={...ball.state};
  const readTilt=window.Tilt.createReader(window,document.getElementById('enableTilt'));
  const throwVelocity=window.ThrowVelocity.createThrowVelocitySampler();
  const heightRecord=window.HeightRecord.createHeightRecord();
  const ballHeight=document.getElementById('ballHeight');
  const ballPeak=document.getElementById('ballPeak');
  const magnet=document.getElementById('magnet');
  const magnetLabels={idle:'磁吸关闭',active:'磁吸开启',held:'已吸住小球'};
  function updateMagnetIcon() {
    const mode=ball.state.held ? 'held' : ball.state.magnet ? 'active' : 'idle';
    magnet.dataset.state=mode;
    magnet.setAttribute('aria-label',magnetLabels[mode]);
  }
  updateMagnetIcon();
  const ballRecord=document.getElementById('ballRecord');
  let gripperVelocity={x:0,z:0};
  function setGridMagnet(pressed) {
    const wasHeld=ball.state.held;
    const velocity=pressed ? gripperVelocity : throwVelocity.velocity(performance.now());
    ball.setMagnet(pressed,currentGeometry?.sites.link_tcp,velocity);
    if (ball.state.held) {
      camera.reset();
      updateRestart(0);
    }
    if (!pressed && wasHeld) {
      heightRecord.startThrow(ball.state);
      armPreviewUntil=0;
      camera.launch(ball.state);
    }
    if (!pressed) throwVelocity.reset();
    else if (!wasHeld && ball.state.held) {
      throwVelocity.reset();
      throwVelocity.push(performance.now(),ball.state.x,ball.state.z);
    }
    updateMagnetIcon();
    draw();
  }
  // Suppress long-press selection without canceling touch or pointer gestures.
  for (const type of ['selectstart','contextmenu','copy'])
    document.addEventListener(type,event=>event.preventDefault());
  const gridAnalysis=window.GridAnalysis.createGridAnalysis(
    simulator,window.SelfCollision,window.COLLISION_DATA);
  function hull(points) {
    const sorted = [...points].sort((a,b) => a.x-b.x || a.y-b.y);
    const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const lower=[], upper=[];
    for (const p of sorted) {while(lower.length>1 && cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
    for (let i=sorted.length-1;i>=0;i--) {const p=sorted[i];while(upper.length>1 && cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
    lower.pop();upper.pop();return lower.concat(upper);
  }
  function drawFloor(W,H,originY,surfaceY) {
    ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(0,surfaceY(0));
    for (let px=1;px<W;px++) ctx.lineTo(px,surfaceY(px));
    ctx.lineTo(W,surfaceY(W));ctx.lineTo(W,H);ctx.closePath();
    ctx.fillStyle=palette.surface;ctx.fill();
    ctx.beginPath();ctx.moveTo(0,surfaceY(0));
    for (let px=1;px<W;px++) ctx.lineTo(px,surfaceY(px));
    ctx.lineTo(W,surfaceY(W));
    ctx.strokeStyle=palette.steelDark;ctx.lineWidth=1.5;ctx.stroke();
    ctx.strokeStyle=palette.line;ctx.lineWidth=1;ctx.beginPath();
    for(let x=0;x<W;x+=10) {
      ctx.moveTo(x,originY+2);ctx.lineTo(x-7,originY+9);
    }
    ctx.stroke();
  }

  function drawArm(project,scale,floorY,W,H) {
    for (const part of currentGeometry.parts) {
      const outline=hull(part.points.map(project));
      if (outline.length<3) continue;
      ctx.beginPath();ctx.moveTo(outline[0].x,outline[0].y);
      for (let i=1;i<outline.length;i++)ctx.lineTo(outline[i].x,outline[i].y);
      ctx.closePath();
      const left=Math.min(...outline.map(p=>p.x)),right=Math.max(...outline.map(p=>p.x));
      const metal=ctx.createLinearGradient(left,0,right,0);
      metal.addColorStop(0,palette.steel);
      metal.addColorStop(.38,colors[part.name] || palette.steelLight);
      metal.addColorStop(1,palette.steelDark);
      ctx.fillStyle=metal;ctx.fill();
      ctx.lineWidth=1;ctx.strokeStyle=palette.stage;ctx.stroke();
    }
    if (currentGeometry.minMovingZ<0 && floorY<H) {
      ctx.fillStyle=palette.contactEdge+'40';ctx.fillRect(0,floorY,W,H-floorY);
    }

    const j=currentGeometry.joints;
    ctx.setLineDash([5,5]);ctx.lineWidth=1.5;ctx.strokeStyle=palette.edge;
    const chain=['joint1','joint2','joint3','joint4','joint5','joint6'];
    ctx.beginPath();chain.forEach((name,i)=>{const p=project(j[name]);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});
    if (currentGeometry.sites.link_tcp) {const p=project(currentGeometry.sites.link_tcp);ctx.lineTo(p.x,p.y);}
    ctx.stroke();ctx.setLineDash([]);
    for (const name of ['joint2','joint3','joint5']) {
      const p=project(j[name]);
      const r=Math.max(6,scale*.038);
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
      ctx.fillStyle=palette.grid;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=palette.text;ctx.stroke();
      ctx.beginPath();ctx.arc(p.x,p.y,r*.48,0,Math.PI*2);
      ctx.fillStyle=palette.accent;ctx.fill();
      ctx.font='700 12px '+font;
      const x=p.x+(name==='joint5'?r+6:-r-22);
      ctx.lineWidth=3;ctx.strokeStyle=palette.stage;
      ctx.strokeText('J'+name.at(-1),x,p.y+4);
      ctx.fillText('J'+name.at(-1),x,p.y+4);
    }
    if (currentGeometry.sites.link_tcp) {
      const p=project(currentGeometry.sites.link_tcp);
      ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fillStyle=palette.tcp;ctx.fill();
      ctx.fillText('TCP',p.x+9,p.y+3);
    }
  }

  function draw() {
    if (!currentGeometry) return;
    const box = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const width = Math.max(1,Math.round(box.width*dpr)), height = Math.max(1,Math.round(box.height*dpr));
    if (canvas.width!==width || canvas.height!==height) {canvas.width=width;canvas.height=height;}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const W=box.width,H=box.height;
    if (!W || !H) return;
    ctx.clearRect(0,0,W,H);
    const armView=controlPointers.size>0 || ball.state.magnet || performance.now()<armPreviewUntil;
    const view=camera.view(W,H,ball.state,armView);
    const {scale,originX,originY}=view;
    ball.setBounds(-originX/scale,(W-originX)/scale);
    const project=p=>({x:originX+p[0]*scale,y:originY-p[2]*scale});
    const surfaceY=px=>originY-ball.groundHeight((px-originX)/scale)*scale;

    const step=scale*.2;
    ctx.textAlign='left';
    ctx.beginPath();
    for(let x=originX%step;x<W;x+=step) {
      ctx.moveTo(x,0);ctx.lineTo(x,H);
    }
    for(let y=originY%step;y<H;y+=step) {
      ctx.moveTo(0,y);ctx.lineTo(W,y);
    }
    ctx.lineWidth=1;ctx.strokeStyle=palette.grid;ctx.stroke();
    // Keep the fine grid, but give passing metre marks a distinct rhythm.
    const firstMetre=Math.max(1,Math.ceil((originY-H)/scale));
    const lastMetre=Math.floor(originY/scale);
    for(let m=firstMetre;m<=lastMetre;m++) {
      ctx.fillStyle=m%5===0 ? palette.edge : palette.line;
      ctx.fillRect(0,originY-m*scale,W,m%5===0 ? 2 : 1);
    }
    drawGraffiti(ctx,view,W,H);
    const firstTick=Math.max(0,Math.ceil((originY-H-20)/step));
    for(let i=firstTick;i<=Math.floor(originY/step);i++) {
      const y=originY-i*step;
      if(y<85 || (i>5 && i%5!==0)) continue;
      const major=i>0 && i%25===0;
      ctx.font=(major ? '700 15px ' : i>=5 ? '600 12px ' : '11px ')+font;
      ctx.fillStyle=major ? palette.soft : palette.steel;
      ctx.fillText((i<5 ? (i/5).toFixed(1) : i/5)+' m',9,y-6);
    }
    if (originY-scale*.08<=H) drawFloor(W,H,originY,surfaceY);
    if (originY-armTop*scale<=H+20) drawArm(project,scale,originY,W,H);
    const sphere=ball.state;
    const center=project([sphere.x,0,sphere.z]);
    const radius=Math.max(5,sphere.radius*scale);
    if (sphere.magnet && !sphere.held && currentGeometry.sites.link_tcp &&
        Math.hypot(sphere.x-currentGeometry.sites.link_tcp[0],
          sphere.z-Math.max(sphere.radius,currentGeometry.sites.link_tcp[2]))<ball.magnetRange) {
      const tcp=currentGeometry.sites.link_tcp;
      const target=project([tcp[0],0,Math.max(sphere.radius,tcp[2])]);
      ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(target.x,target.y);
      ctx.setLineDash([3,4]);ctx.strokeStyle=palette.gold+'aa';
      ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
    }
    ctx.beginPath();ctx.ellipse(center.x,surfaceY(center.x)+5,radius*1.15,3,0,0,Math.PI*2);
    ctx.fillStyle=palette.page+'50';ctx.fill();
    const squash=impact.draw(ctx,view,radius,palette.goldLight);
    if (!armView) camera.drawTrail(ctx,sphere,center,radius,palette.goldLight,surfaceY(center.x));
    ctx.save();
    if (squash && !sphere.held) {
      // Anchor the visual deformation to the bottom of the ball.
      ctx.translate(center.x,center.y+radius);
      ctx.scale(1/(1-squash),1-squash);
      ctx.translate(-center.x,-center.y-radius);
    }
    const shine=ctx.createRadialGradient(
      center.x-radius*.35,center.y-radius*.4,1,center.x,center.y,radius);
    shine.addColorStop(0,palette.goldLight);
    shine.addColorStop(.55,palette.gold);
    shine.addColorStop(1,palette.goldDark);
    ctx.beginPath();ctx.arc(center.x,center.y,radius,0,Math.PI*2);
    ctx.shadowColor=palette.gold;ctx.shadowBlur=6;ctx.fillStyle=shine;ctx.fill();ctx.shadowBlur=0;
    ctx.lineWidth=1.5;ctx.strokeStyle=palette.goldLight;ctx.stroke();
    ctx.restore();
  }

  let armTop=0;
  const animator=window.MotionInterpolation.createJointAnimator(angles=>{
    currentGeometry=simulator.poseRadians(angles);
    armTop=Math.max(0,currentGeometry.sites.link_tcp[2]);
    for (const part of currentGeometry.parts)
      for (const point of part.points) armTop=Math.max(armTop,point[2]);
    draw();
  },{durationMs:180});

  let previousMetrics;
  function update(motionDuration) {
    const metrics=gridAnalysis.forJ5(state.j5);
    for (const {row,j3,button} of gridButtons) {
      const selected=row===state.j2 && j3===state.j3;
      button.classList.toggle('selected',selected);
      if (button.getAttribute('aria-pressed')!==String(selected))
        button.setAttribute('aria-pressed',String(selected));
      if (metrics===previousMetrics) continue;
      const {lowest,contacts}=metrics[row*count+j3];
      button.classList.toggle('ground',lowest<=0);
      button.classList.toggle('self-contact',contacts.length>0);
      button.title=`J3 ${shownLevel(j3)} · J2 ${shownLevel(row)} · 最低点 ${(lowest*1000).toFixed(1)} mm`+
        (contacts.length ? ' · 自身碰撞' : '');
      button.setAttribute('aria-label',button.title);
    }
    previousMetrics=metrics;
    for (const {level,button} of j5Buttons) {
      const selected=level===state.j5;
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
    }
    function angleAtLevel(joint,level) {
      if (level===null) return 0;
      const lower=Math.floor(level),upper=Math.min(count-1,lower+1);
      const start=simulator.levelAngle(joint,lower);
      return start+(simulator.levelAngle(joint,upper)-start)*(level-lower);
    }
    animator.setTarget({
      joint2:angleAtLevel(2,state.dragPose?.j2??state.j2),
      joint3:angleAtLevel(3,state.dragPose?.j3??state.j3),
      joint5:state.j5===null ? 0 : simulator.levelAngle(5,state.j5)
    },motionDuration);
  }
  new ResizeObserver(draw).observe(canvas);
  update();
  let lastBallFrame=null,lastTcp=null;
  const restart=document.getElementById('restart');
  let restartDelay=null,firstTap=null;
  function updateRestart(dt) {
    if (!camera.following) restartDelay=null;
    else if (restartDelay===null && ball.state.vz<0) {
      // Wait 50 ms per metre at the first apex, up to one second.
      restartDelay=Math.min(1,Math.max(0.15,(ball.state.z-ball.state.radius)*0.05));
    }
    // Keep the button available through bounces so an impact can't split a double tap.
    if (restartDelay!==null) restartDelay=Math.max(0,restartDelay-dt);
    const hidden=restartDelay!==0 || controlPointers.size>0 || ball.state.magnet;
    if (hidden) firstTap=null;
    if (restart.hidden!==hidden) restart.hidden=hidden;
  }
  // Safari can still smart-zoom on two taps despite touch-action: manipulation.
  // Cancel the native tap on the playfield. Grid input already uses pointer events.
  document.addEventListener('touchend',event=>{
    if (!event.cancelable || event.touches.length || event.changedTouches.length!==1) return;
    const button=event.target.closest('button');
    if (button && button!==restart && !matrix.contains(button)) return;
    event.preventDefault();
    // Cancelling touchend also suppresses the click Safari would normally send.
    if (button===restart) {
      const {clientX,clientY}=event.changedTouches[0];
      if (document.elementFromPoint(clientX,clientY)===restart) tapRestart();
    }
  },{capture:true,passive:false});
  restart.addEventListener('click',tapRestart);
  function tapRestart() {
    if (restart.hidden || controlPointers.size || ball.state.magnet) return;
    const now=performance.now();
    if (firstTap===null || now-firstTap>450) {
      firstTap=now;
      return;
    }
    clearPendingGridFrame();
    lastDragSample=lastBallFrame=lastTcp=null;
    pendingGridDuration=140;
    armPreviewUntil=0;
    gripperVelocity={x:0,z:0};
    throwVelocity.reset();
    camera.reset();
    heightRecord.reset();
    animator.reset();
    Object.assign(state,initialPose);
    Object.assign(ball.state,initialBall,{peakHeight:ball.state.peakHeight});
    ballRecord.hidden=true;
    ballHeight.textContent='0';
    updateRestart(0);
    updateMagnetIcon();
    update();
  }
  function animateBall(time) {
    const tcp=currentGeometry?.sites.link_tcp;
    if (lastBallFrame!==null) {
      const rawDt=Math.max(0,(time-lastBallFrame)/1000);
      const dt=Math.min(rawDt,0.05);
      const dx=tcp && lastTcp && rawDt>0 ? (tcp[0]-lastTcp[0])/rawDt : 0;
      const dz=tcp && lastTcp && rawDt>0 ? (tcp[2]-lastTcp[1])/rawDt : 0;
      gripperVelocity=Number.isFinite(dx) && Number.isFinite(dz) && Math.hypot(dx,dz)<=300 ?
        {x:dx,z:dz} : {x:0,z:0};
      const wasHeld=ball.state.held;
      impact.advance(rawDt);
      ball.step(dt,tcp,gripperVelocity,readTilt());
      if (ball.state.held || (ball.state.vz===0 && ball.state.z<=ball.groundHeight(ball.state.x)+ball.state.radius))
        camera.reset();
      updateRestart(dt);
      if (!wasHeld && ball.state.held) throwVelocity.reset();
      if (ball.state.held) throwVelocity.push(time,ball.state.x,ball.state.z);
      else if (wasHeld) throwVelocity.reset();
      if (wasHeld!==ball.state.held) updateMagnetIcon();
    }
    lastBallFrame=time;
    lastTcp=tcp ? [tcp[0],tcp[2]] : null;
    const record=heightRecord.update(time,ball.state);
    ballHeight.textContent=String(record.currentMm);
    ballPeak.textContent=String(record.bestMm);
    ballRecord.hidden=!record.medal;
    if (record.medal) {
      if (ballRecord.dataset.medal!==record.medal) ballRecord.dataset.medal=record.medal;
      ballRecord.textContent=`${record.medal==='gold' ? '新纪录 · ' : ''}${record.badgeMm} mm`;
    }
    draw();
    requestAnimationFrame(animateBall);
  }
  requestAnimationFrame(animateBall);
})();
