(() => {
  'use strict';
  const model = window.MODEL_DATA;
  if (!model) throw new Error('data/model_data.js could not be loaded.');

  const simulator = window.XArmSimulator.createSimulator(model);
  const count = simulator.count;
  const state = {j2: null, j3: null, j5: null, dragPose:null};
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
  function hull(points) {
    const sorted = [...points].sort((a,b) => a.x-b.x || a.y-b.y);
    const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const lower=[], upper=[];
    for (const p of sorted) {while(lower.length>1 && cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
    for (let i=sorted.length-1;i>=0;i--) {const p=sorted[i];while(upper.length>1 && cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
    lower.pop();upper.pop();return lower.concat(upper);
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

    const floorY=originY;
    const step=scale*.2;
    ctx.font='11px monospace';
    ctx.textAlign='left';
    ctx.beginPath();
    for(let x=originX%step;x<W;x+=step) {
      ctx.moveTo(x,0);ctx.lineTo(x,H);
    }
    for(let y=originY%step;y<H;y+=step) {
      ctx.moveTo(0,y);ctx.lineTo(W,y);
    }
    ctx.lineWidth=1;ctx.strokeStyle='#203148';ctx.stroke();
    for(let i=0;i<=5;i++) {
      const y=originY-i*step;
      if(y<85) continue;
      ctx.fillStyle='#839ab4';ctx.fillText((i*.2).toFixed(1)+' m',9,y-6);
    }
    ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(0,surfaceY(0));
    for (let px=1;px<W;px++) ctx.lineTo(px,surfaceY(px));
    ctx.lineTo(W,surfaceY(W));ctx.lineTo(W,H);ctx.closePath();
    ctx.fillStyle='#182739';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,surfaceY(0));
    for (let px=1;px<W;px++) ctx.lineTo(px,surfaceY(px));
    ctx.lineTo(W,surfaceY(W));
    ctx.strokeStyle='#607a99';ctx.lineWidth=1.5;ctx.stroke();
    ctx.strokeStyle='#2a3d54';ctx.lineWidth=1;ctx.beginPath();
    for(let x=0;x<W;x+=10) {
      ctx.moveTo(x,originY+2);ctx.lineTo(x-7,originY+9);
    }
    ctx.stroke();
    const colors={base:'#7991aa',link1:'#a9becf',link2:'#f1f7ff',link3:'#c2d6ea',
      link4:'#8daac9',link5:'#51dcc9',link6:'#b8d1e5'};
    for (const part of currentGeometry.parts) {
      const outline=hull(part.points.map(project));
      if (outline.length<3) continue;
      ctx.beginPath();ctx.moveTo(outline[0].x,outline[0].y);
      for (let i=1;i<outline.length;i++)ctx.lineTo(outline[i].x,outline[i].y);
      ctx.closePath();
      const left=Math.min(...outline.map(p=>p.x)),right=Math.max(...outline.map(p=>p.x));
      const metal=ctx.createLinearGradient(left,0,right,0);
      metal.addColorStop(0,'#738ca6');
      metal.addColorStop(.38,colors[part.name] || '#9ab2cc');
      metal.addColorStop(1,'#607f9e');
      ctx.fillStyle=metal;ctx.fill();
      ctx.lineWidth=1.2;ctx.strokeStyle='#101f34';ctx.stroke();
    }
    if (currentGeometry.minMovingZ<0) {
      ctx.fillStyle='rgba(203,62,58,.16)';ctx.fillRect(0,floorY,W,H-floorY);
    }

    const j=currentGeometry.joints;
    ctx.setLineDash([5,5]);ctx.lineWidth=1.5;ctx.strokeStyle='#415b73';
    const chain=['joint1','joint2','joint3','joint4','joint5','joint6'];
    ctx.beginPath();chain.forEach((name,i)=>{const p=project(j[name]);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});
    if (currentGeometry.sites.link_tcp) {const p=project(currentGeometry.sites.link_tcp);ctx.lineTo(p.x,p.y);}
    ctx.stroke();ctx.setLineDash([]);
    for (const name of ['joint2','joint3','joint5']) {
      const p=project(j[name]);
      const r=Math.max(6,scale*.038);
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
      ctx.fillStyle='#20374b';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#dbedff';ctx.stroke();
      ctx.beginPath();ctx.arc(p.x,p.y,r*.48,0,Math.PI*2);
      ctx.fillStyle='#57e3cf';ctx.fill();
      ctx.font='bold 12px monospace';
      const x=p.x+(name==='joint5'?r+6:-r-22);
      ctx.lineWidth=3;ctx.strokeStyle='#111e30';
      ctx.strokeText('J'+name.at(-1),x,p.y+4);
      ctx.fillText('J'+name.at(-1),x,p.y+4);
    }
    if (currentGeometry.sites.link_tcp) {
      const p=project(currentGeometry.sites.link_tcp);
      ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fillStyle='#e15d4c';ctx.fill();
      ctx.fillStyle='#ff9486';ctx.font='bold 12px "Segoe UI",sans-serif';ctx.fillText('TCP',p.x+9,p.y+3);
    }
    if (trajectory.enabled) {
      ctx.fillStyle='#ff7567';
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
    const shine=ctx.createRadialGradient(
      center.x-radius*.35,center.y-radius*.4,1,center.x,center.y,radius);
    shine.addColorStop(0,'#fff7bd');
    shine.addColorStop(.55,'#f4cd53');
    shine.addColorStop(1,'#d99b13');
    ctx.beginPath();ctx.arc(center.x,center.y,radius,0,Math.PI*2);
    ctx.shadowColor='#ffbc33';ctx.shadowBlur=12;ctx.fillStyle=shine;ctx.fill();ctx.shadowBlur=0;
    ctx.lineWidth=1.5;ctx.strokeStyle='#ffdb6b';ctx.stroke();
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
