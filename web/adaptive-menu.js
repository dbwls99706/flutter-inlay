// A cut is a vector window into the same immutable SVG in both poses.
// Alpha and contour proxies guide the search. The ink is always the SVG.
const fullPlans=new WeakMap();
async function adaptiveMenu(art,buttons,ticket,targets){
  if(fullPlans.has(art))return {...fullPlans.get(art),buttons};
  const doc=new DOMParser().parseFromString(art.safe,'image/svg+xml'),root=doc.documentElement;
  const box=root.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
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
  const cover=await chooseMenuCover(doc,box,im,ticket);
  if(ticket!==sequence)throw Error('이전 계산 중단');
  // Polygonal outlines go through the direct solver so no simplification
  // can round off a corner. Curves can use the parallel-strip construction.
  let plan;
  if(cover.curved!==false&&cover.rings.flat().length<=1500){
    const candidate=await computeJoint(compiled,cover,{menuRoll:true},async()=>{
      if(ticket!==sequence)throw Error('이전 계산 중단')
    });
    if(!candidate.unavailable)plan=candidate
  }
  if(!plan){
    const proxy=cover.curved?await chooseMenuCover(doc,box,im,ticket,true):cover;
    const b=boundsOf(proxy.rings),x=Math.round(b.x*S)/S,y=Math.round(b.y*S)/S;
    const geometry=groupsOf(mapLoops(proxy.rings,([u,v])=>[u-x,v-y]));
    const direct=await cutMenu({...art,geometry,nominal:false},targets,buttons,'row',ticket);
    const s=direct.rect[2]/b.w;
    plan={tiles:direct.tiles,rect:[480-x*s,235-y*s,proxy.w*s,proxy.h*s],windows:direct.metrics,
      buttonsXY:direct.buttonsXY,references:direct.references}
  }
  if(ticket!==sequence)throw Error('이전 계산 중단');
  const {tiles,rect,windows,buttonsXY,references}=plan;
  const counts=[0,0,0];
  for(const t of tiles){
    const j=t[4][1][3];
    if(![0,1,2].includes(j))throw Error('조각을 맞추지 못했어요.');
    counts[j]++
  }
  if(counts.includes(0))throw Error('조각을 맞추지 못했어요.');
  const result={tiles,adaptive:true,rigid:true,outline:true,width:960,height:470,pitch:14,surface:im,texture,rect,windows,buttonsXY,counts,solver:plan.rowSavings!=null?"Rattle strips":"direct",rowSavings:plan.rowSavings};
  const layers=menuLayers(result,im),masks=[];
  const read=(l,i)=>menuMasks(l,references[i]);
  for(const [i,l] of layers.entries()){
    await new Promise(ok=>setTimeout(ok,0));
    if(ticket!==sequence)throw Error('이전 계산 중단');
    masks.push(read(l,i))
  }
  const buffers=masks.flatMap(({a,b})=>[a.buffer,b.buffer]);
  result.fit=await computeJoint(compiled,masks,{menuScores:true},async()=>{},buffers,()=>layers.map(read));
  if(ticket!==sequence)throw Error('이전 계산 중단');
  fullPlans.set(art,result);
  return {...result,buttons}
}
// Compare the rendered artwork against independent icon paths. Transparent
// holes count as missing ink even if their enclosing polygons tile perfectly.
function menuMasks({canvas,left,top,span},reference){
  const size=canvas.width,k=size/span,mask=document.createElement('canvas');
  mask.width=mask.height=size;
  const ctx=mask.getContext('2d',{willReadFrequently:true});
  ctx.setTransform(k,0,0,k,-left*k,-top*k);
  ctx.beginPath();
  for(const ring of reference){
    ctx.moveTo(...ring[0]);
    for(const p of ring.slice(1))ctx.lineTo(...p);
    ctx.closePath()
  }
  ctx.fill();
  const a=ctx.getImageData(0,0,size,size).data,b=canvas.getContext('2d').getImageData(0,0,size,size).data;
  return {a,b}
}
