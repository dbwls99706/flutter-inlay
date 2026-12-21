// All coordinates remain in piece-local space until the final rigid transform.
let textureImage=null;
function loadInk(m){
  textureImage=null;
  if(!m.texture)return;
  if(m.surface){textureImage=m.surface;return}
  const img=new Image();
  img.onload=()=>{if(model===m){textureImage=img;paint()}};
  img.src=m.texture
}
function outlinePath(t,p){
  const [a,b,c]=t[5];
  if(model.rigid||(!p[3]&&!p[4]))return a;
  if(p[3]===1)return b;
  if(p[4]===1)return c;
  const u=p[3]||0,v=p[4]||0;
  return a.map((ring,k)=>ring.map(([x,y],j)=>{
    const d=b[k][j],e=(c||b)[k][j];
    return [x*(1-u-v)+d[0]*u+e[0]*v,y*(1-u-v)+d[1]*u+e[1]*v]
  }))
}
function drawContour(i,t,p,pick){
  const lines=outlinePath(t,p),focus=pick===i;
  if(model.adaptive){
    if(!textureImage)return;
    cx.save();stampMenuPiece(cx,model,menuInk(textureImage),t);
    if(focus||model.gap){
      cx.lineWidth=focus?3:1.5;cx.strokeStyle=focus?'#baff34':model.bg;cx.stroke()
    }
    cx.restore();return
  }
  const sourceTint=model.style==='source'||model.style==='auto'&&model.colors[i].startsWith('rgb');
  const ink=textureImage&&sourceTint&&!focus;
  const opacity=model.rigid?1:Math.max(0,1-2.7*((p[3]||0)+(p[4]||0)));
  cx.beginPath();
  for(const ring of lines){
    cx.moveTo(...ring[0]);
    for(let k=1;k<ring.length;k++)cx.lineTo(...ring[k]);
    cx.closePath()
  }
  if(!ink||opacity<1)cx.fill('evenodd');
  if(ink&&opacity>0){
    cx.save();cx.clip('evenodd');
    const [x,y,w,h]=model.rect;
    cx.globalAlpha*=opacity;
    cx.drawImage(textureImage,x-t[4][0][0],y-t[4][0][1],w,h);cx.restore()
  }
  cx.lineJoin='round';cx.lineWidth=model.gap?1.35:.36;
  cx.strokeStyle=model.gap?model.bg:cx.fillStyle;cx.stroke()
}

// Decode the source once per logo, including when playing a saved widget.
// Clip every piece in its original local coordinates, even in the last frame.
const menuInkCache=new WeakMap(),menuLayerCache=new WeakMap();
function menuInk(image){
  if(!menuInkCache.has(image)){
    const c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(image.naturalWidth));
    c.height=Math.max(1,Math.round(image.naturalHeight));
    c.getContext('2d').drawImage(image,0,0,c.width,c.height);
    menuInkCache.set(image,c)
  }
  return menuInkCache.get(image)
}
function stampMenuPiece(ctx,m,image,t){
  const [x,y,w,h]=m.rect,[u,v]=t[4][0];
  ctx.beginPath();
  for(const r of t[5][0]){
    ctx.moveTo(...r[0]);
    for(let j=1;j<r.length;j++)ctx.lineTo(...r[j]);
    ctx.closePath()
  }
  ctx.clip('evenodd');
  ctx.drawImage(image,x-u,y-v,w,h)
}
// At rest the regions have disjoint interiors. Add their fractional pixel
// coverage on transparent layers so shared edges don't produce dark seams.
function menuLayers(m,image){
  if(menuLayerCache.has(image))return menuLayerCache.get(image);
  // Draw the SVG directly at rest. The cached bitmap is only for motion.
  const layers=m.buttonsXY.map(([x,y,w,h],i)=>{
    const canvas=document.createElement('canvas'),size=768;
    const span=Math.max(w,h),scale=size/span,left=x-span/2,top=y-span/2;
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.globalCompositeOperation='lighter';
    for(const t of m.tiles){
      const [u,v,r,slot]=t[4][1];
      if(slot!==i)continue;
      const a=r*Math.PI/2,c=Math.cos(a)*scale,s=Math.sin(a)*scale;
      ctx.save();ctx.setTransform(c,s,-s,c,(u-left)*scale,(v-top)*scale);
      stampMenuPiece(ctx,m,image,t);ctx.restore()
    }
    return {canvas,left,top,span}
  });
  menuLayerCache.set(image,layers);
  return layers
}
// A padded texture atlas is used only in flight. Each sprite contains
// exactly one clipped region. The SVG and resting layers stay vector-based.
const flightSheets=new WeakMap();
function menuSprites(m,image){
  if(flightSheets.has(image))return flightSheets.get(image);
  const z=2.25,pad=3,limit=2048;
  const items=m.tiles.map(t=>{
    let l=Infinity,top=l,r=-l,b=-l;
    for(const ring of t[5][0])for(const [x,y] of ring){
      l=Math.min(l,x);top=Math.min(top,y);r=Math.max(r,x);b=Math.max(b,y)
    }
    return {l:l-pad/z,top:top-pad/z,w:Math.ceil((r-l)*z)+2*pad,h:Math.ceil((b-top)*z)+2*pad}
  });
  let x=0,y=0,row=0,width=0;
  for(const item of items.slice().sort((a,b)=>b.h-a.h)){
    if(x+item.w>limit){y+=row;row=0;x=0}
    item.x=x;item.y=y;x+=item.w;
    width=Math.max(width,x);row=Math.max(row,item.h)
  }
  // Bound memory for unusually large uploads. Direct clipping is always
  // available, including for the piece inspector and cut-line overlay.
  let sheet=null;
  if(width<=limit&&y+row<=4096){
    const pic=document.createElement('canvas');
    pic.width=width;pic.height=y+row;
    const ctx=pic.getContext('2d'),ink=menuInk(image);
    for(let i=0;i<items.length;i++){
      const p=items[i];
      ctx.save();ctx.setTransform(z,0,0,z,p.x-z*p.l,p.y-z*p.top);
      stampMenuPiece(ctx,m,ink,m.tiles[i]);ctx.restore()
    }
    sheet={pic,items,z}
  }
  flightSheets.set(image,sheet);
  return sheet
}
function drawMenuSprites(sheet,scale){
  const {pic,items,z}=sheet;
  for(let i=0;i<items.length;i++){
    const p=items[i],[x,y,r]=poses[i],a=r*Math.PI/2,c=Math.cos(a)*scale,s=Math.sin(a)*scale;
    cx.setTransform(c,s,-s,c,x*scale,y*scale);
    cx.drawImage(pic,p.x,p.y,p.w,p.h,p.l,p.top,p.w/z,p.h/z)
  }
}
