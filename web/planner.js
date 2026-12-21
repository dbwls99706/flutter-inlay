// Plan each state against the same source IDs. Only silhouette geometry and
// aggregate ink are cached. All budget allocation and matching go through Wasm.
function splitArt(mod,art,n){
  art.splits ||= new Map();
  if(art.splits.has(n))return art.splits.get(n);
  const groups=geometry(art);
  const parts=divide(mod,groups,n),box=boundsOf(parts.flat());
  const size=parts.reduce((sum,g)=>sum+massOf(g),0);
  if(!(size>0)||parts.length!==n)throw Error('도형의 면적이 부족해요.');
  const ink=parts.map(g=>averageInk(g,art,box));
  const info={parts,box,size,ink,paths:groups.length};
  if(art.splits.size>3)art.splits.clear();
  art.splits.set(n,info);return info
}
const center=[480,235],round4=x=>Math.round(x*1e4)/1e4;
function asFrames(info,scale){
  const {parts,box}=info;
  return parts.map(g=>frameOf(mapLoops(g,([x,y])=>[480+(x-box.x)*scale,235+(y-box.y)*scale]),0))
}
function buildShapes(mod,arts,names,n,rigid){
  const infos=arts.map(a=>splitArt(mod,a,n));
  const relative=infos.map(info=>Math.sqrt(infos[0].size/info.size));
  const fits=infos.map(info=>Math.min(798/info.box.w,360/info.box.h));
  const common=Math.min(...fits.map((s,k)=>s/relative[k]));
  const source=asFrames(infos[0],common);
  const refs=source.map(f=>({frame:f,angle:0,shift:0}));
  const all=[refs],same=[true],lookup=[source.map((_,i)=>i)];
  for(let j=1;j<infos.length;j++){
    const frames=asFrames(infos[j],common*relative[j]);
    const plan=pairShapes(mod,source,frames);
    lookup.push(plan.map(m=>frames.indexOf(m.frame)));
    const congruent=plan.every((p,i)=>{
      let [a,b]=correspondence([refs[i],p]);
      return a.every((r,h)=>r.every(([x,y],k)=>Math.hypot(x-b[h][k][0],y-b[h][k][1])<.04))
    });
    same.push(congruent);all.push(plan)
  }
  // Keep the true size of congruent pieces across the sequence. A very long
  // word shouldn't force the original or other unrelated logos to shrink.
  const unit=rigid?common:Math.min(...fits.map((s,k)=>same[k]?s/relative[k]:Infinity));
  const scales=infos.map((_,j)=>rigid||same[j]?unit*relative[j]:fits[j]);
  const tiles=source.map((f,i)=>{
    const poses=[],paths=[],inks=[];
    all.forEach((state,j)=>{
      const p=state[i],v=scales[j]/(common*relative[j]);
      poses.push([...p.frame.ctr.map((u,k)=>round4(center[k]+(u-center[k])*v)),p.angle*2/Math.PI,0]);
      const shape=same[j]?f.local:correspondence([p])[0];
      const k=same[j]?unit/common:v;
      paths.push(mapLoops(shape,([x,y])=>[round4(k*x),round4(k*y)]));
      inks.push(infos[j].ink[lookup[j][i]])
    });
    return [1,...inks[0],poses,paths,inks]
  });
  const coverage=same.map(()=>100);
  if(rigid)for(let j=1;j<infos.length;j++)if(!same[j]){
    const local=tiles.map(t=>[1,0,0,0,[t[4][0],t[4][j]],[t[5][0],t[5][j]]]);
    coverage[j]=rigidFit(local,[[480,235,885,410]],false);
    local.forEach((t,i)=>tiles[i][4][j]=t[4][1])
  }
  const shots=infos.map(({box},j)=>{
    const w=box.w*scales[j],h=box.h*scales[j];
    return {url:arts[j].texture.toDataURL(),rect:[480-w/2,235-h/2,w,h]}
  });
  return {tiles,flow:true,width:960,height:470,pitch:16,buttons:[],buttonsXY:[],music:false,outline:true,
    names,same,coverage,rigid,exact:same.every(Boolean),shots,surfaces:arts.map(a=>a.texture),paths:infos[0].paths}
}
