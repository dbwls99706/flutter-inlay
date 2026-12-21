// A cut is a vector window into the same immutable SVG in both poses.
// Only the layout search uses alpha samples. The artwork is never traced.
const curvePlans=new WeakMap();
function artFrame(doc,box){
  // Tighten the search frame for ordinary filled paths. The convex hull
  // property encloses every Bezier, including extrema between sample points.
  const [x,y,w,h]=box,points=[];
  const full=[x,y,w,h];
  const nodes=[...doc.querySelectorAll('*')];
  // normalizeSvg sets the root's display size. Other CSS can extend ink
  // outside the control hull, so retain the entire viewport in that case.
  function unsafeStyle(n){
    if(!n.hasAttribute('style'))return false;
    if(n!==doc.documentElement)return true;
    return n.getAttribute('style').split(';').some(s=>s.trim()&&!/^\s*(width|height)\s*:/i.test(s))
  }
  if(nodes.some(n=>!['svg','path','g','title','desc','circle','ellipse','rect'].includes(n.localName)||
    unsafeStyle(n)||['stroke','transform','filter','class','marker-start','marker-end'].some(a=>n.hasAttribute(a))))return full;
  function hull(p,n){
    if(!n){points.push(...p);return}
    let a=[],b=[];
    while(p.length){
      a.push(p[0]);b.push(p.at(-1));p=p.slice(1).map((q,i)=>midpoint(q,p[i]))
    }
    hull(a,n-1);hull(b.reverse(),n-1)
  }
  for(const node of nodes){
    const v=k=>Number(node.getAttribute(k)||0);
    if(['circle','ellipse','rect'].includes(node.localName)&&
      ['r','rx','ry','x','y','width','height','cx','cy'].some(a=>node.hasAttribute(a)&&!Number.isFinite(v(a))))return full;
    if(node.localName==='path'){
      const path=SvgPath(node.getAttribute('d')||'').abs().unshort();
      let ok=!path.err;
      path.iterate(([type,a,b,c,d,e,f],i,u,v)=>{
        if(type==='C')hull([[u,v],[a,b],[c,d],[e,f]],4);
        else if(type==='Q')hull([[u,v],[a,b],[c,d]],4);
        else if(type==='M'||type==='L')points.push([a,b]);
        else if(type==='H')points.push([a,v]);
        else if(type==='V')points.push([u,a]);
        else if(type!=='Z')ok=false
      });
      if(!ok)return full
    }else if(node.localName==='circle'||node.localName==='ellipse'){
      const a=v('cx'),b=v('cy'),rx=v('r')||v('rx'),ry=v('r')||v('ry');
      points.push([a-rx,b-ry],[a+rx,b+ry])
    }else if(node.localName==='rect')points.push([v('x'),v('y')],[v('x')+v('width'),v('y')+v('height')])
  }
  if(!points.length)return full;
  const b=boundsOf([points]),l=Math.max(b.l,x),t=Math.max(b.t,y),r=Math.min(b.r,x+w),d=Math.min(b.b,y+h);
  return Number.isFinite(l+t+r+d)&&r>l&&d>t?[l,t,r-l,d-t]:full
}
async function findMenuRects(im,frame,W,H,ticket){
  const n=160,stride=n+1,plan=document.createElement('canvas');
  plan.width=plan.height=n;
  const ctx=plan.getContext('2d');
  ctx.drawImage(im,frame[0]*n/W,frame[1]*n/H,frame[2]*n/W,frame[3]*n/H);
  const pixels=ctx.getImageData(0,0,n,n).data,sum=new Float64Array(stride**2);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y+1)*stride+x+1;
    sum[i]=sum[i-1]+sum[i-stride]-sum[i-stride-1]+pixels[(y*n+x)*4+3]/255
  }
  function mass(x,y,r,b){
    return sum[b*stride+r]-sum[y*stride+r]-sum[b*stride+x]+sum[y*stride+x]
  }
  // The Euler characteristic of a 4-connected pixel union is
  // pixels - shared edges + filled 2x2 blocks. Summed tables let us reject
  // cuts that leave several detached islands without tracing the SVG.
  const tables=Array.from({length:4},()=>new Int32Array(stride**2));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x,at=i=>Number(pixels[i*4+3]>32);
    const a=at(k),b=a*at(k-1),c=a*at(k-n),d=b*c*at(k-n-1);
    const i=(y+1)*stride+x+1;
    for(const [j,v] of [a,b,c,d].entries()){
      const t=tables[j];t[i]=t[i-1]+t[i-stride]-t[i-stride-1]+v
    }
  }
  function count(i,x,y,r,b){
    const s=tables[i];
    return s[b*stride+r]-s[y*stride+r]-s[b*stride+x]+s[y*stride+x]
  }
  function splitPenalty(x,y,r,b){
    const chi=count(0,x,y,r,b)-count(1,x+1,y,r,b)-count(2,x,y+1,r,b)+count(3,x+1,y+1,r,b);
    return 12*Math.max(0,chi-1)
  }
  const total=sum.at(-1),u=Math.sqrt(W*H*total/(n*n*10.8)),sq=x=>x*x;
  if(total<5)throw Error('표시할 도형이 없어요.');
  let seed=18133;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const weights=[1,1,1,1,3.1,1.12,.69,1.12,.69];
  // Each tree has eight full cuts. Score the four grid cells, the play
  // rectangle and the two long/short pairs forming the code brackets.
  const leaves=[];
  function score(q,x=0,y=0,r=n,b=n){
    if(r<=x||b<=y)return 1e6;
    if(q.a){
      if(q.axis){
        const at=y+Math.round((b-y)*q.ratio);
        return score(q.a,x,y,r,at)+score(q.b,x,at,r,b)
      }
      const at=x+Math.round((r-x)*q.ratio);
      return score(q.a,x,y,at,b)+score(q.b,at,y,r,b)
    }
    const id=q.id,px=r-x,py=b-y,ink=mass(x,y,r,b),fill=ink/(px*py);
    const w=px*W/n/u,h=py*H/n/u,a=Math.max(w,h),d=Math.min(w,h);
    leaves[id]={x:x*W/n,y:y*H/n,w:w*u,h:h*u,fill};
    if(ink<total*.012)return 1e4;
    const err=sq((ink*10.8/total-weights[id])/weights[id]);
    const loss=splitPenalty(x,y,r,b);
    if(id===4)return loss+9*err+4*sq(a/d-1.97)+90*sq(1-fill)+230*(1-fill);
    const f=(i,j,k,l)=>{
      const x0=x+Math.floor(px*i),x1=x+Math.ceil(px*k),y0=y+Math.floor(py*j),y1=y+Math.ceil(py*l);
      return mass(x0,y0,x1,y1)/((x1-x0)*(y1-y0))
    };
    if(id<4){
      const near=Math.max(f(0,0,.4,.4),f(.6,.6,1,1),f(0,.6,.4,1),f(.6,0,1,.4));
      return loss+5*err+3*sq(a-d)+5*sq(1-fill)+2*sq(1-f(.25,.25,.75,.75))+4*sq(1-near)
    }
    const joint=w>h?Math.max(f(0,0,.25,1),f(.75,0,1,1)):Math.max(f(0,0,1,.25),f(0,.75,1,1));
    return loss+4*err+4*sq(a-(id%2?1.82:1.16))+13*sq(d-.66)+28*sq(1-fill)+9*(1-fill)+18*sq(1-joint)
  }
  function gen(ids,w,h){
    if(ids.length===1)return {id:ids[0]};
    const j=1+Math.floor(rnd()*(ids.length-1)),a=ids.slice(0,j),b=ids.slice(j);
    const weight=l=>l.reduce((s,k)=>s+weights[k],0);
    const ratio=weight(a)/weight(ids),axis=rnd()<h*h/(w*w+h*h);
    return {axis,ratio,a:gen(a,axis?w:w*ratio,axis?h*ratio:h),b:gen(b,axis?w:w*(1-ratio),axis?h*(1-ratio):h)}
  }
  const best=[];
  let frameTime=performance.now();
  for(let i=0;i<3000;i++){
    const ids=[0,1,2,3,4,5,6,7,8];
    for(let k=8;k;k--){const j=Math.floor(rnd()*(k+1));[ids[j],ids[k]]=[ids[k],ids[j]]}
    const q=gen(ids,W,H),s=score(q);
    if(best.length<36||s<best.at(-1).s){
      best.push({q,s});best.sort((a,b)=>a.s-b.s);if(best.length>36)best.pop()
    }
  }
  // Perturb one cut or swap two roles at a time, keeping the best
  // feasible tree across restarts. Only nine windows are scored per step.
  let winner=Infinity,solution;
  const options=[];
  for(const v of best){
    if(performance.now()-frameTime>10){
      await new Promise(resolve=>setTimeout(resolve,0));
      if(ticket!==sequence)throw Error('이전 계산 중단');
      frameTime=performance.now()
    }
    const cuts=[],ends=[];v.s=Infinity;
    const opt={s:Infinity};options.push(opt);
    function visit(q){if(q.a){cuts.push(q);visit(q.a);visit(q.b)}else ends.push(q)}
    visit(v.q);
    for(let j=0;j<2300;j++){
      const pick=rnd(),q=cuts[Math.floor(rnd()*8)],a=ends[Math.floor(rnd()*9)],b=ends[Math.floor(rnd()*9)];
      const base=q.ratio,axis=q.axis,first=a.id,last=b.id;
      const temp=1-j/2300;
      if(pick<.16){a.id=last;b.id=first}
      else if(pick<.205)q.axis=!axis;
      else q.ratio=Math.min(.94,Math.max(.06,base+(rnd()-.5)*(.055+temp*.245)));
      let s=score(v.q);
      const length=p=>Math.max(p.w,p.h)/u,depth=p=>Math.min(p.w,p.h)/u;
      for(const j of [5,7]){
        const a=leaves[j],b=leaves[j+1];
        s+=4*sq(length(a)-depth(a)-length(b))+4*sq(depth(a)-depth(b))
      }
      s+=4*sq(length(leaves[5])-length(leaves[7]))+3*sq(depth(leaves[5])-depth(leaves[7]));
      if(s<opt.s){opt.s=s;opt.items=leaves.slice()}
      if(s<v.s||rnd()<Math.exp((v.s-s)/(.007+temp*temp*3.5)))v.s=s;
      else {q.axis=axis;q.ratio=base;a.id=first;b.id=last}
    }
  }
  // Keep the best minima from independent searches. Check fragile necks
  // again at four times the planning resolution before choosing a layout.
  const L=4*n;
  plan.width=plan.height=L;
  ctx.drawImage(im,frame[0]*L/W,frame[1]*L/H,frame[2]*L/W,frame[3]*L/H);
  const alpha=ctx.getImageData(0,0,L,L).data;
  const queue=new Int32Array(L*L),seen=new Int32Array(L*L);
  let generation=0;
  function topology(p){
    const x=Math.round(p.x*L/W),y=Math.round(p.y*L/H),r=Math.round((p.x+p.w)*L/W),b=Math.round((p.y+p.h)*L/H);
    let count=0;
    generation++;
    function flood(i){
      let size=0;
      const add=j=>{
        if(seen[j]!==generation&&alpha[j*4+3]>65){
          seen[j]=generation;queue[size++]=j
        }
      };
      add(i);
      for(let j=0;j<size;j++){
        const k=queue[j],cx=k%L;
        if(cx>x)add(k-1);if(cx<r-1)add(k+1);
        if(k>=(y+1)*L)add(k-L);if(k<(b-1)*L)add(k+L)
      }
      return size
    }
    for(let v=y;v<b;v++)for(let i=v*L+x;i<v*L+r;i++){
      if(alpha[i*4+3]>65&&seen[i]!==generation&&flood(i)>2)count++;
    }
    return Math.abs(1-count)
  }
  for(const row of options.sort((a,b)=>a.s-b.s)){
    if(!row.items||row.s>9999)break;
    if(performance.now()-frameTime>12){
      await new Promise(resolve=>setTimeout(resolve,0));
      if(ticket!==sequence)throw Error('이전 계산 중단');
      frameTime=performance.now()
    }
    if(row.s>=winner)break;
    let s=row.s+150*(1-row.items[4].fill);
    for(const p of row.items){
      s+=25*topology(p);
      if(s>=winner)break
    }
    if(s<winner){winner=s;solution=row.items}
  }
  if(winner>9999)throw Error('도형이 너무 가늘어요. 선을 굵게 하거나 모자이크 방식을 사용하세요.');
  leaves.splice(0,9,...solution);
  // Prefer the fullest corner where the four cells face one another.
  for(const p of leaves){
    const x=Math.round(p.x*n/W),y=Math.round(p.y*n/H),r=Math.round((p.x+p.w)*n/W),b=Math.round((p.y+p.h)*n/H);
    const mx=(x+r)>>1,my=(y+b)>>1;
    p.ink=[mass(x,y,mx,my),mass(mx,y,r,my),mass(mx,my,r,b),mass(x,my,mx,b)]
  }
  return {leaves,u}
}

