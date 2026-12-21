// Cut glyphs out of opaque regions. The material outside all cuts travels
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
  const table=new Uint32Array(stride*(h+1));
  let l=w,r=0,t=h,b=0,area=0;
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      const v=a[(y*w+x)*4+3];
      if(v){l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)}
      if(v<255)row++;else area++;
      table[(y+1)*stride+x+1]=table[y*stride+x+1]+row
    }
  }
  const free=(x,y,u,v)=>table[y*stride+x]+table[v*stride+u]===table[y*stride+u]+table[v*stride+x];
  return {l,r,t,b,area,free}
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
  if(size<42)return;
  const shapes=menuGlyphs();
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
  if(Math.min(...result.fit)<99)return;
  return result
}
