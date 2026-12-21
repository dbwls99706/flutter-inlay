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
    assert.deepEqual(groups,[4,3,4]);
    const {width,height,miss,spill,sourceOverlap,menuOverlap}=m.windows;
    assert([miss,spill,sourceOverlap,menuOverlap].every(v=>v<1e-7));
    // Independent area conservation and pairwise separating axes.
    for(const j of [0,1]){
      const rings=m.tiles.map(t=>{
        const [x,y,r]=t[4][j],c=Math.cos(r*Math.PI/2),s=Math.sin(r*Math.PI/2);
        return t[5][0][0].map(([a,b])=>[x+a*c-b*s,y+a*s+b*c])
      });
      let sum=0;
      for(const [i,g] of rings.entries()){
        const edges=g=>g.map(([x,y],k)=>[x,y,...g[(k+1)%g.length]]);
        for(const [x,y,u,v] of edges(g)){
          sum+=(x*v-y*u)/2;
          if(!j)assert(Math.abs(x-480)<=width/2+1e-8&&Math.abs(y-235)<=height/2+1e-8)
        }
        for(const h of rings.slice(i+1)){
          assert([...edges(g),...edges(h)].some(([x,y,u,v])=>{
            const f=([a,b])=>(u-x)*b-(v-y)*a,A=g.map(f),B=h.map(f);
            return Math.max(...A)<=Math.min(...B)+1e-7||Math.max(...B)<=Math.min(...A)+1e-7
          }),'overlapping windows')
        }
      }
      assert(Math.abs(sum-width*height)<1e-6)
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
    for(const custom of [false,'Cloud','Leaf','Star']){
      if(custom){
        const raw=fs.readFileSync('examples/'+custom+'.svg','utf8');
        await w.loadLogo({name:custom+'.svg',size:raw.length,text:async()=>raw});
        const saved=Buffer.from(w.eval('model.texture').split(',')[1],'base64').toString();
        assert(saved.includes(raw.match(/ d="([^"]+)"/)[1]));
      }
      exercise(studio,true,custom);
      const standalone=boot(downloads.pop());
      try{exercise(standalone,false,custom)}finally{standalone.w.close()}
    }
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
