// Cut a tight enclosing polygon, but carry the SVG itself as the ink.
// The area between the enclosure and the artwork remains transparent.
// For straight sides the envelope and the artwork coincide.
function menuEnvelope(doc,box,tolerance){
  const [x,y,w,h]=box,k=1000/Math.max(w,h),root=doc.documentElement;
  const fix=p=>[(p[0]-x)*k,(p[1]-y)*k];
  const paths=[];
  let curved=false,valid=true,size=0;
  for(const node of doc.querySelectorAll('*')){
    if(node.closest('defs')||['title','desc','metadata','linearGradient','radialGradient','stop'].includes(node.localName))continue;
    const rotate=node.getAttribute('transform')?.match(/^rotate\(\s*([-+.\d]+)[\s,]+([-+.\d]+)[\s,]+([-+.\d]+)\s*\)$/);
    const oval=['ellipse','circle'].includes(node.localName);
    const stroke=node.getAttribute('stroke');
    const ring=oval&&node.getAttribute('fill')==='none'&&stroke&&stroke!=='none'&&node.hasAttribute('stroke-width')&&!node.hasAttribute('stroke-dasharray');
    if(!['svg','g','path','polygon','rect','circle','ellipse'].includes(node.localName)||
      stroke&&!ring||node.hasAttribute('transform')&&(!rotate||!oval)||['mask','filter','clip-path','class','display','visibility'].some(key=>node.hasAttribute(key))||
      node!==root&&node.hasAttribute('style')||node.getAttribute('fill')==='none'&&!ring)return;
    if(['svg','g'].includes(node.localName))continue;
    const v=a=>Number(node.getAttribute(a)||0);
    let d=node.getAttribute('d');
    if(node.localName==='rect'){
      if(v('rx')||v('ry'))return;
      d='M'+v('x')+' '+v('y')+'h'+v('width')+'v'+v('height')+'h'+(-v('width'))+'Z'
    }
    if(node.localName==='polygon')d='M'+node.getAttribute('points')+'Z';
    if(['circle','ellipse'].includes(node.localName)){
      const a=v('cx'),b=v('cy'),r=v('r')||v('rx'),s=v('r')||v('ry');
      if(!Number.isFinite(a+b+r+s)||!r||!s)return;
      const [cx,cy]=fix([a,b]),offset=ring?v('stroke-width')/2:0;
      if(ring&&(r!==s||!(offset>0)))return;
      for(const side of ring?[1,-1]:[1]){
        const ax=(r+side*offset)*k,ay=(s+side*offset)*k;
        if(Math.min(ax,ay)<=0)continue;
        const n=4*Math.max(4,Math.min(72,Math.ceil(.25*Math.PI*Math.sqrt(Math.max(ax,ay)/(2*tolerance)))));
        const scale=side>0?1/Math.cos(Math.PI/n):1;
        const center=rotate?fix([+rotate[2],+rotate[3]]):[0,0];
        const points=Array.from({length:n},(_,i)=>{
          const angle=2*Math.PI*(i+(side>0 ? .5 : 0))/n;
          const p=[cx+ax*scale*Math.cos(angle),cy+ay*scale*Math.sin(angle)];
          return rotate?plus(center,turn([p[0]-center[0],p[1]-center[1]],+rotate[1]*Math.PI/180)):p
        });
        paths.push(side>0?points:points.reverse())
      }
      curved=true;continue
    }
    if(!d)return;
    const path=SvgPath(d).abs().unshort(),rings=[],hulls=[];
    if(path.segments.length>3000)return;
    if(path.err)return;
    let r;
    function curve(p,depth=0){
      if(r.length>1500){valid=false;return}
      curved=true;
      const a=p[0],b=p.at(-1),len=vd(a,b);
      const error=len?Math.max(...p.map(z=>Math.abs(exArea([a,b,z]))*2/len)):Infinity;
      if(depth<10&&error>tolerance){
        const left=[],right=[];
        while(p.length){
          left.push(p[0]);right.push(p.at(-1));p=p.slice(1).map((q,j)=>midpoint(q,p[j]))
        }
        curve(left,depth+1);curve(right.reverse(),depth+1);return
      }
      // Use the intersection of the end tangents when it contains all
      // controls. Adjacent tangents then share one edge after union.
      const u=p[1],v=p.at(-2),da=exArea([a,u,b]),db=exArea([a,u,v]);
      let cap=solidHull(p.slice());
      if(Math.abs(da-db)>1e-12){
        const tip=vmix(b,v,da/(da-db));
        if(vd(tip,a)<len*1.5&&vd(tip,b)<len*1.5&&
           Math.abs(exArea([a,tip,b]))>1e-10&&p.every(q=>containsTriangle(q,a,tip,b)))cap=solidHull([a,tip,b])
      }
      if(cap.length>=3)hulls.push(cap);
      r.push(b)
    }
    function containsTriangle(q,a,b,c){
      const s=Math.sign(exArea([a,b,c]));
      return s*exArea([a,b,q])>=-1e-8&&s*exArea([b,c,q])>=-1e-8&&s*exArea([c,a,q])>=-1e-8
    }
    path.iterate(([cmd,a,b,c,d,e,f,g],j,u,v)=>{
      if(!valid)return;
      if(r?.length>1500){valid=false;return}
      const start=fix([u,v]);
      if(cmd==='M'){r=[fix([a,b])];rings.push(r)}
      else if(cmd==='L')r.push(fix([a,b]));
      else if(cmd==='H')r.push(fix([a,v]));
      else if(cmd==='V')r.push(fix([u,a]));
      else if(cmd==='C')curve([start,fix([a,b]),fix([c,d]),fix([e,f])]);
      else if(cmd==='Q')curve([start,fix([a,b]),fix([c,d])]);
      else if(cmd==='A'){
        const dest=fix([f,g]),rx=Math.abs(a*k),ry=Math.abs(b*k);
        if(!rx||!ry){r.push(dest);return}
        if(vd(start,dest)<1e-10)return;
        curved=true;
        const angle=c*Math.PI/180;
        const [dx,dy]=turn([(start[0]-dest[0])/2,(start[1]-dest[1])/2],-angle);
        const scale=Math.max(1,Math.hypot(dx/rx,dy/ry)),ax=rx*scale,ay=ry*scale;
        const X=dx/ax,Y=dy/ay;
        const z=(d===e?-1:1)*Math.sqrt(Math.max(0,1/(X*X+Y*Y)-1));
        const center=plus(midpoint(start,dest),turn([ax*Y*z,-ay*X*z],angle));
        const t0=Math.atan2(Y+X*z,X-Y*z);
        let delta=Math.atan2(-Y+X*z,-X-Y*z)-t0;
        if(e&&delta<0)delta+=2*Math.PI;
        if(!e&&delta>0)delta-=2*Math.PI;
        const n=Math.min(256,Math.max(1,Math.ceil(Math.abs(delta)/Math.min(1,Math.sqrt(6*tolerance/Math.max(ax,ay))))));
        const at=(t,q=1)=>plus(center,turn([ax*Math.cos(t)*q,ay*Math.sin(t)*q],angle));
        for(let m=1;m<=n;m++){
          const b=m===n?dest:at(t0+delta*m/n),tip=at(t0+delta*(m-.5)/n,1/Math.cos(delta/(2*n)));
          hulls.push(solidHull([r.at(-1),tip,b]));r.push(b)
        }
      }else if(cmd!=='Z')valid=false
    });
    size+=rings.flat().length;
    if(!valid||size>1500)return;
    const winding=node.closest('[fill-rule]')?.getAttribute('fill-rule');
    const chords=booleanCut(rings,[],1,winding==='evenodd');
    paths.push(...chords,...hulls)
  }
  if(!paths.length)return;
  const frame=[[[0,0],[w*k,0],[w*k,h*k],[0,h*k]]];
  const union=booleanCut(paths,frame,0).map(r=>xy(CL.Clipper.CleanPolygon(ij(r),1.8))).filter(r=>r.length>2);
  return {rings:union,curved,w:w*k,h:h*k}
}

