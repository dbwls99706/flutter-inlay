// Never insert user markup in the document. Render a static, isolated SVG image.
async function readSvg(file){
  if(!file || !/\.svg$/i.test(file.name))throw Error('SVG 파일을 선택하세요.');
  if(file.size>4*1024*1024)throw Error('4 MB 이하의 SVG 파일을 사용하세요.');
  return file.text()
}
function normalizeSvg(raw){
  if(/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(raw))throw Error('외부 엔티티가 포함된 파일은 사용할 수 없어요.');
  const doc=new DOMParser().parseFromString(raw,'image/svg+xml'),root=doc.documentElement;
  if(root.localName!=='svg'||doc.querySelector('parsererror'))throw Error('SVG 문법을 확인해 주세요.');
  const nodes=Array.from(root.querySelectorAll('*'));if(nodes.length>26000)throw Error('경로가 너무 많아요. 단순화한 SVG를 사용하세요.');
  for(const e of [root,...nodes]){
    if(/^(script|foreignobject|animate.*|discard|set|audio|video|iframe|object|embed|feimage|metadata)$/i.test(e.localName)){e.remove();continue}
    for(const a of [...e.attributes]){
      if(e.localName==='image'&&a.localName==='href'&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(a.value))continue;
      if(/^on/i.test(a.localName)||(a.localName==='href'&&!/^#[^\s]+$/.test(a.value))||a.localName==='base'||/url\(\s*['"]?(?!['"]?#)/i.test(a.value)&&!/url\(\s*['"]?#/i.test(a.value))e.removeAttributeNode(a);
    }
    if(e.localName==='style')e.textContent=e.textContent.replace(/@import[^;]+;?/gi,'').replace(/url\(\s*(['"]?)(?!['"]?#)[^)]*\)/gi,'none')
  }
  root.setAttribute('xmlns','http://www.w3.org/2000/svg');
  let box=(root.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
  if(box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0){
    let w=parseFloat(root.getAttribute('width')),h=parseFloat(root.getAttribute('height'));
    if(!(w>0&&h>0&&isFinite(w+h)))throw Error('SVG에 viewBox 또는 width와 height가 필요해요.');
    box=[0,0,w,h];root.setAttribute('viewBox',box.join(' '));
  }
  const scale=1200/Math.max(box[2],box[3]);
  for(const [k,v] of [['width',box[2]],['height',box[3]]]){let px=Math.max(1,Math.round(v*scale));root.setAttribute(k,px);if(root.style)root.style.setProperty(k,px+'px','important')}
  return new XMLSerializer().serializeToString(root)
}
function plainBG(px,w,h){
  const c=px.data,dx=Math.min(2,(w-1)>>1),dy=Math.min(2,(h-1)>>1);
  const sample=(dy*w+dx)*4,ref=c.slice(sample,sample+3);
  if(c[sample+3]<238)return false;
  const matches=p=>c[p+3]>0&&Math.abs(c[p]-ref[0])+Math.abs(c[p+1]-ref[1])+Math.abs(c[p+2]-ref[2])<35;
  const corners=[dy*w+dx,dy*w+w-1-dx,(h-1-dy)*w+dx,(h-dy)*w-1-dx];
  if(!corners.every(i=>c[4*i+3]>237&&matches(4*i)))return false;
  let stack=new Int32Array(w*h),top=0;
  function add(i){if(matches(i*4)){c[i*4+3]=0;stack[top++]=i}}
  for(let i=0;i<w;i++){add(i);add(w*(h-1)+i)}
  for(let i=0;i<h;i++){add(w*i);add(w*(i+1)-1)}
  for(const i of corners)add(i);
  while(top){let i=stack[--top];if(i%w)add(i-1);if(i%w<w-1)add(i+1);if(i>=w)add(i-w);if(i<w*(h-1))add(i+w)}
  return true
}
async function raster(raw,strip=false){
  if(typeof raw!=='string'){const art=rasterCanvas(raw.surface,strip,'');art.ink=raw.ink;return art}
  const safe=normalizeSvg(raw);
  let url=URL.createObjectURL(new Blob([safe],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const im=new Image();
    await new Promise((yes,no)=>{im.onload=yes;im.onerror=()=>no(Error('SVG를 열 수 없어요. 외부 파일을 제거하고 윤곽선으로 저장해 주세요.'));im.src=url});
    let w=im.naturalWidth,h=im.naturalHeight;
    if(!(w*h>0)||w*h>3000000)throw Error('SVG 크기를 확인하세요.');
    let a=document.createElement('canvas');a.width=w;a.height=h;
    let c=a.getContext('2d',{willReadFrequently:true});c.drawImage(im,0,0,w,h);
    return rasterCanvas(a,strip,safe)
  }finally{URL.revokeObjectURL(url)}
}
function rasterCanvas(input,strip=false,safe=''){
    const w=input.width,h=input.height;
    const a=document.createElement('canvas');a.width=w;a.height=h;
    const c=a.getContext('2d',{willReadFrequently:true});c.drawImage(input,0,0);
    const px=c.getImageData(0,0,w,h),v=px.data;
    if(strip&&plainBG(px,w,h))c.putImageData(px,0,0);
    let x0=w,y0=h,x1=-1,y1=-1;
    for(let i=0;i<w*h;i++)if(v[i*4+3]>2){let x=i%w,y=Math.floor(i/w);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    if(x1<x0)throw Error('표시할 도형이 없어요. 배경 제거를 끄거나 외부 이미지와 글자를 패스로 바꿔 주세요.');
    let b=document.createElement('canvas');b.width=b.height=224;
    let ctx=b.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
    let bw=x1-x0+1,bh=y1-y0+1,k=222/Math.max(bw,bh);
    ctx.drawImage(a,x0,y0,bw,bh,(224-bw*k)/2,(224-bh*k)/2,bw*k,bh*k);
    let texture=document.createElement('canvas');texture.width=Math.max(1,Math.round(bw*k*3));texture.height=Math.max(1,Math.round(bh*k*3));
    texture.getContext('2d').drawImage(a,x0,y0,bw,bh,0,0,texture.width,texture.height);
    return {safe,strip,texture,mask:ctx.getImageData(0,0,224,224).data,preview:b.toDataURL()}
}
async function readArtwork(file){
  if(/\.svg$/i.test(file.name))return readSvg(file);
  if(!/\.(png|webp)$/i.test(file.name))throw Error('SVG, PNG, WebP 파일을 사용하세요.');
  if(file.size>8*1024*1024)throw Error('이미지는 8 MB 이하로 선택하세요.');
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
  let type=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?'image/png':String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'image/webp':'';
  if(!type)throw Error('이미지 형식을 확인하세요.');
  const url=URL.createObjectURL(new Blob([file],{type}));
  try{
    const img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('이미지를 읽을 수 없어요.'));img.src=url});
    const w=img.naturalWidth,h=img.naturalHeight,k=Math.min(1,1350/Math.max(w,h));
    if(!w||!h||w*h>48000000)throw Error('이미지가 너무 큽니다.');
    const surface=document.createElement('canvas');
    surface.width=Math.max(1,Math.round(k*w));surface.height=Math.max(1,Math.round(k*h));
    surface.getContext('2d').drawImage(img,0,0,surface.width,surface.height);
    return {surface}
  }finally{URL.revokeObjectURL(url)}
}
function graphemes(word){
  return typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(word),v=>v.segment):Array.from(word)
}
function wordArt(word,font){
  if(!word.trim())throw Error('글자를 입력하세요.');
  const surface=document.createElement('canvas'),p=document.createElement('canvas').getContext('2d');
  const family=font.startsWith('LocalFont')?font+',sans-serif':font==='serif'?'"Noto Serif CJK KR","AppleMyungjo",Georgia,serif':font==='mono'?'monospace':'"Arial Black","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const css='900 200px '+family,lines=word.split(/\r?\n/);
  p.font=css;
  const ms=lines.map(s=>p.measureText(s)),width=Math.max(...ms.map(m=>Math.max(m.width,m.actualBoundingBoxRight||0)+Math.max(0,m.actualBoundingBoxLeft||0)))+100;
  const ascent=Math.max(222,...ms.map(m=>m.actualBoundingBoxAscent||0)),desc=Math.max(76,...ms.map(m=>m.actualBoundingBoxDescent||0)),line=ascent+desc+10;
  const height=lines.length*line+64,scale=Math.min(4,1840/Math.max(width,height));
  surface.width=Math.ceil(width*scale);surface.height=Math.ceil(height*scale);
  const q=surface.getContext('2d');q.scale(scale,scale);q.font=css;q.fillStyle='#ffd093';q.textAlign='center';
  lines.forEach((s,j)=>q.fillText(s,width/2,32+ascent+j*line));
  return {surface,ink:[255,208,147]}
}
