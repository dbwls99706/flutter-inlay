// Use the same original butterfly and the same system font in both builds.
const fs=require('fs'),assert=require('node:assert/strict'),boot=require('./studio.cjs');
const src=fs.readFileSync(process.argv[2]||'Flutter_Inlay.html','utf8');
const {w,$,downloads,wait,errors}=boot(src);
(async()=>{
  await wait();
  $('letters').value='봄';
  let t=performance.now();$('addWord').click();
  while($('addWord').disabled)await new Promise(r=>setTimeout(r,4));
  console.log('봄 click -> ready ms',Math.round(performance.now()-t));
  await wait();
  $('save').click();
  const html=downloads.pop(),m=JSON.parse(html.split('\nmount(').pop().split(');\n</script>')[0]);
  console.log('actual paths',m.tiles.length, 'IoU',m.metrics[1].iou);
  w.FlutterFlow.pause();w.FlutterFlow.go(0);
  let tm=0,cb=null;
  w.matchMedia=()=>({matches:false});w.performance.now=()=>tm;
  w.requestAnimationFrame=f=>{cb=f;return 1};w.cancelAnimationFrame=()=>{cb=null};
  w.FlutterFlow.next();
  const times=[];
  for(let i=1;i<=40;i++){
    const f=cb;cb=null;tm=m.ms*i/40;
    const t=performance.now();f(tm);
    $('picture').c.getContext('2d').getImageData(480,200,1,1);
    times.push(performance.now()-t)
  }
  times.sort((a,b)=>a-b);console.log('frame median/p95 ms',times[19].toFixed(2),times[37].toFixed(2));
  assert.deepEqual(errors,[])
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
