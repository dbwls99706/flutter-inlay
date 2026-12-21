const exCompose=(a,b)=>[...placePoint(a,b),a[2]+b[2]];
function exClip(r,x,y,d){
  let out=[];
  if(!r.length)return out;
  let a=r.at(-1),f=x*a[0]+y*a[1]-d;
  for(let b of r){
    const h=x*b[0]+y*b[1]-d;
    if(f*h<0)out.push(vmix(a,b,f/(f-h)));
    if(h>=0)out.push(b);
    a=b;f=h
  }
  return out
}
function exIntersection(a,b){
  let r=a,p=b.at(-1);
  for(let q of b){
    const dx=q[0]-p[0],dy=q[1]-p[1];
    if(dx*dx+dy*dy<1e-18){p=q;continue}r=exClip(r,-dy,dx,dx*p[1]-dy*p[0]);if(r.length<3)return [];
    p=q
  }
  return r
}
function exCell(r,m=still){return {r,m}}
function exMove(cell,z){
  return exCell(cell.r.map(p=>placePoint(z,p)),exCompose(cell.m,inverse(z)))
}
function exBlock(w,h,cells){
  return {w,h,size:w*h,cells:cells.filter(c=>exArea(c.r)>1e-12)}
}
function exRotate(a){
  return exBlock(a.h,a.w,a.cells.map(c=>exMove(c,[a.h,0,Math.PI/2])))
}
function exLong(a){return a.w<a.h?exRotate(a):a}
function exTriangles(g){
  const data=earcut.flatten(g),tri=earcut(data.vertices,data.holes,2),p=g.flat(),out=[];
  for(let i=0;i<tri.length;i+=3){
    const t=[p[tri[i]],p[tri[i+1]],p[tri[i+2]]];
    if(exArea(t)<0)t.reverse();
    if(exArea(t)>1e-11)out.push(exTri(t))
  }
  return out
}
function exTri(t){
  let j=0;
  for(let i=1;i<3;i++)if(vd(t[i],t[(i+1)%3])>vd(t[j],t[(j+1)%3]))j=i;
  const [p,q,r]=[t[j],t[(j+1)%3],t[(j+2)%3]];
  if(Math.abs((p[0]-r[0])*(q[0]-r[0])+(p[1]-r[1])*(q[1]-r[1]))<1e-8)
    j=(j+(vd(p,r)>vd(q,r)?2:1))%3;
  const a=t[j],b=t[(j+1)%3],c=t[(j+2)%3],w=vd(a,b);
  const m=[...a,Math.atan2(b[1]-a[1],b[0]-a[0])];
  const x=Math.max(0,Math.min(w,placePoint(inverse(m),c)[0])),h=exArea(t)/w;
  const left=[x/2,h],right=[(x+w)/2,h];
  return exBlock(w,h,[
    exCell([[0,0],[w,0],right,left],m),
    exCell([[0,0],left,[0,h]],exCompose(m,[x,2*h,Math.PI])),
    exCell([[w,0],[w,h],right],exCompose(m,[w+x,2*h,Math.PI]))
  ])
}
// A monotone trapezoid becomes one rectangle when its two end flaps
// can swing into the opposite corners without crossing the other side.
function exTrap(a,b,c,d,pose){
  const w=b[0]-a[0],l=(a[1]+b[1])/2,u=(c[1]+d[1])/2,h=u-l;
  if(l>Math.min(c[1],d[1])+1e-10||u<Math.max(a[1],b[1])-1e-10){
    let out=[];
    for(let r of [[a,b,c],[a,c,d]])if(exArea(r)>1e-10)out.push(exTri(r.map(p=>placePoint(pose,p))));
    return out
  }
  const m=exCompose(pose,[a[0],l,0]);
  let r=[a,b,c,d].map(p=>[p[0]-a[0],p[1]-l]);
  return [exBlock(w,h,[
    exCell(exClip(exClip(r,0,1,0),0,-1,-h),m),
    exMove(exCell(exClip(r,0,-1,0),m),[w,0,Math.PI]),
    exMove(exCell(exClip(r,0,1,h),m),[w,2*h,Math.PI])
  ])]
}
function exSlabs(g,angle){
  const rotated=mapLoops(g,p=>turn(p,angle)),edges=[],poses=[0,0,-angle];
  const xs=rotated.flat().map(p=>p[0]).sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>1e-10);
  const cuts=[];
  for(let r of rotated)for(let i=0;i<r.length;i++){
    let p=r[i],q=r[(i+1)%r.length];if(p[0]>q[0])[p,q]=[q,p];
    if(q[0]-p[0]<1e-10)continue;
    let f=(q[1]-p[1])/(q[0]-p[0]);
    edges.push({p,q,at:x=>p[1]+(x-p[0])*f})
  }
  for(let i=1;i<xs.length;i++){
    let l=xs[i-1],r=xs[i],mid=(l+r)*.5;
    let lines=edges.filter(e=>e.p[0]<mid&&e.q[0]>mid).sort((a,b)=>a.at(mid)-b.at(mid));
    if(lines.length%2)return [];
    for(let j=1;j<lines.length;j+=2){
      let a=lines[j-1],b=lines[j];
      let prev=cuts.findLast(z=>z.r===l&&z.a===a&&z.b===b);
      if(prev)prev.r=r;else cuts.push({a,b,l,r})
    }
  }
  return cuts.flatMap(({a,b,l,r})=>exTrap([l,a.at(l)],[r,a.at(r)],[r,b.at(r)],[l,b.at(l)],poses))
}
function exBlocks(input){
  let data=[];
  for(let p of input.groups||cutIslands(input.rings)){
    let g=p.g,options=[exTriangles(g)];
    if(g.flat().length<800){
      const dirs=[0,Math.PI/2];
      if(g.flat().length<40)for(let e of edges(g))for(let a of [-e.a,Math.PI/2-e.a])
        if(!dirs.some(t=>Math.abs(Math.sin(a-t))<1e-9))dirs.push(a);
      for(let a of dirs)options.push(exSlabs(g,a))
    }
    let best,cost=Infinity;
    for(let blocks of options){
      let area=blocks.reduce((s,b)=>s+b.size,0);
      if(!blocks.length||Math.abs(area-p.area)>1e-6)continue;
      let val=blocks.reduce((s,b)=>s+2.4+b.cells.length+.007*Math.max(b.w,b.h)+.009*Math.min(700,Math.max(b.w/b.h,b.h/b.w)),0);
      if(val<cost){best=blocks;cost=val}
    }
    if(!best)throw Error('윤곽 분할에서 면적 오차가 발생했어요.');
    data.push(...best.map(exLong))
  }
  return data
}
// Common parallelogram with adjacent sides a and b and altitude h.
// Horizontal translations by a tile its first rectangular fundamental
// domain. Rotate by -theta, translate modulo b to recover the second.
function exResize(A,b,side=1){
  const {w:a,h}=A,H=a*h/b;
  if(Math.abs(a-b)<1e-10)return A.cells;
  if(Math.abs(h-b)<1e-10)return exRotate(A).cells;
  if(b<h-1e-9)throw Error('공통 밑변이 너무 짧아요.');
  const d=side*Math.sqrt(Math.max(0,(b-h)*(b+h))),s=d/h,angle=-Math.atan2(h,d);
  let out=[];
  // Put both wrap cuts through the same parallelogram vertex. With
  // comparable aspect ratios the two seams then yield three pieces.
  for(let orig of A.cells){
    const c=exMove(orig,[d,0,0]);
    const z=c.r.map(([x,y])=>x-s*y);
    const lo=Math.floor(Math.min(...z)/a),hi=Math.floor(Math.max(...z)/a);
    if(hi-lo>1200)throw Error('너무 가느다란 조각이 있어요.');
    for(let k=lo;k<=hi;k++){
      const r=exClip(exClip(c.r,1,-s,k*a),-1,s,-(k+1)*a);
      if(exArea(r)<1e-11)continue;
      let t=exMove(exMove(exCell(r,c.m),[-k*a,0,0]),[0,H,angle]);
      let xs=t.r.map(p=>p[0]),start=Math.floor(Math.min(...xs)/b),end=Math.floor(Math.max(...xs)/b);
      if(end-start>1200)throw Error("가느다란 띠");
      for(let l=start;l<=end;l++){
        let p=exClip(exClip(t.r,1,0,l*b),-1,0,-(l+1)*b);
        if(exArea(p)>1e-11)out.push(exMove(exCell(p,t.m),[-l*b,0,0]))
      }
    }
  }
  return out
}
// Choose a shape/area-adapted section. Prefer exposing a full side,
 // and avoid long thin scraps from the two sides of a pairing.
