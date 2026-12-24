'use strict';
const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const sim=XArmSimulator.createSimulator(MODEL_DATA);
const sampler=ThrowVelocity.createThrowVelocitySampler();
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const home=()=>({joint2:-.77,joint3:-.75,joint5:1.33});
const keys=new Set();
let view,draw,pose,angles,goal,physics,ball,target,pointer,mode='ready',previous;
let score,hits,combo,level,time,flight,clock=0,particles=[],best=0,muted=false,zh=false,audio;
try{best=Number(localStorage.getItem('xarm-best'))||0}catch{}
const tr=(en,cn)=>zh?cn:en;

function beep(freq,duration=.1,end=freq){
  if(muted||!window.AudioContext)return;
  audio??=new AudioContext();
  if(audio.state==='suspended')audio.resume();
  const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  osc.type='triangle';osc.frequency.value=freq;
  osc.frequency.exponentialRampToValueAtTime(end,now+duration);
  gain.gain.value=.14;gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(now+duration);
}
function resize(){
  const mobile=matchMedia('(max-width:740px) and (orientation:portrait)').matches;
  view=mobile?{w:800,h:900,base:170,floor:675,scale:465}:{w:1200,h:580,base:253,floor:475,scale:595};
  canvas.width=view.w*1.5;canvas.height=view.h*1.5;
  ctx.setTransform(1.5,0,0,1.5,0,0);
  draw=createArt(ctx,view);
  if(physics){bounds();placeTarget()}
}
function bounds(){physics.setBounds(-view.base/view.scale,(view.w-view.base)/view.scale)}
function placeTarget(){
  const positions=[[.81,.47],[.75,.27],[.85,.56],[.69,.39],[.82,.32],[.74,.59]];
  const [x,z]=positions[hits%positions.length];
  target={x:(x*view.w-view.base)/view.scale,z,center:z,r:Math.max(.089,.144-(level-1)*.011),gold:hits%5===4};
  if(view.h>view.w){target.center=target.z=z*1.42;target.x*=1.035}
}
function serve(){
  flight=0;pointer=null;keys.clear();angles=home();goal={...angles};
  pose=sim.poseRadians(angles);pose.source=angles;
  const [x,,z]=pose.sites.link_tcp;
  physics=BallPhysics.createBallPhysics({x,z:z-.061,radius:.038});
  ball=physics.state;bounds();sampler.reset();
}
function reset(play){
  score=hits=0;combo=level=1;time=90;particles=[];
  serve();placeTarget();mode=play?'playing':'ready';ui();
  if(play)beep(330,.23,880);
}
function hud(){
  const seconds=Math.ceil(time),pad=n=>String(n).padStart(2,'0');
  const data={score:String(score).padStart(6,'0'),best:String(best).padStart(6,'0'),
    time:pad(Math.floor(seconds/60))+':'+pad(seconds%60),level:pad(level),combo:'×'+combo};
  for(const [id,value] of Object.entries(data))if($(id).textContent!==value)$(id).textContent=value;
  $('time').style.color=time<=10?'#ff708e':'';
}
function ui(){
  hud();
  document.documentElement.lang=zh?'zh-CN':'en';
  document.querySelectorAll('[data-en]').forEach(el=>el.textContent=zh?el.dataset.zh:el.dataset.en);
  $('lang').textContent=tr('中文','EN');
  $('start').textContent=tr('START GAME','开始游戏');
  $('start').style.display=mode==='ready'?'flex':'none';
  $('pause').disabled=mode==='over'||mode==='ready';
  $('pause').title=tr('Pause / resume','暂停 / 继续')+' (P)';
  $('sound').title=(muted?tr('Unmute','开启声音'):tr('Mute','静音'))+' (M)';
  $('help').title=tr('How to play','玩法说明');
  for(const id of ['pause','sound','help'])$(id).setAttribute('aria-label',$(id).title);
  $('waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 9q3 3 0 6m3-9q6 6 0 12');
  $('overlay').hidden=['playing','ready'].includes(mode);
  if($('overlay').hidden)return;
  const help=mode==='help',over=mode==='over';
  $('title').textContent=help?tr('HOW TO PLAY','玩法说明'):over?tr("TIME'S UP",'时间到'):tr('PAUSED','暂停');
  $('info').innerHTML=help?tr(
    '<p>Throw the ball through the ring in 90 seconds. Chain hits for up to <strong>×5</strong>. Gold rings score double.</p><p><strong>Mouse / touch</strong> · Hold anywhere to grab. Flick up and right, then release while moving. The ball reloads after each shot.</p><p><strong>W / S</strong> shoulder · <strong>A / D</strong> elbow (or arrows)<br><strong>Q / E</strong> or scroll for wrist · Hold <strong>Space / Shift</strong> to grab. Swing with S + D, then release Space.</p><p>P / Esc pause · R restart · M mute</p>',
    '<p>90 秒内把球投进光环。连续命中最高 <strong>5 倍</strong>，金环得分翻倍。</p><p><strong>鼠标 / 触屏</strong> · 按住任意位置吸球，向右上方挥动，趁移动时松开。每次投球后自动归位。</p><p><strong>W / S</strong> 控制肩部，<strong>A / D</strong> 控制肘部，也可用方向键。<strong>Q / E</strong> 或滚轮控制手腕。按住空格或 Shift 吸球，按 S + D 挥动时松开空格。</p><p>P / Esc 暂停 · R 重开 · M 静音</p>'):
    tr('Score','得分')+' <strong>'+score+'</strong>　'+tr('Hits','命中')+' <strong>'+hits+'</strong>　'+tr('Best','最高分')+' <strong>'+best+'</strong>';
  $('resume').textContent=help?tr('Got it','知道了'):over?tr('Play again','再玩一次'):tr('Resume','继续');
  $('restart').style.display=over||help?'none':'grid';
}
function pause(){
  if(mode==='help'){mode=previous;ui();return}
  if(mode==='ready')return;
  if(mode==='over')return;
  mode=mode==='playing'?'paused':'playing';
  clearInput();ui();
}
function clearInput(){
  keys.clear();pointer=null;
  if(ball.held){
    physics.setMagnet(false);
    ball.z=Math.max(ball.radius,ball.z-.061);
    goal={...angles};
  }
}
function showHelp(){
  if(mode==='help'){pause();return}
  previous=mode;mode='help';clearInput();ui();
}
$('lang').onclick=()=>{zh=!zh;ui()};
$('sound').onclick=()=>{muted=!muted;ui();beep(520)};
$('help').onclick=showHelp;
$('start').onclick=$('restart').onclick=()=>reset(true);
$('resume').onclick=()=>mode==='over'?reset(true):pause();
$('pause').onclick=pause;

