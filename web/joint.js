// Every piece lives in source coordinates. Each pose is a member of SE(2).
const still=[0,0,0], placePoint=([x,y,a],p)=>plus([x,y],turn(p,a));
const placeLoops=(g,m)=>mapLoops(g,p=>placePoint(m,p));
function inverse([x,y,a]){return [...turn([-x,-y],-a),-a]}
const byMass=(a,b)=>b.area-a.area;
function island(g){return {g,area:massOf(g),b:boundsOf(g)}}
function islands(rings){return groupsOf(rings).map(island).sort(byMass)}
// Preserve the polygon tree at point contacts, including nested holes.
function cutIslands(subject,clip=[],op=1){
  const c=new CL.Clipper(),tree=new CL.PolyTree(),out=[];
  c.StrictlySimple=true;
  c.AddPaths(subject.map(ij),0,true);
  if(clip.length)c.AddPaths(clip.map(ij),1,true);
  c.Execute(op,tree,1,1);
  for(let node=tree.GetFirst();node;node=node.GetNext()){
    if(node.IsHole())continue;
    const p=island([xy(node.Contour()),...node.Childs().map(h=>xy(h.Contour()))]);
    if(p.area>.0005)out.push(p)
  }
  return out.sort(byMass)
}
function scanSpans(rings,y){
  let xs=[];
  for(let r of rings){
    let p=r.at(-1);
    for(let q of r){
      if((p[1]>y)!==(q[1]>y))xs.push(p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1]));
      p=q
    }
  }
  return xs.sort((a,b)=>a-b)
}
function innerAnchor({g,b}){
  let w=0,p=g[0][0];
  for(let i=0;i<13;i++){
    const y=b.t+b.h*(i+.5)/13,xs=scanSpans(g,y);
    for(let j=1;j<xs.length;j+=2)if(xs[j]-xs[j-1]>w){w=xs[j]-xs[j-1];p=[(xs[j]+xs[j-1])/2,y]}
  }
  return p
}
function maskRows(view,offset,g,x,y,step){
  for(let j=0;j<24;j++){
    let row=0,spans=scanSpans(g,y+(j-11.5)*step);
    for(let k=1;k<spans.length;k+=2){
      const l=Math.max(0,Math.ceil((spans[k-1]-x)/step+11.5)),r=Math.min(24,Math.ceil((spans[k]-x)/step+11.5));
      if(r>l)row|=(1<<r)-(1<<l)
    }
    view.setUint32(offset+j*4,row,true)
  }
}
function edges(g){
  return g[0].map(([x,y],i,r)=>{
    const [u,v]=r[(i+1)%r.length];return {d:Math.hypot(u-x,v-y),a:Math.atan2(v-y,u-x),p:[x,y],q:[u,v]}
  }).sort((a,b)=>b.d-a.d).slice(0,3)
}
// Rattle proposes translations across rotated masks. Rescore connected
// intersections in vector space, preferring cuts that don't leave thin tails.
function alignJoint(mod,A,B,quick,guided=true){
  const u=A.b,v=B.b,limit=Math.min(A.area,B.area),ae=edges(A.g),be=edges(B.g);
  const step=Math.max(Math.hypot(u.w,u.h),Math.hypot(v.w,v.h))/23;
  let best=null;
  const angles=Array.from({length:quick?4:12},(_,i)=>Math.PI*i/(quick?2:6));
  for(let e of ae.slice(0,quick?1:2))for(let f of be.slice(0,quick?1:2)){
    let ang=f.a-e.a;
    if(!angles.some(a=>Math.cos(a-ang)>.999998))angles.push(ang)
  }
  let pkt=new Uint8Array(4+96*(angles.length+1)),view=new DataView(pkt.buffer);
  pkt.set([252,angles.length]);maskRows(view,4,B.g,v.x,v.y,step);
  let turns=angles.map((a,i)=>{
    let [x,y]=turn([u.x,u.y],a),g=mapLoops(A.g,p=>turn(p,a));
    maskRows(view,100+96*i,g,x,y,step);return {a,x,y,i,b:boundsOf(g)}
  });
  let scores=execute(mod,pkt);
  for(let z of turns){
    let i=z.i*4;
    z.x=v.x-z.x;z.y=v.y-z.y;z.dx=(scores[i]-23)*step;z.dy=(scores[i+1]-23)*step;
    z.weight=scores[i+2]+scores[i+3]*256
  }
  turns.sort((a,b)=>b.weight-a.weight);
  const seen=new Set();
  function check(x,y,a){
    let id=[x,y,a].map(q=>Math.round(q*1000)).join(',');
    if(seen.has(id))return;seen.add(id);
    let pose=[x,y,a],clips=placeLoops(B.g,inverse(pose));
    let region=cutIslands(A.g,clips,0)[0];
    if(!region)return;
    let rank=region.area;
    // Prefer fewer, larger connected remainders on both sides. If the
    // remaining area has to be split in half, it will need at least two cuts.
    if(rank>=limit*.999993){best={pose,region,rank};return true}
    if(guided&&!quick&&best&&rank<=best.rank)return false;
    if(guided&&!quick){
      const restA=cutIslands(A.g,region.g,2),restB=cutIslands(B.g,placeLoops(region.g,pose),2);
      const cost=rest=>{
        let penalty=0;
        for(let i=0;i<rest.length;i++){
          const r=rest[i],a=r.area;
          penalty+=i?Math.min(limit*.065,a*.55):0;
          penalty+=.018*Math.min(limit,Math.max(0,(r.b.w*r.b.w+r.b.h*r.b.h)*.5-a))
        }
        return Math.min(penalty,rank*.27)
      };
      rank-=cost(restA)+cost(restB)
    }
    if(!best||rank>best.rank+.0001)best={pose,region,rank};
    return false
  }
  for(let z of turns.slice(0,quick?2:4)){
    let {a,x,y,dx,dy,b}=z;
    if(check(x+dx,y+dy,a)||check(x,y,a))return best;
    const near=(c,d,t)=>Math.abs(c-t)<Math.abs(d-t)?c:d;
    const sx=near(v.l-b.l,v.r-b.r,x+dx),sy=near(v.t-b.t,v.b-b.b,y+dy);
    if(check(sx,sy,a)||check(sx,y+dy,a)||check(x+dx,sy,a))return best
  }
  for(let e of ae.slice(0,quick?1:2))for(let f of be.slice(0,quick?1:2)){
    let a=f.a-e.a;
    for(let k of ['p','q']){
      let [x,y]=turn(e[k],a);
      if(check(f[k][0]-x,f[k][1]-y,a))return best
    }
  }
  if(!best||best.rank<limit*.18){
    let p=innerAnchor(A),q=innerAnchor(B);
    for(let {a} of turns.slice(0,3)){
      const [x,y]=turn(p,a);if(check(q[0]-x,q[1]-y,a))return best
    }
  }
  if(best&&!quick){
    for(let delta of [step*.5,step*.15]){
      let [x,y,a]=best.pose;
      if(check(x-delta,y,a)||check(x+delta,y,a))break;
      x=best.pose[0];
      if(check(x,y-delta,a)||check(x,y+delta,a))break
    }
  }
  return best
}
function jointInput(art){
  const original=booleanCut(geometry(art).flat()),r=Math.sqrt(100000/massOf(original));
  const rings=booleanCut(mapLoops(original,([x,y])=>[x*r,y*r]));
  return {rings,box:boundsOf(rings),area:massOf(rings)}
}
function nearBox(a,b){
  return a.l<=b.r+.002&&a.r+.002>=b.l&&a.t<=b.b+.002&&a.b+.002>=b.t
}
// Attach small remainders only along an actual common boundary. Never
// discard a source fragment or count disconnected islands as a single tile.
function absorb(p,tiles){
  let best=null;
  for(let t of tiles){
    if(!nearBox(t.b,p.b))continue;
    let merged=cutIslands([...t.g,...p.g]);
    if(merged.length!==1||Math.abs(merged[0].area-p.area-t.area)>.1)continue;
    let cost=merged[0].g[0].length-t.g[0].length;
    if(!best||cost<best.cost)best={cost,t,union:merged[0]}
  }
  if(!best)return false;
  Object.assign(best.t,best.union);return true
}
function fitMetrics(parts,inputs){
  return inputs.map(({rings,area},j)=>{
    const union=booleanCut(parts.flatMap(p=>placeLoops(p.g,p.moves[j])));
    const covered=massOf(booleanCut(union,rings,0)),ink=massOf(union);
    const pct=n=>Math.min(100,Math.max(0,n*100));
    return {iou:pct(covered/(ink+area-covered)),miss:pct(1-covered/area),spill:pct((ink-covered)/area),
      overlap:pct((parts.reduce((a,p)=>a+p.area,0)-ink)/area)}
  })
}
async function carveJoint(mod,inputs,goal,progress,guided,limit=Infinity){
  let pool=inputs.map(i=>cutIslands(i.rings)),parts=[],tails=[],sum=0,clock=performance.now();
  const budget=Math.max(...pool.map(p=>p.length)),max=Math.max(128,Math.min(750,64+budget*6));
  const stop=2*goal/(1+goal),total=inputs[0].area;
  // Intersect a connected source island with the most restrictive target
  // first. Commit a cut only after the same polygon fits every other scene.
  while(pool.every(p=>p.length)&&sum<total*stop&&parts.length<Math.min(max,limit)){
    let src=pool[0].shift(),piece=src,moves=[still],order=pool.map((_,i)=>i).slice(1).sort((a,b)=>pool[a][0].area-pool[b][0].area);
    let choices=[],ok=true;
    for(let j of order){
      let q=pool[j],pick;
      for(let candidate of q.slice(0,piece.area<400?1:2)){
        if(pick&&pick.rank>Math.min(piece.area,candidate.area)*.94)break;
        let plan=alignJoint(mod,piece,candidate,piece.area<600||candidate.area<500||inputs.length>6,guided);
        if(plan&&(!pick||plan.rank>pick.rank))pick={...plan,candidate}
      }
      if(!pick){ok=false;break}
      piece=pick.region;moves[j]=pick.pose;choices[j]=pick.candidate;
      if(piece.area<.04){ok=false;break}
    }
    if(!ok){tails.push(src);continue}
    // Restore the exact parent if only rounding debris would be left.
    if(src.area-piece.area<.025)piece=src;
    const todo=piece===src?[]:cutIslands(src.g,piece.g,2);
    for(let p of todo)if(p.area<.09)tails.push(p);else pool[0].push(p);
    pool[0].sort(byMass);
    for(let j of order){
      let other=choices[j],q=pool[j];
      const remain=cutIslands(other.g,placeLoops(piece.g,moves[j]),2).filter(p=>p.area>=.04);
      q.splice(q.indexOf(other),1,...remain);q.sort(byMass)
    }
    parts.push({...piece,moves});sum+=piece.area;
    if(performance.now()-clock>70){
      await progress(parts.length,sum/total);clock=performance.now()
    }
  }
  if(isFinite(limit))return parts;
  tails.push(...pool[0]);tails.sort(byMass);
  for(let p of tails){
    if(absorb(p,parts))continue;
    let moves=[still];
    for(let j=1;j<pool.length;j++){
      let q=pool[j],b=q.shift(),v=b?.b||inputs[j].box;
      let plan=b&&p.area>.1&&alignJoint(mod,p,b,true);
      let pose=plan?.pose||[v.x-p.b.x,v.y-p.b.y,0];
      if(b&&plan){
        q.push(...cutIslands(b.g,placeLoops(p.g,pose),2).filter(p=>p.area>.02));q.sort(byMass)
      }
      moves.push(pose)
    }
    parts.push({...p,moves})
  }
  if(!parts.length)throw Error('조립할 수 있는 윤곽을 찾지 못했어요.');
  return parts
}
// Reverse small cuts and keep the smallest tested assembly meeting the
// user threshold in every scene. A greedy search, not a minimum certificate.
function compactJoint(parts,inputs,goal){
  let metrics=fitMetrics(parts,inputs);
  let worst=m=>Math.min(...m.map(v=>v.iou));
  let floor=Math.min(goal*100,worst(metrics)-.00001);
  let ordered=parts.slice().sort(byMass),history=[],loss=0;
  for(let i=ordered.length-1;i>0;i--){
    let p=ordered[i];
    if(loss+p.area>inputs[0].area*(1-goal)*1.5)break;
    const peers=ordered.slice(0,i).map(p=>({...p}));
    if(!absorb(p,peers))continue;
    loss+=p.area;
    ordered=[...peers,...ordered.slice(i+1)];
    history.push(ordered)
  }
  let lo=0,hi=history.length;
  while(lo<hi){
    let mid=Math.ceil((lo+hi)/2),test=fitMetrics(history[mid-1],inputs);
    if(worst(test)>=floor){lo=mid;metrics=test;parts=history[mid-1]}else hi=mid-1
  }
  return {parts,metrics}
}
async function optimizeJoint(mod,inputs,goal,progress){
  if(goal.menuCover)return checkMenuCover(inputs);
  if(goal.menuScores)return menuScores(inputs);
  if(goal.menuRoll)return rollMenu(mod,inputs,progress);
  if(goal.auto)return solveAdaptive(mod,inputs,progress);
  if(goal.exactCut)return solveSolid(mod,inputs,goal.n,progress);
  if(typeof goal==="object")return vSearch(mod,inputs,goal,progress);
  let best,score=0;
  for(let pass=0;pass<2;pass++){
    const parts=await carveJoint(mod,inputs,goal,(n,f)=>progress(n,pass*.5+f*.5),pass===0);
    const candidate=compactJoint(parts,inputs,goal);
    const low=Math.min(...candidate.metrics.map(m=>m.iou)),hit=low+.00001>=goal*100;
    const value=hit?1e6-candidate.parts.length*101+low:low;
    if(!best||value>score){score=value;best=candidate}
    if(hit&&(candidate.parts.length<=2||inputs.length>6))break
  }
  return best
}
let cancelSearch=null,workerIdle=null;
function takeWorker(){
  if(workerIdle){const worker=workerIdle;workerIdle=null;return worker}
  const source=$('jointCore').textContent+'\n'+
    'self.onmessage=async e=>{try{const result=await optimizeJoint(...e.data,(n,f)=>self.postMessage({n,f}));self.postMessage({result})}catch(err){self.postMessage({error:err.message})}}';
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function warmSolid(){
  if(typeof Worker!=='function'||workerIdle||cancelSearch)return;
  try{
    const worker=workerIdle=takeWorker();
    worker.onerror=()=>{if(workerIdle===worker){worker.terminate();workerIdle=null}}
  }catch{}
}
async function computeJoint(mod,inputs,goal,progress,transfer=[],restore){
  if(typeof Worker==='function'){
    let w,cancel;
    try{
      w=takeWorker();
      const data=await new Promise((resolve,reject)=>{
        cancelSearch=cancel=()=>reject(Error('계산 취소'));
        w.onerror=e=>{e.preventDefault();reject(Error('worker'))};
        w.onmessage=({data})=>{
          if(data.result||data.error)resolve(data);
          else progress(data.n,data.f).catch(reject)
        };
        w.postMessage([mod,inputs,goal],transfer)
      });
      w.onmessage=w.onerror=null;
      if(!workerIdle){workerIdle=w;w=null}
      if(data.error)throw Error(data.error);
      return data.result
    }catch(e){
      if(e.message==='계산 취소'||e.message==='이전 계산 중단'||!w&&workerIdle)throw e
    }finally{
      if(w)w.terminate();
      if(cancelSearch===cancel)cancelSearch=null
    }
  }
  // A worker can fail after taking ownership of the readback buffers.
  if(restore&&transfer.some(b=>!b.byteLength))inputs=restore();
  return optimizeJoint(mod,inputs,goal,progress)
}
function swatchFast(g,art,b){
  if(art.ink)return art.ink;
  const box=boundsOf(g),scale=222/Math.max(b.w,b.h),raw=art.mask;
  let r=0,h=0,t=0,n=0;
  for(let j=0;j<9;j++){
    const y=box.t+box.h*(j+.5)/9,span=scanSpans(g,y);
    for(let i=1;i<span.length;i+=2){
      let sample=Math.max(1,Math.round(9*(span[i]-span[i-1])/box.w));
      for(let k=0;k<sample;k++){
        let x=span[i-1]+(span[i]-span[i-1])*(k+.5)/sample;
        let u=Math.floor((x-b.x)*scale+112),v=Math.floor((y-b.y)*scale+112);
        if(u<0||u>=224||v<0||v>=224)continue;
        let off=4*(u+v*224),weight=raw[off+3];
        r+=raw[off]*weight;h+=raw[off+1]*weight;t+=raw[off+2]*weight;n+=weight
      }
    }
  }
  return n?[r,h,t].map(x=>Math.round(x/n)):[240,131,56]
}
const solveCache=new Map();
const facetCache=new WeakMap();
async function buildJoint(mod,arts,names,goal,progress){
  const native=goal.exactCut&&(!goal.auto||arts.length>1)&&arts.every(a=>a.nominal&&a.geometry.length===goal.n);
  const inputs=arts.map(a=>{
    if(native){
      const k=Math.sqrt(100000/massOf(a.geometry.flat()));
      const natural=a.geometry.map(g=>mapLoops(g,([x,y])=>[x*k,y*k])),rings=natural.flat();
      return {natural,rings,area:massOf(rings),box:boundsOf(rings)}
    }
    if(!goal.exactCut)return jointInput(a);if(!facetCache.has(a))facetCache.set(a,exInput(a));return facetCache.get(a)}),outlines=arts.map(a=>geometry(a).length);
  let parts;const vor=typeof goal==="object";
  if(goal.exactCut){}else if(arts.length===1||arts.every(a=>arts[0]===a)){
    parts=cutIslands(inputs[0].rings).map(p=>({...p,moves:arts.map(()=>still)}))
  }else if((!vor||outlines[0]<=(goal.k||8))&&outlines[0]>1&&outlines[0]<=48&&outlines.every(n=>n===outlines[0])){
    // Reuse corresponding SVG paths only when the placed union really fits.
    try{
      const n=outlines[0],old=buildShapes(mod,arts,names,n,false);
      if(old.exact){
        const k=inputs[0].box.w/old.shots[0].rect[2];
        let fixed=old.tiles.map(t=>{
          let [x,y]=t[4][0],p=[(x-480)*k,(y-235)*k];
          let g=mapLoops(t[5][0],([u,v])=>[u*k+p[0],v*k+p[1]]);
          let moves=t[4].map(([u,v,r])=>{
            let a=r*Math.PI/2,[h,w]=turn(p,a);return [(u-480)*k-h,(v-235)*k-w,a]
          });
          return {...island(g),moves}
        });
        if(fitMetrics(fixed,inputs).every(m=>m.iou>99.97))parts=fixed
      }
    }catch{}
  }

  const key=vor?JSON.stringify([goal,inputs.map(i=>[i.rings,i.natural])]):null;
  let result=key&&solveCache.get(key);
  if(!result&&goal.exactCut&&(!goal.auto||native)){
    result=wholePieces(mod,inputs,goal.n);
    if(goal.auto&&result&&!preciseFit(result))result=null;
    if(result){if(solveCache.size>=8)solveCache.delete(solveCache.keys().next().value);solveCache.set(key,result)}
  }
  if(!result){
    result=parts?(vor?{parts,metrics:fitMetrics(parts,inputs),method:'exact'}:compactJoint(parts,inputs,goal)):await computeJoint(mod,inputs,goal,progress);
    if(key){if(solveCache.size>=8)solveCache.delete(solveCache.keys().next().value);solveCache.set(key,result)}
  }
  parts=result.parts;
  const metrics=result.metrics,same=metrics.map(m=>m.iou>=99.995);
  const boxes=inputs.map((s,j)=>boundsOf([...s.rings,...parts.flatMap(p=>placeLoops(p.g,p.moves[j]))]));
  const scale=Math.min(goal.maxScale??Infinity,...boxes.map(b=>Math.min(399/Math.max(Math.abs(b.l),Math.abs(b.r)),180/Math.max(Math.abs(b.t),Math.abs(b.b)))));
  const screen=([x,y])=>[480+x*scale,235+y*scale];
  const solid=result.method==='solid';
  // Flat vector inks are clipped once in the fixed local coordinate
  // system. A patch of ink has no pose or animation of its own.
  const source=arts[0],bb=inputs[0].box;
  const dyes=solid&&source.nominal&&source.fills.length===source.geometry.length?
    source.geometry.map(([r],i)=>{
      let g=mapLoops([r],([x,y])=>[x*Math.max(bb.w,bb.h)/1000,y*Math.max(bb.w,bb.h)/1000]);
      return {r:g[0],b:boundsOf(g),color:source.fills[i]}
    }):null;
  const flat=solid&&source.flat||null;
  const tiles=parts.map((p,i)=>{
    const {x,y}=p.b,ink=solid?swatchFast(p.g,arts[0],inputs[0].box):averageInk(p.g,arts[0],inputs[0].box);
    const inks=arts.map((art,j)=>j&&solid?swatchFast(placeLoops(p.g,p.moves[j]),art,inputs[j].box):ink);
    const poses=p.moves.map(m=>[...screen(placePoint(m,[x,y])),m[2]*2/Math.PI,0]);
    const local=mapLoops(p.g,([u,v])=>[(u-x)*scale,(v-y)*scale]);
    const t=[1,...ink,poses,[local],inks,i];
    if(dyes&&p.g.length===1&&goal.auto&&p.g[0].length<=9){
      const paints=[];
      for(const dye of dyes){
        const {l,r,t,b}=dye.b;
        if(p.b.r<=l||p.b.l>=r||p.b.t>=b||p.b.b<=t)continue;
        const cut=exIntersection(p.g[0],dye.r);
        if(exArea(cut)>1e-9)paints.push([dye.color,cut.map(([u,v])=>[(u-x)*scale,(v-y)*scale])])
      }
      if(paints.length&&Math.abs(paints.reduce((s,row)=>s+exArea(row[1]),0)-p.area*scale*scale)<1e-6)t[8]=paints
    }
    return t
  });
  const shots=inputs.map(({box:b},j)=>({url:j||vor&&!same[0]?'':(arts[j].encoded??=arts[j].texture.toDataURL()),rect:[...screen([b.l,b.t]),b.w*scale,b.h*scale]}));
  return {tiles,flow:true,width:960,height:470,pitch:16,buttons:[],buttonsXY:[],music:false,outline:true,
    names,same,coverage:metrics.map(m=>100-m.miss),rigid:true,exact:same.every(Boolean),shots,surfaces:[arts[0].texture],
    flat,painted:dyes&&tiles.every(t=>t[8])||false,paths:outlines[0],solid,metrics,goal,solver:result.method,seam:result.seam,guides:inputs.map(i=>mapLoops(i.rings,screen))}
}
