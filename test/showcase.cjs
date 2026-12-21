// Generate README artwork from the same trajectories used by the editor.
const fs=require('node:fs'),boot=require('./studio.cjs');
const {w,$,wait,downloads}=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
const round=x=>Number(x.toFixed(3));
const path=r=>'M'+r.map(([x,y])=>round(x)+' '+round(y)).join('L')+'Z';
function render(model,poses){
  return model.tiles.map((t,i)=>{
    const [x,y,a]=poses[i],d=path(t[5][0][0]),color=t[8][0][0];
    return '<path fill="'+color+'" stroke="'+color+'" stroke-width=".45" transform="translate('+round(x)+' '+round(y)+') rotate('+round(90*a)+')" d="'+d+'"/>'
  }).join('')
}
async function build(){
  await wait();w.FlutterFlow.pause();w.FlutterFlow.go(0);
  const model=w.eval('model');
  fs.writeFileSync('examples/BlackFish.svg',w.eval('blackFish'));
  $('includeBg').checked=true;
  fs.writeFileSync('docs/motion.svg',w.animatedSvg());
  $('save').click();fs.writeFileSync('examples/Showcase.html',downloads.pop());
  const front=render(model,model.tiles.map(t=>t[4][0]));
  const rear=render(model,model.tiles.map(t=>t[4][1]));
  w.FlutterFlow.seek(.36);
  const middle=render(model,w.eval('poses'));
  const content=new w.DOMParser().parseFromString(w.animatedSvg(),'image/svg+xml');
  const moving=Array.from(content.documentElement.children).filter(g=>g.localName==='g');
  moving.forEach((g,i)=>{
    const holder=g.querySelector('[data-slot]'),t=model.tiles[i],color=t[8][0][0];
    holder.innerHTML='<path xmlns="http://www.w3.org/2000/svg" stroke="'+color+'" stroke-width=".45" fill="'+color+'" d="'+path(t[5][0][0])+'"/>';
  });
  for(let k of [0,1]){
    const middleFrame=k?moving.map(g=>g.outerHTML).join(''):middle;
    const pieces=['<g transform="translate(200 178) scale(.53) translate(-480 -235)">'+front+'</g>',
        '<g transform="translate(600 178) scale(.54) translate(-480 -235)">'+middleFrame+'</g>',
        '<g transform="translate(1000 178) scale(.53) translate(-480 -235)">'+rear+'</g>'].join('');
    const out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 390" width="1200" height="390" role="img" aria-label="A butterfly, the same 24 pieces in motion, and the assembled star">'+
      '<rect width="1200" height="390" rx="20" fill="#161818"/>'+
      '<g fill="none" stroke="#787d78" stroke-width="2"><path d="M24 40V24h16m1120 0h16v16M24 350v16h16m1120 0h16v-16"/><path d="M314 178h36m-10-10 10 10-10 10M850 178h36m-10-10 10 10-10 10"/></g>'+
      pieces+'<g font-family="monospace" font-weight="600" font-size="15" letter-spacing="2" fill="#d4d6d4" text-anchor="middle"><text x="200" y="352">SOURCE</text><text x="600" y="352" fill="#ffa46e">24 PIECES</text><text x="1000" y="352">TARGET</text></g></svg>';
    if(new w.DOMParser().parseFromString(out,'image/svg+xml').querySelector('parsererror'))throw Error('Invalid SVG preview');
    fs.writeFileSync('assets/'+(k?'flight':'still')+'.svg',out)
  }
  console.log('Saved README previews, sample SVG and widget')
}
build().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
