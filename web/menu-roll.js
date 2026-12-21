// For masks, transforms and strokes, use the browser's composited alpha.
// Offset by the simplifier's error bound, then check the result against
// the unsimplified source. The traced pixels never replace the artwork.
function expandedMenu(rings,amount){
  const offset=new CL.ClipperOffset(3,.1*S),out=[];
  offset.AddPaths(rings.map(ij),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);
  offset.Execute(out,amount*S);
  return out.map(xy)
}
function checkMenuCover({w,h,W,H,pixels,chosen,large}){
  function encloses(rings,margin){
    const scaled=mapLoops(rings,([x,y])=>[x*w/W,y*h/H]);
    const mask=margin?expandedMenu(scaled,margin):scaled;
    for(let y=0;y<h;y++){
      const xs=scanSpans(mask,y+.5);
      for(let x=0,i=0;x<w;x++){
        if(!pixels[(y*w+x)*4+3])continue;
        while(i<xs.length&&xs[i]<x+.5)i++;
        if(!(i%2))return false
      }
    }
    return true
  }
  if(chosen)return {valid:encloses(chosen.rings,1.5)};
  const tolerance=1.65;
  const traced=traceGeometry({pixels:large,texture:{width:2*w,height:2*h},tolerance}).flat();
  for(const margin of [tolerance+.12,tolerance+1,2*tolerance+2]){
    const rings=booleanCut(mapLoops(expandedMenu(traced,margin),([x,y])=>[x*W/(2*w),y*H/(2*h)]),
      [[[0,0],[W,0],[W,H],[0,H]]],0);
    if(rings.length&&encloses(rings,0))return {rings,w:W,h:H,raster:true}
  }
  throw Error('윤곽을 추출할 수 없어요.')
}

function menuScores(pairs){
  return pairs.map(({a,b})=>{
    let intersection=0,union=0;
    for(let i=3;i<a.length;i+=4){
      intersection+=Math.min(a[i],b[i]);union+=Math.max(a[i],b[i])
    }
    return union?100*intersection/union:0
  })
}

