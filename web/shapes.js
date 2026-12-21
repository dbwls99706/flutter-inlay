const svgOf=(d,box='0 0 100 100')=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'">'+d+'</svg>';
const mosaicLogo=svgOf(`<g id="left">
<path fill="#ff934e" d="M2 5L49 48 15 43Z"/>
<path fill="#ef512c" d="M2 5L15 43 3 34Z"/>
<path fill="#ffb347" d="M2 5L32 32 15 29Z"/>
<path fill="#fa6d32" d="M3 34L49 48 19 49Z"/>
<path fill="#fb7a39" d="M49 51L12 55 23 86Z"/>
<path fill="#ffb340" d="M12 55L35 54 19 74Z"/>
<path fill="#ed4926" d="M23 86L34 58 49 51Z"/>
</g><use href="#left" transform="translate(100 0) scale(-1 1)"/>`);
const origami=(()=>{
const unit=38,rad=Math.PI/180;
function rot(x,y,ang){let c=Math.cos(ang*rad),s=Math.sin(ang*rad);return [x*c-y*s,x*s+y*c]}
function part(x,y,a){let [dx,dy]=rot(1/3,1/3,a);return [x+dx,y+dy,a]}
function sq(x,y,r=false){return r?[part(x+1,y,90),part(x,y+1,-90)]:[part(x,y,0),part(x+1,y+1,180)]}
function place(p,x,y,ang=0){let [dx,dy]=rot(p[0],p[1],ang);return [x+dx,y+dy,p[2]+ang]}
const colors=['#ce452b','#ef5d2d','#fa8544','#fc9a46','#ffb853','#d24528','#f4732f','#fca84a','#c03524','#ed5c29','#fc8f38','#e65027'];
function large(){return [...sq(0,0,true),part(1,0,0),part(0,1,0)]}
const upper=[part(-3,-2,-90),...sq(-3,-2,true),part(-2,-1,-90),part(-2,-1,90),...sq(-2,-1,true),part(-1,0,-90)];
const lower=large().map(p=>place(p,-2,0));
const left=[...upper.map(p=>place(p,-.025,-.03,-2)),...lower.map(p=>place(p,-.025,.03,-18))];
const right=left.map(([x,y,a])=>[-x,y,90-a]);
const emblem=[...left,...right];
function skips(x,a){return [-1,1].flatMap(n=>large().map(p=>place(p,x+n*.84,0,a)))}
const prev=skips(-5.75,-45),next=skips(5.75,135);
const playA=[...sq(0,0,true),part(1,0,0),part(0,1,0)].map(p=>place(p,-.83,0,0));
const playB=playA.map(([x,y,a])=>[x,-y,-90-a]);
const pause=[-1.28,.28].flatMap(x=>[...sq(x,-1),...sq(x,0,true)]);
const play=[...prev,...playA,...playB,...next],paused=[...prev,...pause,...next];

function triangleAt([x,y,a]){
  return [[-1/3,-1/3],[2/3,-1/3],[-1/3,2/3]].map(([u,v])=>{let [dx,dy]=rot(u,v,a);return [x+dx,y+dy]})
}
const art=svgOf(emblem.map((p,i)=>'<path fill="'+colors[i%12]+'" d="M'+triangleAt(p).map(([x,y])=>[(x+4).toFixed(7),(y+4).toFixed(7)].join(' ')).join('L')+'Z"/>').join(''),'0 0 8 8');
const hull=[part(-1,0,90),...sq(-1,0),...sq(0,0,true),part(1,0,0)];
const small=[...hull,...large().map(p=>place(p,.16,-.1,180)),part(.27,-.1,-90),part(.24,-2.08,-45)];
const blues=['#3e72d6','#439fee','#3982e4','#3ca7ed','#56c6f2','#47b4ef','#83dfef','#56bddb','#a6f8ed','#77dbf2','#fff3ca','#ff814a'];
const boat=svgOf(small.map((p,i)=>'<path fill="'+blues[i]+'" d="M'+triangleAt(p).map(([x,y])=>[(x+4).toFixed(7),(y+4).toFixed(7)].join(' ')).join('L')+'Z"/>').join(''),'0 0 8 8');
const smallPrev=[part(-.4,0,-45),part(.4,0,-45)];
const smallNext=[part(-.4,0,135),part(.4,0,135)];
// Three icons made from the same unit triangles as the butterfly.
const grid=[0,1.28].flatMap(x=>[0,1.28].flatMap(y=>sq(x,y,x===y))).map(triangleAt);
const arm=[[[0,0],[1,-1],[1,0]],[[1,-1],[2,-1],[1,0]]];
const leftAngle=arm.concat(arm.map(r=>r.map(([x,y])=>[x,-y])));
const code=leftAngle.concat(leftAngle.map(r=>r.map(([x,y])=>[4.3-x,y])));
const menu={'작업':grid,'재생':[...playA,...playB].map(triangleAt),'코드':code};
return {art,boat,menu,raw:emblem.map(triangleAt),play:play.map(triangleAt),pause:paused.map(triangleAt),smallPrev:smallPrev.map(triangleAt),smallNext:smallNext.map(triangleAt)}
})();
const sampleLogo=origami.art;
const examples=[['나비',sampleLogo],['돛단배',origami.boat],['날개',mosaicLogo],['파도',svgOf(`<defs><linearGradient id="sea" x2=".8" y2="1"><stop stop-color="#70efe0"/><stop offset="1" stop-color="#4476fd"/></linearGradient></defs><g fill="none" stroke="url(#sea)" stroke-width="10" stroke-linecap="round"><path d="M8 34Q24 6 50 25T92 16M8 58Q24 30 50 49T92 40M8 82Q24 54 50 73T92 64"/></g>`)],['고리',svgOf(`<path fill="#a28aff" fill-rule="evenodd" d="M50 2A48 48 0 1 0 50.01 2M50 18A32 32 0 1 0 50.01 18"/><path fill="#ffc17a" d="M50 25 57 43 75 50 57 57 50 75 43 57 25 50 43 43Z"/>`)],['글자',svgOf(`<path fill="#eeebdf" d="M0 0H58V16H19V35H53V51H19V80H0ZM68 0H88V64H123V80H68ZM134 0H154V80H134ZM165 0H223V16H204V80H184V16H165Z"/>`,'0 0 223 80')]];
const icons={
  '이전 곡':'M48 13V87L3 50ZM97 13V87L52 50Z',
  '재생':'M18 5L94 50L18 95Z','일시정지':'M15 10H42V90H15ZM58 10H85V90H58Z',
  '다음 곡':'M3 13L48 50 3 87ZM52 13L97 50 52 87Z',
  '홈':'M3 44L50 3 97 44V96H63V62H37V96H3Z',
  '작업':'M2 2H45V45H2ZM55 2H98V45H55ZM2 55H45V98H2ZM55 55H98V98H55Z',
  '코드':'M0 50L22 28H44L22 50L44 72H22ZM100 50L78 28H56L78 50L56 72H78Z',
  '메일':'M2 18H98L50 53ZM2 29L50 66L98 29V86H2Z',
  '좋아요':'M50 94L10 55C-18 22 23 -10 50 20C77 -10 118 22 90 55Z',
  '저장':'M16 4H84V97L50 72L16 97Z',
  '공유':'M52 7L97 47 52 88V66Q22 65 3 93Q5 38 52 31Z',
  '별':'M50 0L64 34L100 37L72 61L81 97L50 78L19 97L28 61L0 37L36 34Z',
  '더하기':'M39 5H61V39H95V61H61V95H39V61H5V39H39Z',
  '닫기':'M3 18L18 3L50 35L82 3L97 18L65 50L97 82L82 97L50 65L18 97L3 82L35 50Z',
  '사람':'M50 4a22 22 0 1 0 .01 0M8 96V84Q8 55 50 55Q92 55 92 84V96Z',
  '화살표':'M5 38H56L34 16L49 1L98 50L49 99L34 84L56 62H5Z'
};
const symbolSvg=name=>svgOf('<path d="'+icons[name]+'"/>');
const presetLists={music:['이전 곡','재생','다음 곡'],nav:['홈','작업','메일'],social:['좋아요','저장','공유'],custom:['별']};
function pickConfig(k){return {icon:k,label:k,url:'',raw:null}}
