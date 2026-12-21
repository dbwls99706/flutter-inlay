// Exercise real controls and rendered pixels in both the editor and widget.
const fs=require('node:fs'),assert=require('node:assert/strict'),boot=require('./studio.cjs');
const app=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
const {w,$,d,wait,errors,downloads}=app;
const button=key=>d.querySelector('[data-bg="'+key+'"]');
const swatch=key=>button(key).style.getPropertyValue('--swatch').trim().toLowerCase()||({ink:'#161818',paper:'#f4f1e9',slate:'#737780',ocean:'#0e2036',rose:'#f2d7d4'})[key];
function pixels(owner,x,y){
  const cv=owner.$('picture').c;
  return '#'+Array.from(cv.getContext('2d').getImageData(Math.floor(cv.width*x),Math.floor(cv.height*y),1,1).data).slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('')
}
function check(hex,mode){
  const root=d.documentElement;
  assert.equal(root.style.getPropertyValue('--preview-bg'),hex);
  assert.equal(root.dataset.bgMode,mode);assert.equal($('bgColor').value,hex);
  assert.equal($('bgHex').value,hex.toUpperCase());
  assert.equal(pixels(app,.02,.1),hex);
  if(mode!=='custom')assert.equal(button(mode).getAttribute('aria-pressed'),'true')
}
function file(name,color,other){
  const source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="'+(other?40:80)+'" height="80" fill="'+color+'"/>'+(other?'<rect x="50" y="10" width="40" height="80" fill="'+other+'"/>':'')+'</svg>';
  return {name:name+'.svg',size:source.length,text:async()=>source}
}
async function load(files){
  const event=new w.Event('drop',{bubbles:true,cancelable:true});
  event.dataTransfer={files};w.dispatchEvent(event);
  for(let j=0;j<600;j++){
    await new Promise(r=>setTimeout(r,10));assert.deepEqual(errors,[]);
    if($('notice').textContent)throw Error($('notice').textContent);
    if($('filename').textContent.includes(files[0].name)&&!$('save').disabled)break
  }
  await wait();assert($('filename').textContent.includes(files[0].name));
  w.FlutterFlow.pause();w.FlutterFlow.go(0)
}
async function run(){
  await wait();check(swatch('ink'),'auto');
  await load([file('black','#000000'),file('white','#ffffff')]);
  check(swatch('paper'),'auto');assert.equal(pixels(app,.5,.51),'#000000');
  assert.equal(d.querySelectorAll('#track img')[1].style.getPropertyValue('--thumb-bg'),swatch('ink'));
  const count=$('count').textContent;
  $('palette').value='scene';$('palette').dispatchEvent(new w.Event('change'));check(swatch('slate'),'auto');
  $('palette').value='fixed';$('palette').dispatchEvent(new w.Event('change'));check(swatch('paper'),'auto');
  button('ink').click();check(swatch('ink'),'ink');
  if($('bgLabel'))assert.equal($('bgLabel').dataset.warning,'true');
  for(const preset of ['ocean','rose','paper','slate']){
    button(preset).click();check(swatch(preset),preset);assert.equal(pixels(app,.5,.51),'#000000')
  }
  $('bgColor').value='#ace2ec';$('bgColor').dispatchEvent(new w.Event('input'));check('#ace2ec','custom');
  $('bgHex').focus();$('bgHex').value='ECA221';$('bgHex').dispatchEvent(new w.Event('input'));check('#eca221','custom');
  $('bgHex').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));check('#ace2ec','custom');
  $('bgHex').value='f40';$('bgHex').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));check('#ff4400','custom');
  $('bgHex').value='badhex';$('bgHex').dispatchEvent(new w.Event('change'));check('#ff4400','custom');
  $('bgHex').value='#AD75EE';$('bgHex').dispatchEvent(new w.Event('change'));check('#ad75ee','custom');
  assert.equal($('count').textContent,count);
  $('save').click();const widget=boot(downloads.pop());
  try{
    await new Promise(r=>setTimeout(r,100));assert.deepEqual(widget.errors,[]);
    assert.equal(pixels(widget,.02,.1),'#ad75ee');assert.equal(pixels(widget,.5,.51),'#000000')
  }finally{widget.w.close()}
  $('vector').click();assert(!downloads.pop().toLowerCase().includes('#ad75ee'));
  await load([file('light','#ffffff')]);check('#ad75ee','custom');
  button('auto').click();check(swatch('ink'),'auto');assert.equal(pixels(app,.5,.51),'#ffffff');
  await load([file('mixed','#000000','#ffffff')]);check(swatch('slate'),'auto');
  await load([file('alpha','rgba(0,0,0,.50)')]);check(swatch('paper'),'auto');
  const {createCanvas}=require('@napi-rs/canvas'),c=createCanvas(80,80);
  c.getContext('2d').fillRect(20,20,40,40);
  const bytes=c.toBuffer('image/png');
  await load([{name:'logo.png',size:bytes.length,bytes,slice:(a,b)=>({arrayBuffer:async()=>Uint8Array.from(bytes.subarray(a,b)).buffer})}]);
  check(swatch('paper'),'auto');assert.equal(pixels(app,.5,.51),'#000000');
  assert.deepEqual(errors,[]);console.log('Auto contrast, fixed ink, scene colors, manual background, alpha and exports PASS')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
