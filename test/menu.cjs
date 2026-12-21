// Exercise the real packed editor and the exported widget without making network requests.
const assert=require('node:assert/strict'),fs=require('fs'),boot=require('./studio.cjs');
const root='https://dbwls99706.github.io/flutter-inlay/';
const entry=root+'?lang=ko&demo=menu';
const expected=[root+'?lang=ko',root+'motion.svg',root+'npm/?lang=ko'];
function exercise({w,$,errors},urls){
  const calls=[];
  w.open=(...args)=>calls.push(args);
  const m=w.eval('model');
  assert(m.menu&&m.rigid&&m.exact);
  assert.equal(m.tiles.length,24);
  assert(!$('start').hidden&&$('targetBtns').hidden);
  const groups=[0,0,0];
  for(const piece of m.tiles){
    groups[piece[4][1][3]]++;
    const [source,dest]=piece[5];
    assert.equal(source.length,1);
    for(const [i,[x,y]] of source[0].entries()){
      const [u,v]=dest[0][i];
      assert(Math.hypot(x-u,y-v)<.00001)
    }
  }
  assert.deepEqual(groups,[8,8,8]);
  $('start').click();
  assert($('start').hidden&&!$('targetBtns').hidden);
  for(const button of $('targetBtns').children)button.click();
  assert.deepEqual(calls,urls.map(url=>[url,'_blank','noopener,noreferrer']));
  $('fold').click();
  assert(!$('start').hidden&&$('targetBtns').hidden);
  assert.deepEqual(errors,[])
}
async function run(){
  const studio=boot(fs.readFileSync('docs/index.html','utf8'),{url:entry,locale:'en'});
  const {w,d,$,wait,downloads,errors}=studio;
  try{
    await wait();
    assert.equal($('count').textContent,'24조각');
    exercise(studio,expected);
    $('save').click();
    const standalone=boot(downloads.pop());
    try{exercise(standalone,expected)}finally{standalone.w.close()}
    const url=d.querySelector('.editor input[placeholder="https://…"]');
    url.value='https://example.org/custom';url.oninput();
    $('language').click();
    assert.equal($('targetBtns').firstElementChild.title,'Editor');
    exercise(studio,[url.value,expected[1],root+'npm/?lang=en']);
    d.querySelector('[data-mode=forms]').click();await wait();
    assert(w.eval('model.flow&&model.solid&&model.goal.auto'));
    assert.equal($('budget').value,'auto');
    assert.deepEqual(errors,[]);
    console.log('PASS menu entry, three rigid icons, actions, fold, export, language and editor')
  }finally{w.close()}
}
const hold=setInterval(()=>{},1000);
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearInterval(hold));
