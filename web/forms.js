// Analytic paths used to draw the built-in SVGs. User files are always
// parsed independently. No poses are stored in these examples.
const kit=new Map([[sampleLogo,origami.raw]]);
function registerArt(rings,colors,viewBox){
  const raw=svgOf(rings.map((r,i)=>'<path fill="'+colors[i%colors.length]+'" d="M'+r.map(p=>p.join(' ')).join('L')+'Z"/>').join(''),viewBox);
  kit.set(raw,rings);
  return raw
}
const foldedType=(()=>{
  const faces=[],glyph=[],ink=['#e34c29','#fd873d','#ffaf51','#e75d2c','#ff9a45','#f8793a','#f9bc5b'];
  const rect=(a,x,y,w,h)=>a.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
  const cell=(a,x,y)=>a.push([[x,y],[x+1,y],[x,y+1]],[[x+1,y],[x+1,y+1],[x,y+1]]);
  for(let wing of [-1,1])for(let top of [true,false]){
    const n=top?6:4,w=[];
    for(let y=0;y<2;y++){
      w.push([[y,y],[y+1,y],[y+1,y+1]],[[n-y-1,y],[n-y,y],[n-y-1,y+1]]);
      for(let x=y+1;x<n-y-1;x+=2)rect(w,x,y,2,1)
    }
    for(let r of w)faces.push(r.map(([x,y])=>{
      const [a,b]=turn(top?[-3+(x-y)*.5,-3+(x+y)*.5]:[-(x+y)*.5,(x-y)*.5],(top?-2:-18)*Math.PI/180);
      return [(a-.025)*-wing,b+(top?-.03:.03)]
    }))
  }
  for(let x of [1,3])for(let y of [0,2])rect(glyph,x,y,1,2);
  cell(glyph,2,1);cell(glyph,2,3);
  rect(glyph,0,5,2,1);rect(glyph,3,5,2,1);cell(glyph,2,4);cell(glyph,2,5);
  for(let x of [1,3]){rect(glyph,x,6.45,1,2);cell(glyph,x,8.45)}
  cell(glyph,2,6.45);cell(glyph,2,8.45);
  return {logo:registerArt(faces,ink,'-4 -4 8 8'),spring:registerArt(glyph,ink,'-.5 -.5 6 10.45')}
})();
// Each tangram in this set uses exactly the same 24 triangles as the butterfly.
function paperForm(kind){
  const rings=[];
  function half(x,y,u,v,a,b){rings.push([[x,y],[u,v],[a,b]])}
  function square(x,y,flip){
    if(flip){half(x,y,x+1,y,x+1,y+1);half(x,y,x,y+1,x+1,y+1)}
    else{half(x,y,x+1,y,x,y+1);half(x+1,y+1,x+1,y,x,y+1)}
  }
  if(kind==='fish'){
    for(let a of [-1,1])for(let b of [-1,1]){
      let at=rings.length;
      square(0,0,true);half(1,0,2,0,1,1);half(0,1,0,2,1,1);
      for(let k=at;k<rings.length;k++)rings[k]=rings[k].map(([x,y])=>[a*x+.03*a,b*y+.015*b])
    }
    for(let b of [-1,1]){
      let at=rings.length;square(0,0,false);half(1,0,2,0,1,1);half(0,1,0,2,1,1);
      for(let k=at;k<rings.length;k++)rings[k]=rings[k].map(([x,y])=>[-4.12+x,b*y+.015*b])
    }
  }else if(kind==='spark'){
    for(let i=0;i<4;i++){
      const start=rings.length;
      square(1,1,i%2);
      half(0,2,1,1,1,2);half(2,0,2,1,1,1);
      half(-1,2,0,2,0,3);half(0,3,0,2,1,2);
      for(let j=start;j<rings.length;j++)rings[j]=rings[j].map(p=>turn(p,i*Math.PI/2))
    }
  }else if(kind==='heart'){
    for(let x=-2;x<2;x++)for(let y=-2;y<2;y++)if(x<0||y>=0)square(x,y,x===y);
    for(let i=0;i<rings.length;i++)rings[i]=rings[i].map(p=>turn(p,-Math.PI/4))
  }
  const colors=kind==='spark'?['#ffad54','#eb6430','#f58839','#ffd276','#e54b2a','#ff993e','#f67332']:kind==='heart'?['#f34153','#ff7980','#ff9b88','#e43259','#ff596f','#f04660']:['#00a6b3','#49d7da','#7ce6d1','#24c0ca','#17a6df','#3e80e6','#78edda'];
  return registerArt(rings,rings.map((r,i)=>colors[(i*5+Math.floor(i/3))%colors.length]),'-5 -4 9 8')
}
function shape(d,color='#ff8756',box){return svgOf('<path fill="'+color+'" fill-rule="evenodd" d="'+d+'"/>',box)}
const gallery=[
 ['물고기',paperForm('fish')],['하트',paperForm('heart')],
 ['별',shape(icons['별'],'#ffc34b')],
 ['초승달',shape('M83 78A46 46 0 1 1 41 4A43 43 0 0 0 83 78ZM76 4L81 21 97 26 81 31 76 48 71 31 55 26 71 21Z','#b9a4ff')],
 ['번개',shape('M52 2L14 55 45 55 31 98 89 35 55 35 75 2Z','#ffe56e')],
 ['꽃',svgOf(Array.from({length:8},(_,i)=>'<ellipse cx="50" cy="24" rx="10" ry="22" transform="rotate('+45*i+' 50 50)" fill="'+['#f2538a','#ff8567'][i%2]+'"/>').join('')+'<circle cx="50" cy="50" r="12" fill="#ffcb58"/>')],
 ['산',shape('M1 83L32 24 46 47 63 13 99 83ZM19 65L32 42 39 55 30 52ZM52 56L63 33 73 54 62 47Z','#62d4a4')],
 ['종이비행기',shape('M4 42L96 5 66 96 43 65 80 23 34 57Z','#8ccfff')],
 ['다이아',shape('M1 35L22 9H78L99 35 50 95ZM16 33H33L42 18H26ZM43 33H57L50 20ZM67 33H84L74 18H58ZM20 43L41 70 32 43ZM42 43L50 70 58 43ZM68 43L59 70 80 43Z','#82d0ed')],
 ['음표',shape('M35 22L87 9V72A16 13 0 1 1 78 60V29L44 38V82A16 13 0 1 1 35 70Z','#ffa75f')],
 ['나비',sampleLogo],['돛단배',origami.boat],['고리',examples[4][1]],['파도',examples[3][1]],
 ['홈',shape(icons['홈'],'#829cf7')],['메일',shape(icons['메일'],'#ffab55')],['보내기',shape(icons['공유'],'#67dbb5')],['사람',shape(icons['사람'],'#ea7c65')],['팔각별',paperForm('spark')]
].map(([label,raw])=>({label,raw,preset:true}));

// A high-contrast preset uses exactly the same geometry as the fish.
// Load it through pictureFor so the automatic mode sees real black pixels.
const blackFish=gallery[0].raw.replace(/fill="#[a-f0-9]{6}"/gi,'fill="#000000"');
kit.set(blackFish,kit.get(gallery[0].raw));
examples.push(['검정 물고기',blackFish]);
// Same file as examples/Cloud.svg, also available in the offline editor.
const cloudLogo=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 93">
  <path fill="#75baff" fill-rule="evenodd" d="M22 78C-5 78-6 40 17 36C21 2 69 -6 80 33C109 32 111 78 85 78ZM47 69H58V48H71L52 29L33 48H47Z"/>
</svg>
`;
examples.push(['구름',cloudLogo]);
