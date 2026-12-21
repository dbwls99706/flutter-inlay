const titles=['햇살의 조각','물결 위의 달','창가의 오후'];
const scores=[[62,66,69,73,76,73,69,66,59,62,66,69,73,69,66,62,55,59,62,66,69,66,62,59,57,61,64,69,71,69,64,61],[57,64,69,72,71,64,60,64,53,60,65,69,72,69,65,60,55,62,67,71,69,62,59,62,52,59,64,67,71,67,64,59],[60,67,72,76,79,76,74,72,64,71,76,79,83,79,76,71,57,64,69,72,76,72,69,64,53,60,65,69,72,69,65,60]];
const rate=24000,duration=i=>[.32,.44,.28][i]*64;
const tones=new Map();
function noteSamples(midi,low){
let key=2*midi+Number(low);if(tones.has(key))return tones.get(key);
let v=new Float32Array(rate*1.6),d=2*Math.PI*440*2**((midi-69)/12)/rate;
let decay=Math.exp(-4.2/rate),bass=Math.exp(-1.65/rate),a=.128,base=.10;
for(let j=0;j<v.length;j++){
let f=j*d;
v[j]=(a*(Math.sin(f)+.26*Math.sin(f*2.003)+.12*Math.sin(f*3))+(low?base*Math.sin(f*.5):0))*(j<185?j/185:1)*(j>v.length-500?(v.length-j)/500:1);
a*=decay;base*=bass;
}
tones.set(key,v);return v
}
function sound(i){
let v=new Float32Array(Math.round(rate*duration(i))),note=v.length/64;
for(let k=0;k<64;k++){
let sample=noteSamples(scores[i][k%32]+(k>=32&&k%4===3?12:0),k%8===0),start=Math.round(k*note),n=Math.min(sample.length,v.length-start);
for(let j=0;j<n;j++)v[start+j]+=sample[j];
}
for(let i=0;i<5000;i++)v[v.length-1-i]*=i/5000;
return v}

let idx=0,elapsed=0,src,ctx,active=false,audioCache=[];
function now(){return active?Math.min(duration(idx),elapsed+Math.max(0,ctx.currentTime-src.t0)):elapsed}
function halt(){if(active){elapsed=now();src.onended=null;src.stop();src.disconnect();active=false}}
function listen(){
  ctx ||= new (window.AudioContext||window.webkitAudioContext)();
  ctx.resume().catch(()=>notice('브라우저 소리 재생 권한을 확인해 주세요.'));
  if(!audioCache[idx]){const data=sound(idx),buf=ctx.createBuffer(1,data.length,rate);buf.getChannelData(0).set(data);audioCache[idx]=buf}
  src=ctx.createBufferSource();src.buffer=audioCache[idx];src.connect(ctx.destination);
  if(elapsed>=duration(idx)-.01)elapsed=0;
  src.onended=()=>{active=false;elapsed=0;switchState(1)};
  src.t0=ctx.currentTime;src.start(0,elapsed);active=true;
}
function soundAction(j){
  if(j===1){active?halt():listen();switchState(active?2:1);return}
  const was=active;halt();idx=(idx+(j===0?2:1))%3;elapsed=0;if(was)listen();statusUI();
}
function timer(){
  const n=now();$('seek').value=Math.round(n/duration(idx)*1000);
  const fmt=t=>'0:'+String(Math.floor(t)).padStart(2,'0');
  $('clock').textContent=fmt(n)+' / '+fmt(duration(idx));
}
$('seek').oninput=()=>{const was=active;halt();elapsed=duration(idx)*$('seek').value/1000;if(was)listen();timer()};
setInterval(()=>{if(active)timer()},200);