// Sweep the source at its extrema. A section ends whenever a hole opens
// or closes. Each side is sampled at every vertex, including vertical jumps.
function rollSections(rings,angle){
  const g=mapLoops(rings,p=>turn(p,angle)),edges=[];
  const xs=[...new Set(g.flat().map(p=>p[0]))].sort((a,b)=>a-b);
  for(const r of g)for(let i=0;i<r.length;i++){
    let a=r[i],b=r[(i+1)%r.length];
    if(a[0]>b[0])[a,b]=[b,a];
    if(b[0]-a[0]>1e-10)edges.push({a:a[0],b:b[0],y:x=>a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0])})
  }
  const sections=[];
  for(let i=1;i<xs.length;i++){
    const l=xs[i-1],r=xs[i],m=(l+r)*.5;
    if(r-l<1e-10)continue;
    const active=edges.filter(e=>e.a<m&&e.b>m).sort((a,b)=>a.y(m)-b.y(m));
    if(active.length%2||sections.length>75)return [];
    for(let j=0;j<active.length;j+=2){
      const sides=active.slice(j,j+2);
      const last=sections.findLast(s=>Math.abs(s.r-l)<1e-9&&sides.every((e,k)=>Math.abs(e.y(l)-s.sides[k].at(-1)[1])<1e-6));
      const band=last||{l,sides:sides.map(e=>[[l,e.y(l)]])};
      if(!last)sections.push(band);
      band.r=r;
      for(const [i,e] of sides.entries())band.sides[i].push([r,e.y(r)])
    }
  }
  for(const s of sections)s.locks=s.sides.map(p=>[0,-1].map(i=>sections.some(other=>other!==s&&
    other.sides.some(q=>vd(q.at(i),p.at(i))<1e-6))));
  return sections
}
// A supporting line through the lower convex hull at the midpoint is
// the minimum-area enclosing linear bound. The same holds upside down.
function rollSupport(points,l,r,sign,anchor){
  const hull=[];
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i];
    if(u<=l||x>=r)continue;
    const line=z=>[z,sign*(y+(v-y)*(z-x)/(u-x))];
    if(!hull.length)hull.push(line(l));
    const p=line(Math.min(u,r));
    while(hull.length>1&&exArea([hull.at(-2),hull.at(-1),p])<=0)hull.pop();
    hull.push(p)
  }
  const j=anchor<0?1:anchor>0?hull.length-1:hull.findIndex(p=>p[0]>=(l+r)/2);
  const [x,y]=hull[j-1],[u,v]=hull[j];
  const at=z=>sign*(y+(v-y)*(z-x)/(u-x));
  return [at(l),at(r)]
}
function rollSlabs(sections,angle,unit,limit){
  const blocks=[],outline=[];
  let area=0;
  const pose=[0,0,-angle];
  function span(s,l,r,depth){
    const sides=s.sides.map((p,j)=>{
      const lockL=l===s.l&&s.locks[j][0],lockR=r===s.r&&s.locks[j][1];
      return rollSupport(p,l,r,j%2?-1:1,lockL?-1:lockR?1:0)
    });
    const strips=[];
    let bad=s.sides.some((p,i)=>p.length>2&&l===s.l&&r===s.r&&s.locks[i].every(Boolean));
    for(let i=0;i<sides.length;i+=2){
      const [a,b]=sides[i],[d,c]=sides[i+1];
      if(i&&(a<sides[i-1][0]-1e-8||b<sides[i-1][1]-1e-8))bad=true;
      const g=[[l,a],[r,b],[r,c],[l,d]].map(([x,y])=>[x/unit,y/unit]);
      let actual=0;
      for(let j=i;j<=i+1;j++){
        const p=s.sides[j];
        for(let k=1;k<p.length;k++){
          const [x,y]=p[k-1],[u,v]=p[k],L=Math.max(l,x),R=Math.min(r,u);
          if(R>L)actual+=(j===i?-1:1)*(R-L)*(y+(v-y)*((L+R)*.5-x)/(u-x))
        }
      }
      if(exArea(g)-actual/(unit*unit)>limit)bad=true;
      strips.push(g)
    }
    if(bad&&depth<5){
      const m=(l+r)/2;
      span(s,l,m,depth+1);span(s,m,r,depth+1);return
    }
    for(const g of strips){
      area+=exArea(g);
      outline.push(g.map(p=>placePoint(pose,p)));
      const [a,b,c,d]=g;
      const width=b[0]-a[0];
      if(width>1e-7){
        // Wrap both ends of a sloping band about their midpoints. For
        // highly sheared bands several translations may be needed.
        const y=(a[1]+b[1])/2,h=(c[1]+d[1])/2-y;
        if(h<1e-9)continue;
        const m=exCompose(pose,[a[0],y,0]);
        const r=g.map(([x,v])=>[x-a[0],v-y]);
        const ys=r.map(p=>p[1]/h),cells=[];
        const A=Math.floor(Math.min(...ys)),B=Math.ceil(Math.max(...ys));
        if(B-A>9){blocks.push(...exTrap(a,b,c,d,pose).map(exLong));continue}
        for(let k=A;k<B;k++){
          const p=exClip(exClip(r,0,1,k*h),0,-1,-(k+1)*h);
          if(exArea(p)>1e-12)cells.push(exMove(exCell(p,m),k%2?[width,(k+1)*h,Math.PI]:[0,-k*h,0]))
        }
        blocks.push(exBlock(width,h,cells))
      }else blocks.push(...exTrap(a,b,c,d,pose).map(exLong))
    }
  }
  for(const s of sections){
    const n=(s.r-s.l)/unit;
    if(n>240)throw Error('narrow');
    const whole=Math.floor(n+1e-9),extra=n-whole;
    let start=s.l;
    for(let i=0;i<whole;i++){
      const end=i===whole-1&&Math.abs(extra)<1e-9?s.r:start+unit;
      span(s,start,end,0);start=end
    }
    if(s.r>start+1e-8)span(s,start,s.r,0)
  }
  return {blocks,outline,area}
}
function menuStripLayout(n,p,c,length){
  const slots=[[],[],[]],cells=[];
  const a=(length+2*c*c)/(4*n*n+2.38*p*p+12*c*c);
  if(a<.82||a>1.17)return;
  let cursor=0;
  function add(slot,w,h,m,kind=slot){
    const r=[[0,0],[w,0],[w,h],[0,h]];
    if(slot!==1)slots[slot].push(placeLoops([r],m)[0]);
    for(let i=0;i<h;i++){
      const z=exCompose(m,[-cursor,i+1,-Math.PI/2]);
      const band=[[0,cursor],[1,cursor],[1,cursor+w],[0,cursor+w]];
      function emit(r,motion){
        if(exArea(r)>1e-12)cells.push({slot,kind,r,m:motion,t:cursor,b:cursor+w})
      }
      if(slot!==1)emit(band,z);
      else{
        const tri=placeLoops([band],z)[0],k=w/(4*h);
        const piece=(r,t)=>emit(placeLoops([r],inverse(z))[0],exCompose(t,z));
        piece(exClip(exClip(tri,-k,1,0),-k,-1,-w),still);
        piece(exClip(tri,k,-1,0),[2*h,w/2,Math.PI]);
        piece(exClip(tri,k,1,w),[2*h,1.5*w,Math.PI])
      }
      cursor+=w
    }
  }
  // Keep the larger play grid from dwarfing the two neighbouring icons.
  // Move a little length to the square tiles and brackets, conserving area.
  const shift=p>n ? .15 : 0;
  const grid=(a+shift)*n,gap=n*.23;
  for(const x of [-grid-gap/2,gap/2])for(const y of [-n-gap/2,gap/2])add(0,grid,n,[x,y,0]);
  const h=2.38*p*a-shift*(4*n*n+12*c*c)/p;
  slots[1].push([[0,0],[2*p,h/2],[0,h]]);
  add(1,h,p,[p,0,Math.PI/2]);
  const A=3*(a+shift)*c,B=A-c;
  for(const angle of [-Math.PI/4,3*Math.PI/4]){
    const x=(angle<0?-1:1)*((A+c)*Math.SQRT1_2+.36*c);
    add(2,A,c,[x,0,angle]);
    const [dx,dy]=turn([c,c],angle);
    add(2,B,c,[x+dx,dy,angle+Math.PI/2],3)
  }
  const boxes=slots.map(boundsOf);
  for(const d of cells){const b=boxes[d.slot];d.m[0]-=b.x;d.m[1]-=b.y}
  const glyphs=slots.map((g,i)=>mapLoops(g,([x,y])=>[x-boxes[i].x,y-boxes[i].y]));
  return {cells,glyphs,boxes,length}
}
// A long thin rectangle often needs fewer cuts when we construct the
// inverse map. Clip its inverse cells against the actual stock boundaries.
function fitRollBlock(a,side){
  let best=exResize(a,1,side);
  if(a.w<=1||a.size<.5||best.length<=3)return best;
  const rect=exBlock(a.size,1,[exCell([[0,0],[a.size,0],[a.size,1],[0,1]],[1,0,Math.PI/2])]);
  for(const sign of [side,-side]){
    const cells=[];
    for(const q of exResize(rect,a.w,sign)){
      for(const c of a.cells){
        const r=exIntersection(c.r,q.r);
        if(exArea(r)>1e-12)cells.push(exMove(exCell(r,c.m),q.m))
      }
    }
    if(cells.length<best.length&&Math.abs(cells.reduce((s,c)=>s+exArea(c.r),0)-a.size)<1e-9)best=cells
  }
  return best
}