// Every destination below is specified by a rotation and a translation.
// In particular, the two code elbows occupy disjoint rectangular strips.
function placeMenuRects({leaves,u},W,H){
  const list=[],slots=[[],[],[]],rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
  function add(slot,p,ring,x,y,q,angle=0){
    const center=poly=>poly.reduce(([x,y],[a,b])=>[x+a/poly.length,y+b/poly.length],[0,0]);
    if(areaOf(ring)<0)ring.reverse();
    const [a,b]=center(ring),offset=mapLoops([ring],([l,t])=>[l-a,t-b])[0];
    const [cx,cy]=turn([x,y],angle);
    const k={slot,offset,src:[p.x+a,p.y+b],dst:[cx,cy],rot:q+angle};
    slots[slot].push(k);list.push(k)
  }
  for(let i=0;i<4;i++){
    const p=leaves[i],best=p.ink.indexOf(Math.max(...p.ink));
    const quarter=(i+2-best+4)%4;
    const [w,h]=quarter%2?[p.h,p.w]:[p.w,p.h];
    add(0,p,rect(p.w,p.h),(i===0||i===3?-1:1)*(w/2+.115*u),(i<2?-1:1)*(h/2+.115*u),quarter*Math.PI/2)
  }
  // A rectangle becomes a triangle. Swing its two right corners through
  // 180 degrees about the quarter points of the right edge.
  const p=leaves[4],side=p.w>p.h,w=side?p.h:p.w,h=side?p.w:p.h;
  function flap(r,mid){
    const src=side?r.map(([x,y])=>[y,w-x]):r;
    let x=0,y=0;
    for(const [a,b] of r){x+=a/r.length;y+=b/r.length}
    add(1,p,src,mid?2*w-x:x,mid?2*mid-y:y,(side?Math.PI/2:0)+(mid?Math.PI:0))
  }
  flap([[0,0],[w,h/4],[w,h*.75],[0,h]],0);
  flap([[0,0],[w,0],[w,h/4]],h/4);
  flap([[0,h],[w,h],[w,h*.75]],h*.75);
  const pair=[];
  for(let j=0;j<2;j++){
    const a=leaves[5+j*2],b=leaves[6+j*2],angle=-Math.PI/4+j*Math.PI;
    const long=Math.max(a.w,a.h),t=Math.min(a.w,a.h),short=Math.max(b.w,b.h),s=Math.min(b.w,b.h);
    const orient=(p,tall)=>{
      const q=Number((p.h>p.w)!==tall);
      const start=tall?(q?p.ink[0]+p.ink[3]:p.ink[0]+p.ink[1]):(q?p.ink[2]+p.ink[3]:p.ink[0]+p.ink[3]);
      const reverse=start<p.ink.reduce((s,v)=>s+v,0)/2;
      return (q+(reverse?2:0))*Math.PI/2
    };
    add(2,a,rect(a.w,a.h),long/2,t/2,orient(a,false),angle);
    add(2,b,rect(b.w,b.h),s/2,t+short/2,orient(b,true),angle);
    pair.push(slots[2].slice(-2))
  }
  const bounds=items=>boundsOf(items.map(k=>k.offset.map(v=>{
    const [x,y]=turn(v,k.rot);return [k.dst[0]+x,k.dst[1]+y]
  })));
  for(const [j,items] of pair.entries()){
    const box=bounds(items);
    for(const k of items){
      k.dst[0]+=(j?.25*u-box.l:-.25*u-box.r);k.dst[1]-=box.y
    }
  }
  const boxes=slots.map(bounds);
  const scale=Math.min(352/H,605/W,...boxes.map(b=>Math.min(222/b.w,216/b.h)));
  const tiles=list.map(({slot,src,dst,rot,offset})=>{
    const origin=[480+(src[0]-W/2)*scale,235+(src[1]-H/2)*scale,0,0];
    const end=[480+(slot-1)*280+(dst[0]-boxes[slot].x)*scale,229+(dst[1]-boxes[slot].y)*scale,rot*2/Math.PI,slot];
    return [1,0,0,0,[origin,end],[mapLoops([offset],([x,y])=>[x*scale,y*scale])]]
  });
  return {tiles,scale}
}
// A tiling of the source frame also partitions every subset of that frame,
// including curves, holes, gradients and translucent regions. Check the
// transformed windows, not a raster approximation of the user's outline.
function checkMenuWindows(tiles,width,height){
  const x=480-width/2,y=235-height/2;
  const box=[[x,y],[x+width,y],[x+width,y+height],[x,y+height]];
  const parts=tiles.map(t=>({g:t[5][0],moves:t[4].map(([a,b,r])=>[a,b,r*Math.PI/2])}));
  const src=exMetric(parts,{area:width*height,rings:[box]},0);
  const dst=exMetric(parts,{area:width*height,rings:[]},1);
  const overflow=parts.some(p=>placeLoops(p.g,p.moves[1]).flat().some(([a,b])=>a<0||b<0||a>960||b>470));
  if(overflow||![src.miss,src.spill,src.overlap,dst.overlap].every(x=>x<1e-7))
    throw Error('조각의 면적 오차가 커서 정밀 조립을 중단했어요.');
  return {width,height,miss:src.miss,spill:src.spill,sourceOverlap:src.overlap,menuOverlap:dst.overlap}
}
async function adaptiveMenu(art,buttons,ticket){
  if(curvePlans.has(art))return {...curvePlans.get(art),buttons};
  const doc=new DOMParser().parseFromString(art.safe,'image/svg+xml'),root=doc.documentElement;
  const box=root.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
  const [l,t,w,h]=artFrame(doc,box),k=200/Math.max(w,h),W=w*k,H=h*k;
  const frame=[(box[0]-l)*k,(box[1]-t)*k,box[2]*k,box[3]*k];
  const z=1200/Math.max(box[2],box[3]);
  for(const [i,key] of ['width','height'].entries()){
    const size=z*box[2+i];
    root.setAttribute(key,size);root.style?.setProperty(key,size+'px','important')
  }
  const svg=new XMLSerializer().serializeToString(root);
  const bytes=typeof TextEncoder==='function'?new TextEncoder().encode(svg):
    Uint8Array.from(unescape(encodeURIComponent(svg)),c=>c.charCodeAt(0));
  let data='';
  for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
  const texture='data:image/svg+xml;base64,'+btoa(data);
  const im=new Image();
  await new Promise((ok,fail)=>{im.onload=ok;im.onerror=()=>fail(Error('SVG 문법을 확인해 주세요.'));im.src=texture});
  const {tiles,scale}=placeMenuRects(await findMenuRects(im,frame,W,H,ticket),W,H);
  const rect=[480+(frame[0]-W/2)*scale,235+(frame[1]-H/2)*scale,frame[2]*scale,frame[3]*scale];
  const windows=checkMenuWindows(tiles,scale*W,scale*H);
  const result={tiles,windows,adaptive:true,rigid:true,outline:true,width:960,height:470,pitch:14,surface:im,texture,rect,
    buttonsXY:[200,480,760].map(x=>[x,229,252,294])};
  curvePlans.set(art,result);
  return {...result,buttons}
}
