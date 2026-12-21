// Exercise the packed editor and exported widget without network requests.
const assert=require('node:assert/strict'),fs=require('fs'),boot=require('./studio.cjs');
const entry='https://dbwls99706.github.io/flutter-inlay/?lang=ko&demo=menu';
function exercise({w,$,errors,downloads},studio,custom){
  const calls=[];
  w.open=(...args)=>calls.push(args);
  const m=w.eval('model');
  assert(m.menu&&m.rigid&&(custom?m.adaptive:m.exact));
  assert(!$('start').hidden&&$('targetBtns').hidden);
  const groups=[0,0,0];
  for(const piece of m.tiles){
    const [x,y,r,slot]=piece[4][1];
    assert(Number.isInteger(slot)&&slot>=0&&slot<3);
    groups[slot]++;
    if(custom){assert.equal(piece[5].length,1);continue}
    const [source,dest]=piece[5];
    assert.equal(source.length,1);
    for(const [i,[x,y]] of source[0].entries()){
      const [u,v]=dest[0][i];
      assert(Math.hypot(x-u,y-v)<.00001)
    }
  }
  if(custom){
    assert.deepEqual(groups,Array.from(m.counts));
    assert(groups.every(n=>n>0));
    assert.equal(groups.reduce((a,b)=>a+b,0),m.tiles.length);
    assert(m.windows.every(v=>v.iou>99.999999&&v.overlap<1e-6&&v.miss<1e-6&&v.spill<1e-6));
    assert(m.fit.length===3&&m.fit.every(v=>v>98&&v<=100));
    for(const piece of m.tiles){
      const [x,y,r,slot]=piece[4][1];
      const [u,v,w,h]=m.buttonsXY[slot],a=r*Math.PI/2;
      for(const ring of piece[5][0])for(const [dx,dy] of ring){
        assert(Math.abs(x-u+dx*Math.cos(a)-dy*Math.sin(a))<=w/2+1e-6);
        assert(Math.abs(y-v+dx*Math.sin(a)+dy*Math.cos(a))<=h/2+1e-6)
      }
    }
    if(custom==='Cloud')assert(m.tiles.length<150);
    if(custom==='Compass')assert(m.tiles.length<330);
    if(studio){
      const atlas=w.eval('menuSprites(model,textureImage)');
      assert.equal(atlas.items.length,m.tiles.length);
      assert.equal(w.eval('menuSprites(model,textureImage)'),atlas);
      assert(atlas.items.every(p=>p.x>=0&&p.y>=0&&p.x+p.w<=atlas.pic.width&&p.y+p.h<=atlas.pic.height));
      if(custom==='Cloud'||custom==='Compass')assert(m.rowSavings>0)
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
      assert(!svg.includes('data-slot="3"'));
      assert.equal(svg.match(/data-slot="[012]"/g).length,m.tiles.length);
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
      assert(m.adaptive&&m.counts.reduce((x,y)=>x+y)===m.tiles.length&&m.windows.every(x=>x.iou>99.999999));
      assert(m.fit.every(v=>name==='thin'?v>95:v>64&&v<66));
      console.log(name,m.tiles.length,m.fit)
    }
    const star=fs.readFileSync('examples/Star.svg','utf8');
    await w.loadLogo({name:'Star.svg',size:star.length,text:async()=>star});
    assert(!$('menuLayouts'));
    assert(w.eval('model.adaptive&&model.counts.length===3&&Math.min(...model.fit)>98'));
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
