// Cut glyphs from the interior of the drawing. The material outside all cuts travels
// as the negative of the drawing. No replacement ink in either pose.
function menuGlyphs(){
  const squares=[];
  for(const x of [-.5,.06])for(const y of [-.5,.06]){
    const r=[];
    for(const [a,b,t] of [[.36,.08,-1],[.36,.36,0],[.08,.36,1],[.08,.08,2]]){
      for(let i=0;i<=5;i++){
        const q=Math.PI/2*(t+i/5);
        r.push([x+a+.08*Math.cos(q),y+b+.08*Math.sin(q)])
      }
    }
    squares.push(r)
  }
  const triangle=[],corners=[[-.37,-.58],[.59,0],[-.37,.58]];
  for(const [i,q] of corners.entries()){
    const a=vmix(q,corners[(i+2)%3],.11),b=vmix(q,corners[(i+1)%3],.11);
    for(let j=0;j<=8;j++){
      const s=j/8;
      triangle.push(vmix(vmix(a,q,s),vmix(q,b,s),s))
    }
  }
  const left=[[-.24,-.46],[-.10,-.32],[-.42,0],[-.10,.32],[-.24,.46],[-.70,0]];
  return [squares,[triangle],[left,left.map(([x,y])=>[-x,y]).reverse()]]
}
// A summed area table tests whole rectangles including interior holes.
// Space is reserved for the antialiased edge on each side of the cut.
function stencilField(ink){
  const w=ink.width,h=ink.height,stride=w+1;
  const a=ink.getContext('2d').getImageData(0,0,w,h).data;
  let peak=0;
  for(let i=3;i<a.length;i+=4)peak=Math.max(peak,a[i]);
  const table=new Uint32Array(stride*(h+1));
  let l=w,r=0,t=h,b=0,area=0;
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      const v=a[(y*w+x)*4+3];
      if(v){l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)}
      if(v<peak||!v)row++;else area++;
      table[(y+1)*stride+x+1]=table[y*stride+x+1]+row
    }
  }
  const free=(x,y,u,v)=>table[y*stride+x]+table[v*stride+u]===table[y*stride+u]+table[v*stride+x];
  return {l,r,t,b,area,free,peak}
}
function nestGlyphs(shapes,f,unit,strategy,limit){
  const {l,r,t,b,free}=f,used=[],placed=[];
  const step=Math.max(2,Math.floor(Math.max(r-l,b-t)/120));
  const pad=Math.max(2,Math.ceil(unit*.025));
  const queue=shapes.flatMap((rings,slot)=>rings.map(r=>({slot,r,box:boundsOf([r])})));
  while(queue.length){
    if(queue.length+placed.length>limit)return;
    queue.sort((a,b)=>a.box.w*a.box.h-b.box.w*b.box.h);
    const {r:ring,slot,box}=queue.pop();
    let best=null;
    for(const rot of [0,1]){
      const w=Math.ceil((rot?box.h:box.w)*unit)+2*pad,h=Math.ceil((rot?box.w:box.h)*unit)+2*pad;
      for(let y=t;y+h<=b;y+=step)for(let x=l;x+w<=r;x+=step){
        if(!free(x,y,x+w,y+h))continue;
        if(used.some(a=>x<a.r&&x+w>a.l&&y<a.b&&y+h>a.t))continue;
        const u=x+w/2,v=y+h/2;
        // Favor aligned punch marks, then shorter trips to each column.
        let cost=strategy?y+.23*x+rot*step:Math.abs(u-l-(slot+.5)*(r-l)/3)+.6*Math.abs(v-(b+t)/2)+rot*unit*.25;
        if(!strategy)for(const p of placed)if(p.slot===slot){
          if(Math.abs(p.u-u)<step/2||Math.abs(p.v-v)<step/2)cost-=unit*.52;
          cost+=Math.hypot(p.u-u,p.v-v)*.22
        }
        if(!best||cost<best.cost)best={u,v,cost,rot,l:x,r:x+w,t:y,b:y+h}
      }
    }
    if(best){
      used.push(best);placed.push({...best,ring,slot,box});continue
    }
    // Subdivide only an element which cannot fit intact. The sibling
    // polygons share exactly the same edge in the destination.
    if(Math.max(box.w,box.h)*unit<step*3)return;
    const axis=box.w>box.h?0:1;
    const cut=axis?box.y:box.x;
    const parts=[-1,1].flatMap(sign=>{
      const [a,b]=sign<0?[-2,cut]:[cut,2];
      const window=[[a,-2],[b,-2],[b,2],[a,2]];
      return exBoolean([ring],[axis?window.map(([x,y])=>[y,x]):window],0,1e11)
    });
    if(parts.length<2)return;
    for(const p of parts)queue.push({slot,r:p.g[0],box:p.b})
  }
  return placed
}
function stencilMenu(im,texture){
  const ink=menuInk(im),field=stencilField(ink),{l,r,t,b,area}=field;
  const s=Math.min(470/(r-l),188/(b-t));
  const size=Math.min(92,s*Math.sqrt(area*.22));
  let shapes=menuGlyphs();
  let best;
  for(const ratio of [1,.92,.83,.74]){
    const width=size*ratio,unit=width/s;
    if(width<42)break;
    for(const strategy of [0,1]){
      const placed=nestGlyphs(shapes,field,unit,strategy,best?.placed.length-1||42);
      if(placed&&(!best||placed.length<best.placed.length))best={placed,width,strategy};
      if(best?.placed.length===shapes.flat().length)break
    }
    if(best?.placed.length===shapes.flat().length)break
  }
  if(!best||best.placed.length>23){
    for(const [width,thickness] of [[56,.074],[46,.065],[42,.052],[36,.059],[32,.062]]){
      if(s*s*area<width*width*thickness*12)continue;
      const outlines=outlineGlyphs(thickness);
      const placed=lineNest(outlines,field,width/s,best?best.placed.length-1:60);
      if(placed){best={placed,width};shapes=outlines}
      if(best?.placed.length===23)break
    }
  }
  if(!best)return;
  const x0=480-(l+r)*s/2,y0=235-(t+b)*s/2;
  const rect=[x0,y0,ink.width*s,ink.height*s];
  const buttonsXY=[200,480,760].map(x=>[x,315,252,178]);
  const references=shapes.map((g,i)=>mapLoops(g,([x,y])=>[buttonsXY[i][0]+x*best.width,312+y*best.width]));
  const tiles=[],holes=[];
  for(const {u,v,rot,ring,slot,box} of best.placed){
    const x=x0+u*s,y=y0+v*s;
    const local=ring.map(([a,b])=>turn([(a-box.x)*best.width,(b-box.y)*best.width],rot*Math.PI/2));
    holes.push(local.map(([a,b])=>[a+x-480,b+y-235]));
    const dest=[buttonsXY[slot][0]+box.x*best.width,312+box.y*best.width,-rot,slot];
    tiles.push([1,0,0,0,[[x,y,0,0],dest],[[local]]])
  }
  const a=x0-480,c=y0-235,d=a+rect[2],e=c+rect[3];
  const frame=[[a,c],[d,c],[d,e],[a,e]];
  tiles.unshift([1,0,0,0,[[480,235,0,0],[480,151,0,3]],[[frame,...holes.map(r=>r.slice().reverse())]]]);
  const result={tiles,adaptive:true,stencil:true,rigid:true,outline:true,width:960,height:470,pitch:14,surface:im,texture,rect,buttonsXY};
  const parts=tiles.map(t=>({g:t[5][0],moves:t[4].map(([x,y,r])=>[x,y,r*Math.PI/2])}));
  const src=[frame.map(([x,y])=>[x+480,y+235])];
  result.windows=[exMetric(parts,{rings:src,area:massOf(src)},0),...references.map((rings,j)=>
    exMetric(parts.filter((_,i)=>tiles[i][4][1][3]===j),{rings,area:massOf(rings)},1))];
  if(!result.windows.every(m=>m.iou>99.999999&&m.overlap<1e-6&&m.spill<1e-6&&m.miss<1e-6))return;
  result.fit=menuLayers(result,im).map((l,i)=>menuSimilarity(l,references[i]));
  if(Math.min(...result.fit)<98*field.peak/255)return;
  return result
}

