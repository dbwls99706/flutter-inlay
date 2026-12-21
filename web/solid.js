// Each entry is one connected polygon (possibly with holes) and one SE(2)
// pose per scene. The worker emits no subpaths with separate trajectories.
const stock=(a,b=[],op=1)=>exBoolean(a,b,op,100000).map(t=>{
  const g=t.g.map(r=>CL.Clipper.CleanPolygon(r.map(([x,y])=>({X:x,Y:y})),.000035).map(p=>[p.X,p.Y])).filter(r=>r.length>2);
  return g.length?island(g):null
}).filter(p=>p&&p.area>.000005);
function bitScore(pkt){
  // Same score as Rattle correlate (252). For small remaining regions
  // skip rows/columns where the two bounding masks cannot intersect.
  const rows=new Uint32Array(pkt.buffer,4),out=new Uint8Array(pkt[1]*4);
  let shifted=new Uint32Array(24);
  for(let n=0;n<pkt[1];n++){
    let m=(n+1)*24,best=0,dist=0,bx=0,by=0,lo=24,hi=0,l=24,h=0;
    for(let i=0;i<24;i++){
      if(rows[i]){lo=Math.min(lo,i);hi=i}
      if(rows[i+m]){l=Math.min(l,i);h=i}
    }
    for(let x=-23;x<=23;x++){
      let any=0;
      for(let i=l;i<=h;i++)any|=shifted[i]=(x<0?rows[i+m]>>>-x:rows[i+m]<<x)&0xffffff;
      if(!any)continue;
      for(let y=lo-h;y<=hi-l;y++){
        let score=0,end=Math.min(hi,h+y);
        for(let i=Math.max(lo,l+y);i<=end;i++){
          let v=rows[i]&shifted[i-y];
          v-=(v>>>1)&0x55555555;
          v=(v&0x33333333)+((v>>>2)&0x33333333);
          score+=(((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24
        }
        const d=x*x+y*y;
        if(score>best||score===best&&d<dist){best=score;dist=d;bx=x;by=y}
      }
    }
    out.set([23+bx,23+by,best,best>>8],n*4)
  }
  return out
}
function solidAlign(mod,A,B,phase){
  const a=A.b,b=B.b,ea=edges(A.g),eb=edges(B.g),limit=Math.min(A.area,B.area);
  const step=Math.max(Math.hypot(a.w,a.h),Math.hypot(b.w,b.h))/23;
  const angles=[],N=phase<3?12:phase<10?8:4;
  const add=r=>{if(!angles.some(x=>Math.cos(x-r)>.999999))angles.push(r)};
  for(let k=0;k<N;k++)add(k*2*Math.PI/N);
  for(let e of ea.slice(0,2))for(let f of eb.slice(0,2))add(f.a-e.a);
  const pkt=new Uint8Array(4+96*(angles.length+1)),dv=new DataView(pkt.buffer);
  pkt.set([252,angles.length]);maskRows(dv,4,B.g,b.x,b.y,step);
  const poses=angles.map((r,i)=>{
    const [x,y]=turn([a.x,a.y],r),g=mapLoops(A.g,p=>turn(p,r));
    maskRows(dv,100+96*i,g,x,y,step);
    return {x:b.x-x,y:b.y-y,r,i,b:boundsOf(g)}
  });
  const scores=phase===0?execute(mod,pkt):bitScore(pkt);
  for(let p of poses){
    const i=4*p.i;
    p.dx=step*(scores[i]-23);p.dy=step*(scores[i+1]-23);p.mass=scores[i+2]+256*scores[i+3]
  }
  poses.sort((a,b)=>b.mass-a.mass);
  let best;
  const seen=new Set();
  function check(x,y,r,bonus=1){
    if(best&&best.region.area>limit-.002)return;
    let key=[x,y,Math.cos(r),Math.sin(r)].map(x=>Math.round(x*1e4)).join();
    if(seen.has(key))return;
    seen.add(key);
    let pose=[x,y,r],inv=inverse(pose);
    let region=stock(A.g,placeLoops(B.g,inv),0)[0];
    if(!region)return;
    let rank=region.area*bonus;
    if(!best||rank>best.rank||region.area>limit-.002)best={rank,region,pose}
  }
  const top=phase<5?3:2;
  for(let e of ea.slice(0,top-1))for(let f of eb.slice(0,top-1)){
    let r=f.a-e.a;
    for(let k of ['p','q']){
      let [x,y]=turn(e[k],r);
      check(f[k][0]-x,f[k][1]-y,r,1.048)
    }
  }
  for(let p of poses.slice(0,top)){
    const {r,x,y,dx,dy}=p;
    const near=(s,t,u)=>Math.abs(s-u)<Math.abs(t-u)?s:t;
    const h=near(b.l-p.b.l,b.r-p.b.r,x+dx),v=near(b.t-p.b.t,b.b-p.b.b,y+dy);
    check(h,v,r,1.03);check(x+dx,y+dy,r);check(x,y,r);
    if(phase<6){check(h,y+dy,r,1.01);check(x+dx,v,r,1.01)}
  }
  return best
}
// Split a single region with a line chosen for good area balance. Only
// accept cuts that leave two connected components and no lost material.
function cleanHalves(p){
  const g=p.g,b=p.b;
  let best;
  const candidates=[0,Math.PI/2,Math.PI/4,-Math.PI/4,...edges(g).map(e=>e.a)];
  if(g.length===1&&g[0].length===3)return regionCut(g,.5).map(island);
  for(let theta of candidates){
    const c=Math.cos(theta),s=Math.sin(theta),R=4*(b.w+b.h)+1;
    const pt=(x,y)=>[b.x+c*x-s*y,b.y+s*x+c*y];
    let lo=-R*.25,hi=R*.25,x;
    for(let k=0;k<13;k++){
      x=(lo+hi)*.5;
      if(massOf(planeSlice(g,c,s,x+b.x*c+b.y*s,1))<p.area*.5)lo=x;else hi=x
    }
    for(let m of [x,0,-R*.051,R*.051]){
      const box=[[pt(-R,-R),pt(m,-R),pt(m,R),pt(-R,R)]];
      const a=stock(g,box,0),d=stock(g,box,2);
      if(a.length!==1||d.length!==1)continue;
      const halves=[a[0],d[0]],ratio=Math.min(...halves.map(q=>q.area))/p.area;
      const score=ratio-.011*halves.reduce((v,q)=>v+(q.b.w*q.b.w+q.b.h*q.b.h)/q.area,0);
      if(!best||score>best.score)best={halves,score};
      break
    }
  }
  if(best)return best.halves;
  // Ear clipping fallback for rings that cross all candidate cut lines.
  const data=earcut.flatten(g),ids=earcut(data.vertices,data.holes,2),vertices=g.flat();
  for(let i=0;i<ids.length;i+=3){
    const hull=solidHull(ids.slice(i,i+3).map(k=>vertices[k]));
    const r=stock(g,[hull],2);
    if(r.length===1&&r[0].area>0&&exArea(hull)>0)return [r[0],island([hull])]
  }
}
function solidHull(p){
  p.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  function chain(pts){
    let q=[];
    for(let v of pts){while(q.length>1&&exArea([q.at(-2),q.at(-1),v])<=1e-8)q.pop();q.push(v)}
    return q.slice(0,-1)
  }
  return [...chain(p),...chain(p.slice().reverse())]
}
function fillBudget(parts,n){
  const done=new Set();
  while(parts.length<n){
    let p=parts.filter(v=>!done.has(v)).sort(byMass)[0];
    if(!p)break;
    let halves=cleanHalves(p);
    if(!halves||halves.some(t=>t.area<.0001)){done.add(p);continue}
    parts.splice(parts.indexOf(p),1,...halves.map(q=>({...q,moves:p.moves})))
  }
}
    function solidSnap(a,b){
      const pts=b.flat();
      return a.map(r=>{
        const out=[];
        for(let i=0;i<r.length;i++){
          const v=r[i],w=r[(i+1)%r.length],x=w[0]-v[0],y=w[1]-v[1],d=x*x+y*y,s=[];
          out.push(v);
          for(const u of pts){
            const dx=u[0]-v[0],dy=u[1]-v[1],z=dx*x+dy*y;
            if(z>0&&z<d&&(x*dy-y*dx)**2<d*1e-8)s.push({z,u})
          }
          for(let t of s.sort((a,b)=>a.z-b.z))out.push(t.u)
        }
        return out
      })
    }
function solidCut(a,b,op){
  const x=solidSnap(a,b),y=solidSnap(b,a);
  const r=stock(x,y,op);
  return r
}
function solidUnion(p,q,relax){
  let g=solidCut(p.g,q.g,1);
  if(g.length===1&&Math.abs(g[0].area-p.area-q.area)<.06)return g[0];
  if(relax)for(let scale of [10000,1000,100]){
    const v=exBoolean([...solidSnap(p.g,q.g),...solidSnap(q.g,p.g)],[],1,scale);
    if(v.length===1&&Math.abs(v[0].area-q.area-p.area)<.12)return v[0]
  }
}
function finishScraps(parts,pending,inputs,relax=false){
  let placed=inputs.map((_,j)=>parts.map(p=>island(placeLoops(p.g,p.moves[j]))));
  let changed=true;
  while(pending.length&&changed){
    changed=false;
    for(let i=pending.length-1;i>=0;i--){
      let q=pending[i],best;
      for(let [k,p] of parts.entries()){
        if(p.b.l>q.b.r+.001||p.b.r<q.b.l-.001||p.b.t>q.b.b+.001||p.b.b<q.b.t-.001)continue;
        const g=solidUnion(p,q,relax);
        if(!g)continue;
        let score=0;
        for(let j=1;j<inputs.length;j++){
          const test=island(placeLoops(q.g,p.moves[j]));
          const inside=massOf(booleanCut(test.g,inputs[j].rings,0));
          let overlap=0;
          for(let [l,peer] of placed[j].entries())if(k!==l&&nearBox(test.b,peer.b))overlap+=massOf(booleanCut(test.g,peer.g,0));
          score+=2*inside-2.15*overlap
        }
        score-=q.area*.004*(g.g[0].length-p.g[0].length);
        if(!best||score>best.score)best={score,k,g}
      }
      if(best){
        const {k,g}=best,p=parts[k];Object.assign(p,g);
        for(let j=1;j<inputs.length;j++)placed[j][k]=island(placeLoops(g.g,p.moves[j]));
        pending.splice(i,1);changed=true
      }
    }
  }
}
async function carveSolid(mod,inputs,n,progress){
  const pool=inputs.map(q=>stock(q.rings)),parts=[],tail=[],total=inputs[0].area;
  if(pool[0].length>n)throw Error('원본이 '+pool[0].length+'개로 떨어져 있어요. 조각 수를 늘리거나 더 단순한 SVG를 선택해 주세요.');
  const groups=pool[0].slice();
  groups.forEach((p,i)=>p.root=i);
  let used=new Set(),sum=0;
  const reserve=Math.min(Math.floor(n*(inputs.slice(1).some(p=>p.rings.length>1)?.085:.175)),n-groups.length);
  const cap=n-reserve;
  while(pool[0].length&&parts.length<cap){
    const gap=groups.length-used.size;
    let k=cap-parts.length===gap?pool[0].findIndex(p=>!used.has(p.root)):0;
    if(k<0)break;
    let src=pool[0].splice(k,1)[0],p=src,moves=[still],picks=[];
    if(used.has(src.root)&&src.area<total*.0014){tail.push(src,...pool[0].filter(q=>used.has(q.root)));pool[0]=pool[0].filter(q=>!used.has(q.root));continue}
    const order=inputs.map((_,i)=>i).slice(1).sort((a,b)=>(pool[a][0]?.area||0)-(pool[b][0]?.area||0));
    for(let j of order){
      let plan;
      for(let q of pool[j].slice(0,parts.length>3?1:2)){
        const z=solidAlign(mod,p,q,parts.length);
        if(z&&(!plan||z.rank>plan.rank))plan={...z,q};
        if(plan&&plan.region.area>.91*Math.min(p.area,q.area))break
      }
      if(!plan){p=null;break}
      moves[j]=plan.pose;p=plan.region;picks[j]=plan.q
    }
    if(!p||p.area<.0001||used.has(src.root)&&p.area<total*.0011){
      if(used.has(src.root)){tail.push(src);continue}
      p=src;moves=inputs.map((q,j)=>{let b=pool[j][0]?.b||q.box;return j?[b.x-p.b.x,b.y-p.b.y,0]:still})
    }
    if(src.area-p.area<.01)p=src;
    if(src!==p){
      let rest=solidCut(src.g,p.g,2);
      if(Math.abs(src.area-p.area-rest.reduce((s,v)=>s+v.area,0))>.01){
        rest=[];p=src
      }
      for(let r of rest)if(r.area>1e-5){r.root=src.root;pool[0].push(r)}
      pool[0].sort(byMass)
    }
    for(let j of order){
      let q=picks[j];if(!q)continue;
      const rest=solidCut(q.g,placeLoops(p.g,moves[j]),2).filter(v=>v.area>.001);
      pool[j].splice(pool[j].indexOf(q),1,...rest);pool[j].sort(byMass)
    }
    parts.push({...island(p.g),moves});used.add(src.root);sum+=p.area;
    if(parts.length%7===0)await progress(parts.length,Math.min(.94,sum/total))
  }
  tail.push(...pool[0]);tail.sort(byMass);
  finishScraps(parts,tail,inputs);
  if(tail.length)finishScraps(parts,tail,inputs,true);
  // At a point contact keep both components independent. Free a slot
  // by welding a small adjacent pair, never by grouping detached islands.
  while(parts.length+tail.length>n){
    let best;
    for(let p of parts.slice().sort((a,b)=>a.area-b.area)){
      if(best&&p.area>=best.cost)break;
      for(let peer of parts){
        if(p===peer||!nearBox(p.b,peer.b))continue;
        const g=solidUnion(peer,p,true);
        if(!g)continue;
        const cost=p.area*(1+.0001*peer.area);
        if(!best||cost<best.cost)best={p,peer,g,cost}
      }
    }
    if(!best)return null;
    Object.assign(best.peer,best.g);parts.splice(parts.indexOf(best.p),1)
  }
  for(let q of tail){
    const center=[q.b.x,q.b.y],moves=inputs.map((i,j)=>{
      if(!j)return still;
      const u=pool[j].shift()?.b||i.box;
      return [u.x-center[0],u.y-center[1],0]
    });
    parts.push({...island(q.g),moves})
  }
  fillBudget(parts,n);
  return parts
}
function rigidMatch(mod,source,targets){
  const parts=source.map(g=>({...island(g),moves:[still]}));
  const base=source.map(frameOf);
  for(let target of targets){
    const dest=target.map(frameOf),pairs=pairShapes(mod,base,dest);
    for(let [i,p] of parts.entries()){
      const q=pairs[i],f=base[i],z=q.frame;
      let r=q.angle;
      if(f.local[0].length===4&&z.local[0].length===4){
        const longest=g=>edges(g)[0].a;
        r=longest(z.local)-longest(f.local);
        if(Math.cos(r)<0)r+=Math.PI
      }
      if(f.local[0].length===3&&z.local[0].length===3){
        const edge=g=>Math.atan2(g[1][1]-g[0][1],g[1][0]-g[0][0]);
        r=edge(z.local[0])-edge(f.local[0])
      }
      const [x,y]=turn(f.ctr,r);
      p.moves.push([z.ctr[0]-x,z.ctr[1]-y,r])
    }
  }
  return parts
}
function asSolid(parts,inputs){
  const metrics=inputs.map((t,i)=>exMetric(parts,t,i));
  return {parts,metrics,method:'solid'}
}
function wholePieces(mod,inputs,n){
  if(!inputs.every(v=>v.natural?.length===n&&v.natural.every(g=>g.filter(r=>areaOf(r)>0).length===1)))return;
  let ps=[];
  for(const len of new Set(inputs[0].natural.map(g=>g[0].length))){
    const groups=inputs.map(v=>v.natural.filter(g=>g[0].length===len));
    if(!groups.every(a=>a.length===groups[0].length))return;
    ps.push(...rigidMatch(mod,groups[0],groups.slice(1)))
  }
  const m=asSolid(ps,inputs);
  if(m.metrics.every(q=>q.iou>99.99&&q.overlap<.005))return m
}
async function solveSolid(mod,inputs,n,progress){
  let result;
  if(inputs.length>1){
    const parts=await carveSolid(mod,inputs,n,progress);
    if(parts?.length===n){
      result=asSolid(parts,inputs);
      if(result.metrics[0].iou>99.995&&result.metrics[0].overlap<.001)return result
    }
  }
  const src=stock(inputs[0].rings);
  if(src.length>n)throw Error('원본에 서로 떨어진 영역이 '+src.length+'개 있어요. 조각 수를 늘리거나 단순한 도형을 선택하세요.');
  fillBudget(src,n);
  if(src.length!==n)throw Error('이 윤곽에서 '+n+'개로 나누기 어려워요. 조각 수를 낮춰 보세요.');
  const dst=inputs.slice(1).map(q=>divide(mod,stock(q.rings).map(p=>p.g),n));
  return asSolid(rigidMatch(mod,src.map(p=>p.g),dst),inputs)
}
