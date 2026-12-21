const isVoronoi=()=>['blend','voronoi'].includes($('method').value);
const isSolid=()=>$('method').value==='cut';
const isRigidSolver=()=>isSolid()||isVoronoi()||$('method').value==='joint';
let pendingStop=null,fileSerial=0,dragIndex=-1;
const keyname=name=>name.replace(/\.(svg|png|webp)$/i,'');
const originItem=()=>({label:keyname(filename),preset:originPreset,sketch:originSketch,raw:logo,strip:$('strip').checked});
function renderStatus(){
  if(!freeMode||!model?.flow)return;
  editIndex=state;
  const list=Array.from($('track').children);
  list.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===editIndex)));
  $('backward').disabled=editIndex===0;$('forward').disabled=editIndex>=scenes.length;
  $('remove').disabled=editIndex===0;
  const same=model.same[state],rigid=model.rigid;
  $('readShape').textContent=state===0?tr('시작 모양'):same?tr('이동 · 회전만'):rigid?tr('목표 면적 약 {0}%',model.coverage[state]):tr('윤곽 맞춤');
  if(model.metrics){
    const m=model.metrics[state],pct=v=>v.toFixed(model.solid?3:2)+'%';
    $('readShape').textContent=tr('일치율 {0}',pct(m.iou));
    $('accuracy').title='IoU '+m.iou.toFixed(10)+'% · '+tr('겹침')+' '+m.overlap.toFixed(10)+'%';
    $('accuracy').textContent=tr('누락')+' '+pct(m.miss)+' · '+tr('돌출')+' '+pct(m.spill)+' · '+tr('겹침')+' '+(m.overlap<.001?tr('0.001% 미만'):m.overlap.toFixed(3)+'%');
    if(model.solver){
      const box=$('vscore');
      if(box.lastModel===model){Array.from(box.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state)))}
      else{
      box.lastModel=model;box.replaceChildren();
      model.metrics.forEach((v,j)=>{
        const b=el('button',{type:'button',title:model.names[j]});
        b.setAttribute('aria-pressed',String(j===state));b.append(el('span',{textContent:model.names[j]}),el('b',{textContent:pct(v.iou)}));
        b.onclick=()=>choose(j);box.append(b)
      })}
    }
  }
  const card=list[editIndex],line=$('track');
  if(card&&card.offsetLeft+card.offsetWidth>line.scrollLeft+line.clientWidth)line.scrollLeft=card.offsetLeft+card.offsetWidth-line.clientWidth;
  if(card&&card.offsetLeft<line.scrollLeft)line.scrollLeft=card.offsetLeft;
  $('timeline').disabled=$('cycle').disabled=$('prevForm').disabled=$('nextForm').disabled=!scenes.length;
  if(!scenes.length)$('start').disabled=true;
  $('autoFlow').checked=!!model.auto;
}
function choose(k){
  if(!ready||!freeMode||!model?.flow)return;
  playFlow(false);jump(k)
}
function makeStrip(items,arts){
  $('track').replaceChildren();
  items.forEach((entry,i)=>{
    const b=el('button',{draggable:true,type:'button',title:displayName(entry)});
    b.append(el('span',{textContent:String(i+1).padStart(2,'0')}),el('img',{src:arts[i].preview,width:50,height:48,alt:'',draggable:false}),el('small',{textContent:displayName(entry)}));
    b.querySelector('img').style.setProperty('--thumb-bg',suggestedBackground([arts[i]]));
    b.onclick=()=>choose(i);
    b.ondragstart=e=>{b.setAttribute('aria-grabbed','true');dragIndex=i;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move'};
    b.ondragover=e=>e.preventDefault();
    b.ondrop=e=>{if(dragIndex<0)return;e.stopPropagation();e.preventDefault();moveCard(dragIndex,i);dragIndex=-1;document.body.classList.remove('over')};
    b.ondragend=()=>{b.removeAttribute('aria-grabbed');dragIndex=-1;document.body.classList.remove('over')};
    $('track').append(b)
  });
  setCopy('guide',()=>tr(starter?'첫 모양을 추가하면 목표 예제가 교체돼요.':'카드를 누르면 해당 모양으로 이동해요. 드래그하거나 화살표로 순서를 바꿔 보세요.'));
}
async function assembleSequence(art,ticket,unfold){
  const items=[originItem(),...scenes];
  const goal=pendingStop??(unfold?state:0);pendingStop=null;
  const arts=[art];
  await machine();
  for(let i=1;i<items.length;i++){
    if(ticket!==sequence)return;
    let item=items[i];arts.push(await pictureFor(item.raw,!!item.strip))
  }
  if(ticket!==sequence)return;
  makeStrip(items,arts);
  const n=(Number($('budget').value)||24),pure=$('method').value==='rigid';
  let next;
  if(isRigidSolver()){
    const config=isSolid()?{exactCut:true,n,auto:$('budget').value==='auto'}:isVoronoi()?{k:Number($('limit').value),strict:$('method').value==='voronoi',tries:(arts.length>2?12:36)*($('deep').checked?3:1)}:Number($('goal').value);
    next=await buildJoint(compiled,arts,items.map(i=>i.label),config,async(count,f)=>{
      if(ticket!==sequence)throw Error('이전 계산 중단');
      setCopy('running',()=>tr('공통 조각 탐색')+' · '+Math.min(99,Math.floor(f*100))+'% · '+pieceCount(count));
      await new Promise(r=>setTimeout(r,0));
      if(ticket!==sequence)throw Error('이전 계산 중단')
    });
    if(ticket!==sequence)return
  }else{
  for(let i=0;i<arts.length;i++){
    try{splitArt(compiled,arts[i],n)}
    catch(e){throw Error(items[i].label+' · '+e.message)}
    if(ticket!==sequence)return
  }
  next=buildShapes(compiled,arts,items.map(o=>o.label),n,pure);
  }
  const auto=$('autoFlow').checked&&items.length>1;
  stage.classList.remove('placing');
  bgArt=arts;
  mount({...next,names:items.map(displayName),...appearance(),auto,hover:$('hoverFlow').checked,hold:Number($('hold').value)});
  enable(true);
  const count=next.tiles.length;
  const solverName=()=>tr({graph:'Voronoi · 공유 경계',weld:'공통 영역 · 경계 보완',core:'공통 영역',exact:'합동 조각'}[next.solver]);
  setCopy('running',()=>'Rattle · '+(next.solid?(next.goal.auto?tr('자동')+' · ':'')+pieceCount(count):next.solver?solverName():sceneCount(items.length)));
  setCopy('explain',()=>{
    if(next.solid)return [pieceCount(count),tr('이동 · 회전만'),tr(next.metrics.length<2?'목표 모양을 추가해 보세요.':next.exact?'추출 윤곽 기준':'목표와 다른 부분은 입력 윤곽선을 켜서 비교하세요.')].join(' · ');
    if(next.solver){
      const parts=[pieceCount(count),solverName(),tr('이동 · 회전만')];
      if(next.solver==='graph')parts.push(tr('이음새 일치'));
      else if(next.solver!=='exact')parts.push(tr(next.goal.strict?'밀착 해를 찾지 못해 공통 영역을 사용했어요. 틈이 남을 수 있어요.':'틈이 남을 수 있어요.'));
      if(next.goal.k&&count>next.goal.k)parts.push(tr('분리된 원본 영역 수가 상한을 넘어요.'));
      return parts.join(' · ')
    }
    if(next.metrics){
      const low=Math.min(...next.metrics.map(m=>m.iou));
      return pieceCount(count)+' · '+tr('최저 일치율')+' '+low.toFixed(2)+'%'+(low+.001<next.goal*100?' · '+tr('목표 미달'):'')+(items.length===1?' · '+tr('다음 모양을 추가하세요.'):'')
    }
    return tr('처음부터 끝까지 {0}조각을 사용해요.',n)+' '+tr(items.length===1?'다음 모양을 추가하세요.':next.exact?'모든 장면이 이동과 회전만으로 맞아요.':pure?'조각의 모양을 고정하므로 틈이나 겹침이 생길 수 있어요.':'딱 맞는 조각은 회전하고 이동해요. 다른 모양은 윤곽도 바뀌어요.')
  });
  if(goal>0&&items.length>1)jump(Math.min(items.length-1,goal),$('addWord').disabled);
  renderStatus()
}
function setOrigin(entry){
  ++logoVersion;logo=entry.raw;originPreset=entry.preset;originSketch=entry.sketch;
  filename=entry.label+(typeof entry.raw==='string'?'.svg':'');
  $('strip').checked=!!entry.strip
}
function rebuild(stop=0){
  pendingStop=stop;
  if(!scenes.length)$('autoFlow').checked=false;
  return assembleUI()
}
function moveCard(from,to){
  if(from<0||to<0||from===to||to>scenes.length||from>scenes.length)return;
  const list=[originItem(),...scenes];list.splice(to,0,list.splice(from,1)[0]);
  setOrigin(list.shift());scenes=list;starter=false;rebuild(to)
}
$('backward').onclick=()=>moveCard(editIndex,editIndex-1);
$('forward').onclick=()=>moveCard(editIndex,editIndex+1);
$('remove').onclick=()=>{if(!editIndex)return;scenes.splice(editIndex-1,1);starter=false;rebuild(Math.min(editIndex,scenes.length))};
$('wipe').onclick=()=>{fileSerial++;starter=false;scenes=[];rebuild()};
$('spark').onclick=()=>{
  fileSerial++;starter=true;scenes=[gallery.at(-1)];setOrigin({label:'나비',preset:true,raw:sampleLogo});
  $('method').value='cut';$('budget').value='auto';$('palette').value='fixed';$('gaps').checked=false;$('autoFlow').checked=true;methodUI();rebuild()
};
$('tryStar').onclick=()=>{
  fileSerial++;starter=true;scenes=[gallery[2]];setOrigin({label:'나비',preset:true,raw:sampleLogo});
  $('method').value='cut';$('budget').value='auto';$('palette').value='fixed';$('limit').value='0';$('gaps').checked=false;$('autoFlow').checked=true;methodUI();rebuild()
};
$('blockSpring').onclick=()=>{
  ++fileSerial;starter=true;scenes=[{label:'봄 · 조각체',preset:true,raw:foldedType.spring}];
  setOrigin({label:'나비',preset:true,raw:foldedType.logo});$('method').value='cut';$('budget').value='auto';$('palette').value='fixed';
  $('gaps').checked=false;$('autoFlow').checked=true;methodUI();rebuild()
};
// Use the traced outline from the demo so this example also works on
// devices without Hangul fonts. The normal Text panel uses the user's font.
function springExample(){
  const outline='M548 665H73V436H548ZM170 514V587H451V514Z'+
    'M177 58H446V0H544V261H359V314H622V393H0V314H262V261H80V0H177Z'+
    'M178 132V184H446V132Z';
  return {label:'봄',preset:true,raw:shape(outline,'#ffd093','0 0 1000 1000')}
}
$('spring').onclick=()=>{
  ++fileSerial;starter=false;scenes=[springExample()];
  setOrigin({label:'나비',preset:true,raw:sampleLogo});$('method').value='cut';$('budget').value='auto';$('palette').value='fixed';
  $('gaps').checked=false;$('autoFlow').checked=true;methodUI();rebuild()
};
$('demoFlow').onclick=()=>{
  $('gaps').checked=false;
  fileSerial++;starter=true;scenes=gallery.slice(0,2);setOrigin({label:'나비',preset:true,raw:sampleLogo});$('budget').value='auto';
  $('method').value='cut';$('palette').value='fixed';methodUI();$('autoFlow').checked=true;rebuild()
};
async function validateEntry(entry){
  const art=await pictureFor(entry.raw,!!entry.strip);
  if(isRigidSolver())geometry(art,false);else splitArt(await machine(),art,(Number($('budget').value)||24));
  return entry
}
function appendScenes(entries){
  if(!entries.length)return;
  if(starter){scenes=[];starter=false}
  const index=scenes.length+1;
  scenes.push(...entries);return rebuild(index)
}
async function importScenes(files,replace=false,swapIndex=null){
  const serial=++fileSerial;
  if(!files.length)return;
  if(model?.flow){clearTimeout(timerID);looping=false}
  setCopy('running',()=>tr('모양을 읽고 있어요…'));
  const results=[],errors=[];
  for(const f of files){
    if(serial!==fileSerial)return;
    try{
      const item={raw:await readArtwork(f),label:keyname(f.name),strip:$('stripDest').checked};
      results.push(await validateEntry(item))
    }catch(e){errors.push(f.name+' · '+e.message)}
  }
  if(serial!==fileSerial||!freeMode)return;
  if(results.length){
    if(swapIndex!==null){
      if(swapIndex===0)setOrigin(results[0]);else scenes[swapIndex-1]=results[0];
      starter=false;await rebuild(swapIndex)
    }else if(replace&&results.length>1){
      setOrigin(results.shift());starter=false;scenes=results;await rebuild()
    }else await appendScenes(results)
  }
  if(!results.length){setCopy('running',()=>tr('입력 확인'));if(model?.flow)flowHUD()}
  if(errors.length)notice(errors.join(' / '))
}
$('append').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';importScenes(files)};
$('swap').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';importScenes(files,false,editIndex)};
$('swapLabel').addEventListener('click',()=>playFlow(false));
async function addLetters(e){
  e?.preventDefault();
  if($('addWord').disabled)return;
  const id=++fileSerial;
  $('addWord').disabled=true;setCopy('wordStatus',()=>tr('글자 윤곽을 읽고 있어요…'));
  notice('');
  try{
    const word=$('letters').value.trim();
    const mode=$('divideText').value;
    const words=(mode==='line'?word.split(/\r?\n/):mode==='char'?graphemes(word):[word]).filter(t=>t.trim());
    if(!words.length)throw Error('글자를 입력하세요.');
    const entries=[];
    for(let s of words)entries.push(await validateEntry({label:s,raw:wordArt(s,$('typeface').value)}));
    if(id!==fileSerial||!freeMode)return;
    $('autoFlow').checked=false;playFlow(false);
    setCopy('wordStatus',()=>tr('조각을 맞추고 있어요…'));
    await appendScenes(entries);
    if(id!==fileSerial)return;
    if(!ready){setCopy('wordStatus',dynamicWords.get('notice'));return}

    const total=entries.length;setCopy('wordStatus',()=>tr('“{0}” 추가 완료 · {1}',word,sceneCount(total)));
    if($('letters').value.trim()===word)$('letters').value='';
  }catch(e){setCopy('wordStatus',()=>messageFor(e.message));notice(e.message)}
  finally{$('addWord').disabled=false}
}
$('wordForm').onsubmit=addLetters;
$('wordForm').addEventListener('submit',e=>{if(!e.defaultPrevented)addLetters(e)});
$('addWord').onclick=addLetters;
$('letters').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey)addLetters(e)
};
$('asStart').onclick=async()=>{
  try{
    const s=$('letters').value.trim();
    setOrigin(await validateEntry({label:s,raw:wordArt(s,$('typeface').value)}));
    if(starter){starter=false;scenes=[]}
    await rebuild()
  }catch(e){notice(e.message)}
};
for(let button of $('inputTabs').children){
  button.onclick=()=>{
    flag('inputTabs','panel',button.dataset.panel);
    for(let p of $('inputPanels').children)p.hidden=p.id!==button.dataset.panel
  }
}
for(const item of gallery){
  const b=el('button',{type:'button',title:tr('{0} 추가',displayName(item))});
  b.append(el('img',{src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.raw),width:42,height:32,alt:''}),el('span',{textContent:displayName(item)}));
  b.onclick=async()=>{try{await appendScenes([await validateEntry(item)])}catch(e){notice(e.message)}};
  $('picker').append(b)
}
const pad=$('pad'),brush=pad.getContext('2d'),strokes=[];
let drawing=null;
function drawPad(){
  brush.clearRect(0,0,pad.width,pad.height);
  brush.lineCap='round';brush.lineJoin='round';brush.strokeStyle='#ff9a60';
  for(const {pts,size} of strokes){
    brush.beginPath();brush.lineWidth=size;brush.moveTo(...pts[0]);
    if(pts.length===1)brush.lineTo(pts[0][0]+.02,pts[0][1]);
    for(let j=1;j<pts.length;j++)brush.lineTo(...pts[j]);brush.stroke()
  }
}
function pointAt(e){const r=pad.getBoundingClientRect();return [(e.clientX-r.left)/r.width*pad.width,(e.clientY-r.top)/r.height*pad.height]}
pad.onpointerdown=e=>{
  if(drawing||e.button!==0)return;
  e.preventDefault();pad.setPointerCapture(e.pointerId);drawing={pts:[pointAt(e)],size:Number($('weight').value),id:e.pointerId};strokes.push(drawing);drawPad()
};
pad.onpointermove=e=>{if(drawing?.id===e.pointerId&&drawing){drawing.pts.push(pointAt(e));drawPad()}};
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=()=>{drawing=null};
$('erase').onclick=()=>{strokes.length=0;drawPad()};
$('undo').onclick=()=>{strokes.pop();drawPad()};
let sketchID=0;
$('addSketch').onclick=async()=>{
  if(!strokes.length){notice('빈칸에 먼저 모양을 그려 주세요.');return}
  const surface=document.createElement('canvas');surface.width=pad.width;surface.height=pad.height;
  surface.getContext('2d').drawImage(pad,0,0);
  try{
    await appendScenes([await validateEntry({label:'스케치 '+(++sketchID),sketch:sketchID,raw:{surface}})]);
    strokes.length=0;drawPad()
  }catch(e){notice(e.message)}
};
$('trace').onchange=()=>paint();
function methodUI(){
  const grid=$('method').value==='grid',joint=isRigidSolver();
  $('oldopts').hidden=!grid;$('newopts').hidden=grid||joint&&!isSolid()||['menuCut','allMenu','strictMenu'].includes($('method').value);
  $('jointstats').hidden=!joint;$('jointopts').hidden=$('method').value!=='joint';
  $('vopts').hidden=!isVoronoi();$('vtools').hidden=!isVoronoi()&&!isSolid();
  $('deep').parentNode.hidden=isSolid();
  setCopy('methodNote',()=>tr(isSolid()?'자동은 모든 윤곽을 채우는 배치 중 조각이 적은 쪽을 골라요. 곡선과 글자는 더 잘게 나뉠 수 있어요. 개수를 직접 지정하면 오차가 생길 수 있어요.':'같은 조각을 이동하고 회전해요. 이음새를 맞추면서 두 윤곽이 조금 달라질 수 있어요. 글자가 흐트러지면 자동 비교를 선택하세요.'));
  const opt=$('budget').querySelector('[value="auto"]');
  if(isSolid()&&opt.hidden)$('budget').value='auto';
  opt.hidden=!isSolid();
  if(opt.hidden&&$('budget').value==='auto')$('budget').value='24';
  $('solidOption').hidden=!isSolid();
  $('palette').querySelector('[value="source"]').hidden=isSolid();
  if(isSolid()&&['source','auto'].includes($('palette').value))$('palette').value='fixed';
  if(!isSolid()&&$('palette').value==='fixed')$('palette').value='source';
  $('sceneOption').hidden=!freeMode||joint&&!isSolid();
  if(joint&&!isSolid()&&$('palette').value==='scene')$('palette').value='source'
}
function buttonMethod(){
  const nav=!freeMode&&kind==='nav';
  const opt=$('method').querySelector('[value="menuCut"]');
  opt.hidden=opt.disabled=!nav;
  const all=$('method').querySelector('[value="allMenu"]');
  all.hidden=all.disabled=!nav;
  const strict=$('method').querySelector('[value="strictMenu"]');
  strict.hidden=strict.disabled=!nav;
  $('method').value=freeMode?'cut':nav?'menuCut':'fit';
  methodUI()
}
function setMode(mode){
  const flow=mode==='forms';
  if(flow&&!freeMode&&kind==='nav')$('budget').value='auto';
  freeMode=flow;++fileSerial;
  document.body.classList.toggle('free',flow);flag('modeTabs','mode',mode);
  $('forms').hidden=$('behavior').hidden=!flow;$('widgets').hidden=flow;
  $('sceneOption').hidden=!flow;$('source').multiple=flow;$('many').hidden=!flow;
  if(!flow&&$('palette').value==='scene')$('palette').value='source';
  else if(flow&&$('palette').value==='auto')$('palette').value='fixed';
  $('method').querySelector('[value="grid"]').disabled=flow;
  $('method').querySelector('[value="joint"]').disabled=!flow;
  for(let mode of ['cut','blend','voronoi'])$('method').querySelector('[value="'+mode+'"]').disabled=!flow;
  buttonMethod();
  pendingStop=null;editor();assembleUI()
}
for(const b of $('modeTabs').children)b.onclick=()=>setMode(b.dataset.mode);
$('autoFlow').onchange=()=>{if(model?.flow){model.auto=$('autoFlow').checked;playFlow(model.auto)}};
$('hoverFlow').onchange=()=>{if(model?.flow)model.hover=$('hoverFlow').checked};
$('hold').onchange=()=>{if(model?.flow){model.hold=Number($('hold').value);queueNext()}};
window.addEventListener('pagehide',()=>{workerIdle?.terminate();workerIdle=null});
const demo=params.get('demo')??(document.referrer.startsWith('https://news.hada.io/')?'menu':'');
const demoRoot='https://dbwls99706.github.io/flutter-inlay/';
$('menuExample').onclick=()=>{
  if(!savedConfigs.nav.some(e=>e.titleKey))configureDemo();
  else {kind='nav';setMode('widgets')}
};
function configureDemo(){
  kind='nav';
  savedConfigs.nav=[
    ['작업','편집기',demoRoot],
    ['재생','SVG 보기',demoRoot+'motion.svg'],
    ['코드','코드 예제',demoRoot+'npm/']
  ].map(([icon,titleKey,url],panel)=>({...pickConfig(icon),titleKey,url,panel,localLink:url.endsWith('/')?url:null}));
  $('axis').value='row';
  setMode('widgets')
}
if(demo==='menu'||demo==='cloud'){
  if(demo==='cloud'){logo=cloudLogo;filename='구름.svg'}
  configureDemo()
}
else{
  warmSolid();
  if(demo==='spring'){scenes=[springExample()];starter=false}
  setMode('forms')
}
let faceID=0;
$('fontFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;e.target.value='';
  try{
    const id='LocalFont'+(++faceID),font=new FontFace(id,await f.arrayBuffer(),{weight:'900'});
    await font.load();document.fonts.add(font);
    $('typeface').append(el('option',{value:id,textContent:f.name.replace(/\.[^.]+$/,'')}));
    $('typeface').value=id;notice('')
  }catch{notice('글꼴을 열 수 없어요. TTF, OTF, WOFF 파일을 확인하세요.')}
}
