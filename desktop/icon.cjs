// Produce a multi-resolution Windows icon from the three layers of the app's mark.
const fs=require('node:fs');
const sizes=[16,24,32,48,64,128,256];
function dib(n){
  const b=Buffer.alloc(40+n*n*4+n*4*Math.ceil(n/32));
  b.writeUInt32LE(40);b.writeUInt32LE(n,4);b.writeUInt32LE(2*n,8);
  b.writeUInt16LE(1,12);b.writeUInt16LE(32,14);b.writeUInt32LE(n*n*4,20);
  const inset=n*.045,curve=n*.205,edge=n/2-inset-curve;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let mark=0,alpha=0;
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      let u=x+(i+.5)/4-n/2,v=y+(j+.5)/4-n/2;
      if(Math.hypot(Math.max(0,Math.abs(u)-edge),Math.max(0,Math.abs(v)-edge))>curve)continue;
      alpha++;let a=Math.abs(u*52/n),h=v*52/n;
      if(a<16&&(Math.abs(h+8)<=9-.56*a||(h+.56*a>=5&&h+.56*a<=11)||(u<0&&a>=4&&h+.56*a>=15&&h+.56*a<=20)))mark++;
    }
    let p=40+((n-1-y)*n+x)*4;
    for(let [i,c] of [234,78,57].entries())b[p+i]=alpha?Math.round(c+(255-c)*mark/alpha):0;
    b[p+3]=Math.round(alpha*255/16);
    if(!alpha)b[40+n*n*4+(n-1-y)*4*Math.ceil(n/32)+(x>>3)]|=128>>(x%8);
  }
  return b;
}
const bits=sizes.map(dib),h=Buffer.alloc(6+16*bits.length);
h.writeUInt16LE(1,2);h.writeUInt16LE(bits.length,4);
let offset=h.length;
bits.forEach((b,i)=>{let e=6+16*i;h[e]=h[e+1]=sizes[i]&255;h.writeUInt16LE(1,e+4);h.writeUInt16LE(32,e+6);
  h.writeUInt32LE(b.length,e+8);h.writeUInt32LE(offset,e+12);offset+=b.length;});
fs.writeFileSync(process.argv[2],Buffer.concat([h,...bits]));
