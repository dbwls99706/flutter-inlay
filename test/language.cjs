// Exercise the packed editor, the exported player and both storage policies.
const assert=require('node:assert/strict'),fs=require('node:fs'),boot=require('./studio.cjs');
const html=fs.readFileSync('Flutter_Inlay.html','utf8');
const root='https://studio.example/';
async function check(options,lang){
  const env=boot(html,options);
  try{
    await env.wait();
    assert.equal(env.d.documentElement.lang,lang);
    assert.equal(env.$('language').textContent,lang==='en'?'한국어':'English');
    return env
  }catch(e){env.w.close();throw e}
}
async function run(){
  for(const [settings,lang] of [
    [{locale:'en-US'},'en'],[{locale:'fr-FR',blockStorage:true},'en'],
    [{locale:'ko-KR'},'ko'],[{locale:'en',saved:'ko'},'ko'],
    [{locale:'ko',url:root+'?lang=wrong'},'ko']
  ]){
    const {w,$,errors}=await check(settings,lang);
    $('language').click();
    assert.equal(w.document.documentElement.lang,lang==='ko'?'en':'ko');
    assert.deepEqual(errors,[]);w.close()
  }
  const {w,d,$,downloads,wait,errors}=await check({locale:'ko',saved:'ko',url:root+'?lang=en&demo=spring'},'en');
  try{
    assert.equal($('count').textContent,'67 pieces');
    assert.equal($('spring').textContent,'Spring (봄)');
    assert.equal(d.querySelector('#demos summary').textContent,'Examples');
    assert.match($('running').textContent,/67 pieces/);
    assert.equal($('picture').getAttribute('aria-label'),'SVG puzzle animation');
    assert.equal($('track').lastElementChild.title,'Spring (봄)');
    w.FlutterFlow.seek(.36);
    const model=w.eval('model'),position=$('timeline').value;
    $('letters').value='나비';
    $('language').click();
    assert.equal(w.eval('model'),model);
    assert.equal($('timeline').value,position);
    assert.equal($('letters').value,'나비');
    assert.equal($('count').textContent,'67조각');
    assert.equal($('spread').textContent,'이어 조립');
    assert.equal($('track').lastElementChild.title,'봄');
    assert.equal(w.localStorage.getItem('flutter-inlay.lang'),'ko');
    assert.equal(w.location.search,'?lang=ko&demo=spring');
    $('language').click();
    assert.equal($('spread').textContent,'Resume');
    assert.equal($('letters').value,'나비');
    assert.equal(w.localStorage.getItem('flutter-inlay.lang'),'en');
    assert.match(d.querySelector('.sdkLink').href,/lang=en/);
    $('save').click();
    const widget=boot(downloads.pop(),{locale:'ko-KR'});
    try{
      assert.equal(widget.d.documentElement.lang,'en');
      assert.equal(widget.$('count').textContent,'67 pieces');
      widget.w.FlutterFlow.go(1);
      assert.equal(widget.$('feed').textContent,'Spring (봄)');
      assert.equal(widget.$('nextForm').getAttribute('aria-label'),'Next shape');
      assert.deepEqual(widget.errors,[])
    }finally{widget.w.close()}
    $('budget').value='24';$('budget').onchange();await wait();
    assert.equal($('count').textContent,'24 pieces');
    assert.equal(w.eval('model.metrics[1].iou').toFixed(1),'96.3');
    $('spark').click();await wait();
    $('addWord').click();
    while($('addWord').disabled)await new Promise(r=>setTimeout(r,15));
    assert.equal($('track').lastElementChild.title,'나비');
    assert.match($('wordStatus').textContent,/Added “나비” · 1 scene/);
    $('language').click();$('language').click();
    assert.equal($('track').lastElementChild.title,'나비');
    $('addWord').click();
    assert.equal($('notice').textContent,'Enter some text first.');
    $('language').click();
    assert.equal($('notice').textContent,'글자를 입력하세요.');
    $('language').click();$('spark').click();await wait();
    d.querySelector('[data-mode=widgets]').click();await wait();
    d.querySelector('[data-type=nav]').click();await wait();
    const entry=()=>d.querySelector('.editor input[type=text]');
    assert.equal(entry().value,'Home');
    entry().value='집';entry().oninput();
    $('language').click();$('language').click();
    assert.equal(entry().value,'집');
    assert.equal($('targetBtns').firstElementChild.getAttribute('aria-label'),'집');
    assert(!$('targetBtns').firstElementChild.hasAttribute('title'));
    assert.deepEqual(errors,[]);
    console.log('Language detection, deep link, fixed and auto cuts, text preservation, player and errors PASS')
  }finally{w.close()}
}
const hold=setInterval(()=>{},1000);
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearInterval(hold));
