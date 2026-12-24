'use strict';
// Draw the skyline once on a low-resolution pixel grid.
function skyline(width,height,floor) {
  const sky=document.createElement('canvas');
  const w=sky.width=width/2,h=sky.height=height/2, g=sky.getContext('2d');
  let seed=109;
  const rand=n=>Math.floor(n*((seed=seed*16807%2147483647)/2147483647));
  function rect(x,y,a,b,color){
    g.fillStyle=color;
    g.fillRect(Math.floor(x),Math.floor(y),a,b);
  }
  const horizon=Math.floor(floor/2-28), sx=Math.floor(w*.61),sy=horizon-38;
  const grad=g.createLinearGradient(0,0,0,horizon);
  ['#101133','#211959','#522486','#b6409d','#ff847e'].forEach((c,i)=>grad.addColorStop([0,.34,.63,.85,1][i],c));
  rect(0,0,w,h,grad);
  for(let i=0;i<w*.52;i++){
    const x=rand(w),y=rand(horizon-18),c=['#a5afff','#917cd9','#f4eeff','#ff9bde'][rand(4)];
    rect(x,y,1,1,c);
    if(i%16===0){rect(x-1,y,3,1,c);rect(x,y-2,1,5,c);rect(x,y,1,1,'white')}
  }
  const glow=g.createRadialGradient(sx,sy,10,sx,sy,106);
  glow.addColorStop(0,'#ff8069bf');glow.addColorStop(1,'#ff556900');
  rect(0,0,w,h,glow);
  const sun=g.createLinearGradient(0,sy-49,0,sy+43);
  sun.addColorStop(0,'#ffdc80');sun.addColorStop(.5,'#ff806f');sun.addColorStop(1,'#fa3695');
  for(let i=-49;i<49;i++){
    const d=Math.round(Math.sqrt(49**2-i*i));
    if(i< -13 || (i+14)%7>Math.floor((i+13)/14))rect(sx-d,sy+i,2*d,1,sun);
  }
  for(let i=0;i<34;i++){
    let x=rand(w),y=horizon-30-rand(78);
    for(let j=0;j<5;j++)rect(x+rand(45)-25,y+rand(6),rand(37)+4,1+rand(2),'#ff79b328');
  }
  for(let layer=0;layer<2;layer++){
    let y=0;
    for(let x=0;x<w;x++){
      y+=rand(3)-1;
      const top=horizon-26+layer*17+Math.floor(Math.sin(x*.047+layer)*8+Math.sin(x*.11)*3+y*.24);
      rect(x,top,1,horizon-top+5,layer?'#542471':'#8b3789');
    }
  }
  for(let layer=0;layer<3;layer++){
    for(let x=-5;x<w;){
      const bw=8+rand(15)+layer*4;
      const edge=Math.abs(x-sx)/w;
      const bh=7+rand(38)+Math.floor(65*edge)-layer*10;
      const y=horizon-bh;
      const c=['#50237b','#291957','#121336'][layer];
      rect(x,y,bw,bh+20,c);rect(x,y,bw,1,'#b05aae66');
      rect(x+2,y-3,bw-6,4,c);
      if(rand(4)===1){
        rect(x+4,y-14,1,13,c);rect(x+4,y-15,1,2,'#ff69ad');
        rect(x+3,y-7,3,7,c);
      }
      if(rand(4)===0)rect(x+1,y+1,1,bh,['#ff6cad','#8351ee','#37b7ef'][rand(3)]);
      for(let j=y+3;j<horizon;j+=4)for(let i=x+3;i<x+bw-2;i+=4){
        if(rand(10)<5)rect(i,j,2,rand(2)+1,['#ff71b4','#9c63f3','#4759b6','#5852b8','#51ccf4','#ffbc86'][rand(6)]);
      }
      x+=bw+rand(3);
    }
  }
  const ground=g.createLinearGradient(0,horizon,0,h);
  ground.addColorStop(0,'#502990');ground.addColorStop(.34,'#211852');ground.addColorStop(1,'#0b102d');
  rect(0,horizon,w,h-horizon,ground);
  g.strokeStyle='#7847c1';g.lineWidth=.65;
  g.beginPath();
  for(let x=-w*3;x<w*4;x+=56){
    g.moveTo(w/2+(x-w/2)*.12,horizon);g.lineTo(x,h);
  }
  g.stroke();
  for(let y=0;y<h-horizon;y=y*1.46+3)rect(0,horizon+y,w,1,'#8551de99');
  rect(0,horizon,w,1,'#ec7bf9');rect(0,floor/2,w,1,'#9164fe');
  return sky;
}

