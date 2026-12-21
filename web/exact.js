// Polygon booleans and independent area measurement.
const exArea=r=>{
  let s=0;
  for(let i=2;i<r.length;i++)s+=(r[i-1][0]-r[0][0])*(r[i][1]-r[0][1])-(r[i-1][1]-r[0][1])*(r[i][0]-r[0][0]);
  return s/2
};
function exBoolean(sub,clip=[],op=1,scale=10000000){
  const c=new CL.Clipper(),tree=new CL.PolyTree(),out=[];
  const f=r=>r.map(([x,y])=>({X:Math.round(x*scale),Y:Math.round(y*scale)}));
  const g=r=>r.map(p=>[p.X/scale,p.Y/scale]);
  c.StrictlySimple=true;c.AddPaths(sub.map(f),0,true);
  if(clip.length)c.AddPaths(clip.map(f),1,true);
  c.Execute(op,tree,1,1);
  for(let v=tree.GetFirst();v;v=v.GetNext()){
    if(v.IsHole())continue;
    const p=island([g(v.Contour()),...v.Childs().map(h=>g(h.Contour()))]);
    if(p.area>1e-11)out.push(p)
  }
  return out.sort(byMass)
}
// Preserve path seams on a tiled SVG. Other shapes get balanced guillotine
// cuts. The input is quantized once, before equal-area normalization.
function exInput(art){
  if(art.butterfly){
    const g=[];
    for(let sign of [-1,1])for(let [verts,y,angle] of [
      [[[-3,-3],[-3,-1],[-2,0],[0,0]],-.03,-2],
      [[[-2,0],[0,0],[-2,2]],.03,-18]]){
      const ring=verts.map(p=>{let [x,v]=turn(p,angle*Math.PI/180);return [(x-.025)*sign,v+y]});
      g.push(areaOf(ring)<0?ring.reverse():ring)
    }
    const b=boundsOf(g),k=Math.sqrt(100000/massOf(g));
    const rings=mapLoops(g,([x,y])=>[(x-b.x)*k,(y-b.y)*k]);
    return {rings,groups:rings.map(r=>island([r])),box:boundsOf(rings),area:massOf(rings)}
  }
  const raw=geometry(art),groups=cutIslands(raw.flat()),g=groups.flatMap(p=>p.g);
  const k=Math.sqrt(100000/massOf(g)),normalize=r=>mapLoops(r,([x,y])=>[x*k,y*k]);
  const rings=normalize(g),panes=raw.map(r=>normalize(r.map(a=>xy(ij(a)))));
  const total=panes.reduce((s,r)=>s+massOf(r),0);
  if(!rings.length||!Number.isFinite(k))throw Error('윤곽을 추출할 수 없어요.');
  return {rings,groups:groups.map(p=>island(normalize(p.g))),area:massOf(rings),box:boundsOf(rings),natural:Math.abs(total-100000)<1e-6?panes:null}
}
// Integrate two winding counts in horizontal strips. Intersections split a
// strip whenever the edge order changes. Width is linear within each strip.
function exMetric(parts,input,j){
  const edges=[];
  function add(g,tag){
    for(let r of g){
      let p=r.at(-1);
      for(let q of r){
        if(Math.abs(p[1]-q[1])>1e-11){
          const dir=p[1]<q[1]?1:-1,[a,b]=dir>0?[p,q]:[q,p];
          edges.push({x:a[0],y:a[1],end:b[1],k:(b[0]-a[0])/(b[1]-a[1]),dir,tag})
        }
        p=q
      }
    }
  }
  for(let p of parts)add(placeLoops(p.g,p.moves[j]),0);
  add(input.rings,1);
  const at=(e,y)=>e.x+e.k*(y-e.y);
  edges.sort((a,b)=>a.y-b.y);
  let active=[],next=0,miss=0,spill=0,overlap=0,area=0;
  function strip(y,b){
    const h=b-y;
    if(h<=1e-12)return;
    for(let e of active)e.u=at(e,y+.5*h);
    active.sort((a,b)=>a.u-b.u);
    let l=0,r=0,prev=0;
    for(let e of active){
      const a=(e.u-prev)*h;
      if(l||r)area+=a;
      if(!l&&r)miss+=a;
      if(l&&!r)spill+=a;
      if(Math.abs(l)>1)overlap+=a*(Math.abs(l)-1);
      if(e.tag)r+=e.dir;else l+=e.dir;
      prev=e.u
    }
  }
  let y=edges[0].y;
  while(next<edges.length||active.length){
    active=active.filter(e=>e.end>y);
    while(next<edges.length&&edges[next].y<=y)active.push(edges[next++]);
    let b=edges[next]?.y??Infinity;
    for(let e of active){b=Math.min(b,e.end);e.u=at(e,y)}
    if(!Number.isFinite(b))break;
    active.sort((a,b)=>a.u-b.u);
    const cuts=[];
    // Only pairs whose horizontal extents can cross during this strip.
    let maxMove=0;
    for(let e of active)maxMove=Math.max(maxMove,Math.abs(e.k)*(b-y));
    for(let k=0;k<active.length;k++){
      let e=active[k];
      for(let t=k+1;t<active.length;t++){
        let f=active[t];
        if(f.u-e.u>2*maxMove)break;
        if(e.k<=f.k)continue;
        let z=y+(f.u-e.u)/(e.k-f.k);
        if(z>y+1e-10&&z<b-1e-10)cuts.push(z)
      }
    }
    for(let z of cuts.sort((x,y)=>x-y)){strip(y,z);y=z}
    strip(y,b);y=b
  }
  return {iou:100*(1-(miss+spill)/area),miss:100*miss/input.area,
    spill:100*spill/input.area,overlap:100*overlap/input.area}
}
