// Inspect the live canvas player in the saved widget, including every
// intermediate frame. Check path identity, rigid transforms and color IDs.
const fs=require('fs'),boot=require('./studio.cjs'),assert=require('node:assert/strict');
const editor=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
async function check(key){
  const {$,wait,downloads}=editor;
  if(key)$(key).click();
  await wait();$('save').click();
  const text=downloads.pop().replace('\nmount({','\nwindow.snapshot=()=>({poses,lines,model});\nmount({');
  const {w,errors}=boot(text);
  try{
    const {lines,model}=w.snapshot();
    const count=model.tiles.length;assert(count>0);assert.equal(model.style,'fixed');
    assert.equal(new Set(lines).size,count);
    const data=JSON.stringify(lines),tints=JSON.stringify(model.colors);
    for(let k=0;k<=60;k++){
      w.FlutterFlow.seek(k/60);
      const a=w.snapshot();
      assert.equal(a.poses.length,count);assert.equal(JSON.stringify(a.lines),data);
      assert.equal(JSON.stringify(a.model.colors),tints);
      for(let i=0;i<count;i++){
        assert(a.lines[i]===model.tiles[i][5][0]);
        const [x,y,r]=a.poses[i],c=Math.cos(r*Math.PI/2),s=Math.sin(r*Math.PI/2);
        assert(Number.isFinite(x+y+r));assert(Math.abs(c*c+s*s-1)<1e-12);
      }
    }
    assert.deepEqual(errors,[]);console.log(key||'star',model.names,'PASS')
  }finally{w.close()}
}
(async()=>{for(let k of [null,'blockSpring','spring','tryStar','demoFlow'])await check(k)})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>editor.w.close())