function hull(points){
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[2]-b[2]);
  function half(list){
    const stack=[];
    for(const p of list){
      while(stack.length>=2){
        const a=stack.at(-2),b=stack.at(-1);
        if((b[0]-a[0])*(p[2]-a[2])>(b[2]-a[2])*(p[0]-a[0]))break;
        stack.pop();
      }
      stack.push(p);
    }
    stack.pop();
    return stack;
  }
  return half(sorted).concat(half(sorted.reverse()));
}

function createArt(ctx,view){
  const {w,h,floor,scale,base}=view;
  const sky=skyline(w,h,floor);
  const X=x=>base+x*scale,Y=z=>floor-z*scale;
  const ink='#10132e',cyan='#48faff',yellow='#ffda39';
  function circle(x,y,r,color,border,line=2){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=color;ctx.fill();
    if(border){ctx.strokeStyle=border;ctx.lineWidth=line;ctx.stroke()}
  }
  function box(x,y,a,b,c){ctx.fillStyle=c;ctx.fillRect(x,y,a,b)}
  function star(x,y,s,c){
    box(x-1,y-s,3,s*2,c);box(x-s,y-1,s*2,3,c);box(x-3,y-3,7,7,c);
  }
  function label(msg,x,y,size,color){
    ctx.font=size+'px Pixel, monospace';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle=ink;ctx.strokeText(msg,x,y);
    ctx.fillStyle=ink;ctx.fillText(msg,x+2,y+3);ctx.fillStyle=color;ctx.fillText(msg,x,y);
  }
  function arm(pose){
    ctx.save();ctx.translate(base,floor);ctx.scale(scale/600,scale/600);
    ctx.lineJoin='round';
    ctx.beginPath();ctx.ellipse(0,8,144,15,0,0,Math.PI*2);ctx.fillStyle='#08091dae';ctx.fill();
    box(-99,-7,198,24,ink);box(-93,-12,186,24,ink);box(-90,-8,180,6,'#969bc4');
    box(-94,1,188,12,'#343956');
    for(let i=-84;i<88;i+=18){
      ctx.fillStyle='#ffbe36';ctx.beginPath();ctx.moveTo(i,2);ctx.lineTo(i+9,2);ctx.lineTo(i+2,12);ctx.lineTo(i-7,12);ctx.fill();
    }
    for(const [i,part] of pose.parts.entries()){
      const outline=hull(part.points);
      const xs=outline.map(p=>p[0]*600),ys=outline.map(p=>-p[2]*600);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      const grad=right-left>bottom-top?ctx.createLinearGradient(0,top,0,bottom):ctx.createLinearGradient(left,0,right,0);
      const colors=i>=7||i===4?['#abb6dc','#59668b','#353d62','#1b2143']:['#ffffff','#f0f6ff','#b2c2e2','#778ab3'];
      colors.forEach((c,k)=>grad.addColorStop([0,.35,.78,1][k],c));
      ctx.beginPath();outline.forEach((p,j)=>ctx.lineTo(xs[j],ys[j]));ctx.closePath();
      ctx.strokeStyle=ink;ctx.lineWidth=i>=7?4:7;ctx.stroke();ctx.fillStyle=grad;ctx.fill();
      if(i===0){
        box(-31,-52,45,16,ink);box(-27,-48,22,7,cyan);box(0,-48,9,7,'#5b638a');
        for(let k=0;k<3;k++)box(-26,-30+k*6,36,3,'#5c6886');
      }
      if(i===2||i===4){
        const a=pose.joints['joint'+(i===4?3:i)],b=pose.joints['joint'+(i+1)];
        ctx.save();ctx.translate((a[0]+b[0])*300,-(a[2]+b[2])*300);
        ctx.rotate(Math.atan2(a[2]-b[2],b[0]-a[0]));
        if(i===4){
          ctx.font='900 18px Arial';ctx.textAlign='center';ctx.fillStyle='#f3f8ff';ctx.fillText('xArm',50,-1);
        }else{
          for(let k=-1;k<=1;k++)box(k*7,-6,3,12,'#566484');
        }
        ctx.restore();
      }
    }
    for(const j of [2,3,5]){
      const p=pose.joints['joint'+j],x=p[0]*600,y=-p[2]*600,r=j===5?23:30;
      circle(x,y,r,'#dce9ff',ink,4);circle(x,y,r*.78,'#586389',ink,3);
      circle(x,y,r*.59,'#202944',ink);circle(x,y,r*.36,'#207eb4',cyan,3);
      circle(x,y,r*.19,'#98ffff');
      for(let a=0;a<4;a++)circle(x+Math.cos(a*1.57+.75)*r*.89,y+Math.sin(a*1.57+.75)*r*.89,1.7,ink);
    }
    ctx.restore();
  }
  function hoop(t,clock){
    const x=X(t.x),y=Y(t.z),r=t.r*scale,color=t.gold?yellow:cyan;
    ctx.save();ctx.translate(x,y);ctx.rotate(.16);
    ctx.shadowColor=color;
    for(const [sw,c,blur] of [[21,'#141335',0],[14,color,24],[6,'#ffffff',9]]){
      ctx.beginPath();ctx.ellipse(0,0,r*.56,r,0,0,Math.PI*2);
      ctx.strokeStyle=c;ctx.lineWidth=sw;ctx.shadowBlur=blur;ctx.stroke();
    }
    ctx.shadowBlur=0;
    for(let i=0;i<14;i++){
      const a=i*2.4+clock*.32,d=r+18+(i*13)%27;
      const px=Math.cos(a)*d*.78,py=Math.sin(a)*d;
      if(i%4===0)star(px,py,7+2*Math.sin(clock*4+i),color);
      else box(px,py,4,4,color);
    }
    ctx.restore();
    label('+'+t.points,x,y+r+48,18,color);
  }
  function ball(b,held){
    const x=X(b.x),y=Y(b.z),r=b.radius*scale;
    ctx.save();
    ctx.shadowColor='#ffb514';ctx.shadowBlur=held?34:19;
    const g=ctx.createRadialGradient(x-r*.3,y-r*.45,2,x,y,r);
    g.addColorStop(0,'#ffffc1');g.addColorStop(.38,'#ffe940');g.addColorStop(.8,'#ffca09');g.addColorStop(1,'#ff880d');
    circle(x,y,r,g,'#fff39a',2);ctx.restore();
    circle(x-r*.33,y-r*.41,r*.18,'white');
    if(held){
      ctx.strokeStyle=cyan;ctx.lineWidth=2;ctx.setLineDash([8,7]);
      ctx.beginPath();ctx.arc(x,y,r+8,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    }
  }
  function scene(pose,b,t,clock,dots,particles){
    ctx.imageSmoothingEnabled=false;ctx.drawImage(sky,0,0,w,h);
    arm(pose);
    dots.forEach(({x,z},i)=>circle(X(x),Y(z),4,'rgba(255,240,151,'+(1-i/dots.length*.68)+')'));
    hoop(t,clock);ball(b,b.held);
    for(const p of particles){
      ctx.globalAlpha=Math.min(1,p.life*3);
      if(p.text)label(p.text,X(p.x),Y(p.z),25,p.c);
      else box(X(p.x),Y(p.z),7,7,p.c);
    }
    ctx.globalAlpha=1;
  }
  return scene;
}