// For narrow ink, cut the sides of outlined icons along the local stroke.
// The quadrilaterals meet at miters in the destination, with no double ink.
function outlineGlyphs(d){
  function sides(a,b,loop=true){
    return a.slice(loop?0:1).map((_,i)=>{
      const j=(i+1)%a.length;
      const r=[a[i],a[j],b[j],b[i]];
      return exArea(r)>0?r:r.reverse()
    })
  }
  const square=(x,y,r)=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
  const squares=[-.25,.25].flatMap(x=>[-.25,.25].flatMap(y=>sides(square(x,y,.20),square(x,y,.20-d))));
  const tri=r=>[[-.5*r,-.8660254*r],[r,0],[-.5*r,.8660254*r]];
  const brackets=[-1,1].flatMap(sign=>{
    const edge=t=>[[sign*(.14+t),-.46],[sign*(.6+t),0],[sign*(.14+t),.46]];
    return sides(edge(0),edge(d*Math.SQRT2),false)
  });
  return [squares,sides(tri(.64),tri(.64-2*d)),brackets]
}
function lineNest(shapes,field,unit,limit){
  const {l,r,t,b,free}=field;
  const step=Math.max(2,Math.round(Math.max(r-l,b-t)/230)),seeds=[];
  for(let v=t+step;v<b-step;v+=step)for(let u=l+step;u<r-step;u+=step)
    if(free(u-2,v-2,u+2,v+2))seeds.push([u,v]);
  const placed=[],used=[];
  function segment(ring,slot){
    const a=ring[0],z=ring[1],angle=Math.atan2(z[1]-a[1],z[0]-a[0]);
    const flat=ring.map(p=>turn(p,-angle)),box=boundsOf([flat]);
    return {ring,slot,angle,box}
  }
  const queue=shapes.flatMap((g,i)=>g.map(r=>segment(r,i)));
  const dirs=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24),i/12]);
  while(queue.length){
    if(queue.length+placed.length>limit)return;
    queue.sort((a,b)=>a.box.w-b.box.w);
    const {ring,slot,angle,box}=queue.pop();
    const w=box.w*unit,h=box.h*unit;
    const count=Math.ceil(w/step),half=w/2;
    const center=turn([box.x,box.y],angle);
    let found=false;
    search:for(const [u,v] of seeds){
      if(used.some(p=>Math.hypot(u-p.u,v-p.v)<p.radius+half+2))continue;
      angles:for(const [c,s,rot] of dirs){
        // A chain of axis-aligned boxes encloses the rotated strip.
        const dx=(Math.abs(c)*w/count+s*h)/2+1,dy=(s*w/count+Math.abs(c)*h)/2+1;
        for(let j=0;j<count;j++){
          const k=w*((j+.5)/count-.5),x=u+c*k,y=v+s*k;
          const x0=Math.floor(x-dx),x1=Math.ceil(x+dx),y0=Math.floor(y-dy),y1=Math.ceil(y+dy);
          if(x0<l||y0<t||x1>r||y1>b||!free(x0,y0,x1,y1))continue angles
        }
        const radius=Math.hypot(w,h)/2;
        if(used.some(p=>Math.hypot(u-p.u,v-p.v)<p.radius+radius+2))continue;
        used.push({u,v,radius});
        placed.push({u,v,rot:rot-angle*2/Math.PI,ring,slot,box:{x:center[0],y:center[1]}});
        found=true;break search
      }
    }
    if(found)continue;
    if(w<Math.max(2*h,step*3))return;
    const m=midpoint(ring[0],ring[1]),n=midpoint(ring[2],ring[3]);
    for(const q of [[ring[0],m,n,ring[3]],[m,ring[1],ring[2],n]])queue.push(segment(q,slot))
  }
  return placed
}