// Pack four classes of interchangeable destination rows. Rattle searches
// the count lattice for an order with the fewest extra cross cuts. Its
// fixed-point answer changes the order only, never the cutting geometry.
function orderMenuRows(mod,stock,layout){
  const rows=[[],[],[],[]];
  let last;
  for(const d of layout.cells){
    if(!last||last.t!==d.t){
      last={t:d.t,w:d.b-d.t,cells:[]};
      rows[d.kind].push(last)
    }
    last.cells.push(d)
  }
  const packet=new Uint8Array(16+stock.length*4),view=new DataView(packet.buffer);
  packet[0]=253;view.setUint16(2,stock.length,true);
  const k=8192/layout.length;
  let total=0;
  for(const [j,g] of rows.entries()){
    const w=Math.round(g[0].w*k);
    packet[4+j]=g.length;view.setUint16(8+2*j,w,true);
    total+=w*g.length
  }
  const pos=y=>Math.max(0,Math.min(total,Math.round(y*k)));
  for(const [i,c] of stock.entries()){
    const b=boundsOf([c.r]);
    view.setUint16(16+4*i,pos(b.t),true);
    view.setUint16(18+4*i,pos(b.b),true)
  }
  // The predecessor chain runs from the last cut to the first.
  const order=execute(mod,packet),cells=[];
  let y=0;
  for(const j of order.reverse()){
    const row=rows[j].shift(),delta=y-row.t;
    for(const d of row.cells){
      const m=exCompose(d.m,[0,-delta,0]);
      cells.push({t:y,b:y+row.w,m,slot:d.slot,r:d.r.map(([x,v])=>[x,v+delta])})
    }
    y+=row.w
  }
  return {...layout,cells}
}

