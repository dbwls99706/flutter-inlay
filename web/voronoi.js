// Joint diagram and shared boundary solver, in equal-area shape coordinates.
// A site's clipped Voronoi cell is a candidate piece. An intersected cell
// can have multiple connected parts, each gets its own ID.
const vd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const vmix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function vRand(seed){return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
function vClip(r,p,q,weight){
  const dx=q[0]-p[0],dy=q[1]-p[1],d=(dx*(p[0]+q[0])+dy*(p[1]+q[1])+weight)/2;
  const dist=t=>t[0]*dx+t[1]*dy-d;
  let a=r.at(-1),b=dist(a),out=[];
  for(let u of r){
    const v=dist(u);
    if((b>0)!==(v>0))out.push(vmix(a,u,b/(b-v)));
    if(v<=0)out.push(u);a=u;b=v
  }
  return out
}
function vSeeds(groups,k,rng){
  const samples=[],sites=[];
  for(let {g,b} of groups){
    let bag=[];
    for(let i=0;i<Math.max(9,Math.ceil(130*massOf(g)/1e5));i++){
      let y=b.t+rng()*b.h,xs=scanSpans(g,y);
      for(let j=1;j<xs.length;j+=2)bag.push([xs[j-1]+rng()*(xs[j]-xs[j-1]),y])
    }
    if(!bag.length)bag.push(innerAnchor({g,b}));
    sites.push(bag[Math.floor(rng()*bag.length)]);samples.push(...bag)
  }
  for(let [i,c] of groups.entries()){
    for(let hole of c.g.slice(1)){
      if(sites.length===k)break;
      const b=boundsOf([hole]),a=rng()*Math.PI,d=Math.max(b.w,b.h)*.58;
      const dir=[Math.cos(a)*d,Math.sin(a)*d];
      sites[i]=plus([b.x,b.y],dir);sites.push([b.x-dir[0],b.y-dir[1]])
    }
  }
  while(sites.length<k){
    let best=-1,p;
    for(let u of samples){
      let d=Infinity;
      for(let v of sites)d=Math.min(d,(u[0]-v[0])**2+(u[1]-v[1])**2);
      d*=.55+rng()*.9;
      if(d>best){p=u;best=d}
    }
    if(best<=0)break;sites.push(p)
  }
  return sites
}
function vCells(input,sites,w){
  const {l,t,r,b}=input.box,cells=[];
  for(let [i,p] of sites.entries()){
    let mask=[[l-2,t-2],[r+2,t-2],[r+2,b+2],[l-2,b+2]];
    for(let j=0;j<sites.length&&mask.length;j++)if(j!==i)mask=vClip(mask,p,sites[j],w[i]-w[j]);
    if(mask.length<3)return null;
    let parts=cutIslands(input.rings,[mask],0);
    if(!parts.length)return null;
    for(let s of parts){s.index=i;cells.push(s)}
  }
  return cells
}
function vRelax(input,sites,w,target){
  let cells=vCells(input,sites,w);
  if(!cells)return false;
  const used=new Set();
  for(let c of cells){
    if(used.has(c.index))continue;
    let i=c.index;used.add(i);
    const p=frameOf(c.g,0).ctr;
    sites[i]=vmix(sites[i],p,.67);
    w[i]+=.39*(target[i]-c.area)
  }
  return true
}
function vSingle(input,k,rng){
  const groups=input.isles;
  if(k===groups.length)return groups.some(c=>c.g.length>1)?null:groups;
  const sites=vSeeds(groups,k,rng),w=sites.map(()=>0),target=sites.map(()=>input.area/k);
  for(let t=0;t<(groups.some(s=>s.g.length>1)?1:3);t++)if(!vRelax(input,sites,w,target))return null;
  let cells=vCells(input,sites,w);
  if(!cells||cells.length>k+9)return null;
  // Merge fragments only along a real shared edge.
  while(cells.length>k){
    cells.sort(byMass);
    let joined=false;
    for(let i=cells.length-1;i>=0&&!joined;i--){
      const c=cells[i];let best;
      for(let j=0;j<cells.length;j++){
        if(j===i||!nearBox(c.b,cells[j].b))continue;
        const u=cutIslands([...c.g,...cells[j].g]);
        if(u.length!==1||u[0].g.length>1)continue;
        const score=u[0].area;
        if(!best||best.score>score)best={j,s:u[0],score}
      }
      if(best){cells[best.j]=best.s;cells.splice(i,1);joined=true}
    }
    if(!joined)return null
  }
  if(cells.some(c=>c.area<1000/k||c.g.length!==1))return null;
  return cells
}
// All edges in a seam share a single subdivision and the same vertex IDs.
// An exterior chain only has one incident face. At a junction, all incident
// cells share one node. This makes cracks impossible along accepted seams.
function vGraph(cells){
  const nodes=[],bank=new Map(),arcs=new Map();
  function node(p){
    const id=Math.round(p[0]*1000)+','+Math.round(p[1]*1000);
    if(!bank.has(id)){
      let u=nodes.findIndex(v=>vd(p,v.p)<.006);
      if(u<0){u=nodes.length;nodes.push({p})}
      bank.set(id,u)
    }
    return bank.get(id)
  }
  let rings=cells.map(c=>c.g[0].map(node));
  const faces=rings.map(r=>{
    let path=[];
    for(let j=0;j<r.length;j++){
      let a=r[j],b=r[(j+1)%r.length];if(a===b)continue;
      const p=nodes[a].p,q=nodes[b].p,d=vd(p,q),mid=[];
      for(let [i,v] of nodes.entries()){
        if(i===a||i===b)continue;
        let [x,y]=v.p;
        if(x<Math.min(p[0],q[0])-.005||x>Math.max(p[0],q[0])+.005||y<Math.min(p[1],q[1])-.005||y>Math.max(p[1],q[1])+.005)continue;
        if(Math.abs((q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]))<.004*d)mid.push([vd(p,v.p),i])
      }
      path.push(a,...mid.sort((a,b)=>a[0]-b[0]).map(t=>t[1]))
    }
    let edges=path.map((a,j)=>{
      const b=path[(j+1)%path.length],key=Math.min(a,b)+':'+Math.max(a,b);
      if(!arcs.has(key))arcs.set(key,{a,b,len:vd(nodes[a].p,nodes[b].p),count:0});
      const e=arcs.get(key);e.count++;
      return {a,b,e}
    });
    return {edges,len:edges.reduce((s,x)=>s+x.e.len,0)}
  });
  // Group all consecutive outside segments into a single arc for sampling.
  for(let f of faces){
    let first=f.edges.findIndex(t=>t.e.count===2),es=f.edges;
    if(first>=0)es=es.slice(first).concat(es.slice(0,first));
    f.runs=[];
    for(let z of es){
      if(z.e.count>2)return null;
      if(z.e.count===2)f.runs.push({edge:z.e,start:z.a,len:z.e.len});
      else{
        let t=f.runs.at(-1);
        if(!t||t.edge){t={pts:[nodes[z.a].p],len:0};f.runs.push(t)}
        t.pts.push(nodes[z.b].p);t.len+=z.e.len
      }
    }
  }
  return {nodes,faces,arcs}
}
function vMesh(cells,n){
  let graph=vGraph(cells);if(!graph)return;
  let {nodes,faces,arcs}=graph;
  const points=[],look=new Map();
  function id(p,outer){
    if(!look.has(p)){look.set(p,points.length);points.push({p,outer,links:[]})}
    const i=look.get(p);if(outer)points[i].outer=true;return i
  }
  for(let f of faces)for(let run of f.runs)if(run.edge){
    let e=run.edge;e.div=(e.div||0)+.5*n*e.len/f.len
  }
  for(let e of arcs.values())if(e.count===2)e.num=Math.max(1,Math.round(e.div));
  for(let f of faces)for(let z of f.runs)if(z.edge&&f.runs.some(t=>!t.edge))z.edge.flex=true;
  for(let f of faces)if(f.runs.every(z=>z.edge)){
    let d=n-f.runs.reduce((s,z)=>s+z.edge.num,0);
    while(d!==0){
      const candidates=f.runs.filter(z=>z.edge.flex&&(d>0||z.edge.num>1)).sort((a,b)=>Math.sign(d)*(b.edge.div-b.edge.num-a.edge.div+a.edge.num));
      if(!candidates.length)return;
      candidates[0].edge.num+=Math.sign(d);d-=Math.sign(d)
    }
  }
  for(let e of arcs.values())if(e.count===2){
    const a=nodes[e.a].p,b=nodes[e.b].p;

    e.ids=[id(a,false)];
    for(let i=1;i<e.num;i++)e.ids.push(id(vmix(a,b,i/e.num),false));
    e.ids.push(id(b,false))
  }
  const rings=[];
  for(let f of faces){
    let outside=f.runs.filter(z=>!z.edge),left=n-f.runs.reduce((s,z)=>s+(z.edge?z.edge.num:1),0);
    if(left<0||(!outside.length&&left!==0))return;
    for(let z of outside)z.num=1;
    for(let j=0;j<left;j++){
      let best=outside.reduce((a,b)=>a.len/a.num>b.len/b.num?a:b);best.num++
    }
    let row=[];
    for(let z of f.runs){
      if(z.edge){
        let order=z.start===z.edge.a?z.edge.ids:z.edge.ids.slice().reverse();
        row.push(...order.slice(0,-1));continue
      }
      const keys=[0];for(let j=1;j<z.pts.length;j++)keys.push(keys.at(-1)+vd(z.pts[j-1],z.pts[j]));
      const stops=Array.from({length:z.num+1},(_,i)=>i*z.len/z.num);
      const sharp=[];
      for(let j=1;j<keys.length-1;j++){
        const [a,b,c]=z.pts.slice(j-1,j+2),angle=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(vd(a,b)*vd(b,c));
        if(angle<.88)sharp.push({angle,t:keys[j]})
      }
      let taken=new Set();
      for(let {t} of sharp.sort((a,b)=>a.angle-b.angle)){
        const j=Math.round(t*z.num/z.len);
        if(j>0&&j<z.num&&!taken.has(j)&&t>stops[j-1]+z.len/z.num*.2&&t<stops[j+1]-z.len/z.num*.2){stops[j]=t;taken.add(j)}
      }
      id(z.pts.at(-1),true);row.push(id(z.pts[0],true));
      let k=1;
      for(let i=1;i<z.num;i++){
        let t=stops[i];while(k<keys.length-1&&keys[k]<t)k++;
        row.push(id(vmix(z.pts[k-1],z.pts[k],(t-keys[k-1])/(keys[k]-keys[k-1])),true))
      }
    }
    rings.push(row)
  }
  return {points,rings}
}
// Rattle command 251 chooses a minimum-cost bijection and estimates a spin.
// Refine the angle by cyclic registration at the shared graph resolution.
function vRegister(a,b){
  const n=a.length,mean=p=>p.reduce(([x,y],[u,v])=>[x+u/n,y+v/n],[0,0]);
  let [x,y]=mean(a),[u,v]=mean(b),best=-Infinity,shift=0,r=0;
  for(let k=0;k<n;k++){
    let dot=0,cross=0;
    for(let i=0;i<n;i++){
      const h=a[i][0]-x,w=a[i][1]-y,s=b[(i+k)%n][0]-u,t=b[(i+k)%n][1]-v;
      dot+=h*s+w*t;cross+=h*t-w*s
    }
    if(dot*dot+cross*cross>best){best=dot*dot+cross*cross;shift=k;r=Math.atan2(cross,dot)}
  }
  return {x,y,u,v,shift,r,c:Math.cos(r),s:Math.sin(r)}
}
function vJoin(mod,sets,n){
  const meshes=sets.map(c=>vMesh(c,n));if(meshes.some(m=>!m))return;
  const frames=sets.map(c=>c.map(z=>frameOf(z.g,0))),m0=meshes[0],trans=[],all=meshes.flatMap(m=>m.points);
  let coarse=0;
  for(let [j,m] of meshes.entries())for(let v of m.points)v.w=j?1.6:1;
  for(let j=1;j<sets.length;j++){
    const m=meshes[j],plan=pairShapes(mod,frames[0],frames[j]);
    for(let i=0;i<sets[0].length;i++){
      const to=frames[j].indexOf(plan[i].frame),a=m0.rings[i].map(k=>m0.points[k]),b=m.rings[to].map(k=>m.points[k]);
      const q=vRegister(a.map(v=>v.p),b.map(v=>v.p));
      q.to=to;q.i=i;q.j=j;q.a=a;q.b=b.slice(q.shift).concat(b.slice(0,q.shift));
      for(let h=0;h<n;h++){
        let l=a[h],r=q.b[h],x=l.p[0]-q.x,y=l.p[1]-q.y;
        coarse+=(x*q.c-y*q.s+q.u-r.p[0])**2+(x*q.s+y*q.c+q.v-r.p[1])**2;
        l.links.push({q,to:r,inv:false});r.links.push({q,to:l,inv:true})
      }
      coarse+=n*.2*(Math.sqrt(sets[0][i].area)-Math.sqrt(sets[j][to].area))**2;
      trans.push(q)
    }
  }
  // Acyclic correspondence chains allow elimination of all equalities by
  // propagation. Reject closed cycles instead of accepting a soft constraint.
  let groups=[];
  for(let root of all){
    if(root.seen)continue;
    let tree=[root];root.seen=true;
    for(let node of tree){
      for(let l of node.links){
        const t=l.to;if(t===node.parent)continue;
        if(t.seen)return;
        t.seen=true;t.parent=node;t.link=l;tree.push(t)
      }
    }
    for(let v of tree)v.group=tree;groups.push(tree)
  }
  return {groups,trans,meshes,all,coarse:coarse/trans.length/n}
}
// Exact projection in each correspondence tree. A root coordinate determines
// every member through rigid transforms. Rotate each observation back to
// the root frame, average once, then map that value to all incident faces.
function vProject(ctx){
  let total=0;
  for(let tree of ctx.groups){
    let sx=0,sy=0,sw=0;
    for(let v of tree){
      let a=v.parent;
      if(!a){v.c=1;v.s=0;v.x=0;v.y=0}
      else{
        let {q,inv}=v.link;
        const c=q.c,s=inv?-q.s:q.s,x=a.x-(inv?q.u:q.x),y=a.y-(inv?q.v:q.y);
        v.c=a.c*c-a.s*s;v.s=a.s*c+a.c*s;
        v.x=c*x-s*y+(inv?q.x:q.u);v.y=s*x+c*y+(inv?q.y:q.v)
      }
      const [px,py]=v.target||v.p,x=px-v.x,y=py-v.y,w=v.outer?v.w:.055;
      sw+=w;sx+=(v.c*x+v.s*y)*w;sy+=(-v.s*x+v.c*y)*w
    }
    sx/=sw;sy/=sw;
    for(let v of tree){
      v.X=v.c*sx-v.s*sy+v.x;v.Y=v.s*sx+v.c*sy+v.y;
      let w=v.outer?v.w:.055,[x,y]=v.target||v.p;
      v.dx=(v.X-x)*w;v.dy=(v.Y-y)*w;
      total+=v.dx*(v.X-x)+v.dy*(v.Y-y)
    }
  }
  return total
}
// Reverse derivatives through the forest give a joint rigid pose update.
function vSolve(ctx,iterations){
  let cost=vProject(ctx),step=.7;
  for(let it=0;it<iterations;it++){
    for(let q of ctx.trans){q.du=q.dv=q.dr=0;q.rad=1;q.U=q.u;q.V=q.v;q.R=q.r}
    for(let tree of ctx.groups)for(let i=tree.length-1;i>0;i--){
      const a=tree[i],b=a.parent,{q,inv}=a.link,c=q.c,s=inv?-q.s:q.s;
      const dx=c*a.dx+s*a.dy,dy=-s*a.dx+c*a.dy;
      b.dx+=dx;b.dy+=dy;
      const u=inv?-dx:a.dx,v=inv?-dy:a.dy,x=(inv?b:a).X-q.u,y=(inv?b:a).Y-q.v;
      q.du+=u;q.dv+=v;q.dr+=v*x-u*y;q.rad+=x*x+y*y
    }
    let next=Infinity;
    while(step>1e-5){
      for(let q of ctx.trans){
        q.u=q.U-step*q.du/q.a.length;q.v=q.V-step*q.dv/q.a.length;q.r=q.R-step*q.dr/q.rad;
        q.c=Math.cos(q.r);q.s=Math.sin(q.r)
      }
      next=vProject(ctx);if(next<=cost)break;step*=.5
    }
    if(cost-next<.000001*cost||step<1e-5)break;
    cost=next;step=Math.min(1.7,step*1.25)
  }
  return cost
}
function vParts(ctx){
  const m=ctx.meshes[0];
  let parts=m.rings.map(r=>({...island([r.map(i=>[m.points[i].X,m.points[i].Y])]),moves:[still]}));
  for(let q of ctx.trans)parts[q.i].moves.push([q.u-q.c*q.x+q.s*q.y,q.v-q.s*q.x-q.c*q.y,q.r]);
  return parts
}
function vMeasure(ctx,inputs){
  let parts=vParts(ctx);
  if(parts.some(p=>areaOf(p.g[0])<20))return;
  let ms=fitMetrics(parts,inputs);
  const overlap=Math.max(...ms.map(m=>m.overlap)),low=Math.min(...ms.map(m=>m.iou)),mean=ms.reduce((s,m)=>s+m.iou,0)/ms.length;
  return {metrics:ms,parts,score:.5*mean+.5*low-overlap*2,overlap}
}
function vDiagram(input,k,rng){
  const groups=input.isles;
  if(groups.length===1)return vSingle(input,k,rng);
  const n=groups.map(g=>g.g.length>1?2:1);
  let left=k-n.reduce((a,b)=>a+b,0);
  if(left<0)return;
  while(left--){
    let best=0,j=0;
    for(let i=0;i<n.length;i++){
      let s=groups[i].area*(.75+.5*rng())/(n[i]+.4);
      if(s>best){best=s;j=i}
    }
    n[j]++
  }
  let out=[];
  for(let [i,c] of groups.entries()){
    if(n[i]===1){out.push(c);continue}
    let g,a={rings:c.g,area:c.area,box:c.b,isles:[c]};
    for(let t=0;t<3&&!g;t++)g=vSingle(a,n[i],rng);
    if(!g)return;
    out.push(...g)
  }
  return out
}
// Extract both exterior cycles and all seams for intersection tests.
function vEdges(mesh){
  if(mesh.lines)return mesh.lines;
  let edges=new Map();
  for(let ring of mesh.rings)for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],key=Math.min(a,b)*mesh.points.length+Math.max(a,b);
    if(edges.has(key))edges.get(key).outer=false;
    else edges.set(key,{a:mesh.points[a],b:mesh.points[b],outer:true})
  }
  const list=Array.from(edges.values());
  for(let {a,b,outer} of list)if(outer){a.next=b;b.prev=a}
  return mesh.lines=list
}
function vValid(ctx){
  for(let mesh of ctx.meshes){
    const list=vEdges(mesh);
    for(let z of list){
      const a=z.a,b=z.b;
      z.x=Math.min(a.X,b.X);z.y=Math.min(a.Y,b.Y);
      z.u=Math.max(a.X,b.X);z.v=Math.max(a.Y,b.Y)
    }
    list.sort((a,b)=>a.x-b.x);
    for(let i=0;i<list.length;i++){
      let e=list[i],{a,b}=e,x=b.X-a.X,y=b.Y-a.Y;
      if(x*x+y*y<.0001)return false;
      for(let j=i+1;j<list.length&&list[j].x<=e.u;j++){
        const t=list[j];if(t.y>e.v||t.v<e.y)continue;
        const c=t.a,d=t.b;
        if(c===a||c===b||d===a||d===b)continue;
        const u=d.X-c.X,v=d.Y-c.Y;
        if(((c.X-a.X)*y-(c.Y-a.Y)*x)*((d.X-a.X)*y-(d.Y-a.Y)*x)<=0&&
          ((a.X-c.X)*v-(a.Y-c.Y)*u)*((b.X-c.X)*v-(b.Y-c.Y)*u)<=0)return false
      }
    }
  }
  return true
}
function vClosest(x,y,segments,orig,bias){
  let best=Infinity,px=x,py=y;
  for(let z of segments){
    let h=x-z.x,v=y-z.y,f=Math.max(0,Math.min(1,(h*z.dx+v*z.dy)*z.inv));
    let X=z.x+z.dx*f,Y=z.y+z.dy*f,d=(X-x)**2+(Y-y)**2+bias*((X-orig[0])**2+(Y-orig[1])**2);
    if(d<best){best=d;px=X;py=Y}
  }
  return [px,py]
}
function vSegments(rings){
  return rings.flatMap(r=>r.map(([x,y],i)=>{
    const p=r[(i+1)%r.length],dx=p[0]-x,dy=p[1]-y;
    return {x,y,dx,dy,inv:1/(dx*dx+dy*dy||1)}
  }))
}
function vTargets(ctx,inputs){
  for(let j=0;j<inputs.length;j++){
    const m=ctx.meshes[j];vEdges(m);
    const input=inputs[j],segments=input.segments||=vSegments(input.rings);
    for(let v of m.points){
      if(!v.next||!v.prev){v.goal=v.p;continue}
      if(!v.near){
        const [x,y]=v.p;
        v.near=segments.filter(z=>Math.abs(x-z.x)<65+Math.abs(z.dx)&&Math.abs(y-z.y)<65+Math.abs(z.dy));
        const a=v.prev.p,b=v.next.p;
        v.corner=((x-a[0])*(b[0]-x)+(y-a[1])*(b[1]-y))<.85*vd(v.p,a)*vd(v.p,b)
      }
      let target=vClosest(v.X,v.Y,v.near,v.p,.025);
      let x=0,y=0;
      for(let u of [v.prev,v.next]){x+=(u.X-u.p[0])*.5;y+=(u.Y-u.p[1])*.5}
      const a=v.corner?.49:.042,b=v.corner?.12:.16;
      v.goal=[0,1].map(k=>a*v.p[k]+b*(v.p[k]+(k?y:x))+(1-a-b)*target[k])
    }
  }
}
// Equalities are kept exactly by averaging in the local frames.
// The line search is in a fixed SE(2) parameterization, so even its
// intermediate points satisfy all shared boundary constraints.
function vFine(ctx,inputs,steps){
  for(let it=0;it<steps;it++){
    vTargets(ctx,inputs);
    for(let v of ctx.all){
      v.ox=v.X;v.oy=v.Y;
      v.target=[.5*v.X+.5*v.goal[0],.5*v.Y+.5*v.goal[1]]
    }
    vProject(ctx);
    if(!vBarrier(ctx,5)){
      for(let v of ctx.all){v.X=v.ox;v.Y=v.oy}
      for(let tree of ctx.groups){
        let ux=0,uy=0,w=0;
        for(let v of tree){
          const t=v.outer?v.w:.06,x=v.goal[0]-v.X,y=v.goal[1]-v.Y;
          w+=t;ux+=t*(v.c*x+v.s*y);uy+=t*(v.c*y-v.s*x)
        }
        for(let v of tree){
          v.X+=.24*(v.c*ux-v.s*uy)/w;v.Y+=.24*(v.c*uy+v.s*ux)/w
        }
      }
      if(!vBarrier(ctx,9)){
        for(let v of ctx.all){v.X=v.ox;v.Y=v.oy}
        break
      }
    }
  }
  return true
}
// Collision projection in the reduced degrees of freedom. A point-edge
// contact moves the entire equality class, not individual piece vertices.
function vPush(p,x,y){
  const u=p.c*x+p.s*y,v=p.c*y-p.s*x;
  for(let t of p.group){
    t.X+=t.c*u-t.s*v;t.Y+=t.s*u+t.c*v
  }
}
function vContact(a,b,c,d){
  let best=-Infinity,nx,ny;
  const axis=(x,y)=>{
    let L=Math.hypot(x,y);if(!L)return;
    x/=L;y/=L;
    const f=t=>t.p[0]*x+t.p[1]*y;
    let gap=Math.min(f(a),f(b))-Math.max(f(c),f(d));
    if(gap>best){nx=x;ny=y;best=gap}
  };
  for(let [p,q] of [[a,b],[c,d]]){
    let x=p.p[0]-q.p[0],y=p.p[1]-q.p[1];axis(-y,x);axis(y,-x)
  }
  for(let p of [a,b])for(let q of [c,d])axis(p.p[0]-q.p[0],p.p[1]-q.p[1]);
  return {a,b,c,d,nx,ny}
}
function vSeparate(p,q,nx,ny){
  const dot=(p.X-q.X)*nx+(p.Y-q.Y)*ny;
  if(dot>1.12)return;
  const k=(1.25-dot)*.54;
  vPush(p,nx*k,ny*k);vPush(q,-nx*k,-ny*k)
}
function vBarrier(ctx,steps=16){
  if(vValid(ctx))return true;
  const constraints=[];
  for(let i=0;i<steps;i++){
    let size=constraints.length;
    for(let mesh of ctx.meshes){
      const es=vEdges(mesh);
      for(let e of es){e.x=Math.min(e.a.X,e.b.X);e.u=Math.max(e.a.X,e.b.X);e.y=Math.min(e.a.Y,e.b.Y);e.v=Math.max(e.a.Y,e.b.Y)}
      es.sort((a,b)=>a.x-b.x);
      for(let j=0;j<es.length;j++){
        const e=es[j],{a,b}=e,x=b.X-a.X,y=b.Y-a.Y;
        for(let l=j+1;l<es.length&&es[l].x<=e.u;l++){
          let f=es[l];if(f.y>e.v||f.v<e.y)continue;
          const c=f.a,d=f.b;
          if(c===a||c===b||d===a||d===b)continue;
          const u=d.X-c.X,v=d.Y-c.Y;
          if(((c.X-a.X)*y-(c.Y-a.Y)*x)*((d.X-a.X)*y-(d.Y-a.Y)*x)<=0&&
            ((a.X-c.X)*v-(a.Y-c.Y)*u)*((b.X-c.X)*v-(b.Y-c.Y)*u)<=0)
            constraints.push(vContact(a,b,c,d))
        }
      }
    }
    if(constraints.length>210||constraints.length-size>50)return false;
    if(constraints.length===size)return vValid(ctx);
    for(let pass=0;pass<4;pass++)for(let {a,b,c,d,nx,ny} of constraints){
      vSeparate(a,c,nx,ny);vSeparate(a,d,nx,ny);vSeparate(b,c,nx,ny);vSeparate(b,d,nx,ny)
    }
  }
  return vValid(ctx)
}
// Evaluate a seam by transforming its two incident half-edges into the
// assembled frame; check all exterior components and holes independently.
function vAudit(ctx,o,inputs){
  if(!o||o.overlap>.002||!vValid(ctx))return false;
  let peak=0,seams=0;
  for(let [j,m] of ctx.meshes.entries()){
    const boundary=[];
    for(let e of vEdges(m)){
      if(e.outer)boundary.push(e.a);
      else seams++
    }
    const seen=new Set();let outer=0,holes=0;
    for(let v of boundary)if(!seen.has(v)){
      let r=[],u=v;
      do{
        if(!u||seen.has(u))return false;
        seen.add(u);r.push([u.X,u.Y]);u=u.next
      }while(u!==v);
      if(areaOf(r)>0)outer++;else holes++
    }
    if(outer!==inputs[j].isles.length||holes!==inputs[j].rings.length-outer)return false;
  }
  for(let q of ctx.trans)for(let i=0;i<q.a.length;i++){
    let a=q.a[i],b=q.b[i],p=placePoint(o.parts[q.i].moves[q.j],[a.X,a.Y]);
    peak=Math.max(peak,vd(p,[b.X,b.Y]))
  }
  if(!Number.isFinite(peak)||peak>1e-6)return false;
  o.seam={peak,seams};o.method='graph';return true
}
function vValue(o){
  let vals=o.metrics.map(t=>t.iou),mean=vals.reduce((a,b)=>a+b,0)/vals.length;
  return .4*Math.min(...vals)+.4*mean+.2*vals.at(-1)
}
// Capacity-constrained joint partition: update both power diagrams toward
// paired areas, with site relaxation and registration after each trial.
function vCouple(ctx,sets,inputs){
  let out=[];
  for(let j=0;j<inputs.length;j++){
    const cells=sets[j],input=inputs[j];
    const sites=cells.map(c=>frameOf(c.g,0).ctr);
    const target=cells.map(c=>c.area);
    for(let q of ctx.trans)if(j===0||j===q.j){
      const h=j?q.to:q.i,other=j?sets[0][q.i]:sets[q.j][q.to];
      target[h]+=.42*(other.area-cells[h].area)/(j?1:inputs.length-1)
    }
    const w=cells.map(()=>0);
    if(!vRelax(input,sites,w,target))return;
    const next=vCells(input,sites,w);
    if(!next||next.length!==cells.length||next.some(c=>c.g.length>1||c.area<80))return;
    out.push(next)
  }
  return out
}
async function vSearch(mod,inputs,opt,progress){
  const rng=vRand(188),pair=inputs.length===2;
  for(let input of inputs)input.isles=cutIslands(input.rings);
  const min=Math.max(2,...inputs.map(s=>s.isles.reduce((n,c)=>n+(c.g.length>1?2:1),0)));
  const ideal=Math.max(min,...inputs.map(s=>s.isles.length*2+2));
  const auto=opt.k===0;
  const cap=auto?Math.min(20,Math.max(pair?8:12,ideal)):opt.k;
  let best=null,rank=-Infinity,success=0,clock=performance.now();
  let short=[];
  function consider(ctx,prev){
    let o=prev||vMeasure(ctx,inputs);
    if(!vAudit(ctx,o,inputs))return;
    success++;
    let value=vValue(o)-(auto?.74*o.parts.length:0);
    if(value>rank){best=o;rank=value}
    if(!prev){
      ctx.rank=Math.max(ctx.rank??-Infinity,value);
      if(!short.includes(ctx))short.push(ctx);
      short.sort((a,b)=>b.rank-a.rank);short.length=Math.min(short.length,opt.tries>60?5:3)
    }
  }
  // A common exact one- or two-piece dissection takes precedence.
  if(min===2&&pair&&inputs.every(s=>s.isles.length===1)){
    const exact=await carveJoint(mod,inputs,.999999,()=>{},true,2);
    if(exact.length&&exact.length<=2){
      let ms=fitMetrics(exact,inputs);
      if(ms.every(m=>m.iou>99.994&&m.overlap<.001))
        return {parts:exact,metrics:ms,method:'exact'}
    }
  }
  const counts=auto?[...new Set([Math.max(min,4),Math.max(min,6),Math.max(min,8),cap])].filter(k=>k<=cap):[cap];
  const loops=opt.tries|| (pair?36:12);
  if(min<=cap&&cap<=24&&inputs.length<=3){
    let pool=[];
    for(let i=0;i<loops;i++){
      const k=counts[i%counts.length],n=i%5===3?22:32;
      try{
        const sets=inputs.map(s=>vDiagram(s,k,rng));
        if(sets.every(Boolean)){
          let ctx=vJoin(mod,sets,n);
          if(ctx){
            const adjusted=i%3===0?vCouple(ctx,sets,inputs):null;
            if(adjusted){
              const other=vJoin(mod,adjusted,n);
              if(other&&other.coarse<ctx.coarse)ctx=other
            }
            const weight=i%3===0?1:i%3===1?1.7:2.55;
            for(let m of ctx.meshes.slice(1))for(let v of m.points)v.w=weight;
            vSolve(ctx,18);pool.push(ctx)
          }
        }
      }catch(e){if(e instanceof WebAssembly.RuntimeError)throw e}
      if(performance.now()-clock>90){await progress(k,.46*(i+1)/loops);clock=performance.now()}
    }
    pool.sort((a,b)=>a.coarse-b.coarse);
    for(let [i,ctx] of pool.entries()){
      if(vBarrier(ctx,12)){
        consider(ctx);
        vFine(ctx,inputs,12);consider(ctx)
      }
      if(performance.now()-clock>90){await progress(best?.parts.length||ctx.meshes[0].rings.length,.46+.46*(i+1)/pool.length);clock=performance.now()}
    }
  }
  for(let winner of short)if(best&&winner.all.length<1800){
    await progress(best.parts.length,.935+.016*short.indexOf(winner));
    vPolish(winner,inputs,consider)
  }
  if(best&&(opt.strict||vValue(best)>91.5||best.metrics.every(m=>m.iou>88.7)))return {...best,success};
  const graph=best;
  // The fallback takes only the common intersection, never appending
  // arbitrary scraps. Neither endpoint may claim to be seamless here.
  let core;
  for(let guided of [true,false]){
    let pieces=await carveJoint(mod,inputs,.99998,async(n,f)=>progress(n,.985+.01*f),guided,cap);
    if(!pieces.length)continue;
    const metrics=fitMetrics(pieces,inputs);
    let o={parts:pieces,metrics,method:'core'};
    if(!core||vValue(o)>vValue(core))core=o
  }
  if(core&&core.parts.length<=24)try{
    const repaired=vRepair(core.parts,inputs);
    if(repaired.metrics.every(m=>m.overlap<.002)&&vValue(repaired)>vValue(core))core=repaired
  }catch{}
  if(graph&&(!core||vValue(graph)+3.0+.62*(core.parts.length-graph.parts.length)>=vValue(core)))return {...graph,success};
  if(!core)throw Error('공통 조각을 찾지 못했어요. 조각 상한을 높이거나 원본 고정을 선택하세요.');
  return core
}
// A second path for high-curvature shapes and sequences. Test residual
// patches in the local frame against every pose before welding them on.
// No patch is counted as a separate tile or allowed to cross a neighbor.
function vOffset(g,d){
  const co=new CL.ClipperOffset(2,.05*S),out=[];
  co.AddPaths(g.map(ij),CL.JoinType.jtSquare,CL.EndType.etClosedPolygon);
  co.Execute(out,d*S);
  return out.map(xy)
}
function vRepair(parts,inputs){
  let work=parts.map(p=>({...p}));
  let placed=inputs.map((u,j)=>work.map(p=>island(placeLoops(p.g,p.moves[j]))));
  for(let j=inputs.length-1;j>=0;j--){
    const input=inputs[j],current=placed[j];
    const gaps=cutIslands(input.rings,current.flatMap(p=>p.g),2).filter(a=>a.area>1.2).slice(0,36);
    for(let gap of gaps){
      let best;
      for(let [i,t] of current.entries()){
        if(!nearBox(t.b,gap.b))continue;
        const piece=work[i],m=piece.moves;
        const patch=placeLoops(gap.g,inverse(m[j]));
        if(cutIslands([...piece.g,...vOffset(patch,.012)]).length!==1)continue;
        let free=patch;
        for(let h=0;h<placed.length&&free.length;h++){
          if(h===j)continue;
          const allowed=inputs[h].allowance||=vOffset(inputs[h].rings,5.5);
          free=booleanCut(free,placeLoops(allowed,inverse(m[h])),0);
          if(!free.length)break;
          const box=boundsOf(placeLoops(free,m[h]));
          let obstacles=placed[h].flatMap((a,q)=>q!==i&&nearBox(a.b,box)?a.g:[]);
          if(obstacles.length)free=booleanCut(free,placeLoops(obstacles,inverse(m[h])),2)
        }
        if(!free.length)continue;
        // Grow just across the numerical seam, and reclip against neighbors.
        let augmented=booleanCut([...piece.g,...vOffset(free,.006)]);
        for(let h=0;h<placed.length;h++){
          const box=boundsOf(placeLoops(augmented,m[h]));
          let obstacles=placed[h].flatMap((a,q)=>q!==i&&nearBox(a.b,box)?a.g:[]);
          if(obstacles.length)augmented=booleanCut(augmented,placeLoops(obstacles,inverse(m[h])),2)
        }
        const grown=cutIslands(augmented)[0];
        if(!grown||grown.area<=piece.area+1||massOf(booleanCut(piece.g,grown.g,2))>.5)continue;
        const extra=booleanCut(grown.g,piece.g,2),da=grown.area-piece.area;
        let score=0;
        for(let h=0;h<placed.length;h++){
          let add=placeLoops(extra,m[h]),inside=massOf(booleanCut(add,inputs[h].rings,0));
          score+=(h?1.1:1)*(inside-.83*(da-inside))
        }
        if(score>0&&(!best||score>best.score))best={i,grown,score}
      }
      if(best){
        let {i,grown}=best;Object.assign(work[i],grown);
        for(let h=0;h<placed.length;h++)placed[h][i]=island(placeLoops(grown.g,work[i].moves[h]))
      }
    }
  }
  const ms=fitMetrics(work,inputs);
  return {parts:work,metrics:ms,method:'weld'}
}
// Shape derivative of symmetric difference on the exterior polygon edges.
// Quadrature along each edge moves only normal to it. Projecting through
// the common graph preserves all glued edges, including the other scenes.
function vPolish(ctx,inputs,consider){
  let best=-Infinity;
  const record=()=>({poses:ctx.trans.map(q=>[q.u,q.v,q.r]),points:ctx.all.map(v=>[v.X,v.Y])});
  let state=record();
  const restore=()=>{
    ctx.trans.forEach((q,i)=>{[q.u,q.v,q.r]=state.poses[i];q.c=Math.cos(q.r);q.s=Math.sin(q.r)});
    ctx.all.forEach((v,i)=>{[v.X,v.Y]=state.points[i]})
  };
  let step=3.4;
  for(let iter=0;iter<64;iter++){
    for(let [j,m] of ctx.meshes.entries()){
      const rings=inputs[j].rings,segs=inputs[j].segments||=vSegments(rings);
      for(let v of m.points){v.sx=v.sy=0;v.len=0}
      for(let {a,b,outer} of vEdges(m))if(outer){
        const dx=b.X-a.X,dy=b.Y-a.Y,d=Math.hypot(dx,dy);
        for(let f of [.1,.3,.5,.7,.9]){
          const x=a.X+f*dx,y=a.Y+f*dy;
          let inside=false;
          for(let r of rings)if(contains([x,y],r))inside=!inside;
          const p=vClosest(x,y,segs,[x,y],0);
          const value=Math.min(step,Math.hypot(p[0]-x,p[1]-y))*(inside?1:-1);
          a.sx+=dy*value*(1-f);a.sy-=dx*value*(1-f);a.len+=d*(1-f);
          b.sx+=dy*value*f;b.sy-=dx*value*f;b.len+=d*f
        }
      }
      for(let v of m.points){
        const x=v.X,y=v.Y;
        if(v.len){
          let dx=v.sx/v.len,dy=v.sy/v.len;
          const a=v.next,b=v.prev;
          // Tangential regularizer and weak feature retention at corners.
          if(a&&b){
            let w=v.corner?.012:.048;
            dx+=w*((a.X+b.X)/2-x);dy+=w*((a.Y+b.Y)/2-y)
          }
          v.target=[x+dx,y+dy]
        }else v.target=[x,y]
      }
    }
    vSolve(ctx,3);
    if(vBarrier(ctx,8)){
      const o=vMeasure(ctx,inputs);
      if(vAudit(ctx,o,inputs)&&vValue(o)>best-.01){
        best=vValue(o);state=record();consider(ctx,o)
      }else{restore();step*=.72}
    }else{restore();step*=.62}
    step*=.982;
    if(step<.12)break
  }
}
