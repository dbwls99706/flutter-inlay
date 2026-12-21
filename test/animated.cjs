const fs=require('node:fs'),assert=require('node:assert/strict'),boot=require('./studio.cjs');
const html=fs.readFileSync('Flutter_Inlay.html','utf8');
const {w,$,wait,errors}=boot(html);
const text=()=>w.eval('JSON.stringify({poses,lines,pigments,state,currentStop})');
const close=(x,y)=>assert(Math.abs(x-y)<.00001,x+' vs '+y);
function verify(withBackground,style){
  $('includeBg').checked=withBackground;
  $('palette').value=style;$('palette').dispatchEvent(new w.Event('change'));
  w.FlutterFlow.pause();w.FlutterFlow.seek(.216);
  const before=text();
  const data=w.eval('model');
  const hostile='<script>alert("x")</script>';
  const prev=data.names[0];data.names[0]=hostile;
  const raw=w.animatedSvg();
  data.names[0]=prev;
  assert.equal(text(),before);
  assert(!raw.includes(hostile));assert(!/NaN|Infinity/.test(raw));
  const doc=new w.DOMParser().parseFromString(raw,'image/svg+xml');
  assert(!doc.querySelector('parsererror,script,foreignObject'));
  const {tiles,names,ms,hold}=data;
  assert.equal(doc.querySelectorAll('rect').length,Number(withBackground));
  if(withBackground)assert.equal(doc.querySelector('rect').getAttribute('fill'),data.bg);
  assert.equal(doc.querySelectorAll('path').length,tiles.length);
  assert.equal(doc.querySelectorAll('animateTransform').length,tiles.length*2);
  assert.equal(doc.querySelectorAll('animate').length,style==='scene'?tiles.length:0);
  if(style==='fixed')assert(raw.includes('data:image/png;base64,'));
  const timing=(hold+ms)*names.length;
  const mid=[];
  for(const [i,t] of tiles.entries()){
    const path=doc.getElementById('piece-'+i);assert(path);
    const g=path.closest('[data-slot]').parentNode;
    const rotation=g.querySelector('animateTransform[type=rotate]');
    const translation=g.parentNode.querySelector('animateTransform[type=translate]');
    for(const el of [rotation,translation]){
      assert.equal(el.getAttribute('dur'),timing+'ms');
      assert.equal(el.getAttribute('repeatCount'),'indefinite');
      assert.equal(el.getAttribute('attributeName'),'transform')
    }
    const times=translation.getAttribute('keyTimes').split(';').map(Number);
    assert.equal(translation.getAttribute('keyTimes'),rotation.getAttribute('keyTimes'));
    assert(times.every((v,k)=>!k||v>times[k-1]));
    const xy=translation.getAttribute('values').split(';').map(v=>v.split(' ').map(Number));
    const angle=rotation.getAttribute('values').split(';').map(Number);
    assert.equal(xy.length,times.length);assert.equal(angle.length,times.length);
    assert(angle.every((a,j)=>!j||Math.abs(a-angle[j-1])<=180.000001));
    for(let j=0;j<=names.length;j++){
      const k=times.findIndex(v=>Math.abs(v-j/names.length)<1e-8),p=t[4][j%names.length];
      close(xy[k][0],p[0]);close(xy[k][1],p[1]);close(Math.sin((angle[k]-p[2]*90)*Math.PI/360),0)
    }
    const j=Math.round((times.length-1)/names.length/2);
    mid.push({xy:xy[j],angle:angle[j],f:(times[j]*timing-hold)/ms})
  }
  w.FlutterFlow.go(0);w.FlutterFlow.seek(mid[0].f/(names.length-1));
  const actual=JSON.parse(text()).poses;
  for(const [i,p] of actual.entries()){
    close(p[0],mid[i].xy[0]);close(p[1],mid[i].xy[1]);close(p[2]*90,mid[i].angle)
  }
  console.log('PASS',style,tiles.length,'pieces',names.length,'scenes',raw.length,'bytes')
}
async function run(){
  await wait();
  verify(false,'fixed');verify(true,'scene');verify(false,'mono');
  $('demoFlow').click();await wait();verify(true,'fixed');
  $('wipe').click();await wait();assert.throws(()=>w.animatedSvg());
  assert.deepEqual(errors,[])
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
