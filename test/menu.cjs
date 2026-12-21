// Exercise the packed editor and exported widget without network requests.
const assert=require('node:assert/strict'),fs=require('fs'),boot=require('./studio.cjs');
const entry='https://dbwls99706.github.io/flutter-inlay/?lang=ko&demo=menu';
function exercise({w,$,errors,downloads},studio,custom){
  const calls=[];
  w.open=(...args)=>calls.push(args);
  const m=w.eval('model');
  assert(m.menu&&m.rigid&&m.exact);
  assert(!$('start').hidden&&$('targetBtns').hidden);
  const groups=[0,0,0];
  for(const piece of m.tiles){
    groups[piece[4][1][3]]++;
    if(custom){assert.equal(piece[5].length,1);continue}
    const [source,dest]=piece[5];
    assert.equal(source.length,1);
    for(const [i,[x,y]] of source[0].entries()){
      const [u,v]=dest[0][i];
      assert(Math.hypot(x-u,y-v)<.00001)
    }
  }
  if(custom){
    assert(groups.every(n=>n>0));
    assert(m.metrics.every(v=>v.iou>99.999999&&v.overlap<1e-6))
  }else assert.deepEqual(groups,[8,8,8]);
  const toggle=$('menuToggle');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert($('start').hidden&&!$('targetBtns').hidden);
  if(studio){
    const tabs=$('menuPages').children;
    for(const [i,button] of Array.from($('targetBtns').children).entries()){
      assert(!button.hasAttribute('title'));
      button.click();
      assert(!$('menuDeck').hidden);
      assert.equal(tabs[i].getAttribute('aria-pressed'),'true');
      assert(!$('menuContent').children[i].hidden);
      $('menuBack').click();
      assert($('menuDeck').hidden&&!$('targetBtns').hidden);
    }
    $('targetBtns').firstElementChild.click();
    tabs[1].click();$('previewPlay').click();$('saveMenuSVG').click();
    assert.equal(downloads.pop().match(/<animateTransform/g).length,2*m.tiles.length);
    tabs[2].click();$('getWidget').click();
    assert(!$('menuCode').hidden);
  }
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert(!$('start').hidden&&$('targetBtns').hidden);
  assert.deepEqual(calls,[]);
  assert.deepEqual(errors,[])
}
async function run(){
  const studio=boot(fs.readFileSync('docs/index.html','utf8'),{url:entry,locale:'en'});
  const {w,d,$,wait,downloads,errors}=studio;
  try{
    await wait();
    assert.equal($('count').textContent,'24조각');
    for(const custom of [false,true]){
      if(custom){
        const raw=fs.readFileSync('examples/Star.svg','utf8');
        await w.loadLogo({name:'Star.svg',size:raw.length,text:async()=>raw});
      }
      exercise(studio,true,custom);
      const standalone=boot(downloads.pop());
      try{exercise(standalone,false,custom)}finally{standalone.w.close()}
    }
    const url=d.querySelector('.editor input[placeholder="https://…"]');
    url.value='#custom';url.oninput();
    $('language').click();
    assert.equal($('targetBtns').firstElementChild.getAttribute('aria-label'),'Editor');
    $('start').click();$('targetBtns').firstElementChild.click();
    assert.equal(w.location.hash,'#custom');
    assert($('menuDeck').hidden);
    d.querySelector('[data-mode=forms]').click();await wait();
    assert(w.eval('model.flow&&model.solid&&model.goal.auto'));
    assert.equal($('budget').value,'auto');
    assert.deepEqual(errors,[]);
    console.log('PASS rigid logo upload, inline menu, toggle, SVG, widget, language and editor')
  }finally{w.close()}
}
const hold=setInterval(()=>{},1000);
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearInterval(hold));
