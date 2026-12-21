// Bind only the original markup. Never translate a user's files, text,
// button labels, or fonts, even when a name happens to match a UI label.
const languageKey='flutter-inlay.lang';
const params=new URLSearchParams(location.search);
const languageButton=$('language');
const initialStage=$('live').cloneNode(true);
const staticWords=[],dynamicWords=new Map();
function initialLanguage(){
  let saved;
  try{saved=localStorage.getItem(languageKey)}catch{}
  return [params.get('lang'),saved].find(s=>s==='en'||s==='ko')||
    (/^ko(?:-|$)/i.test(navigator.language)?'ko':'en')
}
function bindWords(root){
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let node=walk.nextNode();node;node=walk.nextNode()){
    if(node.parentElement.closest('script,style,pre,[translate="no"]'))continue;
    const source=node.data,key=source.trim();
    if(Object.hasOwn(playerWords.en,key))staticWords.push(()=>{node.data=source.replace(key,()=>tr(key))})
  }
  for(const a of ['aria-label','placeholder','title','content']){
    for(const el of root.querySelectorAll('['+a+']')){
      const key=el.getAttribute(a);
      if(Object.hasOwn(playerWords.en,key))staticWords.push(()=>el.setAttribute(a,tr(key)))
    }
  }
}
function setCopy(id,make){
  dynamicWords.set(id,make);
  $(id).textContent=make()
}
function messageFor(raw){
  if(!raw||document.documentElement.lang==='ko')return raw;
  // Keep solver messages stable across worker boundaries. Localize only at
  // display time, keeping any file names before the last separator intact.
  const suffix=' 이전 결과를 표시하고 있어요.';
  if(raw.endsWith(suffix))return messageFor(raw.slice(0,-suffix.length))+tr(suffix);
  return raw.split(' / ').map(part=>{
    const boundary=part.lastIndexOf(' · '),tail=part.slice(boundary<0?0:boundary+3);
    const number=tail.match(/\d+/),pattern=tail.replace(/\d+/,'{0}');
    const msg=number&&Object.hasOwn(playerWords.en,pattern)?tr(pattern,number[0]):tr(tail);
    if(boundary<0)return msg;
    const prefix=part.slice(0,boundary),button=prefix.match(/^(\d+)번 버튼$/);
    return button?tr('{0}번 버튼 · {1}',button[1],msg):prefix+' · '+msg
  }).join(' / ')
}
function applyLanguage(lang,save=false){
  document.documentElement.lang=lang;
  if(save){
    try{localStorage.setItem(languageKey,lang)}catch{}
    try{
      const url=new URL(location.href);
      url.searchParams.set('lang',lang);
      history.replaceState(history.state,'',url)
    }catch{}
  }
  languageButton.lang=lang==='ko'?'en':'ko';
  languageButton.textContent=lang==='ko'?'English':'한국어';
  languageButton.title=lang==='ko'?'Switch to English':'한국어로 보기';
  for(const node of document.querySelectorAll('.sdkLink,.sdkFooter')){
    const url=new URL(node.href);url.searchParams.set('lang',lang);node.href=url.href
  }
  for(const update of staticWords)update();
  for(const [id,make] of dynamicWords)$(id).textContent=make()
}
function sceneCount(n){return n===1?tr('1개 장면'):tr('{0}개 장면',n)}
function displayName(item){
  if(item.preset)return tr(item.label);
  if(item.sketch)return tr('스케치 {0}',item.sketch);
  return item.label
}
function showFilename(){
  const first=originItem();
  $('filename').textContent=first.preset||first.sketch?displayName(first)+(filename.endsWith('.svg')?'.svg':''):filename
}
function localizeStudio(){
  for(const b of $('samples').children){
    const name=tr(examples[+b.dataset.index][0]);
    b.title=name;b.setAttribute('aria-label',name)
  }
  for(const [j,b] of Array.from($('picker').children).entries()){
    const name=tr(gallery[j].label);
    b.title=tr('{0} 추가',name);b.querySelector('span').textContent=name
  }
  showFilename();resolveBackground();editor();
  if(!model)return;
  $('count').textContent=pieceCount(model.tiles.length);
  if(model.flow){
    const items=[originItem(),...scenes];
    if(ready&&items.length===model.names.length){
      model.names=items.map(displayName);
      $('vscore').lastModel=null;
      for(const [i,name] of model.names.entries()){
        const card=$('track').children[i],dot=$('dots').children[i];
        card.title=name;card.querySelector('small').textContent=name;
        dot.title=name;dot.setAttribute('aria-label',tr('{0} 보기',name))
      }
    }
  }else if(ready){
    refreshLinks()
  }
  statusUI()
}
bindWords(document);
bindWords(initialStage);
applyLanguage(initialLanguage());
languageButton.onclick=()=>{
  applyLanguage(document.documentElement.lang==='ko'?'en':'ko',true);
  localizeStudio()
};
