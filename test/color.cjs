const fs=require('fs'),assert=require('node:assert/strict'),boot=require('./studio.cjs');
const app=boot(fs.readFileSync('Flutter_Inlay.html','utf8'));
const {w,$,wait,shot,downloads,errors}=app;
const file=(name,s)=>({name:name+'.svg',size:s.length,text:async()=>s});
const svg=content=>'<svg viewBox="0 0 300 100" xmlns="http://www.w3.org/2000/svg">'+content+'</svg>';
const colors=['#05070c','#ffffff','#ffdc75','#1fa272','#2779dc','url(#grad)'];
const src=svg('<defs><linearGradient id="grad"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs>'+colors.map((v,i)=>'<rect x="'+i*50+'" width="50" height="100" fill="'+v+'"/>').join(''));
const dst=svg('<rect x="100" width="100" height="100" fill="#000000"/>');
async function run(){
 await wait();
 const ev=new w.Event('drop',{bubbles:true,cancelable:true});ev.dataTransfer={files:[file('source',src),file('target',dst)]};w.dispatchEvent(ev);
 for(let j=0;j<300;j++){
  await new Promise(r=>setTimeout(r,20));assert.deepEqual(errors,[]);
  if($('notice').textContent)throw Error($('notice').textContent);
  if($('filename').textContent.includes('source')&&!$('save').disabled)break
 }
 await wait();$('save').click();const html=downloads.pop(),m=JSON.parse(html.split('\nmount(').pop().split(');\n</script>')[0]);
 assert.equal(m.names[0],'source');assert.equal(m.style,'fixed');
 console.log('rectangles',m.tiles.length,m.metrics.map(x=>x.iou));
 assert(m.metrics.every(t=>t.iou>99.99999));
 function sample(app,j){
   app.w.FlutterFlow.pause();app.w.FlutterFlow.go(j);app.shot('color'+j);
   const [x,y,W,H]=m.shots[0].rect,cv=app.$('picture').c,k=cv.width/m.width,ctx=cv.getContext('2d');
   for(let i=0;i<7;i++){
     let a=x+W*(i<5?i+.5:i===5?5.25:5.75)/6,b=y+H*.416;
     let rgb=i<5?colors[i].slice(1).match(/../g).map(x=>parseInt(x,16)):i===5?[191,0,64]:[64,0,191];
     if(j){
       let t=m.tiles.find(t=>{
         let [l,h]=t[4][0],r=t[5][0][0];return r.every(([u,v],i)=>{let [p,q]=r[(i+1)%r.length];return (p-u)*(b-v-h)-(q-v)*(a-u-l)>-1e-6})
       });
       const [u,v]=t[4][0],[X,Y,s]=t[4][j],c=Math.cos(s*Math.PI/2),d=Math.sin(s*Math.PI/2);
       [a,b]=[X+c*(a-u)-d*(b-v),Y+d*(a-u)+c*(b-v)]
     }
     const got=Array.from(ctx.getImageData(a*k,b*k,1,1).data).slice(0,3);
     assert(got.every((v,n)=>Math.abs(v-rgb[n])<6),JSON.stringify({i,j,got,rgb}))
   }
 }
 for(let j=0;j<=1;j++)sample(app,j);
 $('vector').click();const out=downloads.pop();if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'/gradient.svg',out);assert(out.includes('data:image/png;base64,')&&out.includes('url(#cut0)'));
 const {loadImage,createCanvas}=require('@napi-rs/canvas');
 const im=await loadImage(Buffer.from(out)),render=createCanvas(960,470);
 render.getContext('2d').drawImage(im,0,0,960,470);
 if(process.env.PREVIEW)fs.writeFileSync(process.env.PREVIEW+'/export.png',render.toBuffer('image/png'));
 sample({$:()=>({c:render}),w:{FlutterFlow:{pause(){},go(){}}},shot(){}},1);
 const copy=boot(html);
 try{await new Promise(r=>setTimeout(r,150));assert.deepEqual(copy.errors,[]);sample(copy,0);sample(copy,1)}finally{copy.w.close()}
 console.log('color, gradient, widget and SVG references PASS')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close())
