const fs=require('fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
const {execute}=new Function(fs.readFileSync('web/engine.js','utf8')+'\nreturn {execute}')();
const mod=new WebAssembly.Module(fs.readFileSync('dist/fold.wasm'));
const compare=packet=>{
  const out=execute(mod,packet);
  const binary=require('node:child_process').execFileSync(process.env.NATIVE,[],{input:packet});
  assert(Buffer.from(out).equals(binary));
  return out
}
for(let n of [6,9,12,16,24,32,48]){
  let packet=new Uint8Array([250,3,n,0,120,0,240,0,100,0]);
  assert.equal(compare(packet).reduce((a,b)=>a+b),n);
  packet=new Uint8Array(4+n*200);packet.set([251,n,0,0]);
  const view=new DataView(packet.buffer);let at=4;
  for(let s=0;s<2;s++)for(let i=0;i<n;i++){
    const j=s?n-1-i:i;
    for(let k=-1;k<24;k++){
      let a=(k+j*s)*Math.PI/12;
      for(let x of k<0?[j*16,150]:[(150+j*12)*Math.cos(a),(310+j*7)*Math.sin(a)]){
        view.setUint16(at,32768+Math.round(x),true);at+=2
      }
    }
  }
  let result=compare(packet);
  for(let j=0;j<n;j++)assert.equal(result[2*j],n-1-j)
}
console.log('PASS · Wasm and native assignment agree at all seven cut counts.')
for(let k=0;k<12;k++){
  const packet=new Uint8Array(4+96*2);packet.set([252,1]);
  let v=new DataView(packet.buffer);
  for(let y=0;y<7;y++){
    const row=(y+2)*3;
    v.setUint32(4+4*(y+12),row<<k,true);
    v.setUint32(100+4*(y+k),row<<5,true)
  }
  const r=compare(packet);assert.equal(r[0],23+k-5);assert.equal(r[1],23+12-k);
  assert.equal(r[2],Array.from({length:7},(_,j)=>((j+2)*3).toString(2).split('1').length-1).reduce((a,b)=>a+b));
}
console.log('PASS · 12 rigid translation and overlap fixtures, Rattle native and wasm.')
// Compare command 253 against all 180 unique permutations. The packet
// returns predecessor steps from the full state back to the empty strip.
const widths=[2,5,3,7],rows=[0,0,1,2,2,3],length=rows.reduce((s,j)=>s+widths[j],0);
for(let seed=0;seed<8;seed++){
  const spans=Array.from({length:10},(_,i)=>{
    const a=(seed*11+i*7)%length;
    return [a,a+1+(seed+7*i)%(length-a)]
  });
  const packet=new Uint8Array(16+spans.length*4),v=new DataView(packet.buffer);
  packet.set([253,0,spans.length,0,2,1,2,1]);
  [...widths,...spans.flat()].forEach((x,i)=>v.setUint16(8+i*2,x,true));
  const order=Array.from(compare(packet)).reverse();
  assert.deepEqual(order.slice().sort(),rows);
  const crossings=y=>spans.filter(([a,b])=>a<y&&y<b).length;
  function brute(rest,y){
    if(!rest.length)return 0;
    return Math.min(...Array.from(new Set(rest),j=>{
      const next=rest.slice();next.splice(next.indexOf(j),1);
      return crossings(y+widths[j])+brute(next,y+widths[j])
    }))
  }
  let y=0;
  assert.equal(order.reduce((cost,j)=>cost+crossings(y+=widths[j]),0),brute(rows,0));
  v.setUint16(18,length+1,true);
  assert.throws(()=>execute(mod,packet))
}
console.log('PASS · Rattle strip ordering agrees with exhaustive search and rejects out-of-range spans.')
