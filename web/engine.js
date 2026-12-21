// Only the three in-memory system calls imported by the compiled Rattle module.
function execute(module, packet){
  let pos=0, chunks=[], logs='', memory;
  const view=(p,n)=>new Uint8Array(memory.buffer,Number(BigInt.asUintN(32,p)),Number(n));
  const sys={
    read(fd,p,n){const input=packet.subarray(pos,pos+Number(n)); view(p,input.length).set(input);pos+=input.length;return BigInt(input.length)},
    report(p,n){logs+=new TextDecoder().decode(view(p,n));return n},
    write(fd,p,n){if(Number(fd)!==1)return sys.report(p,n);chunks.push(view(p,n).slice());return n}
  };
  const fail=k=>{throw Error('Rattle '+k+' '+logs)};
  const vm=new WebAssembly.Instance(module,{sys,rattle:{trap:fail,abort:fail,remainder:(a,b)=>a%b}});
  memory=vm.exports.memory;
  const code=vm.exports._start();
  if(code===4)throw Error('도형의 면적이 부족해요. 선이 더 굵거나 배경이 투명한 SVG를 선택하세요.');
  if(code)fail(code);
  const answer=new Uint8Array(chunks.reduce((v,x)=>v+x.length,0));let at=0;
  for(const chunk of chunks){answer.set(chunk,at);at+=chunk.length}
  return answer;
}
function inputBytes(masks,slots,detail,block){
  const p=new Uint8Array(4+224*224*4*masks.length);
  p.set([slots,(masks.length-1)/slots,detail,block]);
  masks.forEach((mask,i)=>{if(mask.length!==224*224*4)throw Error('SVG 크기 오류');p.set(mask,4+i*mask.length)});
  return p;
}
