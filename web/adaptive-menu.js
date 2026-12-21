// A cut is a vector window into the same immutable SVG in both poses.
// Alpha and contour proxies guide the search. The ink is always the SVG.
const stencilPlans=new WeakMap(),fullPlans=new WeakMap();
async function adaptiveMenu(art,buttons,ticket,targets,all){
  const curvePlans=all?fullPlans:stencilPlans;
  if(curvePlans.has(art))return {...curvePlans.get(art),buttons};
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
  const stencil=!all&&stencilMenu(im,texture);
  if(stencil){curvePlans.set(art,stencil);return {...stencil,buttons}}
  if(fullPlans.has(art))return {...fullPlans.get(art),buttons};
  const cover=chooseMenuCover(doc,box,menuInk(im));
  if(ticket!==sequence)throw Error('이전 계산 중단');
  const b=boundsOf(cover.rings);
  // Center on the same integer lattice used by cutIslands.
  const x=Math.round(b.x*S)/S,y=Math.round(b.y*S)/S;
  const geometry=groupsOf(mapLoops(cover.rings,([u,v])=>[u-x,v-y]));
  const plan=await cutMenu({...art,geometry,nominal:false},targets,buttons,'row',ticket);
  const s=plan.rect[2]/b.w;
  const rect=[480-x*s,235-y*s,cover.w*s,cover.h*s];
  const result={tiles:plan.tiles,adaptive:true,rigid:true,outline:true,width:960,height:470,pitch:14,surface:im,texture,rect,
    windows:plan.metrics,buttonsXY:plan.buttonsXY};
  result.fit=menuLayers(result,im).map((l,i)=>menuSimilarity(l,plan.references[i]));
  fullPlans.set(art,result);
  return {...result,buttons}
}
// Compare the rendered artwork against independent icon paths. Transparent
// holes count as missing ink even if their enclosing polygons tile perfectly.
function menuSimilarity({canvas,left,top,span},reference){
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
  let intersection=0,union=0;
  for(let i=3;i<a.length;i+=4){
    intersection+=Math.min(a[i],b[i]);union+=Math.max(a[i],b[i])
  }
  return union?100*intersection/union:0
}
