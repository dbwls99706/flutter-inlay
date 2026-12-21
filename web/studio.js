let originPreset=true,originSketch=null;
const savedConfigs=Object.fromEntries(Object.entries(presetLists).map(([k,v])=>[k,v.map(pickConfig)]));
let kind='music',logo=sampleLogo,filename='나비.svg',bgKey='auto',sequence=0,ready=false,logoVersion=0;
let compiled,itemCache=new Map(),bitmaps=new WeakMap();
let freeMode=true,scenes=[gallery.at(-1)],starter=true,editIndex=0;
async function machine(){
  if(!compiled)compiled=await WebAssembly.compile(Uint8Array.from(atob(wasmData),c=>c.charCodeAt(0)));
  return compiled
}
const config=()=>savedConfigs[kind];
function pictureFor(raw,strip=false){
  if(typeof raw!=='string'){
    if(!bitmaps.has(raw))bitmaps.set(raw,new Map());
    let cache=bitmaps.get(raw);
    if(!cache.has(strip))cache.set(strip,raster(raw,strip));
    return cache.get(strip)
  }
  const k=(strip?'1':'0')+raw;
  if(!itemCache.has(k)){
    if(itemCache.size>15)itemCache.delete(itemCache.keys().next().value);
    itemCache.set(k,raster(raw,strip).then(art=>{
      if(!strip&&art.safe&&!/<(?:style|image|use|defs|text)\b|opacity|stroke|style=/i.test(raw)){
        const elements=new DOMParser().parseFromString(art.safe,'image/svg+xml').querySelectorAll('rect,polygon,path,ellipse,circle');
        if(elements.length===1){
          const fill=elements[0].getAttribute('fill');
          if(/^#[a-f0-9]{6}$/i.test(fill))art.flat=fill
        }
      }
      if(!strip&&kit.has(raw)){
        const rings=kit.get(raw),b=boundsOf(rings),k=1000/Math.max(b.w,b.h);
        art.geometry=rings.map(r=>[mapLoops([areaOf(r)<0?r.slice().reverse():r],([x,y])=>[(x-b.x)*k,(y-b.y)*k])[0]]);
        art.nominal=true;art.butterfly=raw===sampleLogo;
        art.fills=Array.from(raw.matchAll(/fill="(#[a-f0-9]{6})"/gi),m=>m[1])
      }
      return art
    }).catch(e=>{itemCache.delete(k);throw e}))
  }
  return itemCache.get(k)
}
function flag(id,attr,value){
  for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset[attr]===value))
}
// Only background decisions use this reduced mask. The uploaded image
// and the rigid pieces' texture never change when the backdrop changes.
const backdrops={ink:'#161818',paper:'#f4f1e9',ocean:'#0e2036',slate:'#737780',rose:'#f2d7d4'};
const bgChoices=Array.from($('bgs').querySelectorAll('[data-bg]'));
const rgbLinear=Float64Array.from({length:256},(_,i)=>{
  const v=i/255;
  return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
});
const bgLuma=(r,g,b)=>.2126*rgbLinear[r]+.7152*rgbLinear[g]+.0722*rgbLinear[b];
const rgbFromHex=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const bgProfiles=new WeakMap();
let bgArt=[],pickedBackground='#ffffff';
function contrastCost(mask,hex){
  const [r,g,b]=rgbFromHex(hex),base=bgLuma(r,g,b)+.05;
  let cost=0,weight=0,low=0;
  // Stride 5 avoids sampling the same columns on each 224-pixel row.
  for(let step of [20,4]){
    for(let i=0;i<mask.length;i+=step){
      if(!mask[i+3])continue;
      const a=mask[i+3]/255;
      const l=bgLuma(Math.round(r+(mask[i]-r)*a),Math.round(g+(mask[i+1]-g)*a),Math.round(b+(mask[i+2]-b)*a))+.05;
      // A dark and a light region can average to grey. Penalising
      // near-invisible pixels separately keeps both regions visible.
      const inv=Math.min(base,l)/Math.max(base,l);
      cost+=a*inv*inv*inv;
      if(inv>.6)low+=a;
      weight+=a
    }
    if(weight)break
  }
  return {cost:cost/(weight||1),low:low/(weight||1)}
}
function bgProfile(art){
  if(!bgProfiles.has(art)){
    const scores=['ink','paper','slate'].map(key=>contrastCost(art.mask,backdrops[key]).cost);
    bgProfiles.set(art,scores)
  }
  return bgProfiles.get(art)
}
function suggestedBackground(arts){
  const scores=[0,0,0];
  for(const art of arts)bgProfile(art).forEach((v,i)=>scores[i]+=v);
  return [backdrops.ink,backdrops.paper,backdrops.slate][scores.indexOf(Math.min(...scores))]
}
function resolveBackground(){
  const style=$('palette').value,arts=style==='scene'?bgArt:bgArt.slice(0,1);
  const resolved=bgKey==='auto'?(style==='amber'?backdrops.ink:suggestedBackground(arts)):bgKey==='custom'?pickedBackground:backdrops[bgKey];
  const light=bgLuma(...rgbFromHex(resolved))>.179;
  const root=document.documentElement;
  root.style.setProperty('--preview-bg',resolved);
  root.style.setProperty('--preview-fg',light?'#121212':'#ffffff');
  root.dataset.bgMode=bgKey;
  for(const button of bgChoices)button.setAttribute('aria-pressed',String(button.dataset.bg===bgKey));
  const picker=$('bgColor'),hex=$('bgHex'),label=$('bgLabel');
  if(picker)picker.value=resolved;
  if(hex){hex.value=resolved.toUpperCase();hex.removeAttribute('aria-invalid')}
  if(label){
    const low=bgKey!=='auto'&&!['amber','mono','auto'].includes(style)&&arts.some(art=>contrastCost(art.mask,resolved).low>.2);
    label.textContent=tr(low?'대비 낮음':bgKey==='auto'?'자동':'직접 지정');
    label.dataset.warning=String(low);
    label.title=low?tr('원본과 비슷한 배경이에요. 자동을 선택하면 잘 보이는 배경으로 바뀌어요.'):''
  }
  return {bg:resolved,light}
}
function setBackdrop(key,hex){
  if(hex)pickedBackground=hex.toLowerCase();
  bgKey=key;
  if(model)restyle();else resolveBackground()
}
function appearance(){
  return {...resolveBackground(),style:!freeMode&&$('palette').value==='scene'?'auto':$('palette').value,gap:$('gaps').checked ? .72 : 0,ms:Number($('speed').value)}
}
function restyle(){if(model){Object.assign(model,appearance());tint();menuPanels.restyle()}}
function enable(on){ready=on;$('save').disabled=$('vector').disabled=!on;window.studioReady?.()}
function buttonName(entry){
  return entry.customName||entry.raw?entry.label:tr(entry.titleKey||entry.icon)
}
function meta(){return config().map((entry,j)=>({label:buttonName(entry).trim()||tr('버튼 {0}',j+1),url:safeLink(entry.url),panel:entry.panel}))}
function refreshLinks(){
  if(!ready||freeMode)return;
  try{
    const list=meta();model.buttons=list;
    list.forEach((entry,j)=>{let el=$('targetBtns').children[j];if(!model.menu)el.title=entry.label;el.setAttribute('aria-label',entry.label)});
    statusUI();menuPanels.localize();notice('');$('save').disabled=false
  }catch(e){notice(e.message);$('save').disabled=true;model.buttons.forEach((entry,j)=>{entry.url=''})}
}
async function assembleUI(unfold=false){
  cancelSearch?.();const ticket=++sequence;enable(false);notice('');setCopy('running',()=>tr('계산 중…'));
  const music=kind==='music',slots=config().length;
  try{
    const art=await pictureFor(logo,$('strip').checked);
    if(ticket!==sequence)return;
    bgArt=[art];
    $('thumb').style.setProperty('--thumb-bg',suggestedBackground(bgArt));
    $('thumb').src=art.preview;showFilename();
    flag('samples','index',String(examples.findIndex(x=>x[1]===logo)));
    $('adaptiveNote').hidden=true;
    $('palette').disabled=false;
    if(freeMode){await assembleSequence(art,ticket,unfold);return}
    const iconsToDraw=config().map(o=>o.raw||symbolSvg(o.icon));
    if(music)iconsToDraw.push(symbolSvg('이전 곡'),symbolSvg('일시정지'),symbolSvg('다음 곡'));
    const targets=await Promise.all(iconsToDraw.map(async(raw,i)=>{
      try{
        const target=await pictureFor(raw),entry=config()[i];
        if(!music&&entry?.titleKey&&!entry.raw&&origami.menu[entry.icon]){
          return {...target,panes:origami.menu[entry.icon]}
        }
        return target
      }
      catch(e){throw Error((i+1)+'번 버튼 · '+e.message)}
    }));
    if(ticket!==sequence)return;
    if(!compiled){
      const bytes=Uint8Array.from(atob(wasmData),c=>c.charCodeAt(0));
      compiled=await WebAssembly.compile(bytes)
    }
    if(ticket!==sequence)return;
    const buttonList=config().map(o=>({label:buttonName(o),url:''})),axis=music?'row':$('axis').value;
    let next;
    const customFit=['menuCut','allMenu'].includes($('method').value)&&axis!=='free'&&slots===3&&art.safe&&!art.strip&&!art.butterfly&&
      config().every((o,i)=>!o.raw&&o.icon===['작업','재생','코드'][i]);
    if(customFit){
      next=await adaptiveMenu(art,buttonList,ticket,targets,$('method').value==='allMenu');
      if(ticket!==sequence)return
    }else if(['menuCut','allMenu','strictMenu'].includes($('method').value)){
      if(art.butterfly&&slots===3&&targets.every(t=>t.panes?.length===8)){
        next=largePieces(compiled,art,targets,buttonList,false,axis,24,true);
        if(!next.exact)next=null
      }
      next??=await cutMenu(art,targets,buttonList,axis,ticket);
      if(ticket!==sequence)return;
      next.surface=art.texture
    }else if($('method').value==='grid'){
      const input=inputBytes([art,...targets].map(x=>x.mask),slots,Number($('quality').value),Number($('block').value));
      next=layout(execute(compiled,input),buttonList,music,axis)
    }else{
      next=largePieces(compiled,art,targets,buttonList,music,axis,Number($('budget').value),$('method').value==='rigid');
      next.surface=art.texture
    }
    const saved=placements.get(kind);
    if(!music&&$('axis').value==='free'&&saved?.length===slots){
      const positions=saved.map(([x,y],j)=>[x,y,...next.buttonsXY[j].slice(2)]);
      if(positions.every((p,j)=>fits(positions,j,p[0],p[1],next))){
        for(const t of next.tiles){
          const z=t[4][1],j=z[3],b=next.buttonsXY[j];
          z[0]+=positions[j][0]-b[0];z[1]+=positions[j][1]-b[1]
        }
        next.buttonsXY=positions
      }
    }
    const menu=kind==='nav'&&axis!=='free'&&slots===3;
    if(next.adaptive){
      $('palette').value='source';$('palette').disabled=true
    }
    mount({...next,menu,...appearance()});enable(true);refreshLinks();placementMode();
    $('adaptiveNote').hidden=!next.adaptive;
    if(next.adaptive){
      setCopy('running',()=>tr('원본 SVG · 이동과 회전'));
      for(const b of $('menuLayouts').children)b.setAttribute('aria-pressed',String(b.dataset.layout===(next.stencil?'menuCut':'allMenu')));
      setCopy('cutInfo',()=>tr(next.stencil?'로고에서 아이콘을 오려내요. 위에 남은 부분도 한 조각으로 세요.':
        $('method').value==='menuCut'?'오려낼 공간이 부족해서 전체를 재조립했어요.':'모든 조각을 세 아이콘에 써요. 곡선 주변에 작은 틈이 남을 수 있어요.'));
      setCopy('explain',()=>tr('아이콘마다 실제로 보이는 부분을 기준 모양과 비교해요. 반투명한 가장자리도 계산에 포함해요.'));
      $('fitValues').replaceChildren(...next.fit.map((v,i)=>{
        const span=el('span'),label=el('span',{id:'fitLabel'+i}),value=el('strong');
        value.textContent=v===100?'100%':(Math.floor(v*100)/100).toFixed(2)+'%';
        span.append(label,value);return span
      }));
      for(let i=0;i<3;i++)setCopy('fitLabel'+i,()=>tr(['격자','재생','코드'][i]));
    }else{
      setCopy('running',()=>'Rattle · '+tr(!next.outline?'모자이크':next.exact?'합동 조각':next.rigid?'이동과 회전':'윤곽 맞춤'));
      setCopy('explain',()=>!next.outline?tr('기존 격자 방식으로 잘게 나눠요.'):
      tr(next.traced?'렌더링 윤곽 추출':'SVG 경로 분석')+' · '+(next.original===1?tr('1개 영역'):tr('{0}개 영역',next.original))+
      ' → '+pieceCount(next.tiles.length)+'. '+(next.exact?tr('같은 조각을 회전하고 옮겨 두 모양을 완성해요.'):
        next.rigid?tr('목표 면적을 약 {0}% 덮어요. 틈이나 겹침이 생길 수 있어요.',next.coverage):tr('버튼 모양에 맞춰 각 조각의 윤곽도 변해요.')));
    }
    if(unfold)switchState(1)
  }catch(e){
    if(ticket!==sequence)return;
    $('live').classList.remove('loading');
    setCopy('running',()=>tr('입력 확인'));notice((e.message||String(e))+(model?' 이전 결과를 표시하고 있어요.':''))
  }
}
function el(tag,props={}){return Object.assign(document.createElement(tag),props)}
function editor(){
  flag('types','type',kind);$('edit').replaceChildren();const music=kind==='music';
  $('custombar').hidden=music;$('plus').disabled=config().length>=5;
  $('help').textContent=tr(music?'로고를 펼친 뒤 가운데 버튼을 눌러 보세요. 이전 곡과 다음 곡, 재생과 일시정지가 동작해요.':'버튼 1~5개를 만들 수 있어요. 모양을 고르거나 각 버튼에 SVG를 넣어 보세요. 주소를 비우면 선택 상태만 바뀌어요.');
  if(kind==='nav'&&config().length===3&&config().some(e=>e.panel!=null))$('help').textContent=tr('세 메뉴는 미리보기 안에서 열려요. 주소를 바꾸면 이 탭에서 해당 링크로 이동해요.');
  if(music)return;
  config().forEach((entry,j)=>{
    if(entry.localLink)entry.url=entry.localLink+'?lang='+document.documentElement.lang;
    const row=el('div',{className:'editor'}),top=el('div'),bottom=el('div');
    const sel=el('select');sel.setAttribute('aria-label',tr('{0}번 버튼 모양',j+1));
    if(entry.raw)sel.add(new Option(tr('내 SVG'),'file',true,true));
    for(const k of Object.keys(icons))sel.add(new Option(tr(k),k,false,!entry.raw&&entry.icon===k));
    sel.onchange=()=>{if(sel.value==='file')return;if(!entry.customName||!entry.label){entry.label=sel.value;entry.customName=false}entry.icon=sel.value;entry.raw=null;editor();assembleUI(true)};
    let file=el('input',{type:'file',accept:'.svg,image/svg+xml'}),wrap=el('label',{className:'filebtn',textContent:entry.raw?entry.filename:tr('SVG 넣기')});
    wrap.title=entry.filename||tr('버튼에 사용할 SVG 선택');wrap.append(file);
    file.onchange=async()=>{
      const choice=file.files[0];if(!choice)return;file.value='';
      const version=entry.version=1+(entry.version||0);
      try{
        const raw=await readSvg(choice);await pictureFor(raw);
        if(!config().includes(entry)||version!==entry.version||!row.isConnected)return;
        if(!entry.customName||!entry.label)entry.label=choice.name.replace(/\.svg$/i,'').slice(0,38);
        entry.raw=raw;entry.filename=choice.name;editor();assembleUI(true)
      }catch(e){notice(e.message)}
    };
    let del=el('button',{textContent:'×',disabled:config().length===1,title:tr('버튼 삭제')});
    del.onclick=()=>{placements.delete(kind);config().splice(j,1);editor();assembleUI(true)};
    let name=el('input',{type:'text',value:buttonName(entry),maxLength:40,placeholder:tr('예시) 홈…'),autocomplete:'off'}),url=el('input',{type:'text',value:entry.url,placeholder:'https://…',autocomplete:'off',spellcheck:false,maxLength:2048});
    name.setAttribute('aria-label',tr('{0}번 버튼 이름',j+1));url.setAttribute('aria-label',tr('{0}번 버튼 주소',j+1));
    name.oninput=()=>{entry.customName=true;entry.label=name.value;refreshLinks()};
    url.oninput=()=>{entry.localLink=null;entry.panel=null;entry.url=url.value;refreshLinks()};
    top.append(sel,wrap,del);bottom.append(name,url);row.append(top,bottom);$('edit').append(row)
  })
}
async function loadLogo(file){
  if(!file)return;
  const token=++logoVersion;
  try{
    const raw=await readArtwork(file),art=await pictureFor(raw);
    if(freeMode&&isRigidSolver())geometry(art,false);else if(freeMode)splitArt(await machine(),art,Number($('budget').value));
    if(!freeMode&&kind==='music'&&$('method').value!=='grid'){
      try{
        const a=geometry(art);
        if($('budget').value!=='auto'&&[12,24].includes(a.length)&&a.every(g=>g.length===1&&g[0].length===3))$('budget').value=String(a.length)
      }catch{}
    }
    if(token!==logoVersion)return;
    if(freeMode&&starter){starter=false;scenes=[]}
    logo=raw;originPreset=false;originSketch=null;filename=file.name;$('strip').checked=false;
    await assembleUI();if(innerWidth<781)$('live').scrollIntoView({block:'nearest'})
  }catch(e){if(token===logoVersion)notice(e.message)}
}
$('source').onchange=e=>{
  const files=Array.from(e.target.files);e.target.value='';
  if(!files.length)return;
  if(freeMode&&files.length>1)importScenes(files,true);else loadLogo(files[0])
};
for(let ev of ['dragover','drop'])window.addEventListener(ev,e=>{
  e.preventDefault();document.body.classList.toggle('over',ev==='dragover');
  if(ev==='drop'){
    const list=Array.from(e.dataTransfer.files);
    if(!list.length)return;
    if(freeMode&&e.target?.closest?.('#forms,#addPanel'))importScenes(list);
    else if(freeMode&&list.length>1)importScenes(list,true);
    else loadLogo(list[0])
  }
});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over')});
for(const [i,[name,svg]] of examples.entries()){
  const b=el('button',{textContent:name});b.dataset.index=i;
  b.onclick=()=>{logoVersion++;logo=svg;originPreset=true;originSketch=null;filename=name+'.svg';if($('budget').value!=='auto'&&kind!=='nav')$('budget').value=i===1?'12':'24';$('strip').checked=false;assembleUI()};$('samples').append(b)
}
for(let b of $('types').children)b.onclick=()=>{kind=b.dataset.type;buttonMethod();editor();assembleUI(true)};
for(const b of bgChoices){
  const key=b.dataset.bg,swatch=b.style.getPropertyValue('--swatch').trim();
  if(key in backdrops&&/^#[0-9a-f]{6}$/i.test(swatch))backdrops[key]=swatch.toLowerCase();
  b.onclick=()=>setBackdrop(key)
}
if($('bgColor')){
  const picker=$('bgColor');
  picker.oninput=picker.onchange=()=>setBackdrop('custom',picker.value)
}
if($('bgHex')){
  const field=$('bgHex');
  function commitHex(){
    let value=field.value.trim().replace(/^#/,'');
    if(/^[0-9a-f]{3}$/i.test(value))value=value.replace(/./g,c=>c+c);
    if(/^[0-9a-f]{6}$/i.test(value))setBackdrop('custom','#'+value);
    else resolveBackground()
  }
  let previous;
  field.onfocus=()=>{previous=[bgKey,pickedBackground];field.select()};
  field.oninput=()=>{
    const raw=field.value.trim();
    if(/^#?[0-9a-f]{6}$/i.test(raw))commitHex();
    else field.setAttribute('aria-invalid',String(!/^#?[0-9a-f]{0,5}$/i.test(raw)))
  };
  field.onchange=commitHex;
  field.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();commitHex();field.blur()}
    if(e.key==='Escape'){e.preventDefault();if(previous)setBackdrop(...previous);else resolveBackground();field.blur()}
  }
}
resolveBackground();
$('plus').onclick=()=>{if(config().length>=5)return;placements.delete(kind);config().push(pickConfig(['별','좋아요','메일','사람','더하기'][config().length]));editor();assembleUI(true)};
$('axis').onchange=()=>{$('placing').checked=$('axis').value==='free';assembleUI(true)};
$('placing').onchange=()=>{placementMode();if(!state)switchState(1)};
for(const button of $('menuLayouts').children)button.onclick=()=>{
  if(!ready||!model?.adaptive||button.getAttribute('aria-pressed')==='true')return;
  $('method').value=button.dataset.layout;
  methodUI();assembleUI(true)
};
$('method').onchange=()=>{
  methodUI();assembleUI(!!state)
};
for(let id of ['quality','block','strip','budget','goal','limit','deep'])$(id).onchange=()=>assembleUI(!!state);
for(let id of ['palette','speed','gaps'])$(id).onchange=restyle;
function download(data,type,ext,filename){
  const href=URL.createObjectURL(new Blob([data],{type}));
  let link=el('a',{href,download:filename||'Flutter_'+$('filename').textContent.replace(/\.svg$/i,'').replace(/[^\w가-힣.-]/g,'_').slice(0,64)+ext});
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000)
}
function widget(){
  const data=JSON.stringify({...model,surface:undefined,surfaces:undefined,colors:undefined,buttons:model.flow?[]:meta()}).replaceAll('<','\\u003c');
  const mode=$('compact').checked?' compact':'';
  return '<!doctype html><html lang="'+document.documentElement.lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Flutter</title><style>'+$('coreStyle').textContent+'</style></head><body class="standalone'+mode+'"><main id="live">'+initialStage.innerHTML+'</main><script>\n'+$('playScript').textContent+'\nmount('+data+');\n<\/script></body></html>'
}
function vector(){
  const f=n=>model.adaptive?n:Number(n.toFixed(model.solid?9:4));
  let result='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 '+model.width+' '+model.height+'">';
  if($('includeBg').checked)result+='<rect width="100%" height="100%" fill="'+model.bg+'"/>';
  const texture=model.adaptive?model.texture:(model.solid||model.menu&&model.rigid)&&['fixed','source'].includes(model.style)&&!model.flat&&(model.shots?.[0].url||model.texture);
  if(texture){
    const [l,top,w,h]=model.shots?.[0].rect||model.rect;
    result+='<defs><image id="original" width="'+w+'" height="'+h+'" preserveAspectRatio="none" xlink:href="'+texture+'"/></defs>';
  }
  for(const [i,t] of model.tiles.entries()){
    let [x,y,r,slot]=t[4][state],h=f((t[0]||1)*model.pitch/2);
    let d='M'+(-h)+' '+(-h)+'H'+h+(t[0]?'V'+h:'')+'L'+(-h)+' '+h+'Z';
    if(model.outline){
      const shapes=model.flow?outlineFor(t,state):t[5][model.rigid?0:state];d=shapes.map(ring=>'M'+ring.map(([x,y])=>f(x)+' '+f(y)).join('L')+'Z').join('');
    }
    const pose='translate('+f(x)+' '+f(y)+') rotate('+r*90+')',key='piece-'+i;
    if(texture){
      const [l,top]=model.shots?.[0].rect||model.rect,[u,v]=t[4][0];
      result+='<g transform="'+pose+'" data-slot="'+slot+'"><clipPath id="cut'+i+'" clipPathUnits="userSpaceOnUse"><path id="'+key+'" clip-rule="evenodd" d="'+d+'"/></clipPath><g clip-path="url(#cut'+i+')"><use xlink:href="#original" x="'+f(l-u)+'" y="'+f(top-v)+'"/></g></g>'
    }else{
      const fill=model.flat&&['fixed','source'].includes(model.style)?model.flat:model.flow?tone(t,i,state):model.colors[i];
      result+='<path fill-rule="evenodd" id="'+key+'" data-slot="'+slot+'" fill="'+fill+'" transform="'+pose+'" d="'+d+'"/>'
    }
  }
  return result+'</svg>'
}
$('save').onclick=()=>{if(ready)try{download(widget(),'text/html;charset=utf-8','.html')}catch(e){notice(e.message)}};
$('vector').onclick=()=>{if(ready)download(vector(),'image/svg+xml',model.flow?'_'+(state+1)+'.svg':state?'_UI.svg':'_logo.svg')};
const placements=new Map();
let drag=null;
function fits(list,j,x,y,m){
  const [,,w,h]=list[j];
  if(x<w/2||y<h/2||x>m.width-w/2||y>m.height-h/2)return false;
  return list.every(([cx,cy,cw,ch],k)=>k===j||Math.abs(x-cx)>=(cw+w)/2||Math.abs(y-cy)>=(ch+h)/2)
}
function placementMode(){
  const available=kind!=='music'&&$('axis').value==='free';
  $('placeLabel').hidden=!available;
  stage.classList.toggle('placing',available&&$('placing').checked);drag=null;
  if(available&&$('placing').checked&&!$('save').disabled)notice('버튼을 끌어 옮기세요. 위치를 정한 뒤 끌기 옵션을 끄면 클릭할 수 있어요.');
  else if(ready)refreshLinks()
}
$('targetBtns').addEventListener('pointerdown',e=>{
  if(!stage.classList.contains('placing')||isMoving||!ready||e.button!==0)return;
  const j=Array.from($('targetBtns').children).indexOf(e.target);if(j<0)return;
  const [x,y]=model.buttonsXY[j];
  drag={j,x,y,u:e.clientX,v:e.clientY,id:e.pointerId};
  e.target.setPointerCapture(e.pointerId);e.preventDefault()
});
$('targetBtns').addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id||!state||isMoving||!ready)return;
  const {j,x,y,u,v}=drag,list=model.buttonsXY,b=list[j],rect=stage.getBoundingClientRect();
  const tx=Math.max(b[2]/2,Math.min(model.width-b[2]/2,x+(e.clientX-u)*model.width/rect.width));
  const ty=Math.max(b[3]/2,Math.min(model.height-b[3]/2,y+(e.clientY-v)*model.height/rect.height));
  if(!fits(list,j,tx,ty,model))return;
  model.tiles.forEach((t,i)=>{
    const z=t[4][1];if(z[3]!==j)return;
    poses[i][0]=z[0]+=tx-b[0];poses[i][1]=z[1]+=ty-b[1]
  });
  b[0]=tx;b[1]=ty;const style=$('targetBtns').children[j].style;
  style.left=(tx-b[2]/2)/model.width*100+'%';style.top=(ty-b[3]/2)/model.height*100+'%';
  placements.set(kind,list.map(z=>z.slice(0,2)));paint()
});
for(const ev of ['pointerup','lostpointercapture','pointercancel'])$('targetBtns').addEventListener(ev,()=>{drag=null});
editor();
