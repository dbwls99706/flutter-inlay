// Studio previews stay in the current document. No uploaded SVG markup or
// user-supplied URL is ever embedded in the panel DOM.
const menuPanels=(()=>{
  const shell=$('stageShell'),deck=el('section',{id:'menuDeck',hidden:true});
  deck.innerHTML=`<div class="deckNav"><button id="menuBack" type="button">←</button>
    <div id="menuPages"></div></div>
    <div id="menuContent">
      <section id="menuEdit" hidden>
        <div id="menuSamples"></div>
        <button id="replaceMenuLogo" type="button"></button>
        <button id="fullEditor" type="button"></button>
      </section>
      <section id="menuView" hidden>
        <img id="menuPreview" alt="" width="960" height="470">
        <div><button id="previewPlay" type="button"></button><button id="saveMenuSVG" type="button"></button></div>
      </section>
      <section id="menuCode" hidden>
        <pre tabindex="0"><code id="menuSnippet" translate="no"></code></pre>
        <div><button type="button" id="copyMenuCode"></button><button type="button" id="getWidget"></button></div>
        <span id="menuCopyState" role="status"></span>
      </section>
    </div>`;
  shell.append(deck);
  const panels=Array.from($('menuContent').children),pages=panels.map((p,i)=>{
    const b=el('button',{type:'button'});
    b.setAttribute('aria-controls',p.id);b.onclick=()=>open(i);$('menuPages').append(b);return b
  });
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  let page=-1,src='',playing=false;
  function animate(node,reverse=false){
    node.getAnimations?.().forEach(a=>a.cancel());
    if(reduced())return;
    const frames=node===stage?[{opacity:0},{opacity:1}]:
      [{opacity:0,transform:'translateY('+(reverse?-9:9)+'px)'},{opacity:1,transform:'translateY(0)'}];
    node.animate?.(frames,
      {duration:240,easing:'cubic-bezier(.2,.75,.2,1)'})
  }
  function release(){
    if(src)URL.revokeObjectURL(src);
    src='';$('menuPreview').removeAttribute('src')
  }
  function preview(play){
    release();
    playing=play&&model.rigid;
    const content=playing?animatedSvg():vector();
    src=URL.createObjectURL(new Blob([content],{type:'image/svg+xml'}));
    $('menuPreview').src=src;
    $('previewPlay').hidden=!model.rigid;
    $('previewPlay').textContent=tr(playing?'정지':'재생')
  }
  function localize(){
    if(page<0)return;
    $('menuBack').setAttribute('aria-label',tr('메뉴로 돌아가기'));
    pages.forEach((b,i)=>{
      const entry=model.buttons.find(e=>e.panel===i);
      b.hidden=!entry;b.textContent=entry?.label||''
    });
    for(const [id,label] of Object.entries({replaceMenuLogo:'내 SVG로 바꾸기',fullEditor:'자유 변신 편집기',getWidget:'HTML 위젯 저장',
      copyMenuCode:'코드 복사',saveMenuSVG:'SVG 저장',previewPlay:playing?'정지':'재생'}))$(id).textContent=tr(label);
    $('menuSnippet').textContent='<iframe src="./menu.html"\n  title="'+tr('로고 메뉴')+'"\n  style="width:100%;border:0;\n         height:calc(49vw + 158px)">\n</iframe>';
    $('menuCopyState').textContent='';
    $('menuSamples').replaceChildren();
    for(const i of [0,examples.length-1,1,3,4]){
      const [name,raw]=examples[i];
      const b=el('button',{type:'button'});
      b.setAttribute('aria-label',tr(name));b.setAttribute('aria-pressed',String(logo===raw));
      b.append(el('img',{alt:'',width:44,height:44,src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(raw)}));
      b.onclick=()=>{close(false);$('samples').children[i].click();$('menuToggle').focus({preventScroll:true})};
      $('menuSamples').append(b)
    }
  }
  function open(i){
    const prev=page;
    page=i;selected=model.buttons.findIndex(e=>e.panel===i);stage.inert=true;stage.setAttribute('aria-hidden','true');
    deck.hidden=false;shell.classList.add('viewing');
    panels.forEach((p,j)=>{p.hidden=i!==j;pages[j].setAttribute('aria-pressed',String(i===j))});
    if(i!==1)release();
    localize();statusUI();
    animate(prev<0?deck:panels[i],i<prev);
    pages[i].focus({preventScroll:true});
    if(i===1)preview(!reduced())
  }
  function close(focus=true){
    if(page<0)return;
    const old=selected;page=-1;selected=-1;release();
    deck.hidden=true;stage.inert=false;stage.removeAttribute('aria-hidden');shell.classList.remove('viewing');
    if(focus){
      statusUI();paint();animate(stage,true);
      $('targetBtns').children[old]?.focus({preventScroll:true})
    }
  }
  $('menuBack').onclick=()=>close();
  $('replaceMenuLogo').onclick=()=>$('source').click();
  $('fullEditor').onclick=()=>{close(false);setMode('forms');document.querySelector('[data-mode=forms]').focus({preventScroll:true})};
  $('previewPlay').onclick=()=>preview(!playing);
  $('saveMenuSVG').onclick=()=>download(model.rigid?animatedSvg():vector(),'image/svg+xml;charset=utf-8','_menu.svg');
  $('getWidget').onclick=()=>download(widget(),'text/html;charset=utf-8','.html','menu.html');
  $('copyMenuCode').onclick=async()=>{
    try{
      await navigator.clipboard.writeText($('menuSnippet').textContent);
      $('menuCopyState').textContent=tr('복사했어요.')
    }catch{
      const range=document.createRange();range.selectNodeContents($('menuSnippet'));
      const s=window.getSelection();s.removeAllRanges();s.addRange(range);
      $('menuCopyState').textContent=tr('선택한 코드를 복사하세요.')
    }
  };
  return {open,close,localize,active:()=>page>=0,restyle:()=>{if(page===1)preview(playing)}}
})();