// Concatenate bands of equal breadth before folding them down separate
// lanes. Halving a band needs one cut across the group, not one per piece.
function menuRollStock(blocks,side){
  const bins=new Map();
  for(const t of blocks){
    const a=t.w>1+1e-8?exRotate(t):t;
    const key=Math.round(a.w*1e10);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(a)
  }
  let y=0;
  const cells=[];
  function append(c){cells.push(exMove(c,[0,y,0]))}
  for(const group of bins.values()){
    const w=group[0].w;
    let height=0,all=[];
    for(const b of group){
      for(const c of b.cells)all.push(exMove(c,[0,height,0]));
      height+=b.h
    }
    const n=Math.max(1,Math.round(1/w));
    if(n<=48&&Math.abs(n*w-1)<1e-9){
      const h=height/n;
      for(const c of all){
        const b=boundsOf([c.r]);
        for(let i=Math.max(0,Math.floor(b.t/h));i<Math.min(n,Math.ceil(b.b/h));i++){
          const r=exClip(exClip(c.r,0,1,i*h),0,-1,-(i+1)*h);
          if(exArea(r)>1e-12)append(exMove(exCell(r,c.m),[w*i,-h*i,0]))
        }
      }
      y+=h
    }else{
      for(const b of group){
        const a=exLong(b);
        if(a.w<.015)throw Error('narrow');
        if(a.h>1+1e-9)throw Error('narrow');
        for(const c of fitRollBlock(a,side))append(c);
        y+=a.size
      }
    }
  }
  return cells
}
function menuRollCut(stock,layout){
  const parts=[];
  for(const s of stock){
    const b=boundsOf([s.r]);
    for(const d of layout.cells){
      const q=d;
      if(q.t>=b.b||q.b<=b.t)continue;
      const r=exIntersection(s.r,d.r);
      if(exArea(r)<1e-12)continue;
      parts.push({g:[r.map(p=>placePoint(s.m,p))],slot:d.slot,m:exCompose(d.m,inverse(s.m))})
    }
  }
  return parts
}
// Neighbours undergoing the same rigid motion are a single physical piece.
// Only merge along a shared edge, never group disconnected fragments.
function fuseMenuParts(parts){
  const bins=new Map();
  for(const p of parts){
    const key=[p.slot,...p.m.slice(0,2),Math.sin(p.m[2]),Math.cos(p.m[2])].map(v=>Math.round(v*1e8)).join(',');
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(p)
  }
  const result=[];
  for(const bin of bins.values()){
    const first=bin[0];
    if(bin.length===1){result.push(first);continue}
    const merged=exBoolean(bin.flatMap(p=>p.g),[],1,1e10);
    if(!merged.length||merged.length>=bin.length)result.push(...bin);
    else for(const p of merged)result.push({...first,g:p.g})
  }
  return result
}

