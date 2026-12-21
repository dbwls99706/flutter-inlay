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
    const [x,y,w,h]=model.rect;
    const [u,v]=t[4][0];
    cx.save();cx.beginPath();
    for(const r of lines){
      cx.moveTo(...r[0]);
      for(let j=1;j<r.length;j++)cx.lineTo(...r[j]);
      cx.closePath()
    }
    cx.clip();
    cx.drawImage(textureImage,x-u,y-v,w,h);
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
