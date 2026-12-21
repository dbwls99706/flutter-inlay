let lines=[],pigments=[],inks=[],timerID=0,looping=false,shuttle=null,currentStop=0,mixInk=[];
const percent=n=>Math.max(0,Math.min(1,n));
function atColour(t,s){
  if(model.solid&&['scene','fixed','source'].includes(model.style))return t[6][model.style==='scene'?s:0];
  const rgb=t[6][model.style==='scene'?s:0];
  const lum=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2],light=model.light;
  if(model.style==='auto'&&(light?lum>224:lum<52))return light?[48,46,43]:[239,238,233];
  return rgb
}
function tone(t,i,s){
  if(model.style==='mono'||model.style==='amber')return model.colors[i];
  return 'rgb('+atColour(t,s).join(',')+')'
}
function trackLengths(r){
  const ks=[0];
  for(let i=0;i<r.length;i++){
    const a=r[i],b=r[(i+1)%r.length];
    ks.push(ks[i]+Math.hypot(a[0]-b[0],a[1]-b[1]))
  }
  const L=ks.at(-1);
  return ks.map((t,i)=>L?t/L:i/r.length)
}
function onLine(r,ks,v){
  let l=0,h=r.length;
  while(l+1<h){let m=(l+h)>>1;if(ks[m]<=v)l=m;else h=m}
  let z=(v-ks[l])/(ks[h]-ks[l]||1);
  const a=r[l],b=r[h%r.length];
  return [a[0]+z*(b[0]-a[0]),a[1]+z*(b[1]-a[1])]
}
function alignedPair(a,b){
  if(a===b)return null;
  return Array.from({length:Math.max(a.length,b.length)},(_,k)=>{
    let x=a[k]||[[0,0]],y=b[k]||[[0,0]],l=trackLengths(x),r=trackLengths(y);
    const stops=[...l,...r].sort((a,b)=>a-b).filter((v,i,all)=>v<1&&(!i||v-all[i-1]>1e-6));
    return stops.map(f=>{
      const [x0,y0]=onLine(x,l,f),[x1,y1]=onLine(y,r,f);
      return [x0,y0,x1-x0,y1-y0]
    })
  })
}
function fixedForm(s){return model.rigid||model.same[s]}
function outlineFor(t,s){return t[5][fixedForm(s)?0:s]}
function imageIndex(s){return model.style==='scene'&&!model.rigid?s:fixedForm(s)?0:-1}
function flowStroke(i,t,p,marked){
  const layer=mixInk[i],index=imageIndex(layer[0]),shot=model.shots[index];
  let alpha=layer[1];
  const stable=model.style!=='scene'&&model.same.every(Boolean)||model.rigid;
  if(stable)alpha=1;
  if(model.solid&&['scene','fixed'].includes(model.style))alpha=0;
  if(index<0||!inks[index]||marked||model.style==='mono'||model.style==='amber'||atColour(t,index)!==t[6][model.style==='scene'?index:0])alpha=0;
  const rgb=pigments[i];
  if(!marked&&model.style!=='mono'&&model.style!=='amber')cx.fillStyle='rgb('+rgb.map(Math.round).join(',')+')';
  cx.beginPath();
  for(let r of lines[i]){
    cx.moveTo(...r[0]);for(let k=1;k<r.length;k++)cx.lineTo(...r[k]);cx.closePath()
  }
  if(alpha<1)cx.fill('evenodd');
  if(alpha>0){
    const [x,y,w,h]=shot.rect,anchor=t[4][index];
    cx.save();cx.clip('evenodd');cx.globalAlpha*=alpha;
    cx.rotate(-anchor[2]*Math.PI/2);cx.drawImage(inks[index],x-anchor[0],y-anchor[1],w,h);cx.restore()
  }
  cx.lineJoin='round';cx.strokeStyle=model.gap?model.bg:cx.fillStyle;cx.lineWidth=model.gap?1.28:model.solid?.58:.34;cx.stroke()
}
function setStill(s){
  for(const [i,t] of model.tiles.entries()){
    poses[i]=t[4][s].slice(0,3);lines[i]=outlineFor(t,s);pigments[i]=atColour(t,s);mixInk[i]=[s,1]
  }
  currentStop=s
}
function movePlan(goal){
  const plan=model.tiles.map((t,i)=>({a:poses[i].slice(),z:t[4][goal],pair:alignedPair(lines[i],outlineFor(t,goal)),color:pigments[i],old:mixInk[i][0],alpha:mixInk[i][1]}))
  plan.source=Number.isInteger(currentStop)?currentStop:-1;return plan
}
// A rigid actor has exactly one immutable path. Only its center and angle
// are interpolated. Repulsion at the open keyframe separates nearby actors.
const spreads=new WeakMap();
function openLayout(j){
  let cache=spreads.get(model);
  if(!cache){cache=[];spreads.set(model,cache)}
  if(cache[j])return cache[j];
  const q=model.tiles.map((t,i)=>{
    const [x,y]=t[4][j];
    let r=0;
    for(const ring of t[5][0])for(const [u,v] of ring)r=Math.max(r,Math.hypot(u,v));
    return {x:480+1.63*(x-480)+(x>480?34:-34),y:235+1.19*(y-235)+18*Math.sin(i*2.4),r}
  });
  const cap=Math.min(100,Math.sqrt(model.width*model.height/(5.5*q.length)));
  const rounds=Math.min(36,Math.floor(1300000/(q.length*q.length)));
  for(let i=0;i<Math.max(1,rounds);i++){
    for(let n=0;n<q.length;n++){
      const a=q[n];
      for(let k=rounds?0:n;k<n;k++){
        let b=q[k],x=a.x-b.x,y=a.y-b.y,d=Math.sqrt(x*x+y*y);
        if(!d){x=1;d=1}
        const need=Math.min(a.r,cap)+Math.min(b.r,cap)+4;
        if(d>=need)continue;
        const move=.44*(need-d)/d;
        a.x+=x*move;a.y+=y*move;b.x-=x*move;b.y-=y*move
      }
    }
    for(let a of q){
      const pad=Math.min(a.r+11,model.height*.42);
      a.x=Math.max(pad,Math.min(model.width-pad,a.x));
      a.y=Math.max(pad,Math.min(model.height-pad,a.y))
    }
  }
  return cache[j]=q
}
function rigidFlight(plan,goal,f,outPoses=poses,outPigments=pigments,outLines=lines){
  const ease=x=>{x=percent(x);return x*x*(3-2*x)};
  const mix=(x,y,t)=>x+(y-x)*t;
  const start=plan.source,k=ease((f-.32)/.52),open=openLayout(start),close=openLayout(goal);
  for(let i=0;i<plan.length;i++){
    const {a,z,color}=plan[i],sg=a[0]<480?-1:1;
    const phase=((i*17)%23)/22,delay=.058*phase,v=ease((f-delay)/.32);
    const u=ease((f-.28-delay)/.43),end=ease((f-.70-delay)/.242);
    const bend=((z[2]-a[2])%4+6)%4-2;
    const r=a[2]+bend*u+sg*(phase-.5)*.75*v*(1-end);
    let X=mix(mix(a[0],open[i].x,v),mix(close[i].x,z[0],end),u);
    let Y=mix(mix(a[1],open[i].y,v),mix(close[i].y,z[1],end),u);
    if(X<open[i].r+8||Y<open[i].r+8||model.width-X<open[i].r+8||model.height-Y<open[i].r+8){
      const c=Math.cos(r*Math.PI/2),s=Math.sin(r*Math.PI/2);
      let lx=0,hx=0,ly=0,hy=0;
      for(const ring of outLines[i])for(const [x,y] of ring){
        const xx=c*x-s*y,yy=s*x+c*y;
        lx=Math.min(lx,xx);hx=Math.max(hx,xx);ly=Math.min(ly,yy);hy=Math.max(hy,yy)
      }
      X=Math.max(6-lx,Math.min(model.width-6-hx,X));
      Y=Math.max(6-ly,Math.min(model.height-6-hy,Y))
    }
    outPoses[i]=[X,Y,r];
    if(model.style==='scene'){
      const dest=atColour(model.tiles[i],goal);
      outPigments[i]=color.map((v,h)=>Math.sqrt(v*v*(1-k)+dest[h]*dest[h]*k))
    }
  }
}
function applyPlan(plan,goal,f){
  if(f>=1){setStill(goal);return}
  if(model.solid&&plan.source>=0){
    if(plan.source===goal){setStill(goal);return}
    return rigidFlight(plan,goal,f)
  }
  const W=model.width,H=model.height;
  for(let i=0;i<plan.length;i++){
    const {a,z,pair,color,old,alpha}=plan[i],t=model.tiles[i];
    let k=model.solid?f:percent((f-.115*((i*19)%31)/30)/.885);
    k=k*k*k*(10-15*k+6*k*k);
    const arc=model.solid?0:4*k*(1-k)*Math.min(1,Math.hypot(z[0]-a[0],z[1]-a[1])/90);
    const da=((z[2]-a[2])%4+6)%4-2;
    let x=a[0]+(z[0]-a[0])*k+arc*(i%2?-1:1)*(16+i*31%63);
    let y=a[1]+(z[1]-a[1])*k+arc*((i*41)%139-69);
    const r=a[2]+da*k+arc*(i%2?1:-1)*.42;
    if(pair)lines[i]=pair.map(loop=>loop.map(([u,v,du,dv])=>[u+k*du,v+k*dv]));
    // Keep pieces in the viewport even if a long word turns on its side.
    if(arc>.001){
      const c=Math.cos(r*Math.PI/2),s=Math.sin(r*Math.PI/2);
      let l=0,h=0,u=0,v=0;
      for(let ring of lines[i])for(let p of ring){
        const rx=p[0]*c-p[1]*s,ry=p[0]*s+p[1]*c;
        l=Math.min(l,rx);h=Math.max(h,rx);u=Math.min(u,ry);v=Math.max(v,ry)
      }
      if(h-l<W-8)x=Math.max(4-l,Math.min(W-4-h,x));
      if(v-u<H-8)y=Math.max(4-u,Math.min(H-4-v,y))
    }
    poses[i]=[x,y,r];
    const dest=atColour(t,goal);pigments[i]=color.map((v,j)=>Math.sqrt(v*v*(1-k)+dest[j]*dest[j]*k));
    mixInk[i]=k<.5?[old,alpha*percent(1-3*k)]:[goal,percent(3*k-2)]
  }
}
function positionBar(){
  const bar=$('timeline');
  bar.value=Math.round(1000*currentStop);
  bar.style.setProperty('--progress',100*currentStop/Math.max(1,model.names.length-1)+'%')
}
function flowHUD(){
  const n=model.names.length;
  $('spread').hidden=!model.solid||n<2;
  const open=!isMoving&&Math.abs(currentStop%1-.36)<.0001;
  $('spread').setAttribute('aria-pressed',String(open));$('spread').textContent=open?tr('이어 조립'):tr('펼쳐 보기');
  $('phase').textContent=String(state+1).padStart(2,'0')+' / '+String(n).padStart(2,'0');
  $('feed').textContent=model.names[state];
  $('start').hidden=false;$('start').disabled=false;$('start').setAttribute('aria-label',tr('다음 모양으로 변신'));
  $('playbar').hidden=true;$('targetBtns').hidden=true;
  $('cycle').textContent=looping?tr('자동 재생 끄기'):tr('자동 재생');$('cycle').setAttribute('aria-pressed',String(looping));
  $('timeline').max=(n-1)*1000;
  for(let [j,b] of Array.from($('dots').children).entries())b.setAttribute('aria-current',String(j===state));
  if(typeof renderStatus==='function')renderStatus()
}
function queueNext(){
  clearTimeout(timerID);
  if(looping&&model?.flow&&!isMoving)timerID=setTimeout(()=>{if(looping)jump(state+1)},model.hold||1500)
}
function playFlow(value){
  if(!model?.flow)return;
  looping=!!value&&model.names.length>1;queueNext();flowHUD()
}
function jump(which,instant=false){
  if(!model?.flow||model.names.length<2||!Number.isFinite(which))return;
  const n=model.names.length,goal=((Math.trunc(which)%n)+n)%n;
  clearTimeout(timerID);cancelAnimationFrame(raf);
  const origin=currentStop;
  // Continue a scrubbed flight on the same trajectory.
  const resume=model.solid&&shuttle&&goal===shuttle.a+1&&origin>=shuttle.a&&origin<goal;
  const partial=resume?origin-shuttle.a:0,plan=resume?shuttle.plan:movePlan(goal);
  shuttle=null;
  const duration=instant||matchMedia('(prefers-reduced-motion: reduce)').matches?0:model.ms*(1-partial);
  const start=performance.now();isMoving=true;state=goal;flowHUD();
  function step(now){
    let v=duration?percent((now-start)/duration):1;
    applyPlan(plan,goal,partial+v*(1-partial));currentStop=origin+v*(goal-origin);positionBar();
    paint();
    if(v<1)raf=requestAnimationFrame(step);
    else{
      isMoving=false;flowHUD();queueNext();
      document.dispatchEvent(new CustomEvent('flutter-change',{detail:{index:goal,name:model.names[goal]}}))
    }
  }
  step(start)
}
function seekFlow(progress){
  if(!model?.flow||model.names.length<2||!Number.isFinite(progress))return;
  cancelAnimationFrame(raf);clearTimeout(timerID);isMoving=false;looping=false;
  const t=percent(progress)*(model.names.length-1),a=Math.floor(t),f=t-a;
  if(f===0){shuttle=null;setStill(a)}
  else{
    if(shuttle?.a!==a){setStill(a);shuttle={a,plan:movePlan(a+1)}}
    applyPlan(shuttle.plan,a+1,f)
  }
  state=Math.round(t);currentStop=t;flowHUD();positionBar();paint()
}
function resetFlow(){
  clearTimeout(timerID);looping=false;shuttle=null;inks=[];lines=[];mixInk=[];pigments=[];
  $('live').classList.toggle('flow',!!model.flow);$('dots').replaceChildren();
  $('start').setAttribute('aria-label',tr('로고를 펼쳐 버튼으로 만들기'));
  if(!model.flow){$('spread').hidden=true;return}
  const current=model;
  for(let [k,shot] of model.shots.entries()){
    if(!shot.url)inks[k]=null;else if(model.surfaces)inks[k]=model.surfaces[k];
    else{
      let im=new Image();
      im.onload=()=>{if(model===current){inks[k]=im;paint()}};
      im.src=shot.url
    }
    const b=document.createElement('button');b.type='button';b.title=model.names[k];b.setAttribute('aria-label',tr('{0} 보기',model.names[k]));b.onclick=()=>jump(k);
    $('dots').appendChild(b)
  }
  setStill(0);positionBar();
  looping=model.auto&&model.names.length>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches;queueNext()
}
$('nextForm').onclick=()=>jump(state+1);$('prevForm').onclick=()=>jump(state-1);
$('cycle').onclick=()=>{
  if(looping){
    if(isMoving)seekFlow(currentStop/Math.max(1,model.names.length-1));
    playFlow(false)
  }else{
    playFlow(true);jump((Math.floor(currentStop)+1)%model.names.length)
  }
};
$('timeline').oninput=()=>seekFlow(+$('timeline').value/+$('timeline').max);
$('start').addEventListener('keydown',e=>{
  if(model?.flow&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();jump(state+(e.key==='ArrowLeft'?-1:1))}
});
stage.addEventListener('pointerenter',e=>{if(model?.flow&&model.hover&&e.pointerType==='mouse')jump(state+1)});
window.FlutterFlow=Object.freeze({go:i=>jump(i),next:()=>jump(state+1),previous:()=>jump(state-1),seek:seekFlow,play:()=>playFlow(true),pause:()=>playFlow(false),get index(){return state},get length(){return model?.names?.length||0}})
$('spread').onclick=()=>{
  if(!model?.solid||model.names.length<2)return;
  const i=Math.min(model.names.length-2,Math.floor(currentStop));
  if(Math.abs(currentStop-i-.36)<.0001)jump(i+1);
  else seekFlow((i+.36)/(model.names.length-1))
};
