(() => {
  'use strict';
  const model = window.MODEL_DATA;
  if (!model) throw new Error('data/model_data.js could not be loaded.');

  const simulator = window.XArmSimulator.createSimulator(model);
  const count = simulator.count;
  const state = {j2: 6, j3: 17, j5: null, dragPose:null};
  const {shownLevel} = simulator;
  const matrix = document.getElementById('matrix');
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
  const homeJ5Level=Array.from({length:count},(_,level)=>level)
    .reduce((best,level)=>Math.abs(simulator.levelAngle(5,level))<
      Math.abs(simulator.levelAngle(5,best)) ? level : best,0);
  window.J5Wheel.attachWheelSelection([canvas,matrix,j5List],{
    count,
    homeLevel:homeJ5Level,
    getLevel:()=>state.j5,
    setLevel:level=>{state.j5=level;update();}
  });
  let currentGeometry;
  const ball=window.BallPhysics.createBallPhysics();
  const throwVelocity=window.ThrowVelocity.createThrowVelocitySampler();
  const heightRecord=window.HeightRecord.createHeightRecord();
  const ballHeight=document.getElementById('ballHeight');
  const ballPeak=document.getElementById('ballPeak');
  const ballStatus=document.getElementById('ballStatus');
  const ballRecord=document.getElementById('ballRecord');
  let gripperVelocity={x:0,z:0};
  function setGridMagnet(pressed) {
    const wasHeld=ball.state.held;
    const velocity=pressed ? gripperVelocity : throwVelocity.velocity(performance.now());
    const result=ball.setMagnet(pressed,currentGeometry?.sites.link_tcp,velocity);
    if (!pressed) throwVelocity.reset();
    else if (!wasHeld && ball.state.held) {
      throwVelocity.reset();
      throwVelocity.push(performance.now(),ball.state.x,ball.state.z);
    }
    ballStatus.parentElement.classList.toggle('active',pressed);
    ballStatus.textContent=pressed ?
      (result==='held' ? '已吸住 · 向上挥臂时松手抛球' : '磁吸已开启 · 将夹爪移到小球附近') :
      '按住网格靠近小球，向上挥臂时松手抛球';
    draw();
  }
  for (const area of [canvas,matrix,j5List])
    area.addEventListener('contextmenu',event=>event.preventDefault());
  const trajectory=window.Trajectory.createTrajectory();
  const trajectoryToggle=document.getElementById('trajectoryToggle');
  document.getElementById('trajectoryClear').addEventListener('click',()=>{
    trajectory.clear(currentGeometry?.sites.link_tcp);
    draw();
  });
  trajectoryToggle.addEventListener('click',()=>{
    if (trajectory.enabled) trajectory.disable();
    else trajectory.enable(currentGeometry?.sites.link_tcp);
    trajectoryToggle.querySelector('span').textContent=trajectory.enabled ? '隐藏轨迹' : '显示轨迹';
    trajectoryToggle.setAttribute('aria-pressed',String(trajectory.enabled));
    draw();
  });
  const gridAnalysis=window.GridAnalysis.createGridAnalysis(
    simulator,window.SelfCollision,window.COLLISION_DATA);
  const ink='#23364a', yellow='#ffca43', white='#fffef8', red='#ff684e';

  function disk(x,y,r,fill,edge=0) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle=ink;
      ctx.lineWidth=edge;
      ctx.stroke();
    }
  }

  // Keep each casing anchored to the simulated pivots as the arm moves.
  function drawArm(project,scale) {
    const joints=currentGeometry.joints;
    const shoulder=project(joints.joint2);
    const elbow=project(joints.joint3);
    const wrist=project(joints.joint5);
    const flange=project(joints.joint6);
    const tcp=project(currentGeometry.sites.link_tcp);
    const base=project([0,0,0]);
    const edge=Math.max(1.6,scale*.009);
    ctx.save();
    ctx.lineCap='round';
    ctx.lineJoin='round';

    function bar(a,b,width,color) {
      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(b.x,b.y);
      ctx.strokeStyle=color;
      ctx.lineWidth=scale*width;
      ctx.stroke();
    }
    function casing(a,b,width,color) {
      bar(a,b,width+2*edge/scale,ink);
      bar(a,b,width,color);
    }
    function plate(x,y,w,h,r,color) {
      ctx.beginPath();
      ctx.roundRect(x,y,w,h,r);
      ctx.fillStyle=color;
      ctx.fill();
      ctx.strokeStyle=ink;
      ctx.lineWidth=edge;
      ctx.stroke();
    }
    casing({x:base.x,y:base.y-.09*scale},shoulder,.145,white);
    plate(base.x-.115*scale,base.y-.077*scale,.23*scale,.075*scale,.016*scale,yellow);
    for(const offset of [-.08,.08]) disk(base.x+offset*scale,base.y-.038*scale,.011*scale,ink);
    casing(shoulder,elbow,.116,yellow);
    casing(elbow,wrist,.108,yellow);
    casing(wrist,flange,.086,white);

    // The open jaws straddle the pickup point, even when the wrist rotates.
    ctx.save();
    ctx.translate(flange.x,flange.y);
    ctx.rotate(Math.atan2(tcp.y-flange.y,tcp.x-flange.x)-Math.PI/2);
    for(const side of [-1,1]) {
      const bend={x:side*.064*scale,y:.112*scale};
      casing({x:side*.028*scale,y:.051*scale},bend,.023,white);
      casing(bend,{x:side*.036*scale,y:.17*scale},.023,white);
    }
    plate(-.065*scale,-.023*scale,.13*scale,.095*scale,.02*scale,'#58c7b5');
    disk(0,.025*scale,.014*scale,ball.state.magnet?red:ink);
    ctx.restore();

    for(const [p,label,side] of [[shoulder,'J2',-1],[elbow,'J3',-1],[wrist,'J5',1]]) {
      const r=scale*.071;
      disk(p.x,p.y,r,white,edge);
      disk(p.x,p.y,r*.53,ink);
      disk(p.x,p.y,r*.24,'#83dbce');
      ctx.font='bold '+Math.max(11,scale*.041)+'px Arial';
      ctx.textAlign=side<0?'right':'center';
      const x=side<0?p.x-r-6:p.x;
      const y=side<0?p.y+5:p.y-r-6;
      ctx.lineWidth=3;
      ctx.strokeStyle=white;
      ctx.strokeText(label,x,y);
      ctx.fillStyle=ink;
      ctx.fillText(label,x,y);
    }
    ctx.restore();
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
    const scale=Math.min(W/2,H/1.26);
    const originX=W/2, originY=H-0.18*scale;
    ball.setBounds(-originX/scale,(W-originX)/scale);
    const project=p=>({x:originX+p[0]*scale,y:originY-p[2]*scale});
    const surfaceY=px=>originY-ball.groundHeight((px-originX)/scale)*scale;

    const step=scale*.2;
    ctx.font='bold '+(W<480?10:12)+'px Arial';
    ctx.textAlign='left';
    ctx.fillStyle='#38687b';
    for(let i=1;i<=6;i++) {
      const y=originY-i*step;
      if(y<(W<480?80:130)) continue;
      ctx.fillRect(0,y,9,2);
      ctx.fillText((i*.2).toFixed(1)+' m',14,y+4);
    }

    ctx.beginPath();
    ctx.moveTo(0,surfaceY(0));
    for(let px=1;px<W;px++) ctx.lineTo(px,surfaceY(px));
    ctx.lineTo(W,surfaceY(W));
    ctx.strokeStyle=ink;
    ctx.lineWidth=4;
    ctx.stroke();
    ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();
    ctx.fillStyle=currentGeometry.minMovingZ<0?'#ffa18c':'#ffdc91';
    ctx.fill();
    ctx.fillStyle='#e5b567';
    for(let x=0;x<W;x+=38) {
      ctx.fillRect(x,originY+scale*.085,14,4);
      ctx.fillRect(x+20,originY+scale*.14,9,4);
    }
    drawArm(project,scale);
    if (trajectory.enabled) {
      ctx.fillStyle='#a74557';
      for (const segment of trajectory.segments) {
        for (const [x,z] of segment) {
          const p=project([x,0,z]);
          ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fill();
        }
      }
    }
    const sphere=ball.state;
    const center=project([sphere.x,0,sphere.z]);
    const radius=Math.max(5,sphere.radius*scale);
    if (sphere.magnet && !sphere.held && currentGeometry.sites.link_tcp &&
        Math.hypot(sphere.x-currentGeometry.sites.link_tcp[0],
          sphere.z-Math.max(sphere.radius,currentGeometry.sites.link_tcp[2]))<ball.magnetRange) {
      const tcp=currentGeometry.sites.link_tcp;
      const target=project([tcp[0],0,Math.max(sphere.radius,tcp[2])]);
      ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(target.x,target.y);
      ctx.setLineDash([3,4]);ctx.strokeStyle='rgba(178,127,27,.7)';
      ctx.lineWidth=1.5;ctx.stroke();ctx.setLineDash([]);
    }
    ctx.beginPath();ctx.ellipse(center.x,surfaceY(center.x)+5,radius*1.15,3,0,0,Math.PI*2);
    ctx.fillStyle='rgba(90,75,39,.16)';ctx.fill();
    disk(center.x,center.y,radius,red,Math.max(1.5,scale*.007));
    disk(center.x-radius*.32,center.y-radius*.35,radius*.23,white);
  }

  const animator=window.MotionInterpolation.createJointAnimator(angles=>{
    currentGeometry=simulator.poseRadians(angles);
    trajectory.record(currentGeometry.sites.link_tcp);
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
      ball.step(dt,tcp,gripperVelocity);
      if (!wasHeld && ball.state.held) throwVelocity.reset();
      if (ball.state.held) throwVelocity.push(time,ball.state.x,ball.state.z);
      else if (wasHeld) throwVelocity.reset();
      if (wasHeld && !ball.state.held)
        ballStatus.textContent='磁吸已开启 · 将夹爪抬回地面以上';
    }
    lastBallFrame=time;
    lastTcp=tcp ? [tcp[0],tcp[2]] : null;
    if (ball.state.held && ballStatus.textContent.startsWith('磁吸'))
      ballStatus.textContent='已吸住 · 向上挥臂时松手抛球';
    const record=heightRecord.update(time,ball.state);
    ballHeight.textContent=String(record.currentMm);
    ballPeak.textContent=String(record.bestMm);
    ballRecord.hidden=record.badgeMm===null;
    if (record.badgeMm!==null)
      ballRecord.textContent=`新纪录 · ${record.badgeMm} mm`;
    draw();
    requestAnimationFrame(animateBall);
  }
  requestAnimationFrame(animateBall);
})();