function exTake(a,mass,axis){
  if(a.size-mass<1e-9)return [a,null];
  const b=axis?exRotate(a):a,w=mass/b.h;
  let l=[],r=[];
  for(let c of b.cells){
    l.push(exCell(exClip(c.r,-1,0,-w),c.m));
    r.push(exMove(exCell(exClip(c.r,1,0,w),c.m),[-w,0,0]))
  }
  return [exLong(exBlock(w,b.h,l)),exLong(exBlock(b.w-w,b.h,r))]
}
function exOverlay(blocks,side){
  let best=overlayDirection(blocks,side,false);
  if(blocks.length===2&&best.length>3&&best.length<28){
    const alt=overlayDirection(blocks,side,true);
    if(alt.length<best.length)best=alt
  }
  return best
}
function overlayDirection(blocks,side,reverse){
  const b=Math.max(...blocks.map(a=>a.h)),wide=reverse?blocks.reduce((v,u)=>v.w>u.w?v:u):blocks.find(a=>a.w>=b&&a.w===Math.min(...blocks.map(x=>x.w)))||blocks[0];
  const width=wide.w;
  let current=wide.cells.map(c=>{let poses=[];poses[blocks.indexOf(wide)]=c.m;return {r:c.r,poses}});
  for(let j=0;j<blocks.length;j++){
    if(blocks[j]===wide)continue;
    const group=exResize(blocks[j],width,side),cells=[];
    for(let t of current)for(let c of group){
      let r=exIntersection(t.r,c.r);
      if(exArea(r)<1e-10)continue;
      const poses=t.poses.slice();poses[j]=c.m;
      cells.push({r,poses})
    }
    current=cells
  }
  return current
}
function exPlan(lists,mode){
  let queues=lists.map(l=>l.slice().sort((a,b)=>mode===1?a.size-b.size:mode===2?a.w-b.w:a.h-b.h));
  let result=[];
  while(queues.every(q=>q.length)){
    const blocks=queues.map(q=>q.pop()),m=Math.min(...blocks.map(a=>a.size));
    let cut=blocks.map(a=>exTake(a,m,0)),minw=Math.min(...cut.map(([b])=>b.w));
    for(let i=0;i<blocks.length;i++)if(blocks[i].size>m+1e-9){
      let alt=exTake(blocks[i],m,1);
      if(Math.abs(Math.log(alt[0].w/minw))+.02<Math.abs(Math.log(cut[i][0].w/minw)))cut[i]=alt
    }
    for(let [j,[,rest]] of cut.entries())if(rest){
      if(mode===3){
        let q=queues[j],k=q.findIndex(a=>a.h>=rest.h);
        q.splice(k<0?q.length:k,0,rest)
      }else queues[j].push(rest)
    }
    const pack=cut.map(row=>row[0]);
    let one=exOverlay(pack,1);
    if(one.length>3&&one.length<40){
      const two=exOverlay(pack,-1);
      if(two.length<one.length)one=two
    }
    if(Math.abs(one.reduce((a,c)=>a+exArea(c.r),0)-m)>1e-5)throw Error("띠의 면적 오차");
    result.push(...one)
  }
  return result
}
function exToParts(rows){
  return rows.map(({r,poses})=>{
    const points=[];
    for(const p of r)if(!points.length||vd(p,points.at(-1))>1e-9)points.push(p);
    if(points.length>3&&vd(points[0],points.at(-1))<1e-9)points.pop();
    const g=[(points.length>=3?points:r).map(p=>placePoint(poses[0],p))];
    const moves=poses.map((m,j)=>j?exCompose(m,inverse(poses[0])):still);
    return {...island(g),moves}
  })
}

