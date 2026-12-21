// Exercise the packed editor and exported widget without network requests.
const assert=require('node:assert/strict'),fs=require('fs'),boot=require('./studio.cjs');
const entry='https://dbwls99706.github.io/flutter-inlay/?lang=ko&demo=menu';
function exercise({w,$,errors,downloads},studio,custom){
  const calls=[];
  w.open=(...args)=>calls.push(args);
  const m=w.eval('model');
  assert(m.menu&&m.rigid&&(custom?m.adaptive:m.exact));
  assert(!$('start').hidden&&$('targetBtns').hidden);
  const groups=m.stencil?[0,0,0,0]:[0,0,0];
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
    assert(m.stencil);
    assert.equal(groups[3],1);
    assert(groups.slice(0,3).every(n=>n>0));
    assert.equal(m.windows.length,4);
    assert(m.windows.every(v=>v.iou>99.999999&&v.overlap<1e-6));
    assert(m.fit.length===3&&m.fit.every(v=>v>99&&v<=100));
    // Every cut has an identical, opposite-winding hole in the frame.
    const [frame,...cuts]=m.tiles;
    assert.equal(frame[5][0].length,cuts.length+1);
    for(const [i,tile] of cuts.entries()){
      const [x,y]=tile[4][0],hole=frame[5][0][i+1];
      assert.equal(tile[5][0][0].length,hole.length);
      for(const [j,[u,v]] of tile[5][0][0].entries()){
        const [a,b]=hole[hole.length-j-1];
        assert(Math.hypot(a+480-x-u,b+235-y-v)<1e-7)
      }
    }
    assert.match(m.texture,/^data:image\/svg\+xml;base64,/);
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
    const svg=downloads.pop();
    assert.equal(svg.match(/<animateTransform/g).length,2*m.tiles.length);
    if(custom){
      assert(svg.includes(m.texture));
      assert.equal(svg.match(/<clipPath /g).length,m.tiles.length);
      assert(!/<animateTransform[^>]+type="(scale|skewX|skewY)"/.test(svg))
    }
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
    const counts=new Set();
    for(const custom of [false,'Cloud','Compass','Leaf','Star']){
      if(custom){
        const raw=fs.readFileSync('examples/'+custom+'.svg','utf8');
        await w.loadLogo({name:custom+'.svg',size:raw.length,text:async()=>raw});
        counts.add(w.eval('model.tiles.length'));
        console.log(custom,w.eval('model.tiles.length'),w.eval('model.fit'));
        const saved=Buffer.from(w.eval('model.texture').split(',')[1],'base64').toString();
        assert(saved.includes(raw.match(/ d="([^"]+)"/)[1]));
      }
      exercise(studio,true,custom);
      const standalone=boot(downloads.pop());
      try{exercise(standalone,false,custom)}finally{standalone.w.close()}
    }
    assert(counts.size>1);
    for(const [name,body] of [
      ['thin','<circle cx="50" cy="50" r="46" fill="none" stroke="black" stroke-width="3"/>'],
      ['faded','<g opacity=".65"><circle cx="40" cy="40" r="40"/></g>']
    ]){
      const raw='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-25 -10 150 112">'+body+'</svg>';
      await w.loadLogo({name:name+'.svg',size:raw.length,text:async()=>raw});
      const m=w.eval('model');
      assert(m.stencil&&m.tiles.length<40&&m.windows.every(x=>x.iou>99.999999));
      assert(m.fit.every(v=>name==='thin'?v>99:v>64&&v<66));
      console.log(name,m.tiles.length,m.fit)
    }
    const star=fs.readFileSync('examples/Star.svg','utf8');
    await w.loadLogo({name:'Star.svg',size:star.length,text:async()=>star});
    $('menuLayouts').lastElementChild.click();await wait();
    assert(w.eval('model.adaptive&&!model.stencil&&model.windows.every(v=>v.iou>99.999999)&&Math.min(...model.fit)>98'));
    $('menuToggle').click();
    $('method').value='strictMenu';$('method').onchange();await wait();
    assert(w.eval('model.rigid&&model.exact&&model.metrics.every(v=>v.iou>99.999999&&v.overlap<1e-6)'));
    $('method').value='menuCut';$('method').onchange();await wait();
    assert(w.eval('model.adaptive'));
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
