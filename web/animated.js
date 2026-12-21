// Use the same rigid trajectory as the editor. Only the temporary arrays
// below receive samples. Exporting during playback cannot alter the playhead.
function animatedSvg(){
  const menu=model?.menu&&model.rigid;
  if(!menu&&(!model?.flow||!model.solid||model.names.length<2))
    throw Error('고정 조각 모드에서 모양을 두 개 이상 추가하세요.');
  const {tiles,names,ms}=model,hold=menu?850:model.hold,n=menu?2:names.length,span=hold+ms,duration=n*span;
  const steps=Math.max(10,Math.min(60,Math.ceil(ms*.03),Math.floor(160000/(n*tiles.length))));
  const scene=model.style==='scene',paths=tiles.map(t=>t[5][0]);
  const tracks=tiles.map(()=>({xy:[],angle:[],fill:[],last:null}));
  const times=[],sample=[],colors=[];
  const dim=x=>model.adaptive?x:Number(x.toFixed(6));
  const hex=rgb=>'#'+rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
  function record(at,still){
    times.push(Number((at/duration).toFixed(10)));
    for(let i=0;i<tiles.length;i++){
      const t=tracks[i],p=still==null?sample[i]:tiles[i][4][still];
      t.xy.push(dim(p[0])+' '+dim(p[1]));
      // Rotate continuously across the +/-180 degree boundary.
      const a=p[2]*90;
      t.last=a+(t.last==null?0:360*Math.round((t.last-a)/360));
      t.angle.push(dim(t.last));
      if(scene)t.fill.push(hex(still==null?colors[i]:atColour(tiles[i],still)))
    }
  }
  record(0,0);
  for(let j=0;j<n;j++){
    const goal=(j+1)%n;
    const plan=tiles.map(t=>({a:t[4][j],z:t[4][goal],color:menu?null:atColour(t,j)}));
    plan.source=j;
    if(hold)record(j*span+hold,j);
    for(let k=1;k<steps;k++){
      if(menu){
        for(let i=0;i<tiles.length;i++)buttonPose(i,plan[i].a,plan[i].z,k/steps,false,sample[i]??=[],goal)
      }else rigidFlight(plan,goal,k/steps,sample,colors,paths);
      record(j*span+hold+ms*k/steps)
    }
    record((j+1)*span,goal)
  }
  const svg=new DOMParser().parseFromString(vector(),'image/svg+xml');
  const root=svg.documentElement,actors=Array.from(root.children).filter(c=>c.hasAttribute('data-slot'));
  if(root.localName!=='svg'||actors.length!==tiles.length)
    throw Error('SVG 조각을 내보낼 수 없어요. 모양을 다시 확인하세요.');
  const node=tag=>svg.createElementNS('http://www.w3.org/2000/svg',tag);
  const keyTimes=times.join(';');
  function addMotion(parent,attr,values){
    const motion=node(attr==='fill'?'animate':'animateTransform');
    const name=attr==='fill'?'fill':'transform';
    if(name==='transform')motion.setAttribute('type',attr);
    const literal=name==='transform'?attr+'('+values[0]+')':values[0];
    parent.setAttribute(name,literal);
    for(const [k,v] of Object.entries({attributeName:name,dur:duration+'ms',repeatCount:'indefinite',
      calcMode:'linear',keyTimes,values:values.join(';')}))motion.setAttribute(k,v);
    parent.appendChild(motion)
  }
  for(const rect of Array.from(root.children))if(rect.localName==='rect')rect.remove();
  if($('includeBg')?.checked){
    const rect=node('rect');
    rect.setAttribute('width','100%');rect.setAttribute('height','100%');
    rect.setAttribute('fill',model.bg);root.insertBefore(rect,root.firstChild)
  }
  actors.forEach((actor,i)=>{
    const t=tracks[i],move=node('g'),turn=node('g');
    actor.removeAttribute('transform');
    root.replaceChild(move,actor);move.appendChild(turn);turn.appendChild(actor);
    addMotion(move,'translate',t.xy);addMotion(turn,'rotate',t.angle);
    if(scene)addMotion(actor,'fill',t.fill)
  });
  return new XMLSerializer().serializeToString(root)
}
