// REVIEW BEFORE PRUNING: this self-collision warning is provisional. It is not
// MuJoCo's contact solver. Future collision logic belongs in this module.
(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.SelfCollision=api;
})(globalThis,function () {
  'use strict';
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const scale=(v,s)=>[v[0]*s,v[1]*s,v[2]*s];
  function rotate(q,v) {
    const u=[q[1],q[2],q[3]],s=q[0];
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const uu=dot(u,u),uv=dot(u,v);
    return [0,1,2].map(i=>2*uv*u[i]+(s*s-uu)*v[i]+2*s*cross[i]);
  }
  function solve(matrix,rhs) {
    const n=rhs.length;
    const rows=matrix.map((row,i)=>[...row,rhs[i]]);
    for(let col=0;col<n;col++) {
      let pivot=col;
      for(let row=col+1;row<n;row++) if(Math.abs(rows[row][col])>Math.abs(rows[pivot][col])) pivot=row;
      if(Math.abs(rows[pivot][col])<1e-12) return null;
      [rows[col],rows[pivot]]=[rows[pivot],rows[col]];
      const divisor=rows[col][col];
      for(let k=col;k<=n;k++) rows[col][k]/=divisor;
      for(let row=0;row<n;row++) if(row!==col) {
        const factor=rows[row][col];
        for(let k=col;k<=n;k++) rows[row][k]-=factor*rows[col][k];
      }
    }
    return rows.map(row=>row[n]);
  }
  function closest(simplex) {
    let best=null;
    for(let mask=1;mask<(1<<simplex.length);mask++) {
      const indices=[];
      for(let i=0;i<simplex.length;i++) if(mask&(1<<i)) indices.push(i);
      if(indices.length>4) continue;
      const origin=simplex[indices[0]],edges=indices.slice(1).map(i=>sub(simplex[i],origin));
      const weights=edges.length ? solve(edges.map(a=>edges.map(b=>dot(a,b))),
        edges.map(edge=>-dot(origin,edge))) : [];
      if(weights===null) continue;
      const lambda=[1-weights.reduce((sum,value)=>sum+value,0),...weights];
      if(lambda.some(value=>value< -1e-8)) continue;
      let point=[0,0,0];
      indices.forEach((index,i)=>{point=add(point,scale(simplex[index],lambda[i]));});
      const distance=dot(point,point);
      if(!best || distance<best.distance) best={indices,point,distance};
    }
    return best;
  }
  function bounds(points) {
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const p of points) for(let i=0;i<3;i++) {
      min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);
    }
    return {points,min,max};
  }
  function broadOverlap(a,b) {
    return [0,1,2].every(i=>a.max[i]>=b.min[i] && b.max[i]>=a.min[i]);
  }
  function support(a,b,direction) {
    let ap=a.points[0],bp=b.points[0];
    let highest=-Infinity,lowest=Infinity;
    for(const p of a.points) {
      const value=dot(p,direction);
      if(value>highest){highest=value;ap=p;}
    }
    for(const p of b.points) {
      const value=dot(p,direction);
      if(value<lowest){lowest=value;bp=p;}
    }
    return sub(ap,bp);
  }
  function convexOverlap(a,b) {
    if(!broadOverlap(a,b)) return false;
    let simplex=[support(a,b,[1,0,0])];
    for(let iteration=0;iteration<40;iteration++) {
      const current=closest(simplex);
      if(!current) return false;
      if(current.distance<1e-10) return true;
      const direction=scale(current.point,-1);
      const next=support(a,b,direction);
      if(dot(next,direction)+current.distance<1e-9) return false;
      simplex=current.indices.map(i=>simplex[i]);
      if(simplex.some(point=>dot(sub(point,next),sub(point,next))<1e-14)) return false;
      simplex.push(next);
    }
    return false;
  }
  function findContacts(parts,collisionData) {
    if(!collisionData?.hulls) throw new Error('Collision mesh data is not loaded');
    const byName=new Map(parts.map(part=>[part.name,part]));
    const links=['base','link1','link2','link3','link4','link5','link6'];
    const hulls=links.map(name=>{
      const part=byName.get(name);
      if(!part || !collisionData.hulls[name]) throw new Error(`Missing collision geometry: ${name}`);
      return collisionData.hulls[name].map(vertices=>bounds(
        vertices.map(vertex=>add(part.origin,rotate(part.quat,vertex)))));
    });
    const contacts=[];
    for(let i=0;i<links.length;i++) for(let j=i+2;j<links.length;j++) {
      let hit=false;
      for(const a of hulls[i]) {
        for(const b of hulls[j]) if(convexOverlap(a,b)) {hit=true;break;}
        if(hit) break;
      }
      if(hit) contacts.push([links[i],links[j]]);
    }
    return contacts;
  }
  return {findContacts};
});