async function rollMenu(mod,cover,progress){
  let tick=performance.now();
  const b=boundsOf(cover.rings),area=massOf(cover.rings);
  const centered=mapLoops(cover.rings,([x,y])=>[x-b.x,y-b.y]);
  // Curved holes and raster masks benefit most from a tighter per-band
  // error budget. Exact winding tests reject any missing material.
  const complex=cover.raster||cover.rings.length>2||centered.flat().length>320;
  const limit=cover.raster ? .016 : complex ? .025 : .045;
  // Penalize extra transparent area more heavily beyond 0.355%.
  // Missing material and overlap are hard rejections below.
  const penalty=loss=>Math.max(0,loss-.00355)*20000+Math.max(0,loss)*1800;
  const plans=[];
  for(const angle of [0,Math.PI/2]){
    const sections=rollSections(centered,angle);
    if(!sections.length||sections.length>75)continue;
    // Vary grid, triangle and bracket thickness independently. Try
    // narrow strips only if the wider families cannot cover the source.
    const families=[[2,2,1],[2,3,1],[3,3,1],[3,3,2],[3,2,1],[4,4,2],[5,5,3],[6,6,3],[8,8,4]];
    const start=plans.length;
    for(const [n,p,c] of families){
      if(n>4&&plans.slice(start).some(q=>q.loss<=.00355))break;
      if(n>6&&plans.length>start)break;
      const nominal=Math.sqrt(area/(4*n*n+2.38*p*p+10*c*c));
      const widths=[nominal];
      for(const {l,r} of sections){
        const count=(r-l)/nominal;
        for(const factor of [1,2,3,4,6,8]){
          const w=(r-l)*factor/Math.round(count*factor);
          if(w>nominal*.94&&w<nominal*1.06&&!widths.some(a=>Math.abs(w-a)<.0001)){widths.push(w);break}
        }
      }
      for(const unit of widths.slice(0,n<=3?4:2)){
        if(performance.now()-tick>25){
          await new Promise(resolve=>setTimeout(resolve,0));
          await progress(0,.4);
          tick=performance.now()
        }

        try{
          const {blocks,outline,area:length}=rollSlabs(sections,angle,unit,limit*(n===2 ? .54 : 1));
          const layout=menuStripLayout(n,p,c,length);
          if(!layout)continue;
          const loss=length*unit*unit/area-1;
          if(loss< -1e-7)continue;
          if(blocks.length>360)continue;
          const stock=menuRollStock(blocks,1);
          if(stock.length>720)continue;
          const score=stock.length+layout.cells.length+penalty(loss);
          plans.push({layout,unit,stock,outline,score,loss})
        }catch(e){if(!/narrow|가느다란/.test(e.message))throw e}
      }
    }
  }
  const ranked=[];
  for(const {layout,unit,stock,outline,loss} of plans.sort((a,b)=>a.score-b.score).slice(0,7)){
    if(performance.now()-tick>25){
      await new Promise(resolve=>setTimeout(resolve,0));
      await progress(0,.4);
      tick=performance.now()
    }
    const regular=fuseMenuParts(menuRollCut(stock,layout));
    const ordered=fuseMenuParts(menuRollCut(stock,orderMenuRows(mod,stock,layout)));
    const parts=ordered.length<regular.length?ordered:regular;
    const cost=parts.length+penalty(loss);
    ranked.push({parts,unit,layout,outline,loss,cost,rowSavings:regular.length-parts.length})
  }
  // Check exact geometry in final cost order. Most inputs only need one
  // set of polygon unions, even when several strip widths look promising.
  for(const {parts,unit,layout,outline,loss,cost,rowSavings} of ranked.sort((a,b)=>a.cost-b.cost)){
    const raw=mapLoops(centered,([x,y])=>[x/unit,y/unit]);
    const actual=exMetric(parts.map(q=>({g:q.g,moves:[still]})),{rings:raw,area:area/unit**2},0);
    if(actual.miss>1e-6||actual.overlap>1e-6)continue;
    const references=[outline,...layout.glyphs];
    const windows=references.map((g,i)=>exMetric(parts.filter(p=>!i||p.slot===i-1).map(p=>({g:p.g,moves:[still,p.m]})),{rings:g,area:massOf(g)},i?1:0));
    if(!preciseFit({metrics:windows}))continue;
    const size=Math.min(740*unit/b.w,350*unit/b.h,...layout.boxes.map(q=>Math.min(220/q.w,200/q.h))),s=size/unit;
    const buttonsXY=[200,480,760].map(x=>[x,235,260,310]);
    const target=layout.glyphs.map((g,i)=>mapLoops(g,([x,y])=>[buttonsXY[i][0]+x*size,235+y*size]));
    const tiles=parts.map(({g,slot,m})=>{
      const {x,y}=boundsOf(g),[u,v]=placePoint(m,[x,y]);
      const from=[480+x*size,235+y*size,0,0],to=[buttonsXY[slot][0]+u*size,235+v*size,m[2]*2/Math.PI,slot];
      return [1,0,0,0,[from,to],[mapLoops(g,([a,b])=>[(a-x)*size,(b-y)*size])]]
    });
    return {tiles,windows,buttonsXY,rowSavings,references:target,rect:[480-b.x*s,235-b.y*s,cover.w*s,cover.h*s],cost,loss}
  }
  return {unavailable:true}
}
