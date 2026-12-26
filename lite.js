'use strict';
const el=id=>document.getElementById(id);
const names={heart:'Heart keychain',star:'Star keychain',coin:'Round keychain',tag:'Key tag',plate:'Nameplate',box:'Open tray'};
const palette={Coral:'#ff785c',Pink:'#ed5889',Violet:'#8c79ef',Blue:'#4784ef',Teal:'#21b6a0',Gold:'#f5bb46',Cream:'#f5efe4',Graphite:'#384554'};
const preview=Preview.attach(el('viewer'));
let data=Solid.defaults(),mesh,unit='mm',past=[],future=[],timeout,editTime=0,editKey='',engine={},latest=0;
const factor=()=>unit==='mm'?1:25.4;
const show=n=>String(+(n/factor()).toFixed(unit==='mm'?1:3));
const msg=(s,ms=3300)=>{clearTimeout(timeout);el('toast').textContent=s;el('toast').hidden=false;timeout=setTimeout(()=>el('toast').hidden=true,ms);};
function reply(s){el('reply').hidden=!s;el('reply').textContent=s||'';}
function download(content,name,type){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function filename(){return [data.kind,data.label.trim().replace(/[^A-Z0-9]+/g,'-'),String(data.width)+'mm'].filter(Boolean).join('-');}
function refresh(fast=false){
  const s=data;
  preview.set(mesh,el('contrast').checked,fast);
  el('title').textContent=names[s.kind];el('size').textContent=mesh.dims.map(show).join(' × ')+' '+unit;
  el('undo').disabled=!past.length;el('redo').disabled=!future.length;
  if(el('label').value!==s.label)el('label').value=s.label;
  el('count').textContent=s.label.length+' / 14';
  el('tone').style.visibility=s.label.trim()?'visible':'hidden';
  for(let b of document.querySelectorAll('.tile'))b.setAttribute('aria-pressed',b.dataset.kind===s.kind);
  for(let b of document.querySelectorAll('.swatch'))b.setAttribute('aria-pressed',b.dataset.value===s.color.toLowerCase());
  el('custom').classList.toggle('active',!Object.values(palette).includes(s.color.toLowerCase()));
  el('picker').value=s.color;
  for(let b of ['mm','inch'])el(b).setAttribute('aria-pressed',unit===(b==='mm'?'mm':'in'));
  let fields={width:'Width'};
  if(['tag','plate','box'].includes(s.kind))fields.height=s.kind==='box'?'Front to back':'Height';
  fields.thickness=s.kind==='box'?'Wall & base':'Thickness';
  if(s.kind==='box')fields.depth='Tray height';else fields.hole='Hole diameter';
  const form=el('fields');
  if(form.dataset.layout!==s.kind+unit){
    form.replaceChildren();form.dataset.layout=s.kind+unit;
    for(let [k,caption] of Object.entries(fields)){
      let label=document.createElement('label');label.textContent=caption;
      let wrap=document.createElement('div');wrap.className='dim';
      let input=document.createElement('input');input.type='number';input.id=k;input.step=unit==='mm'?'0.1':'any';input.inputMode='decimal';
      input.setAttribute('aria-label',caption+' in '+unit);
      input.addEventListener('change',()=>{if(input.value===''){input.value=show(data[k]);return}
        update({[k]:input.valueAsNumber*factor()},k);input.value=show(data[k]);});
      input.addEventListener('keydown',e=>{if(e.key==='Enter')input.blur()});
      let suffix=document.createElement('span');suffix.textContent=unit;
      wrap.append(input,suffix);label.append(wrap);form.append(label);
    }
  }
  for(let k in fields){
    const inp=el(k),[a,b]=Solid.limits(s)[k];inp.value=show(s[k]);inp.min=show(a);inp.max=show(b);
    inp.title=show(a)+'–'+show(b)+' '+unit+(k==='hole'?' · Set to zero to remove':'');
  }
  el('warning').textContent=mesh.size&&mesh.size<4?'Small lettering may disappear in the slicer. Try a shorter name or a wider base.':'';
}
function setDesign(state,key=''){
  let next;
  try{next=Solid.build(state)}catch(e){msg(e.message);refresh();return false}
  if(JSON.stringify(next.s)!==JSON.stringify(data)){
    let now=Date.now();if(!key||key!==editKey||now-editTime>900){past.push(data);if(past.length>80)past.shift();}
    editKey=key;editTime=now;future=[];latest++;
  }
  data=next.s;mesh=next;refresh(key==='label'||key==='color');return true;
}
function update(patch,key=''){
  let base=patch.kind&&patch.kind!==data.kind?{...Solid.defaults(patch.kind),color:data.color,label:data.label}:data;
  const next={...base,...patch};const desired=Solid.normalize(next);
  const adj=Object.keys(next).filter(k=>typeof next[k]==='number'&&Math.abs(next[k]-desired[k])>.051);
  reply('');
  let ok=setDesign(next,key);
  if(ok&&adj.length)msg('Adjusted to fit · '+adj.map(k=>k+' '+show(desired[k])+' '+unit).join(', '),5000);
  return ok;
}
function travel(a,b){
  if(!a.length)return;b.push(data);data=a.pop();editKey='';latest++;mesh=Solid.build(data);reply('');refresh();
}
el('undo').onclick=()=>travel(past,future);el('redo').onclick=()=>travel(future,past);
el('help').onclick=()=>{el('guideStatus').textContent=engine.message||'Shapes, lettering and size edits work locally. This version uses built-in commands.';el('guide').showModal();};
el('close').onclick=el('done').onclick=()=>el('guide').close();
el('top').onclick=()=>preview.view(true);
el('home').onclick=el('reset').onclick=()=>preview.view(false);
el('more').onclick=()=>preview.magnify(1.17);el('less').onclick=()=>preview.magnify(1/1.17);
el('mm').onclick=()=>{unit='mm';refresh()};el('inch').onclick=()=>{unit='in';refresh()};
el('contrast').onchange=()=>refresh();
el('label').addEventListener('input',e=>{
  const pos=e.target.selectionStart,text=Solid.cleanLabel(e.target.value);
  if(text!==e.target.value.toUpperCase())msg('Use A–Z, numbers, spaces or ! + - . & \u0027');
  update({label:text},'label');e.target.setSelectionRange(pos,pos);
});
el('save').onclick=()=>download(JSON.stringify({format:'FormStudioLite',version:1,design:data},null,2),filename()+'.form.json','application/json');
el('load').onclick=()=>el('file').click();
el('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>16384)throw Error();
    const input=JSON.parse(await file.text()),d=input.design;
    if(input.format!=='FormStudioLite'||input.version!==1||!d||!Solid.kinds.includes(d.kind)||Object.keys(Solid.defaults()).some(k=>typeof d[k]!==typeof data[k]))throw Error();
    if(setDesign(d)){preview.view();reply('');msg('Design opened');}
  }catch{msg('Open a .form.json design saved with Form Studio Lite.');}
  finally{e.target.value='';}
};
el('export').onclick=()=>{
  try{download(Solid.stl(mesh),filename()+'.stl','model/stl');msg('Open the STL in your printer’s slicer at 100% scale.',4600);}
  catch{msg('Could not create this STL. Try a shorter label.');}
};
document.addEventListener('keydown',e=>{
  if(!(e.metaKey||e.ctrlKey))return;
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();el('save').click();}
  if(k==='z'&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();el(e.shiftKey?'redo':'undo').click();}
});
const tiles=[];
for(let [kind,title,color] of [['heart','Heart','#ff785c'],['tag','Key tag','#5989ed'],['star','Star','#ffb436'],['coin','Coin','#32b99e'],['plate','Nameplate','#937bf1'],['box','Tray','#fa829f']]){
  let b=document.createElement('button');b.className='tile';b.dataset.kind=kind;b.title=names[kind];
  let c=document.createElement('canvas');c.setAttribute('aria-hidden','true');b.append(c,title);el('shapes').append(b);
  b.onclick=()=>{if(data.kind!==kind){update({kind});preview.view();}};
  let m=Solid.build({...Solid.defaults(kind),label:kind==='plate'?'ABC':'',color,thickness:kind==='box'?3.4:5.5});
  tiles.push(()=>Preview.draw(c,m,-.24,.94,1,false,true,true));
}
new ResizeObserver(()=>tiles.forEach(f=>f())).observe(el('shapes'));
for(let [name,v] of Object.entries(palette)){
  const b=document.createElement('button');b.className='swatch';b.dataset.value=v;b.style.setProperty('--color',v);
  b.title=name;b.setAttribute('aria-label',name);b.onclick=()=>update({color:v});el('swatches').append(b);
}
el('swatches').insertAdjacentHTML('beforeend','<label id="custom" title="Custom color"><svg><use href="#plus"/></svg><input id="picker" type="color" aria-label="Custom color"></label>');
el('picker').oninput=e=>update({color:e.target.value},'color');
async function getEngine(){
  if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')return;
  try{
    const r=await fetch('/api/status',{cache:'no-store'});if(!r.ok)return;
    engine=await r.json();
    el('engine').textContent=engine.ready?'Local AI · 2B':engine.loading?'Loading AI…':'Offline';
    if(engine.ready)el('engine').textContent='Local AI · '+engine.model.split('-').pop();
    el('engine').title=engine.message;
    if(engine.loading)setTimeout(getEngine,1400);
  }catch{el('engine').textContent='Offline';}
}
el('prompt').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!el('make').disabled)el('promptForm').requestSubmit();}});
el('promptForm').onsubmit=async e=>{
  e.preventDefault();let prompt=el('prompt').value.trim();if(!prompt){el('prompt').focus();return}
  const job=++latest;
  let answer=FormAssistant.parse(prompt,data);
  if(engine.ready){
    el('make').disabled=true;reply('Designing on this computer…');
    try{
      const r=await fetch('/api/design',{method:'POST',headers:{'Content-Type':'application/json','X-Form-Token':engine.token},
        body:JSON.stringify({prompt,current:data}),signal:AbortSignal.timeout(125000)});
      if(!r.ok)throw Error();
      const ai=await r.json();
      // Trust exact unit conversions and lettering found in the original text.
      if(ai.ok){
        if(!answer.ok)answer=ai;
        else if(!answer.patch.kind && ai.patch.kind && !/^(it|change|set|make it)\b/i.test(prompt))answer.patch.kind=ai.patch.kind;
      }
    }catch{if(!answer.ok)answer.message='The model is unavailable. Try a simpler shape or edit the dimensions below.';}
    finally{el('make').disabled=false;}
  }
  if(job!==latest)return;
  if(!answer.ok){reply(answer.message);return;}
  const prev=data.kind;
  if(update(answer.patch)){if(data.kind!==prev)preview.view();if(el('prompt').value.trim()===prompt)el('prompt').value='';
    reply(names[data.kind]+(data.label.trim()?' · '+data.label.trim():'')+' · '+el('size').textContent);}
};
mesh=Solid.build(data);refresh();getEngine();
document.body.dataset.ready='true';