// For masks, transforms and strokes, use the browser's composited alpha.
// Offset by the simplifier's error bound, then check the result against
// the unsimplified source. The traced pixels never replace the artwork.
function expandedMenu(rings,amount){
  const offset=new CL.ClipperOffset(3,.1*S),out=[];
  offset.AddPaths(rings.map(ij),CL.JoinType.jtMiter,CL.EndType.etClosedPolygon);
  offset.Execute(out,amount*S);
  return out.map(xy)
}
function chooseMenuCover(doc,box,im,coarse=false){
  const ink=menuInk(im);
  const w=ink.width,h=ink.height,k=1000/Math.max(...box.slice(2)),W=k*box[2],H=k*box[3];
  const pixels=ink.getContext('2d').getImageData(0,0,w,h).data;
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
  // Prefer the coarsest enclosure within the area budget. Measure the
  // budget against a much finer outline, independently of SVG opacity.
  const fine=menuEnvelope(doc,box,.15);
  if(fine?.rings.length){
    let chosen=fine;
    if(fine.curved&&coarse){
      const area=massOf(fine.rings);
      for(const t of [24,16,12,9,7,5,4,3,2,1,.5]){
        const trial=menuEnvelope(doc,box,t);
        if(!trial?.rings.length)continue;
        chosen=trial;
        if(massOf(trial.rings)<=area*1.0035||trial.rings.flat().length>=124)break
      }
    }
    if(encloses(chosen.rings,1.5))return chosen
  }
  const enlarged=document.createElement('canvas');
  enlarged.width=w*2;enlarged.height=h*2;
  enlarged.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0,w*2,h*2);
  const tolerance=1.65;
  const traced=traceGeometry({texture:enlarged,tolerance}).flat();
  enlarged.width=enlarged.height=1;
  for(const margin of [tolerance+.12,tolerance+1,2*tolerance+2]){
    const rings=booleanCut(mapLoops(expandedMenu(traced,margin),([x,y])=>[x*W/(2*w),y*H/(2*h)]),
      [[[0,0],[W,0],[W,H],[0,H]]],0);
    if(rings.length&&encloses(rings,0))return {rings,w:W,h:H,raster:true}
  }
  throw Error('윤곽을 추출할 수 없어요.')
}