// Solve the shoulder and elbow in the simulator's X/Z plane. For a given
// wrist angle the vector from elbow to tool is a single rigid segment.
function steer(x,z){
  const zero=sim.poseRadians({joint5:goal.joint5},{jointsOnly:true});
  const a=zero.joints.joint2,b=zero.joints.joint3,c=zero.sites.link_tcp;
  const u=Math.hypot(b[0]-a[0],b[2]-a[2]),v=Math.hypot(c[0]-b[0],c[2]-b[2]);
  const alpha=Math.atan2(b[2]-a[2],b[0]-a[0]),beta=Math.atan2(c[2]-b[2],c[0]-b[0]);
  z-=a[2];
  const bend=-Math.acos(clamp((x*x+z*z-u*u-v*v)/(2*u*v),-1,1));
  goal.joint3=clamp(beta-alpha-bend,-3.927,.19198);
  goal.joint2=clamp(alpha-Math.atan2(z,x)+Math.atan2(v*Math.sin(bend),u+v*Math.cos(bend)),-2.059,2.0944);
}
function grab(){
  if(mode!=='playing'||flight)return;
  physics.setMagnet(true,pose.sites.link_tcp);
  sampler.reset();sampler.push(clock*1000,ball.x,ball.z);beep(520,.11,920);
}
function launch(){
  let {x,z}=sampler.velocity(clock*1000);
  // Rightward swings get less assistance each level. Drops and backward
  // throws stay unassisted. Faster throws keep their shorter flight time.
  if(x>.35 && z>-.3 && target.x>ball.x){
    x*=1.32;z*=1.32;
    const travel=clamp((target.x-ball.x)/x,.21,.53);
    const assist=Math.max(.31,.72-.07*(level-1));
    x+=( (target.x-ball.x)/travel-x )*(assist+.05);
    z+=( (target.z-ball.z)/travel+4.905*travel-z )*assist;
  }
  return {x:clamp(x,-4,5),z:clamp(z,-4,4)};
}
function release(){
  if(mode!=='playing'||pointer||keys.has(' ')||keys.has('shift')||!ball.magnet)return;
  const held=ball.held;
  physics.setMagnet(false,null,launch());
  if(held){flight=.001;beep(410,.18,110)}
}
function move(e){
  if(!pointer||pointer.id!==e.pointerId)return;
  const factor=view.w/canvas.clientWidth/view.scale;
  steer(clamp(pointer.x+(e.clientX-pointer.px)*factor,.08,.78),
        clamp(pointer.z-(e.clientY-pointer.py)*factor,.075,.76));
}
canvas.onpointerdown=e=>{
  if(e.button!==0||pointer||flight)return;
  if(mode==='ready')reset(true);
  if(mode!=='playing')return;
  canvas.setPointerCapture(e.pointerId);
  grab();
  pointer={id:e.pointerId,x:ball.x,z:ball.z,px:e.clientX,py:e.clientY};
};
canvas.onpointermove=move;
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(pointer?.id===e.pointerId){pointer=null;release()}
};
canvas.onwheel=e=>{
  e.preventDefault();
  if(mode==='playing'&&!flight)goal.joint5=clamp(goal.joint5+Math.sign(e.deltaY)*.15,-1.69297,3.14159);
};
window.onkeydown=e=>{
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.altKey||e.metaKey||![' ','shift','arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','q','e','r','m','p','escape','enter'].includes(k))return;
  if(k==='enter'&&e.target.tagName==='BUTTON')return;
  e.preventDefault();if(e.repeat)return;
  if(k==='r')return reset(true);
  if(k==='m')return $('sound').click();
  if(k==='p'||k==='escape')return pause();
  if(k==='enter')return mode==='ready'||mode==='over'?reset(true):pause();
  if(mode==='ready')reset(true);
  if(mode!=='playing'||flight)return;
  keys.add(k);
  if(k===' '||k==='shift')grab();
};
window.onkeyup=e=>{keys.delete(e.key.toLowerCase());release()};
window.onblur=()=>{if(mode==='playing')pause()};

