// Coordinates are normalized to a 1000-unit bounding box. Clipper uses
// integer coordinates within boolean operations, including the shared cuts.
const CL=ClipperLib, S=1000, areaOf=r=>r.reduce((v,[x,y],i)=>{let q=r[(i+1)%r.length];return v+x*q[1]-y*q[0]},0)/2;
const massOf=a=>Math.abs(a.reduce((v,r)=>v+areaOf(r),0));
function boundsOf(loops){
  let l=Infinity,t=l,r=-l,b=-t;
  for(const ring of loops)for(const [x,y] of ring){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  return {l,t,r,b,w:r-l,h:b-t,x:(l+r)/2,y:(t+b)/2}
}
const ij=r=>r.map(([x,y])=>({X:Math.round(x*S),Y:Math.round(y*S)}));
const xy=r=>r.map(p=>[p.X/S,p.Y/S]);
const mapLoops=(a,fn)=>a.map(r=>r.map(fn));
function booleanCut(sub,clips=[],op=1,even=false){
  let c=new CL.Clipper(),out=[];
  c.AddPaths(sub.map(ij),0,true);
  if(clips.length)c.AddPaths(clips.map(ij),1,true);
  c.Execute(op,out,even?0:1,1);
  return out.map(xy).filter(r=>Math.abs(areaOf(r))>.0005)
}
function contains(p,r){
  let [x,y]=p,inside=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [x1,y1]=r[i],[x2,y2]=r[j];
    if((y1>y)!==(y2>y)&&x<(x2-x1)*(y-y1)/(y2-y1)+x1)inside=!inside
  }
  return inside
}
function groupsOf(a){
  let g=a.filter(r=>areaOf(r)>0).sort((a,b)=>areaOf(a)-areaOf(b)).map(r=>[r]);
  for(const r of a)if(areaOf(r)<0){const group=g.find(q=>contains(r[0],q[0]));if(group)group.push(r)}
  return g
}
function midpoint([x,y],[u,v]){return [(x+u)*.5,(y+v)*.5]}
function flatten(d,tr){
  const sp=SvgPath(d).abs().unshort().unarc().transform(tr).abs();
  if(sp.err)throw Error('path');
  let rings=[],r=[],budget=50000;
  function add(p){
    if(--budget<0||!p.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7))throw Error('bounds');
    if(!r.length||r.at(-1)[0]!==p[0]||r.at(-1)[1]!==p[1])r.push(p)
  }
  function curve(a,b,c,d,n=0){
    if(n>=10||Math.max(Math.abs(a[0]-2*b[0]+c[0]),Math.abs(a[1]-2*b[1]+c[1]),Math.abs(b[0]-2*c[0]+d[0]),Math.abs(b[1]-2*c[1]+d[1]))<1.42){add(d);return}
    let ab=midpoint(a,b),bc=midpoint(b,c),cd=midpoint(c,d),m=midpoint(ab,bc),k=midpoint(bc,cd),o=midpoint(m,k);
    curve(a,ab,m,o,n+1);curve(o,k,cd,d,n+1)
  }
  sp.iterate((seg,idx,x,y)=>{
    let [cmd,a,b,c,d,u,v]=seg;
    if(cmd==='M'){r=[];rings.push(r);add([a,b])}
    else if(cmd==='L')add([a,b]);
    else if(cmd==='H')add([a,y]);
    else if(cmd==='V')add([x,a]);
    else if(cmd==='C')curve([x,y],[a,b],[c,d],[u,v]);
    else if(cmd==='Q')curve([x,y],[(x+2*a)/3,(y+2*b)/3],[(c+2*a)/3,(d+2*b)/3],[c,d]);
    else if(cmd.toUpperCase()!=='Z')throw Error('path')
  });
  return rings.filter(r=>r.length>=3)
}
function readGeometry(art){
  if(!art.safe)throw Error('trace');
  const doc=new DOMParser().parseFromString(art.safe,'image/svg+xml'),root=doc.documentElement;
  if(art.strip||root.querySelector('style,text,mask,filter,clipPath,pattern,[mask],[clip-path],[filter]'))throw Error('trace');
  const [x,y,w,h]=root.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number),sc=1000/Math.max(w,h);
  const layers=[];let nodeBudget=2400;
  function visit(e,tr,style,depth){
    if(--nodeBudget<0||depth>30||layers.length>160)throw Error('many');
    const tag=e.localName,attr=k=>e.getAttribute(k)||'',val=k=>Number(attr(k)||0);
    if(['defs','metadata','title','desc','linearGradient','radialGradient'].includes(tag))return;
    const prop=(k,def)=>e.style?.getPropertyValue(k)||attr(k)||def;
    if(prop('display')==='none'||prop('visibility')==='hidden'||prop('opacity')==='0')return;
    tr+=' '+attr('transform');style={fill:prop('fill',style.fill),stroke:prop('stroke',style.stroke),rule:prop('fill-rule',style.rule)};
    if(tag==='use'){
      const ref=doc.getElementById((attr('href')||attr('xlink:href')).slice(1));if(!ref)throw Error('ref');
      visit(ref,tr+' translate('+val('x')+' '+val('y')+')',style,depth+1);return
    }
    if(tag==='svg'||tag==='g'||tag==='a'){for(let child of e.children)visit(child,tr,style,depth+1);return}
    if(style.stroke!=='none'||prop('fill-opacity')==='0')throw Error('stroke');
    if(style.fill==='none')return;
    let d=attr('d');
    if(tag==='polygon'||tag==='polyline')d='M'+attr('points')+'Z';
    if(tag==='circle'||tag==='ellipse'){
      const x=val('cx'),y=val('cy'),a=val('r')||val('rx'),b=val('r')||val('ry');
      d='M'+(x-a)+' '+y+'a'+a+' '+b+' 0 1 0 '+(2*a)+' 0a'+a+' '+b+' 0 1 0 '+(-2*a)+' 0Z'
    }
    if(tag==='rect'){
      if(val('rx')||val('ry'))throw Error('round');
      d='M'+val('x')+' '+val('y')+'h'+val('width')+'v'+val('height')+'h'+(-val('width'))+'Z'
    }
    if(!d)throw Error('shape');
    let loops=booleanCut(flatten(d,tr),[],1,style.rule==='evenodd');
    if(loops.length)layers.push(loops)
  }
  visit(root,'scale('+sc+') translate('+(-x)+' '+(-y)+')',{fill:'black',stroke:'none',rule:'nonzero'},0);
  if(!layers.length)throw Error('empty');
  // Remove covered portions of lower SVG paths without changing visible edges.
  const visible=[],box=[[[0,0],[w*sc,0],[w*sc,h*sc],[0,h*sc]]];let cover=[];
  for(let i=layers.length-1;i>=0;i--){
    const layer=booleanCut(layers[i],box,0);
    let open=cover.length?booleanCut(layer,cover,2):layer;
    visible.push(...groupsOf(open));cover=booleanCut([...cover,...layer])
  }
  return visible
}
// Trace a high-resolution silhouette only for strokes, masks and appearances
// not handled by the path reader. Pixel boundaries never become moving tiles.
function simplifyBoundary(pts,tol=.87){
  // Closed Ramer-Douglas-Peucker, with a fixed error bound in mask coordinates.
  const a=pts.concat([pts[0]]),keep=new Uint8Array(a.length),todo=[[0,a.length-1]];
  keep[0]=1;
  while(todo.length){
    const [i,j]=todo.pop(),p=a[i],x=a[j].X-p.X,y=a[j].Y-p.Y,L=x*x+y*y;
    let far=tol*tol,at=-1;
    for(let k=i+1;k<j;k++){
      let u=a[k].X-p.X,v=a[k].Y-p.Y;
      let t=L?Math.min(1,Math.max(0,(x*u+y*v)/L)):0;
      let dd=(u-t*x)**2+(v-t*y)**2;
      if(dd>far){far=dd;at=k}
    }
    if(at>0){keep[at]=1;todo.push([i,at],[at,j])}
  }
  return pts.filter((_,i)=>keep[i])
}
function traceGeometry(art){
  const a=art.texture,w=a.width,h=a.height,data=art.pixels||a.getContext('2d').getImageData(0,0,w,h).data;
  let peak=0;if(!art.tolerance)for(let j=3;j<data.length;j+=4)if(data[j]>peak)peak=data[j];
  const cutoff=art.tolerance?1:Math.max(1,peak*.46);
  const live=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&data[4*(y*w+x)+3]>=cutoff;
  let sides=new Map(),stride=w+1;
  function link(i,j){if(!sides.has(i))sides.set(i,[]);sides.get(i).push(j)}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(live(x,y)){
    let z=y*stride+x;
    if(!live(x,y-1))link(z,z+1);
    if(!live(x+1,y))link(z+1,z+1+stride);
    if(!live(x,y+1))link(z+1+stride,z+stride);
    if(!live(x-1,y))link(z+stride,z)
  }
  let result=[];
  while(sides.size){
    let i=sides.keys().next().value,r=[],origin=i;
    do{
      r.push({X:i%stride,Y:Math.floor(i/stride)});
      let a=sides.get(i);if(!a)break;let j=a.pop();if(!a.length)sides.delete(i);i=j
    }while(i!==origin);
    if(r.length>=3){
      let clean=simplifyBoundary(r,art.tolerance??(art.ink?2.0:1.35));
      if(art.tolerance&&clean.length<3)clean=r;
      if(art.ink)for(let j=0;j<clean.length;j++){
        let a=clean[j],b=clean[(j+1)%clean.length];
        if(Math.abs(a.X-b.X)>9&&Math.abs(a.Y-b.Y)<=1)a.Y=b.Y=Math.round((a.Y+b.Y)*.5);
        if(Math.abs(a.Y-b.Y)>9&&Math.abs(a.X-b.X)<=1)a.X=b.X=Math.round((a.X+b.X)*.5)
      }
      if(clean.length>=3)result.push(clean.map(p=>[p.X,p.Y]))
    }
  }
  return groupsOf(booleanCut(result))
}
function geometry(art,keep=true){
  if(!art.geometry){
    let groups;
    try{
      groups=readGeometry(art);
      const b=boundsOf(groups.flat());
      if(!groups.length||Math.abs((b.w/b.h)/(art.texture.width/art.texture.height)-1)>.025)throw Error('ratio')
    }catch{groups=traceGeometry(art);art.traced=true}
    if(!groups.length)throw Error('도형이 너무 가늘어요. 선을 굵게 하거나 모자이크 방식을 사용하세요.');
    let b=boundsOf(groups.flat()),s=1000/Math.max(b.w,b.h);
    art.geometry=groups.map(a=>mapLoops(a,([x,y])=>[(x-b.x)*s,(y-b.y)*s]));
  }
  return keep?art.geometry.map(a=>a.slice()):groupsOf(booleanCut(art.geometry.flat()))
}
function planeSlice(loops,c,s,d,sign){
  const result=[];let crosses=0;
  for(const r of loops){
    let ring=[],p=r.at(-1),v=(p[0]*c+p[1]*s-d)*sign;
    for(const q of r){
      let u=(q[0]*c+q[1]*s-d)*sign;
      if((u<=0)!==(v<=0)){
        const t=v/(v-u);
        ring.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);crosses++
      }
      if(u<=0)ring.push(q);
      p=q;v=u;
    }
    if(ring.length>2)result.push(ring)
  }
  result.crosses=crosses;
  return result
}
function regionCut(a,fraction){
  const b=boundsOf(a),total=massOf(a);
  let best=null;
  // Cut through the median of the longest side of a triangle.
  if(a.length===1&&a[0].length===3){
    const r=a[0],dis=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
    let i=[0,1,2].sort((x,y)=>dis(r[y],r[(y+1)%3])-dis(r[x],r[(x+1)%3]))[0];
    const p=r[i],q=r[(i+1)%3],t=r[(i+2)%3],m=p.map((v,j)=>v+(q[j]-v)*fraction);
    return [[[p,m,t]],[[m,q,t]]]
  }
  let angles=[0,Math.PI/2,.785398,-.785398,.392699,-.392699,1.178097,-1.178097];
  const longest=a[0].map(([x,y],i,r)=>{let [u,v]=r[(i+1)%r.length];return [Math.hypot(x-u,y-v),Math.atan2(y-v,x-u)]}).sort((a,b)=>b[0]-a[0]);
  angles.push(longest[0][1],longest[0][1]+.56,longest[0][1]-.56);
  for(const ang of angles){
    const c=Math.cos(ang),s=Math.sin(ang),project=([x,y])=>x*c+y*s;
    const point=(x,y)=>[x*c-y*s,x*s+y*c];
    const box=x=>[point(-2000,-2000),point(x,-2000),point(x,2000),point(-2000,2000)];
    let lo=Infinity,hi=-lo;
    for(let r of a)for(let p of r){let z=project(p);lo=Math.min(lo,z);hi=Math.max(hi,z)}
    if(hi-lo<.005)continue;
    let target=total*fraction,mid,sub;
    for(let j=0;j<8;j++){
      mid=(lo+hi)*.5;sub=planeSlice(a,c,s,mid,1);let val=massOf(sub);
      if(Math.abs(val-target)<total*.002)break;
      if(val<target)lo=mid;else hi=mid
    }
    let rest=planeSlice(a,c,s,mid,-1);
    if(!sub.length||!rest.length)continue;
    let cost=Math.abs(massOf(sub)/total-fraction)*10+(sub.length+rest.length-2)*3+Math.max(0,sub.crosses-2)*1.25;
    for(let v of [sub,rest]){
      let q=boundsOf(v);
      cost+=(q.w*q.w+q.h*q.h)/Math.max(massOf(v),.001)*.14;
    }
    if(!best||best.cost>cost)best={cost,cutter:[box(mid)]}
  }
  if(!best)throw Error('더 나누기 어려운 조각이 있어요. 조각 수를 낮춰 주세요.');
  return [booleanCut(a,best.cutter,0),booleanCut(a,best.cutter,2)]
}
function subdivide(p,n){
  if(n===1)return [p];
  const k=Math.floor(n/2),[left,right]=regionCut(p,k/n);
  return [...subdivide(left,k),...subdivide(right,n-k)]
}
function divide(mod,groups,n){
  groups=groups.filter(a=>massOf(a)>.00001);
  if(groups.length>n){
    groups.sort((a,b)=>massOf(b)-massOf(a));
    let merged=groups.slice(0,n),centers=merged.map(boundsOf);
    for(const g of groups.slice(n)){
      let p=boundsOf(g),best=Infinity,id=0;
      centers.forEach((c,i)=>{let d=(p.x-c.x)**2+(p.y-c.y)**2;if(d<best){best=d;id=i}});
      merged[id]=merged[id].concat(g)
    }
    groups=merged
  }
  const weights=groups.map(massOf),peak=Math.max(...weights);
  const packet=new Uint8Array(4+2*weights.length);packet.set([250,groups.length,n,0]);
  weights.forEach((x,i)=>{let v=Math.round(65534*x/peak);packet[4+2*i]=v&255;packet[5+2*i]=v>>8});
  const counts=execute(mod,packet);
  return groups.flatMap((g,i)=>subdivide(g,counts[i]))
}
const turn=([x,y],a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
const plus=([x,y],[u,v])=>[x+u,y+v];
function canonical(r){
  let pts=r.slice();
  if(pts.length===3){
    // Start at the vertex with the largest angle. Congruent right triangles
    // then have identical perimeter origins, independent of SVG path order.
    const lens=pts.map((p,i)=>Math.hypot(...p.map((x,j)=>x-pts[(i+1)%3][j])));
    let k=(lens.indexOf(Math.max(...lens))+2)%3;
    pts=pts.slice(k).concat(pts.slice(0,k))
  }
  return pts
}
function frameOf(g,slot){
  const a=g.slice().sort((a,b)=>Math.abs(areaOf(b))-Math.abs(areaOf(a))).map(canonical);
  let pt=[0,0],den=0;
  for(const r of a)for(let i=0;i<r.length;i++){
    const p=r[i],q=r[(i+1)%r.length],v=p[0]*q[1]-q[0]*p[1];
    den+=3*v;pt[0]+=(p[0]+q[0])*v;pt[1]+=(p[1]+q[1])*v;
  }
  let ctr=pt.map(x=>x/den);
  if(!ctr.every(Number.isFinite))throw Error('면적이 없는 조각입니다.');
  let local=mapLoops(a,([x,y])=>[x-ctr[0],y-ctr[1]]);
  return {ctr,local,slot,samples:sample24(local[0])}
}
function measure(r){
  let ks=[0];for(let i=0;i<r.length;i++){
    let [x,y]=r[i],[u,v]=r[(i+1)%r.length];ks.push(ks.at(-1)+Math.hypot(x-u,y-v))
  }
  return ks.map(t=>t/ks.at(-1))
}
function atPoint(r,ks,f){
  f=(f%1+1)%1;let a=0,b=r.length;
  while(a+1<b){let i=(a+b)>>1;if(ks[i]<=f)a=i;else b=i}
  let alpha=(f-ks[a])/(ks[b]-ks[a]||1);
  return r[a].map((v,j)=>v+(r[b%r.length][j]-v)*alpha)
}
function sample24(r){
  const ks=measure(r);return Array.from({length:24},(_,i)=>atPoint(r,ks,i/24))
}
function pairShapes(mod,a,b){
  const packet=new Uint8Array(4+a.length*200),data=new DataView(packet.buffer);
  packet.set([251,a.length,0,0]);let off=4;
  for(const p of [...a,...b])for(const v of [...p.ctr,...p.samples.flat()]){
    data.setUint16(off,32768+Math.max(-6000,Math.min(6000,Math.round(v*6))),true);off+=2
  }
  const out=execute(mod,packet),mapping=[];
  for(let j=0;j<a.length;j++){
    const i=out[j*2],shift=out[j*2+1],z=b[j];
    let dot=0,cross=0;
    for(let k=0;k<24;k++){
      const [x,y]=a[i].samples[k],[u,v]=z.samples[(k+shift)%24];
      dot+=x*u+y*v;cross+=x*v-y*u;
    }
    mapping[i]={frame:z,angle:Math.atan2(cross,dot),shift:shift/24}
  }
  return mapping
}
// Unite all perimeter breakpoints so that corners are never rounded away.
function correspondence(states){
  const n=Math.max(...states.map(s=>s.frame.local.length)),all=states.map(()=>[]);
  for(let k=0;k<n;k++){
    let stops=[0];
    const rings=states.map(({frame:f,shift,angle})=>{
      const r=f.local[k];if(!r)return null;
      const ks=measure(r),offset=k?0:shift;
      for(const x of ks)stops.push((x-offset+1)%1);
      return {r,ks,angle,offset}
    });
    stops.sort((a,b)=>a-b);stops=stops.filter((v,i)=>!i||v-stops[i-1]>.0000001);
    rings.forEach((ring,i)=>{
      all[i].push(stops.map(t=>ring?turn(atPoint(ring.r,ring.ks,t+ring.offset),-ring.angle):[0,0]))
    })
  }
  return all
}
function averageInk(g,art,b){
  const box=boundsOf(g),mask=art.mask;
  let rgb=[0,0,0],weight=0;
  const scale=222/Math.max(b.w,b.h);
  for(let y=Math.max(0,Math.floor((box.t-b.y)*scale+112));y<Math.min(224,(box.b-b.y)*scale+112);y++){
    for(let x=Math.max(0,Math.floor((box.l-b.x)*scale+112));x<Math.min(224,(box.r-b.x)*scale+112);x++){
      let j=(y*224+x)*4,w=mask[j+3];if(!w)continue;
      const p=[(x-111.5)/scale+b.x,(y-111.5)/scale+b.y];let inside=false;
      for(let r of g)if(contains(p,r))inside=!inside;
      if(!inside)continue;
      for(let k=0;k<3;k++)rgb[k]+=mask[j+k]*w;
      weight+=w
    }
  }
  return rgb.map(v=>weight?Math.round(v/weight):185)
}
function largePieces(mod,art,targets,buttons,music,axis,n,rigid){
  const width=960,N=buttons.length,cols=axis==='row'?N:Math.min(N,3),rows=Math.ceil(N/cols);
  const height=axis==='free'?620:rows===1?460:596,cw=850/cols,ch=(height-52)/rows;
  let src=geometry(art),original=src.length;
  if(rigid&&src.length!==n&&src.some(g=>{const b=boundsOf(g);return (b.w*b.w+b.h*b.h)>massOf(g)*6})){
    src=geometry(art,false)
  }
  let pieces=divide(mod,src,n),box=boundsOf(pieces.flat()),mass=pieces.reduce((s,g)=>s+massOf(g),0);
  let scale=Math.min(780/box.w,(height-94)/box.h),buttonsXY=[],target=[],pause=[];
  const candidates=[];
  for(let j=0;j<N;j++){
    const row=Math.floor(j/cols),col=j%cols,m=Math.min(cols,N-row*cols);
    const cx=480+(col-(m-1)/2)*cw,cy=height/2+(row-(rows-1)/2)*ch;
    let count=Math.floor((j+1)*n/N)-Math.floor(j*n/N);
    if(music&&n===12)count=[2,8,2][j];
    let extent=[0,0];
    for(let s=0;s<=(music&&j===1?1:0);s++){
      let g;
      const panes=targets[j].panes;
      if(!music&&panes?.length===count){
        g=panes.map(r=>[areaOf(r)<0?r.slice().reverse():r])
      }else if(music&&n===12&&j!==1){
        const tris=j===0?origami.smallPrev:origami.smallNext;
        g=tris.map(r=>[areaOf(r)<0?r.slice().reverse():r])
      }else if(music&&(n===24||n===12)){
        const triangles=(s?origami.pause:origami.play).slice(8*j,8*j+8);
        g=triangles.map(r=>[areaOf(r)<0?r.slice().reverse():r])
      }else g=divide(mod,geometry(targets[s*N+j],false),count);
      const b=boundsOf(g.flat()),sum=g.reduce((v,p)=>v+massOf(p),0);
      const k=Math.sqrt(mass*count/n/sum);
      scale=Math.min(scale,cw*.79/(k*b.w),ch*.76/(k*b.h));
      extent[0]=Math.max(extent[0],k*b.w);extent[1]=Math.max(extent[1],k*b.h);
      candidates.push({cx,cy,j,s,b,g,k})
    }
    buttonsXY.push([cx,cy,...extent])
  }
  for(const b of buttonsXY){
    b[2]=axis==='free'?Math.min(cw*.96,Math.max(72,b[2]*scale+22)):cw*.96;
    b[3]=axis==='free'?Math.min(ch*.96,Math.max(72,b[3]*scale+22)):ch*.96
  }
  for(const {cx,cy,j,s,b,g,k} of candidates){
    for(const poly of g)(s?pause:target).push(frameOf(mapLoops(poly,([x,y])=>[cx+(x-b.x)*scale*k,cy+(y-b.y)*scale*k]),j))
  }
  const source=pieces.map(g=>frameOf(mapLoops(g,([x,y])=>[480+(x-box.x)*scale,height/2+(y-box.y)*scale]),0));
  const mapping=pairShapes(mod,source,target),alt=mapping.slice();
  if(music){
    const indices=source.map((_,i)=>i).filter(i=>mapping[i].frame.slot===1);
    const plan=pairShapes(mod,indices.map(i=>source[i]),pause);
    indices.forEach((i,k)=>alt[i]=plan[k])
  }
  let error=0;
  const tiles=source.map((f,i)=>{
    const list=[{frame:f,angle:0,shift:0},mapping[i]];
    if(music)list.push(alt[i]);
    const polys=correspondence(list);
    for(const a of polys.slice(1))a.forEach((r,k)=>r.forEach(([x,y],j)=>{
      const p=polys[0][k][j];error=Math.max(error,Math.hypot(x-p[0],y-p[1]))
    }));
    const poses=list.map(({frame,angle})=>[...frame.ctr,angle*2/Math.PI,frame.slot]);
    return [1,...averageInk(pieces[i],art,box),poses,polys]
  });
  const exact=error<.05;
  const coverage=rigid&&!exact?rigidFit(tiles,buttonsXY,music):100;
  const texture=art.texture.toDataURL(),rect=[480-box.w*scale/2,(height-box.h*scale)/2,box.w*scale,box.h*scale];
  return {tiles,width,height,coverage,pitch:15,buttonsXY,buttons,music,outline:true,texture,rect,original,traced:!!art.traced,exact,rigid:rigid||exact}
}
