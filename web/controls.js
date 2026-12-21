// Studio-only controls. Exported widgets keep their own small player.
(()=>{
  const icons={
    layers:'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    examples:'M4 5h16v14H4zM4 10h16m-9 0v9',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    upload:'M12 16V3M6 9l6-6 6 6M4 15v5h16v-5',
    movie:'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m-4 4h4m10-4h4m-4 4h4',
    image:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M15 8.5h.1',
    code:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
    type:'M4 8V5h16v3M12 5v14m-4 0h8',
    draw:'M16 4l4 4M4 16l-1 5 5-1L21 7l-4-4z',
    shapes:'M7 2l5 8H2zM14 5h7v7h-7zM13 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0z',
    palette:'M21 12a9 9 0 1 0-10 9c5 .8 1-3.3 3-5 1.5-1.3 7 1.5 7-4zM7 10h.4M11 7h.4M16 9h.4M7 15h.4',
    wand:'M4 20l-1-1L15 7l2 2L5 21zM11 11l2 2M18 2v4m-2-2h4M6 3v5M3.5 5.5h5M18 14v6m-3-3h6',
    stack:'M4 5h16v10H4zM7 19h10M10 9l4 1-4 1z',
    undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
    redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
    swap:'M3 8h17l-4-4m5 12H4l4 4',
    trash:'M3 6h18M6 6l1 15h10l1-15m-9 0V3h6v3m-5 4v7m4-7v7',
    plus:'M5 12h14M12 5v14',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    git:'M9 21v-3c-3 .7-4.5-.7-5-2.4m11 5.4v-3.3c0-1-.2-1.5-.7-2 3.5-.5 6.2-2 6.2-6 0-1.4-.5-2.7-1.4-3.6.2-1.2.2-2.3-.4-3.6-1.2 0-2.6.6-4 1.5a13 13 0 0 0-5.4 0c-1.4-.9-2.8-1.5-4-1.5-.6 1.3-.6 2.4-.4 3.6a5.3 5.3 0 0 0-1.4 3.6c0 4 2.7 5.5 6.2 6-.5.5-.7 1-.7 2V21'
  };
  for(const node of document.querySelectorAll('[data-icon]')){
    const d=icons[node.dataset.icon];
    if(d)node.insertAdjacentHTML('afterbegin','<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>')
  }
  for(const el of document.querySelectorAll('input,textarea,select')){
    if(!el.name)el.name=el.id;
    if(!el.autocomplete)el.autocomplete='off'
  }
  for(const b of $('samples').children){
    const [name,svg]=examples[+b.dataset.index];
    b.setAttribute('aria-label',tr(name));b.title=tr(name);
    const pic=document.createElement('img');pic.width=30;pic.height=25;pic.alt='';
    pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    b.replaceChildren(pic)
  }
  const menus=Array.from(document.querySelectorAll('details.fly'));
  const closeMenus=except=>menus.forEach(d=>{if(d!==except)d.open=false});
  document.addEventListener('click',e=>{
    const outer=e.target.closest('details.fly');
    closeMenus(e.target.closest('button')?null:outer)
  });
  document.addEventListener('focusin',e=>closeMenus(e.target.closest('details.fly')));
  const toast=$('toast');
  let timeout;
  function message(s){
    clearTimeout(timeout);setCopy('toast',()=>messageFor(s));toast.hidden=false;
    timeout=setTimeout(()=>{toast.hidden=true},2800)
  }
  function toggleZoom(){
    const z=document.body.classList.toggle('zoom'),btn=$('expand');
    btn.setAttribute('aria-pressed',String(z));
    btn.title=tr(z?'확대 종료 (Esc)':'미리보기 확대');
    btn.setAttribute('aria-label',btn.title);
    for(let n of document.querySelectorAll('header,aside,footer,#forms,.skip'))n.inert=z;
    if(model){
      const ratio=Math.max(1,Math.min(2,canvas.clientWidth*(window.devicePixelRatio||1)/model.width));
      if(canvas.clientWidth){
        canvas.width=Math.round(ratio*model.width);canvas.height=Math.round(ratio*model.height);
        paint()
      }
    }
  }
  $('expand').onclick=toggleZoom;
  $('feed').onclick=()=>{if(model?.menu&&!state)$('start').click()};
  $('addScene').onclick=()=>{
    const panel=$('addPanel');
    panel.scrollIntoView?.({block:'nearest'});
    const visible=Array.from($('inputPanels').children).find(p=>!p.hidden);
    if(visible.id==='files')$('append').click();
    else visible.querySelector('textarea,button,input')?.focus()
  };
  $('animated').onclick=()=>{
    try{
      download(animatedSvg(),'image/svg+xml;charset=utf-8','_motion.svg')
    }catch(e){message(e.message)}
  };
  const undo=[],redo=[];
  let last=null,applying=false;
  const snapshot=()=>({items:[originItem(),...scenes],starter,index:editIndex,method:$('method').value,
    budget:$('budget').value,palette:$('palette').value,gaps:$('gaps').checked,auto:$('autoFlow').checked});
  const same=(a,b)=>a.items.length===b.items.length&&a.items.every((v,i)=>{
    const p=b.items[i];return v.raw===p.raw&&v.label===p.label&&!!p.strip===!!v.strip
  });
  function sync(){
    $('revert').disabled=!undo.length||applying;
    $('restore').disabled=!redo.length||applying
  }
  window.studioReady=()=>{
    const can=!!(ready&&model?.flow&&model.solid&&model.names.length>1);
    $('animated').disabled=!can;
    setCopy('exportHelp',()=>tr(can?'SVG에 원본 무늬를 PNG로 포함할 수 있어요.':'애니메이션 SVG는 자유 변신에서 이동과 회전을 선택하고 모양을 2개 이상 넣어 주세요.'));
    if(!ready||!model?.flow)return;
    const now=snapshot();
    if(last&&!applying&&!same(now,last)){
      undo.push(last);if(undo.length>14)undo.shift();redo.length=0
    }
    last=now;sync()
  };
  async function recall(src,dst){
    if(!src.length||applying||!freeMode)return;
    applying=true;sync();fileSerial++;
    dst.push(snapshot());
    const target=src.pop();
    const [first,...other]=target.items;
    scenes=other;setOrigin(first);starter=target.starter;
    $('method').value=target.method;methodUI();$('budget').value=target.budget;
    $('palette').value=target.palette;$('gaps').checked=target.gaps;$('autoFlow').checked=target.auto;
    try{await rebuild(Math.min(target.index,scenes.length))}
    finally{applying=false;sync()}
  }
  $('revert').onclick=()=>recall(undo,redo);$('restore').onclick=()=>recall(redo,undo);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(document.body.classList.contains('zoom')){toggleZoom();return}
      if(model?.menu&&state&&stage.contains(e.target)){switchState(0);$('fold').focus({preventScroll:true});return}
      const m=menus.find(m=>m.open);if(m){m.open=false;m.querySelector('summary').focus()}
      return
    }
    if(!freeMode||e.isComposing||e.defaultPrevented||e.target.closest?.('textarea,input,select,[contenteditable]'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
      e.preventDefault();(e.shiftKey?$('restore'):$('revert')).click()
    }else if(e.code==='Space'&&!e.target.closest?.('button,a,summary')){
      e.preventDefault();$('cycle').click()
    }
  });
})();
