/* Millimetres, z up. Each surface shares the exact vertices of the adjoining wall.
 * Counter faces in letters belong to the base plane. No intersecting text shells. */
const Solid = (()=>{
  const tau=Math.PI*2, abs=Math.abs, min=Math.min, max=Math.max, f=Math.fround;
  const clamp=(n,a,b)=>min(b,max(a,n)), signed=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const area=p=>p.reduce((s,a,i)=>s+signed([0,0],a,p[(i+1)%p.length]),0)/2;
  function clean(p){
    p=p.map(v=>v.map(f));let changed=true;
    while(changed&&p.length>=3){changed=false;
      for(let i=p.length-1;i>=0;i--){let a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];
        if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5||abs(signed(a,b,c))<1e-9){p.splice(i,1);changed=true;}
      }
    }if(p.length<3)throw Error('A contour is too small.');return area(p)>0?p:p.reverse();
  }
  function inside(p,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }return hit;}
  function rr(w,h,r){const p=[];r=min(w/2-.25,h/2-.25,r);
    for(let k=0;k<4;k++)for(let i=0;i<=12;i++){
      let a=(k+i/12)*tau/4;p.push([(k===0||k===3?1:-1)*(w/2-r)+r*Math.cos(a),(k<2?1:-1)*(h/2-r)+r*Math.sin(a)]);
    }return clean(p);
  }
  function circle(r,x=0,y=0,n=64){return clean(Array.from({length:n},(_,i)=>[x+r*Math.cos(i*tau/n),y+r*Math.sin(i*tau/n)]));}
  function heart(w){
    let p=[[0,27]];
    for(let [b,c,d,n] of [[[4,27],[6,44],[24,44],22],[[39,44],[50,32],[50,17],26],[[50,-5],[23,-28],[3,-44],32],[[1.2,-45.4],[1,-45.5],[0,-45.5],8]]){
      const a=p[p.length-1];for(let i=1;i<=n;i++){let t=i/n,q=1-t;p.push([0,1].map(k=>q*q*q*a[k]+3*t*q*q*b[k]+3*q*t*t*c[k]+t*t*t*d[k]));}
    }return clean(p.concat(p.slice(1,-1).reverse().map(([x,y])=>[-x,y])).map(([x,y])=>[x*w/100,y*w/100]));
  }
  function star(w){
    const s=Array.from({length:10},(_,i)=>{let a=tau*(i/10+.25),r=i%2?.62:1;return [r*Math.cos(a),r*Math.sin(a)]});
    let p=[];s.forEach((b,j)=>{let a=s[(j+9)%10],c=s[(j+1)%10];for(let i=0;i<=10;i++){let t=i/10;
      p.push([0,1].map(k=>b[k]+.175*((a[k]-b[k])*(1-t)**2+(c[k]-b[k])*t*t)));}});
    let scale=w/(2*max(...p.map(a=>a[0])));return clean(p.map(a=>a.map(b=>b*scale)));
  }
  function inset(p,dist){
    let normals=p.map(([x,y],i)=>{let b=p[(i+1)%p.length],u=b[0]-x,v=b[1]-y,l=Math.hypot(u,v);return [-v/l,u/l]});
    return p.map((v,i)=>{let a=normals[(i+p.length-1)%p.length],b=normals[i],d=dist/(1+a[0]*b[0]+a[1]*b[1]);return v.map((x,k)=>f(x+d*(a[k]+b[k])))});
  }
  const presets={
    heart:[68,28,18,3.2,4.5,'LUNA'],tag:[72,26,18,3.2,5,'SCOUT'],coin:[56,28,18,3.2,5,'NOVA'],
    star:[70,28,18,3.2,4.5,'STAR'],plate:[102,34,18,3.2,0,'STUDIO'],box:[100,72,22,2.4,0,'']};
  const kinds=Object.keys(presets);
  function defaults(kind='heart'){
    let [width,height,depth,thickness,hole,label]=presets[kind];return {kind,width,height,depth,thickness,hole,label,color:'#ff785c'};
  }
  function limits(s){return {width:[s.kind==='box'?40:['tag','plate'].includes(s.kind)?32:42,160],
    height:[s.kind==='box'?30:18,120],depth:[Math.max(6,s.thickness+2),65],thickness:[1.6,6],hole:[0,8]};}
  const cleanLabel=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 !+.'&-]/g,'').slice(0,14);
  function normalize(s){
    let base=defaults(kinds.includes(s.kind)?s.kind:'heart');
    for(const k of ['width','height','thickness','depth','hole'])if(Number.isFinite(s[k]))base[k]=clamp(Math.round(s[k]*10)/10,...limits(base)[k]);
    if(base.kind==='box')base.hole=0;else if(base.hole>0)base.hole=max(3,base.hole);
    if(/^#[0-9a-f]{6}$/i.test(s.color))base.color=s.color;
    if(typeof s.label==='string')base.label=cleanLabel(s.label);
    return base;
  }
  function letters(str,x,y,w,h){
    let dx=0,pieces=[];
    for(let c of str.trim()){
      const [advance,contours]=GLYPH[c];let parts=contours.map(p=>clean(p.map(([a,b])=>[dx+a,b]))).sort((a,b)=>abs(area(b))-abs(area(a)));
      let outer=[];for(let p of parts){let owner=outer.find(r=>inside(p[0],r[0]));if(owner)owner.push(p);else outer.push([p]);}
      pieces.push(...outer);dx+=advance+110;
    }
    if(!pieces.length)return {parts:[],size:0};
    let pts=pieces.flat(2),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),l=min(...xs),r=max(...xs),u=max(1468,...ys),d=min(0,...ys);
    let scale=min(w/(r-l),h/(u-d));
    return {parts:pieces.map(o=>o.map(ring=>ring.map(([a,b])=>[f(x+(a-(l+r)/2)*scale),f(y+(b-(u+d)/2)*scale)]))),size:1468*scale};
  }
  function build(input){
    let s=normalize(input),{kind:k,width:w,height:h,depth:d,thickness:t,hole:dia}=s,box=k==='box',z=box?d:t;
    const out=k==='coin'?circle(w/2,0,0,152):k==='heart'?heart(w):k==='star'?star(w):rr(w,h,box?min(h*.29,w*.26,10):min(h*.32,w*.22,7));
    const bevel=min(.52,t*.17,w*.007),rim=inset(out,bevel),bottom=out;
    let hx=0,hy=0,tx=0,ty=0,tw=w-6,th=h-6;
    if(k==='heart'){hx=-.225*w;hy=.275*w;tw=.665*w;th=.225*w;ty=.014*w}
    else if(k==='coin'){hy=.315*w;tw=.786*w;th=.285*w;ty=-.045*w}
    else if(k==='star'){hy=.32*w;tw=.54*w;th=.173*w;ty=0}
    else if(box){tw=w-2*t-8;th=h-2*t-8}
    else if(dia){hx=-w/2+3+dia/2;tx=(dia+3)/2;tw-=dia+3}
    let cuts=dia?[circle(dia/2,hx,hy)]:[],inner=box?inset(out,t):null;
    let {parts,size}=letters(s.label,tx,ty,tw,min(th,24)),lift=f(clamp(t*.28,.65,1.2)),tris=[];

    function face(a,b,c,tint=0){tris.push([a,b,c,tint]);}
    function plane(rings,level,down=false,tint=0){
      // Split collinear edges at every letter vertex so shared edges remain watertight.
      let pts=[],holes=[],data=[];level=f(level);
      for(let r of rings){if(pts.length)holes.push(pts.length);for(let [x,y] of r){pts.push([x,y,level]);data.push(x,y);}}
      let ids=earcut(data,holes,2);
      if(!ids.length||deviation(data,holes,2,ids)>1e-6)throw Error('Try a shorter name or a wider design.');
      let vert=new Map(),horiz=new Map();
      for(let p of pts)for(let [m,j] of [[vert,0],[horiz,1]]){
        if(!m.has(p[j]))m.set(p[j],[]);m.get(p[j]).push(p);
      }
      function cap(a,b,c){
        for(let j=0;j<3;j++){
          const axis=a[0]===b[0]?1:a[1]===b[1]?0:-1;
          if(axis>=0){
            const line=axis===0?horiz.get(a[1]):vert.get(a[0]);
            for(let v of line)if((v[axis]-a[axis])*(v[axis]-b[axis])<0){
              cap(a,v,c);cap(v,b,c);return;
            }
          }
          [a,b,c]=[b,c,a];
        }face(a,b,c,tint);
      }
      for(let i=0;i<ids.length;i+=3){
        let a=pts[ids[i]],b=pts[ids[i+1]],c=pts[ids[i+2]],q=signed(a,b,c);
        if(q===0)continue;
        if((q<0)!==down)cap(a,c,b);else cap(a,b,c);
      }
    }
    function wall(p,q,from,to,reverse=false,tint=0){
      for(let i=0;i<p.length;i++){
        let j=(i+1)%p.length,a=[...p[i],f(from)],b=[...p[j],f(from)],c=[...q[j],f(to)],d=[...q[i],f(to)];
        if(reverse){face(c,b,a,tint);face(d,c,a,tint)}else{face(a,b,c,tint);face(a,c,d,tint)}
      }
    }
    plane([bottom,...cuts],0,true);
    wall(bottom,out,0,z-bevel);wall(out,rim,z-bevel,z);
    for(let c of cuts)wall(c,c,0,t,true);
    if(box){wall(inner,inner,t,d,true);plane([rim,inner],d)}
    const floor=inner||rim;
    for(let r of [...cuts,...parts.map(p=>p[0])])for(let v of r)if(!inside(v,floor))throw Error('The artwork needs a wider base.');
    plane([floor,...cuts,...parts.map(p=>p[0])],t);
    for(let p of parts){
      for(let i=0;i<p.length;i++){wall(p[i],p[i],t,t+lift,i>0,1);if(i>0)plane([p[i]],t);}
      plane(p,t+lift,false,2);
    }
    return {s,tris,size,lift,...check(tris)};
  }
  function check(tris){
    let low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity],index=new Map(),edges=new Set(),volume=0;
    function vertex(p){let key=p.join(',');if(index.has(key))return index.get(key);let i=index.size;index.set(key,i);for(let k=0;k<3;k++){low[k]=min(low[k],p[k]);high[k]=max(high[k],p[k]);}return i;}
    function edge(a,b){let rev=b*1000000+a,first=a*1000000+b;
      if(a===b||edges.has(first))throw Error('Overlapping edges. Try a shorter name.');
      if(!edges.delete(rev))edges.add(first);
    }
    for(let [a,b,c] of tris){let u=vertex(a),v=vertex(b),w=vertex(c);edge(u,v);edge(v,w);edge(w,u);
      volume+=a[2]*(b[0]*c[1]-b[1]*c[0])+b[2]*(c[0]*a[1]-c[1]*a[0])+c[2]*(a[0]*b[1]-a[1]*b[0]);}
    if(edges.size||!(volume>0))throw Error('Open edge in this lettering. Change the text or width.');
    return {low,high,dims:high.map((v,k)=>v-low[k]),volume:volume/6};
  }
  function stl(mesh){
    let data=new ArrayBuffer(84+mesh.tris.length*50),dv=new DataView(data),offset=84;
    new Uint8Array(data).set(new TextEncoder().encode('Form Studio Lite | millimeters'));dv.setUint32(80,mesh.tris.length,true);
    for(let [a,b,c] of mesh.tris){
      let [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i]),n=[y*w-z*v,z*u-x*w,x*v-y*u],len=Math.hypot(...n);
      if(len<1e-12)throw Error('Degenerate facet');
      for(let k of [...n.map(l=>l/len),...a,...b,...c]){dv.setFloat32(offset,k,true);offset+=4;}
      offset+=2;
    }return data;
  }
  return {defaults,kinds,build,stl,limits,normalize,cleanLabel};
})();
