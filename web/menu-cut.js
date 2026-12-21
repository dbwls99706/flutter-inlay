// Treat the entire button row as one equal-area destination. The slot
// is only for hit testing and dragging, never a second cut at playback.
async function cutMenu(art,targets,buttons,axis,ticket){
  const n=buttons.length,cols=axis==='row'?n:Math.min(n,3),rows=Math.ceil(n/cols);
  const cw=840/cols,ch=326/rows,centers=[],geometryOut=[],silhouettes=[];
  for(const [i,target] of targets.entries()){
    const row=Math.floor(i/cols),m=Math.min(cols,n-row*cols);
    const x=cw*(i%cols-(m-1)/2),y=ch*(row-(rows-1)/2);
    const rings=target.panes?target.panes.map(r=>[areaOf(r)<0?r.slice().reverse():r]):geometry(target);
    const box=boundsOf(rings.flat());
    const k=Math.min(cw*.76/box.w,ch*.69/box.h,154/Math.sqrt(massOf(rings.flat())));
    centers.push([x,y]);
    silhouettes.push(mapLoops(rings.flat(),([a,b])=>[(a-box.x)*k,(b-box.y)*k]));
    for(const g of rings)geometryOut.push(mapLoops(g,([u,v])=>[x+(u-box.x)*k,y+(v-box.y)*k]))
  }
  const box=boundsOf(geometryOut.flat());
  const target={geometry:geometryOut.map(r=>mapLoops(r,([x,y])=>[x-box.x,y-box.y])),ink:[0,0,0]};
  const plan=await buildJoint(compiled,[art,target],['logo','menu'],{exactCut:true,auto:true,n:24,maxScale:Math.sqrt(massOf(geometryOut.flat())/100000)},async(count,f)=>{
    if(ticket!==sequence)throw Error('이전 계산 중단');
    setCopy('running',()=>tr('공통 조각 탐색')+' · '+Math.floor(f*100)+'%')
  });
  if(!preciseFit(plan))throw Error('조각의 면적 오차가 커서 정밀 조립을 중단했어요.');
  const [,,width]=plan.shots[1].rect,k=width/box.w;
  // A tall, narrow logo can make the whole menu very small. Spread the
  // completed icons into their columns without rescaling any individual part.
  const buttonsXY=centers.map(([x,y])=>[480+x,235+y,cw*.93,ch*.96]);
  for(const t of plan.tiles){
    const z=t[4][1];
    let slot=0,min=Infinity;
    for(const [i,[x,y]] of centers.entries()){
      const dist=Math.max(Math.abs((z[0]-480)/k+box.x-x)/cw,Math.abs((z[1]-235)/k+box.y-y)/ch);
      if(dist<min){min=dist;slot=i}
    }
    const [x,y]=centers[slot];
    z[0]+=x-(x-box.x)*k;z[1]+=y-(y-box.y)*k;z[3]=slot
  }
  const references=silhouettes.map((r,i)=>mapLoops(r,([a,b])=>[480+centers[i][0]+k*a,235+centers[i][1]+k*b]));
  return {...plan,references,flow:false,buttons,buttonsXY,original:plan.paths,traced:art.traced,
    surface:art.texture,texture:plan.shots[0].url,rect:plan.shots[0].rect,guides:null}
}