// A rectangular inventory can be re-ordered freely. Make a full-length
// cut only in the block straddling the requested cumulative area.
function partitionLine(row,m,axis){
  let l=[],r=[];
  for(let b of row){
    if(m<1e-8)r.push(b);
    else if(b.size<=m+1e-8){l.push(b);m-=b.size}
    else{let [a,c]=exTake(b,m,axis);l.push(a);r.push(c);m=0}
  }
  if(!l.length||!r.length)throw Error('분할 정밀도 한계');
  return [l,r]
}
function balancedPlan(rows,mode){
  const out=[];
  function split(lists,total,depth){
    if(depth>64)throw Error('분할 깊이 초과');
    const longest=lists.reduce((a,b)=>a.length>b.length?a:b);
    if(longest.length===1){
      const stock=lists.map(l=>l[0]);
      let a=exOverlay(stock,1);
      if(a.length>3&&a.length<35){
        let b=exOverlay(stock,-1);
        if(b.length<a.length)a=b
      }
      for(let p of a)out.push(p);
      return
    }
    let m=0,best=Infinity;
    for(let l of lists){
      let s=0;
      for(let i=0;i<l.length-1;i++){
        s+=l[i].size;
        let score=Math.abs(.5-s/total)+(l===longest?0:.07);
        if(score<best){best=score;m=s}
      }
    }
    const both=lists.map(l=>partitionLine(l,m,mode===2&&depth%2));
    split(both.map(a=>a[0]),m,depth+1);split(both.map(a=>a[1]),total-m,depth+1)
  }
  split(rows.map(l=>l.slice().sort((a,b)=>mode===1?a.w-b.w:mode===2?a.h-b.h:a.size-b.size)),1e5,0);
  return out
}
// Fit whole rectangles first. Bound the number of corner extractions so
// two incommensurable sides never start a subtractive Euclidean loop.
function fitWhole(lists,mode){
  const q=lists.map(l=>l.slice()),out=[];
  for(let step=0;step<lists[0].length+lists[1].length;step++){
    let best=Infinity,pair;
    for(let j=0;j<2;j++)for(let a of q[j])for(let b of q[1-j]){
      if(b.size<a.size-1e-8||b.h<a.h-1e-9||b.w<a.w-1e-9)continue;
      for(let t of [0,1]){
        const w=t?a.h:a.w,h=t?a.w:a.h;
        if(h>b.h+1e-9)continue;
        const score=Math.min(1-w/b.w,1-h/b.h)-.08*a.size/b.size;
        if(score<best){best=score;pair={j,a,b,w,h}}
      }
    }
    if(!pair||best>.45)break;
    const {j,a,b,w,h}=pair;
    q[j].splice(q[j].indexOf(a),1);q[1-j].splice(q[1-j].indexOf(b),1);
    const vertical=Math.abs(b.w-w)<1e-9||Math.abs(b.h-h)>1e-9&&(mode===1?w>b.h:b.w-w>b.h-h);
    const [mid,rem]=exTake(b,vertical?w*b.h:h*b.w,vertical?0:1);
    const [target,rest]=exTake(mid,a.size,Number(Math.abs(mid.w-(vertical?b.h:b.w))>1e-8));
    if(rem)q[1-j].push(rem);
    if(rest)q[1-j].push(rest);
    out.push(...exOverlay(j?[target,a]:[a,target],1))
  }
  return q.every(l=>l.length)?out.concat(exPlan(q,mode)):out
}
function preciseFit(m){
  return m.metrics.every(v=>v.iou>99.999999&&v.overlap<.000001&&v.spill<.000001&&v.miss<.000001)
}
async function solveAdaptive(mod,inputs,progress){
  if(inputs.every(t=>t.groups)&&inputs[0].groups.length<=48&&inputs.every(t=>t.groups.length===inputs[0].groups.length)){
    const uncut=inputs.map(t=>({...t,natural:t.groups.map(p=>p.g)}));
    const ready=wholePieces(mod,uncut,uncut[0].groups.length);
    if(ready&&preciseFit(ready))return ready
  }
  const n=inputs[0].natural?.length;
  if(n&&n<=48&&n!==inputs[0].groups?.length){
    let exact=wholePieces(mod,inputs,n);
    if(exact&&preciseFit(exact))return exact
  }
  inputs=inputs.map(s=>s.groups?s:{...s,groups:s.natural.map(island)});
  if(inputs.length===1)return asSolid(inputs[0].groups.map(p=>({...p,moves:[still]})),inputs);
  await progress(0,.1);
  const rows=inputs.map(exBlocks),count=rows.reduce((s,l)=>s+l.length,0);
  let candidates=[],error;
  function consider(make){
    try{
      const r=make();
      let mass=0,score=r.length;
      for(let a of r){
        let m=exArea(a.r);mass+=m;
        if(m<15)score+=.001;
      }
      if(Math.abs(mass-1e5)<1e-5){
        candidates.push({r,score});
        candidates.sort((a,b)=>a.score-b.score);
        if(candidates.length>3)candidates.pop()
      }
    }catch(e){error=e}
  }
  for(let m of [0,1,2]){
    consider(()=>balancedPlan(rows,m));
    if(count>300&&candidates.length)break
  }
  if(count<150||!candidates.length){
    for(let i of [0,1,2,3])consider(()=>exPlan(rows,i));
    if(rows.length===2&&count<70)for(let i of [0,1,2])consider(()=>fitWhole(rows,i))
  }
  for(let mode of (count<35?[0,1]:[0])){
    const stackedRows=rows.map(l=>stacked(l,mode));
    if(!stackedRows.some((l,i)=>l.length<rows[i].length))continue;
    consider(()=>balancedPlan(stackedRows,2));
    if(count<120){
      consider(()=>exPlan(stackedRows,2));
      consider(()=>exPlan(stackedRows,3));
      consider(()=>balancedPlan(stackedRows,1))
    }
  }
  if(!candidates.length)throw error||Error('조각을 맞추지 못했어요.');
  candidates.sort((a,b)=>a.score-b.score);
  await progress(candidates[0].r.length,.84);
  for(const {r} of candidates.slice(0,3)){
    const result=asSolid(exToParts(r),inputs);
    if(preciseFit(result))return result
  }
  throw Error('조각의 면적 오차가 커서 정밀 조립을 중단했어요.')
}
function stacked(list,mode){
  let q=list.slice(),r=[];
  q.sort((a,b)=>a.size-b.size);
  while(q.length){
    let a=q.pop();
    let match=q.findIndex(b=>Math.abs((mode?b.w:b.h)-(mode?a.w:a.h))<1e-7);
    if(match<0){r.push(a);continue}
    let b=q.splice(match,1)[0];
    if(mode){a=exRotate(a);b=exRotate(b)}
    q.push(exLong(exBlock(a.w+b.w,a.h,[...a.cells,...b.cells.map(c=>exMove(c,[a.w,0,0]))])))
  }
  return r
}
