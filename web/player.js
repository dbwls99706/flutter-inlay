const $=id=>document.getElementById(id);
let model=null,state=0,raf=0,poses=[],from=[],isMoving=false,showPiece=false,selected=-1,started=0;
const stage=$('stage'),canvas=$('picture'),cx=canvas.getContext('2d');
function notice(msg){
  if(typeof setCopy==='function')setCopy('notice',()=>messageFor(msg));
  else $('notice').textContent=tr(msg)
}
function rgba(t,i){
  let [s,r,g,b]=t,light=model.light;
  let l=.2126*r+.7152*g+.0722*b;
  if(model.style==='amber'&&model.solid)i=t[7];
  if(model.style==='amber')return ['#f16b37','#ed542a','#ff9b44','#ffa958','#f8863b','#f7b75b'][i%6];
  if(model.style==='mono')return light?'#282827':'#ebece8';
  if(model.style==='auto'&&((!light&&l<52)||(light&&l>224)))return light?'#302e2b':'#efeee9';
  return 'rgb('+r+','+g+','+b+')'
}
const pathCache=new WeakMap();
// Bake the source pixels of each rigid piece once. Atlas coordinates
// never enter the pose calculation and never change in flight.
const atlasCache=new WeakMap();
function buildAtlas(im){
  if(atlasCache.has(model))return atlasCache.get(model);
  const [x,y,w,h]=model.shots[0].rect,Z=model.tiles.length>500?1.65:2.25,pad=3;
  const items=model.tiles.map((t,i)=>{
    let l=Infinity,top=Infinity,r=-Infinity,b=-Infinity;
    for(const ring of t[5][0])for(const [a,c] of ring){
      l=Math.min(l,a);top=Math.min(top,c);r=Math.max(r,a);b=Math.max(b,c)
    }
    return {i,l:l-pad/Z,top:top-pad/Z,w:Math.ceil((r-l)*Z)+pad*2,h:Math.ceil((b-top)*Z)+pad*2}
  });
  for(const item of items){
    const t=model.tiles[item.i],[u,v]=t[4][0];
    const pic=document.createElement('canvas');
    pic.width=item.w;pic.height=item.h;
    const c=pic.getContext('2d');
    c.lineJoin='round';c.lineWidth=.72;
    c.setTransform(Z,0,0,Z,-Z*item.l,-Z*item.top);
    c.beginPath();
    for(const ring of t[5][0]){
      c.moveTo(...ring[0]);
      for(let j=1;j<ring.length;j++)c.lineTo(...ring[j]);
      c.closePath()
    }
    c.fill('evenodd');c.stroke();
    c.globalCompositeOperation='source-in';
    const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;
    item.wd=item.w/Z;item.hd=item.h/Z;
    c.drawImage(im,(item.l+u-x)*iw/w,(item.top+v-y)*ih/h,item.wd*iw/w,item.hd*ih/h,item.l,item.top,item.wd,item.hd);
    item.pic=pic
  }
  const data={items};atlasCache.set(model,data);return data
}
function drawRigid(scale,pick){
  const {tiles,gap}=model;
  const keep=['fixed','source'].includes(model.style);
  const source=model.flow?inks[0]:textureImage;
  if(keep&&!source&&!model.painted&&!model.flat&&model.shots[0].url)return;
  const atlas=source&&keep&&!model.painted&&!model.flat?buildAtlas(source):null;
  const edge=gap||(model.flow?Math.abs(currentStop-Math.round(currentStop))<.055:!isMoving);
  cx.lineJoin='round';cx.lineWidth=gap?1.12:.40;
  for(let i=0;i<tiles.length;i++){
    const t=tiles[i],marked=i===pick;
    const [x,y,r]=poses[i],c=Math.cos(r*Math.PI/2)*scale,s=Math.sin(r*Math.PI/2)*scale;
    cx.setTransform(c,s,-s,c,x*scale,y*scale);
    cx.globalAlpha=pick>=0&&!marked?.31:1;
    if(keep&&!marked&&model.painted){
      for(const [color,r] of t[8]){
        let inkPath=pathCache.get(r);
        if(!inkPath){
          const pen=typeof Path2D==='function'?new Path2D():cx;
          if(pen===cx)cx.beginPath();
          pen.moveTo(...r[0]);
          for(let j=1;j<r.length;j++)pen.lineTo(...r[j]);
          pen.closePath();
          if(pen!==cx){inkPath=pen;pathCache.set(r,inkPath)}
        }
        cx.fillStyle=color;
        if(inkPath)cx.fill(inkPath);else cx.fill();
        if(edge){
          cx.strokeStyle=color;cx.lineWidth=.52;
          if(inkPath)cx.stroke(inkPath);else cx.stroke()
        }
      }
      if(!gap)continue;
      cx.lineWidth=1.12
    }
    if(atlas&&!marked){
      const o=atlas.items[i];
      cx.drawImage(o.pic,o.l,o.top,o.wd,o.hd);
      if(!gap)continue
    }
    cx.fillStyle=marked?'#baff34':keep&&model.flat?model.flat:model.style==='scene'?'rgb('+pigments[i].map(Math.round).join(',')+')':model.colors[i];
    let path=pathCache.get(t);
    if(!path){
      const pen=typeof Path2D==='function'?new Path2D():cx;
      if(pen===cx)cx.beginPath();
      for(let ring of t[5][0]){
        pen.moveTo(...ring[0]);
        for(let k=1;k<ring.length;k++)pen.lineTo(...ring[k]);
        pen.closePath()
      }
      if(pen!==cx){path=pen;pathCache.set(t,path)}
    }
    if(edge)cx.strokeStyle=gap?model.bg:cx.fillStyle;
    if(path){if(marked||!(atlas||keep&&model.painted))cx.fill(path,'evenodd');if(edge)cx.stroke(path)}
    else{if(marked||!(atlas||keep&&model.painted))cx.fill('evenodd');if(edge)cx.stroke()}
  }
}
function paint(){
  if(!model)return;
  const {tiles,width,height,pitch,gap}=model;
  const scale=canvas.width/width;cx.setTransform(1,0,0,1,0,0);cx.fillStyle=model.bg;cx.fillRect(0,0,canvas.width,canvas.height);
  const pick=showPiece?Math.floor(tiles.length*.17):-1;
  // When all windows coincide in their original frame their union is the
  // source itself. Rasterize that union once to avoid alpha seams.
  const sheet=model.adaptive&&isMoving&&pick<0&&!gap&&textureImage&&menuSprites(model,textureImage);
  if(sheet)drawMenuSprites(sheet,scale);
  else if(model.adaptive&&!state&&!isMoving&&pick<0&&!gap&&textureImage){
    cx.setTransform(scale,0,0,scale,0,0);cx.drawImage(textureImage,...model.rect)
  }else if(model.adaptive&&state&&!isMoving&&pick<0&&!gap&&textureImage){
    cx.setTransform(scale,0,0,scale,0,0);
    for(const l of menuLayers(model,textureImage))cx.drawImage(l.canvas,l.left,l.top,l.span,l.span)
  }else if(model.solid&&['fixed','scene','mono','amber','source'].includes(model.style))drawRigid(scale,pick);
  else for(let i=0;i<tiles.length;i++){
    const t=tiles[i],p=poses[i],size=(t[0]||1)*pitch;
    const [x,y,r]=p,a=r*Math.PI*.5,c=Math.cos(a)*scale,s=Math.sin(a)*scale;
    cx.setTransform(c,s,-s,c,x*scale,y*scale);
    const h=(size+(gap ? 0 : .38))/2;
    const marked=i===pick;
    cx.fillStyle=marked?'#baff34':model.colors[i];
    cx.globalAlpha=showPiece&&!marked ? .31 : 1;
    if(model.flow){flowStroke(i,t,p,marked);continue}
    if(model.outline){drawContour(i,t,p,pick);continue}
    if(t[0]){
      cx.fillRect(-h,-h,2*h,2*h);
      if(gap){cx.strokeStyle=model.bg;cx.lineWidth=Math.min(gap,pitch*.24);cx.strokeRect(-h,-h,2*h,2*h)}
    }else{
      cx.beginPath();cx.moveTo(-h,-h);cx.lineTo(h,-h);cx.lineTo(-h,h);cx.closePath();cx.fill();
      cx.strokeStyle=gap?model.bg:cx.fillStyle;cx.lineWidth=gap?Math.min(gap,pitch*.2):.56;cx.stroke()
    }
  }
  cx.globalAlpha=1;cx.setTransform(scale,0,0,scale,0,0);
  if(model.guides&&$('trace')?.checked&&Number.isInteger(currentStop)){
    cx.beginPath();
    for(const r of model.guides[state]){cx.moveTo(...r[0]);for(let k=1;k<r.length;k++)cx.lineTo(...r[k]);cx.closePath()}
    cx.strokeStyle=model.light?'#1361bc':'#4dffed';cx.lineWidth=1.25;cx.stroke()
  }
  if(pick>=0){
    let p=poses[pick];cx.beginPath();cx.arc(p[0],p[1],Math.max(15,pitch*(tiles[pick][0]||1)*.82),0,Math.PI*2);cx.lineWidth=2;cx.strokeStyle=model.light?'#6d4c00':'#baff34';cx.stroke();
  }
  if(!isMoving&&state&&selected>=0&&!model.music&&!model.menu){
    const p=model.buttonsXY[selected];cx.fillStyle=model.light?'#1e2125':'#ffa860';cx.fillRect(p[0]-16,p[1]+p[3]*.48,32,4)
  }
}
function tint(){
  if(!model)return;
  if(model.flow&&!isMoving&&Number.isInteger(currentStop))setStill(state);
  model.colors=model.solid&&model.style==='fixed'?model.tiles.map((t,i)=>tone(t,i,0)):model.tiles.map(rgba);stage.style.background=model.bg;
  stage.style.color=model.light?'#121212':'#ffffff';
  stage.classList.toggle('light',model.light);paint()
}
function statusUI(){
  stage.classList.toggle('open',!!state);
  $('menuToggle').hidden=!model.menu;
  if(model.menu){
    $('menuToggle').textContent=tr(state?'로고로 돌아가기':'로고를 눌러 메뉴 열기');
    $('menuToggle').setAttribute('aria-expanded',String(!!state))
  }
  if(model.flow){flowHUD();return}
  $('fold').textContent=model.menu?tr(state?'메뉴 닫기':'메뉴 열기'):state?tr('로고로 접기'):tr('UI로 펼치기');
  $('playbar').hidden=!(model.music&&state);
  $('targetBtns').hidden=!state;
  $('start').hidden=!!state;
  $('start').disabled=isMoving;
  const list=$('targetBtns').children;
  if(model.music&&list[1])list[1].setAttribute('aria-label',active?tr('일시정지'):tr('재생'));
  for(let j=0;j<list.length;j++){list[j].disabled=isMoving;list[j].setAttribute('aria-pressed',String(model.music?(active&&j===1):selected===j))}
  $('feed').textContent=!state?tr('로고를 누르면 조각이 펼쳐집니다'):model.music?('0'+(idx+1)+'  /  '+tr(titles[idx])+(active?tr(' · 재생 중'):'')):selected>=0?tr('{0} 선택됨',model.buttons[selected].label):model.buttons.map(x=>x.label).join('   ·   ');
  if(model.menu){
    $('start').setAttribute('aria-label',tr('로고를 눌러 메뉴 열기'));
    if(!state)$('feed').textContent=tr('로고를 눌러 메뉴 열기')
  }
  $('phase').textContent=!state?tr('로고'):model.music?tr('플레이어'):tr('버튼');
  if(model.music)timer()
}
function safeLink(value){
  const url=(value||'').trim();
  if(!url)return '';
  if(/^#[\w\-]+$/.test(url))return url;
  try{let u=new URL(url);if(['https:','http:','mailto:'].includes(u.protocol))return u.href}catch{}
  throw Error('버튼 주소는 https://, http://, mailto: 또는 #section 형식으로 입력하세요.')
}
function action(j){
  if(!state||isMoving||stage.classList.contains('placing'))return;
  if(model.music){try{soundAction(j)}catch{notice('현재 브라우저에서 소리를 재생할 수 없어요.')}return}
  selected=selected===j?-1:j;
  const entry=model.buttons[j],url=safeLink(entry.url);
  if(model.menu&&entry.panel!=null&&typeof menuPanels!=='undefined'){
    menuPanels.open(entry.panel)
  }else if(url){
    if(url.startsWith('#'))location.hash=url;
    else if(model.menu)location.assign(url);
    else window.open(url,'_blank','noopener,noreferrer')
  }
  document.dispatchEvent(new CustomEvent('flutter-action',{detail:{index:j,label:entry.label,active:selected===j}}));
  statusUI();paint()
}
function buttonPose(i,a,z,f,slow,p,goal){
  const t=model.tiles[i];
  let k=Math.min(1,Math.max(0,(f-.14*((i*13)%41)/40)/.86));
  k=k*k*k*(10-15*k+6*k*k);
  p[3]=(a[3]||0)*(1-k)+Number(goal===1)*k;
  p[4]=(a[4]||0)*(1-k)+Number(goal===2)*k;
  let arc=4*k*(1-k),dist=Math.min(1,Math.hypot(z[0]-a[0],z[1]-a[1])/115);
  arc*=dist*(slow ? .22 : 1);
  let rot=(((z[2]-a[2])%4+6)%4)-2;
  p[0]=a[0]+(z[0]-a[0])*k+arc*(i%2?-1:1)*(10+i*27%45);
  p[1]=a[1]+(z[1]-a[1])*k+arc*(i*31%132-66);
  p[2]=a[2]+rot*k+arc*(i%2?1:-1)*.54;
  const margin=(t[0]||1)*model.pitch*.708;
  p[0]=Math.min(model.width-margin,Math.max(margin,p[0]));
  p[1]=Math.min(model.height-margin,Math.max(margin,p[1]));
}
function switchState(goal,instant=false){
  if(!model)return;
  if(model.flow){jump(goal,instant);return}
  if(model.menu&&typeof menuPanels!=='undefined')menuPanels.close(false);
  if(!goal){halt();selected=-1}
  const focusMenu=model.menu&&goal&&document.activeElement===$('start')&&$('start').matches(':focus-visible');
  const old=state;state=goal;cancelAnimationFrame(raf);
  const ms=instant||matchMedia('(prefers-reduced-motion: reduce)').matches?0:old&&goal?340:model.ms;
  const slow=!!(old&&goal);from=poses.map(p=>p.slice());started=performance.now();isMoving=true;statusUI();
  function frame(tm){
    let f=ms?Math.min(1,Math.max(0,(tm-started)/ms)):1;
    for(let i=0;i<model.tiles.length;i++){
      let t=model.tiles[i],a=from[i],z=t[4][goal],p=poses[i];
      if(f===1){p[0]=z[0];p[1]=z[1];p[2]=z[2];p[3]=+(goal===1);p[4]=+(goal===2);continue}
      buttonPose(i,a,z,f,slow,p,goal)
    }
    if(f===1){
      isMoving=false;statusUI();
      if(focusMenu&&document.activeElement===document.body)$('targetBtns').firstElementChild?.focus({preventScroll:true})
    }else raf=requestAnimationFrame(frame);
    paint()
  }
  frame(started)
}
function menuCount(){
  return model.adaptive?(document.documentElement.lang==='ko'?model.tiles.length+'개 영역':model.tiles.length+' regions'):pieceCount(model.tiles.length)
}
function mount(next){
  cancelAnimationFrame(raf);
  if(typeof menuPanels!=='undefined')menuPanels.close(false);
  $('live').classList.remove('loading');
  halt();idx=0;elapsed=0;selected=-1;state=0;model=next;isMoving=false;cancelAnimationFrame(raf);
  const px=canvas.clientWidth;
  const ratio=(model.solid||model.adaptive)&&px?Math.max(1,Math.min(2,px*(window.devicePixelRatio||1)/model.width)):2;
  canvas.width=Math.round(ratio*model.width);canvas.height=Math.round(ratio*model.height);canvas.style.aspectRatio=model.width+'/'+model.height;
  $('count').textContent=menuCount();
  stage.classList.toggle('menuDemo',!!model.menu);
  $('targetBtns').replaceChildren();model.buttonsXY.forEach(([x,y,w,h],j)=>{
    let b=document.createElement('button');b.type='button';b.setAttribute('aria-label',model.buttons[j].label);if(!model.menu)b.title=model.buttons[j].label;
    if(model.menu){y=model.height*.55;h=model.height*.68;w=Math.min(w,model.width*.26)}
    Object.assign(b.style,{left:(x-w/2)*100/model.width+'%',top:(y-h/2)*100/model.height+'%',width:w*100/model.width+'%',height:h*100/model.height+'%'});
    b.onclick=()=>action(j);$('targetBtns').appendChild(b);
  });
  loadInk(model);
  if(next.adaptive&&window.requestIdleCallback)window.requestIdleCallback(()=>{
    if(model===next&&textureImage&&!isMoving)menuSprites(next,textureImage)
  });
  poses=model.tiles.map(t=>t[4][0].slice(0,3));resetFlow();tint();statusUI();
}
$('menuToggle').onclick=()=>switchState(state?0:1);
$('fold').onclick=()=>switchState(state?0:1);$('start').onclick=()=>model?.flow?jump(state+1):switchState(1);
$('mark').onchange=()=>{showPiece=$('mark').checked;paint()};
$('repeat').onclick=()=>{if(!model)return;switchState(0,true);switchState(1)};