function finish(hit){
  if(hit){
    const gain=100*combo*(target.gold?2:1);
    score+=gain;hits++;combo=Math.min(5,combo+1);level=1+Math.floor(hits/3);
    if(score>best){best=score;try{localStorage.setItem('xarm-best',best)}catch{}}
    for(let i=0;i<38;i++){
      particles.push({x:ball.x,z:ball.z,vx:Math.random()*1.5-.75,vz:Math.random()*1.6-.6,
        life:.35+Math.random()*.42,c:['#ffda45','#fff','#6fffff','#ff78d2'][i%4]});
    }
    particles.push({x:ball.x,z:ball.z+.08,vx:0,vz:.24,text:'+'+gain,c:'#ffde47',life:.85});
    beep(480+combo*70,.35,1450);placeTarget();
  }else{combo=1;beep(180,.2,70)}
  serve();
}
function step(dt){
  clock+=dt;
  time=Math.max(0,time-dt);
  if(!time){mode='over';beep(600,.65,120);ui();return}
  for(const p of particles){
    p.life-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;if(!p.text)p.vz-=dt*2;
  }
  particles=particles.filter(p=>p.life>0);
  if(level>1)target.z=target.center+Math.sin(clock*Math.min(4,1+level*.4))*.095;
  if(flight){
    flight+=dt;
    physics.step(dt);
    if(((ball.x-target.x)/(target.r*.56+ball.radius))**2+((ball.z-target.z)/(target.r+ball.radius*.6))**2<1)finish(true);
    else if(ball.z<=ball.radius+.002||flight>1.3||ball.z>(view.floor+35)/view.scale)finish(false);
    return;
  }

  const down=(...k)=>Number(k.some(v=>keys.has(v)));
  goal.joint2=clamp(goal.joint2+dt*5.6*(down('s','arrowdown')-down('w','arrowup')),-2.059,2.0944);
  goal.joint3=clamp(goal.joint3+dt*6.3*(down('a','arrowleft')-down('d','arrowright')),-3.927,.19198);
  goal.joint5=clamp(goal.joint5+dt*4*(down('e')-down('q')),-1.69297,3.14159);
  const next={};
  for(const j in goal)next[j]=angles[j]+(goal[j]-angles[j])*(1-Math.exp(-dt*15));
  if(Object.keys(next).every(j=>next[j]===angles[j])){
    sampler.push(clock*1000,ball.x,ball.z);return;
  }
  const tcp=sim.poseRadians(next,{jointsOnly:true}).sites.link_tcp;
  if(tcp[2]>.055&&tcp[2]<view.floor/view.scale-.04&&tcp[0]>physics.minX+.05){
    angles=next;
    if(ball.magnet)physics.step(dt,tcp);
    else {ball.x=tcp[0];ball.z=Math.max(ball.radius,tcp[2]-.061)}
  }else goal={...angles};
  sampler.push(clock*1000,ball.x,ball.z);
}
function preview(){
  const dots=[];
  if(flight)return dots;
  const v=launch();
  if(!ball.held){
    for(let i=1;i<19;i++){
      const t=i/19;
      dots.push({x:ball.x+(target.x-ball.x)*t,z:ball.z+(target.z-ball.z)*t+.78*t*(1-t)});
    }
  }else{
    for(let i=1;i<20;i++){
      const t=i*.029,z=ball.z+v.z*t-4.905*t*t;
      if(z<0)break;
      dots.push({x:ball.x+v.x*t,z});
    }
  }
  return dots;
}
let last=performance.now();
function frame(now){
  const elapsed=(now-last)/1000;last=now;
  let dt=Math.min(.1,elapsed);
  if(mode==='playing'){
    time=Math.max(0,time-Math.max(0,elapsed-dt));
    while(dt>0&&mode==='playing'){const h=Math.min(dt,1/120);step(h);dt-=h}
    if(angles!==pose.source){pose=sim.poseRadians(angles);pose.source=angles}
    hud();
  }
  target.points=100*combo*(target.gold?2:1);
  draw(pose,ball,target,mode==='ready'?now/1000:clock,preview(),particles);
  requestAnimationFrame(frame);
}
window.onresize=resize;
resize();reset(false);requestAnimationFrame(frame);
