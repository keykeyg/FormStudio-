const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({TextEncoder});
const S=vm.runInContext(['vendor/earcut.js','vendor/glyphs.js','solid.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+'\nSolid',ctx);
let count=0;
for(const kind of S.kinds)for(const [width,height,hole,thickness] of [[68,28,4.5,3.2],[32,18,8,6],[160,120,0,1.6],[76.2,25.4,5,3]])for(const label of ['EMMA','LUNA','LOVE','JACK','HARPER','EMILY','KITTY','BOSS','HELLO WORLD','SOPHIA','I LOVE YOU','ABCDEFGH','HI','A','ABCDEFG123&-!.','CAT','TOM','MAX','ZOE','','OOO','ALEX']){
  const m=S.build({kind,width,height,hole,thickness,label});
  assert(m.volume>0);assert.equal(m.low[2],0);
  assert(Math.abs(m.dims[0]-m.s.width)<.001);
  assert.equal(S.stl(m).byteLength,84+50*m.tris.length);count++;
}
console.log(count,'closed design exports passed');
if(process.argv[2]){
  fs.mkdirSync(process.argv[2],{recursive:true});
  for(let kind of S.kinds)for(let label of ['EMMA','BOB','','ABC 123','SKY','LUNA']){
    const m=S.build({...S.defaults(kind),label,width:76.2});
    fs.writeFileSync(process.argv[2]+'/'+kind+'-'+label+'.stl',Buffer.from(S.stl(m)));
  }
}
