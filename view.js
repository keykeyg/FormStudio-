/* Orthographic software renderer. Does not require a WebGL device.
 * Depth buffer and screen-space contact shading use the same faces as the STL. */
const Preview=(()=>{
  const {cos,sin,abs,min,max,sqrt}=Math;
  function draw(canvas,mesh,yaw,pitch,zoom,fast=false,thumb=false,twoTone=true){
    const sw=canvas.clientWidth,sh=canvas.clientHeight;
    if(!sw||!sh||!mesh)return;
    const density=thumb?3:fast?min(1,650/sw):min(2.25,1550/sw,1350/sh);
    const w=Math.round(sw*density),h=Math.round(sh*density);
    canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d'), im=c.createImageData(w,h),pixels=im.data;
    const dep=new Float32Array(w*h);dep.fill(-1e6);
    const {low,high,dims,tris}=mesh;
    const x0=(low[0]+high[0])/2,y0=(low[1]+high[1])/2,z0=high[2]/2;
    let ca=cos(yaw),sa=sin(yaw),cb=cos(pitch),sb=sin(pitch);
    let scale=zoom*min(w*(thumb?.88:.735)/dims[0],h*(thumb?.9:.664)/(dims[1]+.3*dims[2]));
    let cx=w*.5,cy=h*(thumb?.5:.497);
    const proj=([X,Y,Z])=>{let x=X-x0,y=Y-y0,z=Z-z0,b=y*ca+x*sa;
      return [cx+(x*ca-y*sa)*scale,cy-(b*sb+z*cb)*scale,(-b*cb+z*sb)*scale];};
    const base=mesh.s.color.slice(1).match(/../g).map(s=>parseInt(s,16));
    let lit=twoTone?[255,249,220]:base;
    if(base[0]+base[1]+base[2]>656&&twoTone)lit=[56,64,85];
    const projected=new Map();
    const xy=p=>{if(!projected.has(p))projected.set(p,proj(p));return projected.get(p);};
    for(let [a,b,d,tint] of tris){
      let [ax,ay,az]=xy(a),[bx,by,bz]=xy(b),[dx,dy,dz]=xy(d);
      let u=bx-ax,v=by-ay,q=bz-az,r=dx-ax,s=dy-ay,l=dz-az,det=u*s-v*r;
      if(det>=-1e-9)continue;
      let xx=max(0,Math.ceil(min(ax,bx,dx))),xx2=min(w-1,Math.floor(max(ax,bx,dx))),
          yy=max(0,Math.ceil(min(ay,by,dy))),yy2=min(h-1,Math.floor(max(ay,by,dy)));
      let nx=(v*l-q*s)/det,ny=(q*r-u*l)/det,len=sqrt(1+nx*nx+ny*ny);
      let light=(-.43*nx-.65*ny+.63)/len,diff=.68+.39*light,shine=Math.pow(max(0,(-.28*nx-.32*ny+.905)/len),10);
      let color=tint?lit:base,rr=color[0]*diff+31*shine,gg=color[1]*diff+29*shine,bb=color[2]*diff+29*shine;
      let e=0.0000001;
      for(let j=yy;j<=yy2;j++){
        let a1=(j-ay)*r,a2=(j-ay)*u,zz=az-ny*(j-ay),off=j*w;
        for(let i=xx;i<=xx2;i++){
          let x=i-ax,fa=x*s-a1,fb=a2-x*v;
          if(fa>e||fb>e||fa+fb<det-e)continue;
          let z=zz-x*nx,k=i+off;
          if(z<dep[k])continue;
          dep[k]=z;
          let m=k*4,fader=1.065-.077*(j/h)-.051*(i/w);
          pixels[m]=rr*fader;pixels[m+1]=gg*fader;pixels[m+2]=bb*fader;pixels[m+3]=255;
        }
      }
    }
    if(!fast&&!thumb){
      let size=max(2,Math.round(3*density));
      let taps=[-w-1,-w,1-w,-1,1,w-1,w,w+1];
      for(let j=0;j<dep.length;j++){
        let z=dep[j];if(z<-1e5)continue;
        let occ=0;
        for(let tap of taps){
          let dz=dep[j+tap*size]-z;
          if(dz>size*.88)occ+=min(1,dz/(size*1.85));
          if(dep[j+tap]-z>1)occ+=.8;
        }
        let k=j*4,lum=1-min(.36,occ*.052)+(((j*17167%991)/991)-.5)*.018;
        pixels[k]*=lum;pixels[k+1]*=lum;pixels[k+2]*=lum;
      }
    }
    c.putImageData(im,0,0);
    if(!thumb){
      const overlay=document.createElement('canvas');overlay.width=w;overlay.height=h;
      let oc=overlay.getContext('2d');oc.drawImage(canvas,0,0);
      c.clearRect(0,0,w,h);c.save();c.globalAlpha=.28;
      c.filter='blur('+Math.round(density*(fast?6:12))+'px) brightness(.28) saturate(.65)';
      c.drawImage(overlay,4*density,14*density);c.restore();c.drawImage(overlay,0,0);
    }
  }
  function attach(canvas){
    let yaw=-.285,pitch=.91,zoom=1,mesh,frame,mode=true,timeout,pts=new Map();
    function redraw(fast=false){
      cancelAnimationFrame(frame);clearTimeout(timeout);
      frame=requestAnimationFrame(()=>draw(canvas,mesh,yaw,pitch,zoom,fast,false,mode));
      if(fast)timeout=setTimeout(()=>redraw(false),125);
    }
    function view(top=false){yaw=top?0:-.285;pitch=top?Math.PI/2:.91;zoom=1;redraw();}
    function magnify(n){zoom=min(3.8,max(.36,zoom*n));redraw(true);}
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);};
    canvas.onpointermove=e=>{
      const old=pts.get(e.pointerId);if(!old)return;
      const [x,y]=[e.clientX,e.clientY];
      if(pts.size===1){yaw+=(x-old[0])*.008;pitch=max(-Math.PI/2,min(Math.PI/2,pitch+(y-old[1])*.008));redraw(true);}
      else if(pts.size===2){let [a,b]=[...pts.entries()].find(([id])=>id!==e.pointerId)[1];magnify(Math.hypot(a-x,b-y)/max(1,Math.hypot(a-old[0],b-old[1])));}
      pts.set(e.pointerId,[x,y]);
    };
    canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{pts.delete(e.pointerId);redraw();};
    canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0013));};
    canvas.ondblclick=()=>view();
    canvas.onkeydown=e=>{if(e.key==='Home')view();if(!e.key.startsWith('Arrow'))return;e.preventDefault();yaw+=e.key==='ArrowLeft'?-.1:e.key==='ArrowRight'?.1:0;pitch=max(-Math.PI/2,min(Math.PI/2,pitch+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0)));redraw();};
    new ResizeObserver(()=>redraw()).observe(canvas);
    return {set(m,contrast=true,fast=false){mesh=m;mode=contrast;redraw(fast);},view,magnify};
  }
  return {attach,draw};
})();
