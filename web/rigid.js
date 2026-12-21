// Refine only rigid positions. The grid is a scratch overlap estimator. The
// renderer always receives the original polygon, unchanged in local space.
function rigidFit(tiles,boxes,music){
  const W=88,half=W/2;
  let counted=0,covered=0;
  function spans(loops){
    const b=boundsOf(loops),result=[],xs=[];
    for(let y=Math.ceil(b.t);y<=b.b;y++){
      xs.length=0;
      for(let r of loops){
        let p=r.at(-1);
        for(let q of r){
          if((q[1]>y)!==(p[1]>y))xs.push(q[0]+(p[0]-q[0])*(y-q[1])/(p[1]-q[1]));
          p=q
        }
      }
      xs.sort((a,b)=>a-b);
      for(let k=0;k+1<xs.length;k+=2)for(let x=Math.ceil(xs[k]);x<xs[k+1];x++)result.push(x,y)
    }
    return result
  }
  for(let state=1;state<=(music?2:1);state++)for(let j=0;j<boxes.length;j++){
    const members=tiles.filter(t=>t[4][state][3]===j);
    if(state===2&&j!==1){for(let t of members)t[4][2]=t[4][1].slice();continue}
    const [cx,cy,w,h]=boxes[j];
    let desired=[];
    for(const t of members){
      const [x,y,r]=t[4][state];
      desired.push(...mapLoops(t[5][state],p=>plus(turn(p,r*Math.PI/2),[x-cx,y-cy])))
    }
    const b=boundsOf(desired),scale=66/Math.max(b.w,b.h);
    const pixels=new Uint8Array(W*W),occupancy=new Uint8Array(W*W);
    const goal=spans(mapLoops(desired,([x,y])=>[x*scale+half,y*scale+half]));
    for(let k=0;k<goal.length;k+=2)pixels[goal[k+1]*W+goal[k]]=1;
    if(goal.length<24)continue;
    const weights=new Int16Array(W*W),directions=[-1,1,-W,W];
    for(let i=0;i<W*W;i++){
      let edge=pixels[i]&&directions.some(d=>!pixels[i+d]);
      weights[i]=pixels[i]?(edge?19:14):-11
    }
    const fitted=members.map(t=>{
      const [x,y,r]=t[4][state],ix=Math.round((x-cx)*scale)+half,iy=Math.round((y-cy)*scale)+half;
      let bank=new Map();
      function shape(a){
        a=(a%72+72)%72;
        if(!bank.has(a)){
          const angle=r*Math.PI/2+a*Math.PI/36;
          bank.set(a,spans(mapLoops(t[5][0],p=>turn([p[0]*scale,p[1]*scale],angle))))
        }
        return bank.get(a)
      }
      return {t,ix,iy,x:ix,y:iy,r,a:0,shape,base:shape(0).length/2}
    });
    function install(o,delta){
      const pts=o.shape(o.a);
      for(let k=0;k<pts.length;k+=2){
        const x=o.x+pts[k],y=o.y+pts[k+1];
        if(x>=0&&y>=0&&x<W&&y<W)occupancy[y*W+x]+=delta
      }
    }
    function score(o,x,y,angle,points){
      let value=0;
      for(let k=0;k<points.length;k+=2){
        const u=x+points[k],v=y+points[k+1];
        if(u<0||v<0||u>=W||v>=W||Math.abs(u-half)*2>w*scale||Math.abs(v-half)*2>h*scale){value-=25;continue}
        let i=v*W+u;
        value+=occupancy[i]? -6:weights[i]
      }
      const travel=(x-o.ix)**2+(y-o.iy)**2;
      return value-.035*travel-4*Math.abs(points.length/2-o.base)
    }
    for(let o of fitted)install(o,1);
    for(let [step,turns] of [[4,[-18,-9,-4,0,4,9,18,36]],[3,[-6,-3,0,3,6]],[2,[-3,-1,0,1,3]],[1,[-2,-1,0,1,2]],[1,[-1,0,1]]]){
      for(let o of fitted.reverse()){
        install(o,-1);
        const start=[o.x,o.y,o.a];
        let best=score(o,o.x,o.y,o.a,o.shape(o.a));
        for(const dr of turns){
          let a=start[2]+dr,pts=o.shape(a);
          for(let dx=-step;dx<=step;dx+=step)for(let dy=-step;dy<=step;dy+=step){
            let x=start[0]+dx,y=start[1]+dy;
            let v=score(o,x,y,a,pts);if(v>best){best=v;o.x=x;o.y=y;o.a=a}
          }
        }
        install(o,1)
      }
    }
    for(const o of fitted)o.t[4][state]=[cx+(o.x-half)/scale,cy+(o.y-half)/scale,o.r+o.a/18,j];
    if(state===1)for(let i=0;i<W*W;i++)if(pixels[i]){counted++;if(occupancy[i])covered++}
  }
  return counted?Math.round(100*covered/counted):0
}
