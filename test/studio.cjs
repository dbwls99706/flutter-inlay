// Integration tests of the packed file. DOM in jsdom, SVG rasterization and
// canvas via Skia. Audio device and downloads are test doubles.
const {JSDOM}=require('jsdom'),{createCanvas,Image}=require('@napi-rs/canvas'),fs=require('fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
const preview=process.env.PREVIEW;
function boot(html,{locale='ko-KR',url='https://studio.example/',saved,blockStorage=false}={}){
  const blobs=new Map(),errors=[],downloads=[];
  const doc=new JSDOM(html,{url,pretendToBeVisual:true,runScripts:'dangerously',beforeParse(w){
    Object.defineProperty(w.navigator,'language',{value:locale});
    if(saved)w.localStorage.setItem('flutter-inlay.lang',saved);
    if(blockStorage)Object.defineProperty(w,'localStorage',{get(){throw Error('No storage')}});
    if(process.env.PATHS)w.Path2D=require('@napi-rs/canvas').Path2D;
    w.matchMedia=()=>({matches:true});
    w.TextDecoder=TextDecoder;
    w.addEventListener('error',e=>errors.push(e.message));
    let i=0;
    w.Blob=class {constructor(parts){this.content=parts[0]?.bytes||parts.join('')}};
    w.URL.createObjectURL=x=>{blobs.set('blob:'+(++i),x.content);return 'blob:'+i};
    w.URL.revokeObjectURL=x=>blobs.delete(x);
    if(process.env.THREADS)w.Worker=class {
      constructor(url){
        this.node=new (require('node:worker_threads').Worker)(
          'const {parentPort}=require("node:worker_threads");globalThis.self=globalThis;globalThis.module=undefined;globalThis.postMessage=x=>parentPort.postMessage(x);parentPort.on("message",data=>self.onmessage({data}));\n'+blobs.get(url),{eval:true});
        this.node.on('message',data=>this.onmessage({data}));
        w.addEventListener('pagehide',()=>this.terminate());this.node.unref();
        this.node.on('error',err=>{errors.push(err.stack);this.onerror({preventDefault(){}})})
      }
      postMessage(data){this.node.postMessage(data)}
      terminate(){this.node.terminate()}
    };
    w.HTMLAnchorElement.prototype.click=function(){downloads.push(blobs.get(this.href))};
    w.HTMLCanvasElement.prototype.getContext=function(){
      this.c ||= createCanvas(this.width,this.height);
      let cx=this.c.getContext('2d');
      if(!cx.orig){cx.pattern=cx.createPattern;cx.createPattern=(im,mode)=>cx.pattern(im.c||im,mode);cx.orig=cx.drawImage;cx.drawImage=function(image,...args){cx.orig(image.c||image,...args)}}
      return cx
    };
    w.HTMLCanvasElement.prototype.toDataURL=function(){return this.c.toDataURL('image/png')};
    w.Image=class {
      set src(url){
        this.c=new Image();this.c.onerror=e=>{console.error(e);this.onerror(e)};
        this.c.onload=()=>setImmediate(()=>{this.naturalWidth=this.c.width;this.naturalHeight=this.c.height;this.onload()});
        this.c.src=url.startsWith('data:')?Buffer.from(url.split(',')[1],'base64'):Buffer.from(blobs.get(url))
      }
    };
    w.AudioContext=class {currentTime=0;resume(){return Promise.resolve()}createBuffer(n,len){return {getChannelData:()=>new Float32Array(len)}}createBufferSource(){return {connect(){},disconnect(){},start(){},stop(){}}}};
  }});
  const w=doc.window,d=w.document,$=s=>d.getElementById(s);
  async function wait(){
    for(let i=0;i<5000;i++){
      await new Promise(resolve=>setTimeout(resolve,10));
      assert.deepEqual(errors,[]);
      if($('notice').textContent)throw Error($('notice').textContent);
      if(!$('save')||!$('save').disabled)return
    }
    throw Error('timeout')
  }
  function shot(key){
    if(!preview)return;
    const c=createCanvas(576,276);c.getContext('2d').drawImage($('picture').c,0,0,c.width,c.height);
    fs.writeFileSync(preview+'/'+key+'.png',c.toBuffer('image/png'))
  }
  return {w,d,$,wait,shot,downloads,errors}
}
async function run(){
 let {w,d,$,wait,shot,downloads,errors}=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
 try{
  await wait();
  d.querySelector('[data-mode="widgets"]').click();await wait();
  for(const [i,button] of Array.from($('samples').children).entries()){
    button.click();await wait();shot('sample'+i);
    console.log($('filename').textContent,$('count').textContent,$('explain').textContent);
    $('start').click();shot('player'+i);assert.equal($('playbar').hidden,false);
    $('targetBtns').children[1].click();assert.match($('feed').textContent,/재생 중/);shot('pause'+i);
    $('targetBtns').children[2].click();assert.match($('feed').textContent,/02/);
    $('targetBtns').children[1].click();assert.doesNotMatch($('feed').textContent,/재생 중/);
    $('fold').click();assert.equal($('phase').textContent,'로고');
  }
  $('save').click();let music=boot(downloads.pop());try{music.$('start').click();music.$('targetBtns').children[1].click();assert.match(music.$('feed').textContent,/재생 중/);assert.deepEqual(music.errors,[])}finally{music.w.close()}
  const file=(name,txt)=>({name,size:txt.length,text:async()=>txt});
  const load=(e,svg)=>{Object.defineProperty(e,'files',{configurable:true,value:[file('X.svg',svg)]});e.dispatchEvent(new w.Event('change'))};
  load($('source'),'<svg xmlns="http://www.w3.org/2000/svg" width="130" height="100"><rect width="130" height="100" fill="white"/><circle cx="65" cy="50" r="39" fill="#ed8051"/></svg>');
  await wait();assert.equal($('filename').textContent,'X.svg');shot('bg');$('strip').click();await wait();shot('nobg');
  const pixel=$('picture').c.getContext('2d').getImageData(930,430,60,60).data;
  let orange=0;for(let j=0;j<pixel.length;j+=4)if(pixel[j]>180&&pixel[j+1]<170)orange++;
  assert(orange>2400,'expected orange on both sides of the cut');
  for(const key of ['nav','social','custom']){
    d.querySelector('[data-type="'+key+'"]').click();await wait();
    shot(key);assert.equal($('phase').textContent,'버튼');
  }
  load(d.querySelector('.editor input[type=file]'),'<svg viewBox="0 0 60 60"><path d="M0 30L30 0L60 30L30 60Z"/></svg>');await wait();
  assert.match(d.querySelector('.editor .filebtn').textContent,/X.svg/);shot('custom2');
  for(let j=2;j<=5;j++){$('plus').click();await wait();assert.equal($('targetBtns').childElementCount,j)}
  $('axis').value='free';$('axis').onchange();
  await new Promise(r=>setTimeout(r,100));
  assert($('placing').checked);
  const target=$('targetBtns').children[0], before=target.style.left;
  $('stage').getBoundingClientRect=()=>({width:960,height:620});
  target.setPointerCapture=()=>{};
  for(const [type,x] of [['pointerdown',130],['pointermove',114],['pointerup',114]])target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:150}));
  assert.notEqual(target.style.left,before);
  $('placing').click();await wait();
  $('axis').value='grid';$('axis').onchange();await wait();
  const [name,url]=d.querySelectorAll('.editor input[type=text]');
  name.value='</script><script>untrusted()</script>';name.oninput();url.value='javascript:bad()';url.oninput();assert($('save').disabled);
  url.value='#demo';url.oninput();assert(!$('save').disabled);
  $('save').click();const standalone=downloads.pop();
  assert(!standalone.includes('<script>untrusted()'));
  let test=boot(standalone);
  try{
    test.$('start').click();test.$('targetBtns').children[0].click();
    assert.equal(test.w.location.hash,'#demo');assert.equal(test.$('targetBtns').childElementCount,5);
    assert.deepEqual(test.errors,[])
  }finally{test.w.close()}
  $('vector').click();let svg=downloads.pop();assert.equal((svg.match(/<path/g)||[]).length,parseInt($('count').textContent.replaceAll(',','')));
  load($('source'),svg);await wait();
  const planet=fs.readFileSync('examples/Planet.svg','utf8');
  const drop=new w.Event('drop',{bubbles:true,cancelable:true});
  drop.dataTransfer={files:[file('Planet.svg',planet)]};w.dispatchEvent(drop);await wait();
  assert.equal($('filename').textContent,'Planet.svg');
  d.querySelector('[data-type="nav"]').click();await wait();
  for(const [i,k] of ['Compass','Cloud','Send'].entries()){
    load(d.querySelectorAll('.editor input[type=file]')[i],fs.readFileSync('examples/'+k+'.svg','utf8'));await wait();
  }
  shot('arbitrary');$('fold').click();shot('planet');
  load($('source'),'<svg>');await new Promise(r=>setTimeout(r,20));assert.match($('notice').textContent,/문법/);
  $('samples').children[0].click();await wait();
  w.matchMedia=()=>({matches:false});$('speed').value=550;$('speed').onchange();$('start').click();
  await new Promise(r=>setTimeout(r,250));shot('middle');$('fold').click();await new Promise(r=>setTimeout(r,720));
  assert.equal($('phase').textContent,'로고');assert(!$('start').disabled);assert.deepEqual(errors,[]);
  console.log('PASS · uploads, audio controls, templates, 1-5 buttons, SVG roundtrip, standalone widgets, transition reversal')
 }finally{w.close()}
}
module.exports=boot;
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
