const fs=require('fs'),boot=require('./studio.cjs'),assert=require('node:assert/strict');
const {w,$,d,downloads,errors,wait,shot}=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
const file=(name,s=fs.readFileSync('examples/'+name+'.svg','utf8'))=>({name:name+'.svg',size:s.length,text:async()=>s});
const rect=(x,y)=>'<svg viewBox="0 0 '+x+' '+y+'" xmlns="http://www.w3.org/2000/svg"><rect width="'+x+'" height="'+y+'"/></svg>';
const pause=t=>new Promise(r=>setTimeout(r,t));
async function check(key,n){
  const start=Date.now();
  while(true){
    await pause(20);
    if($('notice').textContent)throw Error($('notice').textContent);
    if(w.FlutterFlow.length===n&&!$('save').disabled&&$('running').textContent.includes('Rattle'))break;
    if(Date.now()-start>120000)throw Error('Timeout '+key)
  }
  assert.deepEqual(errors,[]);$('save').click();
  const html=downloads.pop(),m=JSON.parse(html.split('\nmount(').pop().split(');\n</script>')[0]);
  assert(m.rigid);assert(m.tiles.every(t=>t[5].length===1&&t[4].length===n&&t[4].every(r=>r.every(Number.isFinite))));
  console.log(key,Date.now()-start+'ms',m.tiles.length,m.metrics.map(x=>[x.iou,x.miss,x.spill,x.overlap].map(v=>v.toFixed(3)).join('/')).join(' '));
  assert(m.solver==='solid'&&m.tiles.length>0&&m.metrics.every(x=>x.iou>99.999999)&&m.metrics[0].overlap<.001);
  let paths;
  for(let j=0;j<n;j++){
    w.FlutterFlow.go(j);shot(key+j);
    $('vector').click();
    let svg=new w.DOMParser().parseFromString(downloads.pop(),'image/svg+xml');
    let now=Array.from(svg.querySelectorAll('path')).map(p=>p.getAttribute('d'));
    if(paths)assert.deepEqual(now,paths);paths=now;
  }
  if(m.solver==='graph')assert(m.seam.peak<1e-6);
  if(m.goal.k)assert(m.tiles.length<=m.goal.k||n===1);
  if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'/'+key+'.json',JSON.stringify(m));
  return m
}
async function drop(key,files){
  const ev=new w.Event('drop',{cancelable:true,bubbles:true});ev.dataTransfer={files};w.dispatchEvent(ev);return check(key,files.length)
}
async function main(){
  await wait();const m=await check('demo',2);assert.equal(m.tiles.length,24);
  $('spread').click();assert.equal($('spread').textContent,'이어 조립');shot('spread');$('spread').click();
  d.querySelector('[data-panel=word]').click();
  assert(!$('word').hidden);
  $('letters').value='봄';
  $('letters').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',isComposing:true,cancelable:true}));assert.equal($('addWord').disabled,false);
  $('addWord').click();let a=await check('Butterfly_봄',2);assert.deepEqual(a.names,['나비','봄']);
  assert.match($('wordStatus').textContent,/추가 완료/);
  $('letters').value='한글';$('letters').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',cancelable:true}));
  a=await check('multi',3);assert.deepEqual(a.names,['나비','봄','한글']);
  $('blockSpring').click();await wait();await check('glyph',2);
  $('spring').click();await wait();await check('spring',2);$('tryStar').click();await wait();await check('five',2);
  for(let pair of (process.argv.slice(2).length?process.argv.slice(2):['Bolt:한글','Butterfly:먹결','Star:Moon','Cloud:Flower','Planet:Send'])){
    let [a,b,...more]=pair.split(':'),key=a+'_'+b;
    if(fs.existsSync('examples/'+b+'.svg'))await drop(key,[a,b,...more].map(k=>file(k)));
    else{
      $('wipe').click();await wait();
      let input=$('source');Object.defineProperty(input,'files',{configurable:true,value:[file(a)]});
      input.dispatchEvent(new w.Event('change'));await pause(100);await wait();
      $('letters').value=b;$('addWord').click();
      await check(key,2)
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
