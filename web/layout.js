function layout(records,buttons,music,axis){
  const states=music?3:2,step=4+states*4,N=buttons.length;
  if(!records.length||records.length%step)throw Error('잘못된 조각 데이터입니다.');
  const tiles=[], bounds=Array.from({length:states},(_,s)=>Array.from({length:s?N:1},()=>[999,999,-1,-1]));
  for(let i=0;i<records.length;i+=step){
    const size=records[i],len=size||1,poses=[];
    for(let s=0;s<states;s++){
      const p=i+4+4*s,slot=records[p],x=records[p+1],y=records[p+2],r=records[p+3],z=bounds[s][slot];
      z[0]=Math.min(z[0],x);z[1]=Math.min(z[1],y);z[2]=Math.max(z[2],x+len);z[3]=Math.max(z[3],y+len);
      poses.push([x+len/2,y+len/2,r,slot])
    }
    tiles.push([size,records[i+1],records[i+2],records[i+3],poses])
  }
  let limits=Infinity,buttonsXY=[],landscape=axis==='row',cols=landscape?N:Math.min(3,N),rows=Math.ceil(N/cols);
  const height=axis==='free'?620:rows===1?460:596,width=960;
  for(let s=0;s<states;s++)for(let j=0;j<bounds[s].length;j++){
    let z=bounds[s][j],w=z[2]-z[0],h=z[3]-z[1];
    if(w<=0||h<=0)throw Error('버튼 도형을 다시 선택하세요.');
    let cw=s?850/cols:810,ch=s?(height-52)/rows:height-62;
    let col=j%cols,row=Math.floor(j/cols),m=Math.min(cols,N-row*cols);
    z[4]=s?480+(col-(m-1)/2)*cw:480;
    z[5]=s?height/2+(row-(rows-1)/2)*ch:height/2;
    limits=Math.min(limits,cw*(s?.79:1)/w,ch*(s?.83:1)/h);
    if(s===1)buttonsXY.push([z[4],z[5],cw*.96,ch*.97]);
  }
  for(let tile of tiles)tile[4].forEach((p,s)=>{
    const z=bounds[s][p[3]];
    p[0]=Math.round((z[4]+(p[0]-(z[0]+z[2])/2)*limits)*100)/100;
    p[1]=Math.round((z[5]+(p[1]-(z[1]+z[3])/2)*limits)*100)/100;
  });
  if(axis==='free'){
    for(const [j,b] of buttonsXY.entries()){
      const z=bounds[1][j];
      b[2]=Math.min(b[2],Math.max(66,(z[2]-z[0])*limits+18));
      b[3]=Math.min(b[3],Math.max(66,(z[3]-z[1])*limits+18));
    }
  }
  return {tiles,pitch:limits,width,height,buttonsXY,buttons,music}
}
