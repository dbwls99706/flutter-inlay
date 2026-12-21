const fs=require('node:fs'),assert=require('node:assert/strict'),boot=require('./studio.cjs');
const {w,$,d,wait,errors,downloads}=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
async function test(){
 await wait();
 assert.equal($('revert').disabled,true);
 const n=d.querySelector('[aria-label="검정 물고기"]');
 n.click();await wait();
 assert.equal($('bgHex').value,'#F4F1E9');
 assert($('filename').textContent.includes('검정 물고기'));
 $('revert').click();await wait();assert.equal($('bgHex').value,'#161818');
 $('restore').click();await wait();assert.equal($('bgHex').value,'#F4F1E9');
 $('includeBg').checked=true;
 $('vector').click();assert.match(downloads.pop(),/rect width="100%" height="100%" fill="#f4f1e9"/);
 $('animated').click();const anim=downloads.pop();assert.match(anim,/animateTransform/);
 $('expand').click();assert(d.body.classList.contains('zoom'));
 d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert(!d.body.classList.contains('zoom'));
 $('wipe').click();await wait();assert.equal(w.FlutterFlow.length,1);assert($('animated').disabled);
 $('revert').click();await wait();assert.equal(w.FlutterFlow.length,2);
 d.querySelector('[data-mode=widgets]').click();await wait();assert(!$('widgets').hidden);
 d.querySelector('[data-mode=forms]').click();await wait();assert(!$('forms').hidden);
 assert.deepEqual(errors,[]);console.log('Undo, redo, background, focus mode, export, mode switching PASS')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
