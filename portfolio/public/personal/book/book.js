import * as THREE from './three.module.min.js';

const $=id=>document.getElementById(id), stage=$('stage');
let canvas=$('scene');
const scans=$('scans');
$('detail').onclick=()=>scans.showModal();
$('close').onclick=()=>scans.close();
scans.onclick=e=>{if(e.target===scans) scans.close()};
const W=.99,H=1.4375, GAP=.0015, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});}
catch(e){const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement;renderer=softwareRenderer(canvas);}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setClearColor(0x000000,0);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.NoToneMapping;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(34,1,.02,50);
scene.add(new THREE.HemisphereLight(0xffffff,0x77736d,1.1));
const light=new THREE.DirectionalLight(0xfff9ee,1.25);
light.position.set(-3.5,6,3);light.castShadow=true;
light.shadow.mapSize.set(2048,2048);light.shadow.camera.left=-3;light.shadow.camera.right=3;light.shadow.camera.top=3;light.shadow.camera.bottom=-3;light.shadow.camera.near=.1;light.shadow.camera.far=14;light.shadow.bias=-.00035;light.shadow.normalBias=.008;
scene.add(light);
const fill=new THREE.DirectionalLight(0xd5e5ff,.45);fill.position.set(4,2,-3);scene.add(fill);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(16,16),new THREE.ShadowMaterial({opacity:.13}));
floor.rotation.x=-Math.PI/2;floor.position.y=-.014;floor.receiveShadow=true;scene.add(floor);

function texture(draw){
  const c=document.createElement('canvas');c.width=1024;c.height=1280;
  draw(c.getContext('2d'),c.width,c.height);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;
}
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function grain(ctx,w,h,base,amount,linen=false){
  const rand=rng(37),data=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4, n=(rand()-.5)*amount+(linen?((x%5===0?4:0)+(y%4===0?3:0)):0);
    data.data[i]=base[0]+n;data.data[i+1]=base[1]+n;data.data[i+2]=base[2]+n;data.data[i+3]=255;
  }
  ctx.putImageData(data,0,0);
}
// Real scans are displayed as individual paper and cover textures. Page images
// preserve the original proportions, including paper edges and collage material.
const blank=texture((c,w,h)=>grain(c,w,h,[229,225,210],5));
const loader=new THREE.TextureLoader();
function imageTex(src,board=false){
 const c=document.createElement('canvas');c.width=880;c.height=1280;
 const ctx=c.getContext('2d');ctx.fillStyle=board?'#252524':'#e9e4d3';ctx.fillRect(0,0,c.width,c.height);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();
 loader.load('scans/'+src+'.webp',raw=>{
   const img=raw.image,scale=(board?Math.max:Math.min)(c.width/img.width,c.height/img.height),w=img.width*scale,h=img.height*scale;
   ctx.drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h);
   t.needsUpdate=true;raw.dispose();schedule();
 },undefined,()=>{ $('fallback').hidden=false; });
 return t;
}
const spreads=[
 ['before-zero','Title spread'],
 ['before-one','First collage'],
 ['existing-one','Rencontres'],
 ['existing-two','Collage spread'],
 ['after-one','Spread 5'],
 ['after-two','Spread 6'],
 ['after-three-green','Spread 7'],
 ['after-three-moving','Spread 8']
].map(([key,label])=>key==='existing-two'?
 {left:imageTex(key),right:imageTex(key+'-right'),label}:
 {left:imageTex(key+'-left'),right:imageTex(key+'-right'),label});
const coverFront=imageTex('front',true),coverBack=imageTex('back',true);
const material=(map,roughness=.88)=>new THREE.MeshStandardMaterial({map,roughness,metalness:0,side:THREE.FrontSide});
const n=48,m=12,cols=n+1,rows=m+1,count=cols*rows;
function faceGeometry(back){
  const g=new THREE.BufferGeometry(),positions=new Float32Array(count*3),uv=new Float32Array(count*2),idx=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const k=j*cols+i;uv[2*k]=back?1-i/n:i/n;uv[2*k+1]=1-j/m;
    if(j<m&&i<n){const a=k,b=k+1,c=k+cols,d=c+1;if(!back)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c);}
  }
  g.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(idx);return g;
}
const perimeter=[];
for(let i=0;i<n;i++)perimeter.push([i,i+1]);
for(let j=0;j<m;j++)perimeter.push([j*cols+n,(j+1)*cols+n]);
for(let i=n;i>0;i--)perimeter.push([m*cols+i,m*cols+i-1]);
// The inner edge joins the other page directly; no dark rim through the gutter.
function edgeGeometry(){
  const g=new THREE.BufferGeometry(),pos=new Float32Array(perimeter.length*4*3),idx=[];
  perimeter.forEach((_,i)=>{const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3)});
  g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setIndex(idx);return g;
}
const defs=[
 {top:coverFront,bottom:spreads[0].left,t:.035,board:true},
 ...spreads.map((s,i)=>({top:s.right,bottom:spreads[i+1]?.left??blank,t:.0065,board:false})),
 {top:blank,bottom:coverBack,t:.035,board:true}
];
const leaves=defs.map((d,i)=>{
  const top=new THREE.Mesh(faceGeometry(false),material(d.top,d.board?.98:.84));
  const bottom=new THREE.Mesh(faceGeometry(true),material(d.bottom,d.board?.98:.84));
  const edge=new THREE.Mesh(edgeGeometry(),new THREE.MeshStandardMaterial({color:d.board?0x252524:0xc6bca9,roughness:1,side:THREE.DoubleSide}));
  for(const [mesh,face] of [[top,'top'],[bottom,'bottom'],[edge,'edge']]){
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData={i,face};scene.add(mesh);
  }
  return {...d,top,bottom,edge,i,p:0};
});
const total=defs.reduce((s,d)=>s+d.t+GAP,0);
const spine=new THREE.Mesh(new THREE.CylinderGeometry(total/2,total/2,H+.024,24),new THREE.MeshStandardMaterial({color:0x34322f,roughness:1}));
spine.rotation.x=Math.PI/2;spine.position.set(0,total/2+.008,0);spine.castShadow=true;spine.receiveShadow=true;scene.add(spine);

let state=0, motion=null;
function heightOf(i,left){
  let y=.008+defs[i].t/2;
  if(left){for(let k=0;k<i;k++)y+=defs[k].t+GAP;}
  else{for(let k=i+1;k<defs.length;k++)y+=defs[k].t+GAP;}
  return y;
}
function deform(l,p){
  l.p=p;const a=l.top.geometry.attributes.position.array,b=l.bottom.geometry.attributes.position.array;
  const board=l.board, w=board?W+.026:W, h=board?H+.038:H;
  const stageY=THREE.MathUtils.lerp(heightOf(l.i,false),heightOf(l.i,true),p);
  for(let j=0;j<=m;j++){
    const v=j/m,z=(v-.5)*h;
    const phase=board?p:THREE.MathUtils.clamp(p+.11*Math.sin(Math.PI*p)*(v-.5),0,1);
    const base=Math.PI*phase, bend=board?0:.98*Math.sin(Math.PI*phase);
    let x=0,y=stageY+.002*Math.sin(base);
    for(let i=0;i<=n;i++){
      const u=i/n,theta=base+bend*(u-.47);
      if(i>0){const mid=base+bend*((i-.5)/n-.47);x+=w/n*Math.cos(mid);y+=w/n*Math.sin(mid);}
      // Slight lift near the binding when the book is resting open.
      const arch=board?0:.005*Math.sin(Math.PI*u)*Math.pow(1-Math.sin(Math.PI*p),2);
      const k=(j*cols+i)*3, dx=-Math.sin(theta)*l.t/2,dy=Math.cos(theta)*l.t/2;
      a[k]=x+dx;a[k+1]=y+dy+arch;a[k+2]=z;
      b[k]=x-dx;b[k+1]=y-dy+arch;b[k+2]=z;
    }
  }
  const e=l.edge.geometry.attributes.position.array;
  perimeter.forEach(([i,j],k)=>{
    e.set(a.subarray(i*3,i*3+3),k*12);e.set(a.subarray(j*3,j*3+3),k*12+3);
    e.set(b.subarray(j*3,j*3+3),k*12+6);e.set(b.subarray(i*3,i*3+3),k*12+9);
  });
  for(const mesh of [l.top,l.bottom,l.edge]){mesh.geometry.attributes.position.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();}
}
leaves.forEach(l=>deform(l,l.p));
const labels=['Front cover',...spreads.map((s,i)=>s.label),'Inside back (unscanned)','Back cover'];
let yaw=.18,elevation=1.28,zoom=1, targetX=W*.5, centerX=W*.5;
function target(){const destination=motion?.finish??state;return destination===0?W*.5:destination===leaves.length?-W*.5:0;}
function cameraUpdate(){
  const ar=stage.clientWidth/Math.max(stage.clientHeight,1);
  const open=state>0&&state<leaves.length||!!motion;
  const halfW=open?W+.03:(W+.03)*.5;
  const sx=halfW*Math.abs(Math.cos(yaw))+(H/2+.025)*Math.abs(Math.sin(yaw));
  const sy=Math.sin(elevation)*(halfW*Math.abs(Math.sin(yaw))+(H/2+.025)*Math.abs(Math.cos(yaw)))+.07;
  const fov=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const fit=Math.max(2.7,sx/(fov*ar*.93),sy/(fov*.93));
  const moving=motion?.i??(gesture?.kind==='page'?gesture.i:-1);
  const lift=moving<0?0:Math.sin(Math.PI*leaves[moving].p);
  const dist=(fit+.55*lift)/zoom, cameraY=.06+.18*lift;
  camera.position.set(centerX+dist*Math.cos(elevation)*Math.sin(yaw),dist*Math.sin(elevation)+cameraY,dist*Math.cos(elevation)*Math.cos(yaw));
  camera.lookAt(centerX,cameraY,0);camera.updateMatrixWorld();
}
function render(){spine.visible=(state===0||state===leaves.length)&&!motion;cameraUpdate();renderer.render(scene,camera);}
let raf=0;
function schedule(){if(!raf)raf=requestAnimationFrame(tick);}
function tick(t){
  raf=0;
  if(motion){
    const q=reduced?1:Math.min(1,(t-motion.start)/motion.duration), eased=q<.5?4*q*q*q:1-Math.pow(-2*q+2,3)/2;
    deform(leaves[motion.i],THREE.MathUtils.lerp(motion.from,motion.to,eased));
    if(q===1){state=motion.finish;motion=null;centerX=target();setControls();}
  }
  targetX=target();centerX+= (targetX-centerX)*(reduced?1:.12);
  if(Math.abs(targetX-centerX)<.001)centerX=targetX;
  render();if(motion||Math.abs(targetX-centerX)>.001)schedule();
}
function resize(){const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix();schedule();}
new ResizeObserver(resize).observe(stage);
function setControls(){
  $('position').textContent=state>0&&state<=spreads.length?state+' / '+spreads.length:labels[state];
  $('prev').disabled=state===0||!!motion;
  $('next').disabled=state===leaves.length||!!motion;
  $('prev').textContent=state===1?'Close front':'Previous';
  $('next').textContent=state===0?'Open book':state===leaves.length-1?'Close back':'Next';
}
function settle(i,to,finish){
  if((state===0||state===leaves.length)&&finish>0&&finish<leaves.length){yaw=0;elevation=1.52;zoom=1;}
  const from=leaves[i].p;
  motion={i,from,to,finish,start:performance.now(),duration:Math.max(150,820*Math.abs(to-from))};
  setControls();schedule();
}
function turn(dir){
  if(motion||gesture||dir===1&&state>=leaves.length||dir===-1&&state<=0)return;
  const i=dir===1?state:state-1;settle(i,dir===1?1:0,state+dir);
}
$('next').onclick=()=>turn(1);$('prev').onclick=()=>turn(-1);
$('reset').onclick=()=>{const open=state>0&&state<leaves.length;yaw=open?0:.18;elevation=open?1.52:1.28;zoom=1;schedule();};
window.addEventListener('keydown',e=>{
  if(scans.open)return;
  if(e.key==='ArrowRight'){e.preventDefault();turn(1)}else if(e.key==='ArrowLeft'){e.preventDefault();turn(-1)}
  else if(e.target===canvas&&(e.key==='+'||e.key==='='||e.key==='-')){e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*(e.key==='-' ? .85 : 1.18),.65,2.4);schedule()}
});
const raycaster=new THREE.Raycaster(), pt=new THREE.Vector2();
function hit(x,y){
  const r=canvas.getBoundingClientRect();pt.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);
  raycaster.setFromCamera(pt,camera);
  return raycaster.intersectObjects(leaves.flatMap(l=>[l.top,l.bottom]),false)[0];
}
function direction(h){
  if(!h)return 0;const i=h.object.userData.i;return i===state?1:i===state-1?-1:0;
}
function projection(x,y,z){
 const v=new THREE.Vector3(x,y,z).project(camera);
 return {x:(v.x+1)*canvas.clientWidth/2,y:(1-v.y)*canvas.clientHeight/2};
}
let gesture=null,pointers=new Map(),pinchDistance=0;
function gap(){const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y);}
canvas.addEventListener('pointerdown',e=>{
  if(motion)return;
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2){
    if(gesture?.kind==='page')deform(leaves[gesture.i],gesture.dir===1?0:1);
    gesture={kind:'pinch'};pinchDistance=gap();schedule();return;
  }
  if(pointers.size!==1)return;
  const h=hit(e.clientX,e.clientY),dir=direction(h),outer=h&&(h.object.userData.face==='top'?h.uv.x:1-h.uv.x);
  if(dir&&outer>.72){
    const a=projection(dir*W,.12,0),b=projection(-dir*W,.12,0);
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    gesture={kind:'page',dir,i:dir===1?state:state-1,x:e.clientX,y:e.clientY,dx:dx/Math.max(len,1),dy:dy/Math.max(len,1),len:Math.max(100,len),amount:0};
  }else gesture={kind:'orbit',x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,dir};
});
canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)){const h=hit(e.clientX,e.clientY);canvas.style.cursor=direction(h)?'grab':'move';return;}
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!gesture)return;
  if(gesture.kind==='pinch'){
    if(pointers.size===2){const g=gap();zoom=THREE.MathUtils.clamp(zoom*g/Math.max(1,pinchDistance),.65,2.4);pinchDistance=g;schedule()}return;
  }
  const g=gesture;
  if(g.kind==='page'){
    const amount=THREE.MathUtils.clamp(((e.clientX-g.x)*g.dx+(e.clientY-g.y)*g.dy)/g.len,0,1);
    g.amount=amount;deform(leaves[g.i],g.dir===1?amount:1-amount);
  }else{
    yaw-=(e.clientX-g.lastX)*.007;elevation=THREE.MathUtils.clamp(elevation+(e.clientY-g.lastY)*.006,.12,1.54);g.lastX=e.clientX;g.lastY=e.clientY;
  }
  schedule();
});
function pointerEnd(e,cancel=false){
  pointers.delete(e.pointerId);if(!gesture)return;
  if(gesture.kind==='pinch'){if(pointers.size===0)gesture=null;return}
  const g=gesture;gesture=null;
  const click=Math.hypot(e.clientX-g.x,e.clientY-g.y)<8;
  if(g.kind==='page'){
    const complete=!cancel&&(g.amount>.26||click),to=g.dir===1?Number(complete):1-Number(complete);
    settle(g.i,to,complete?state+g.dir:state);
  }else if(click&&g.dir&&!cancel)turn(g.dir);
}
canvas.addEventListener('pointerup',e=>pointerEnd(e));
canvas.addEventListener('pointercancel',e=>pointerEnd(e,true));
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.65,2.4);schedule()},{passive:false});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('loading').hidden=false;$('loading').textContent='3D view interrupted. Reload to try again.';$('fallback').hidden=false});
resize();setControls();$('loading').hidden=true;schedule();

// A perspective-projected, textured mesh renderer for browsers without WebGL.
// The same geometry, orbit camera, collision/ray tests and page curl are used.
function softwareRenderer(el){
  const ctx=el.getContext('2d',{alpha:true}),renderer={
    capabilities:{getMaxAnisotropy:()=>1},shadowMap:{},ratio:1,w:1,h:1,
    setPixelRatio(r){this.ratio=Math.min(r,1.5)},setClearColor(){},
    setSize(w,h){this.w=w;this.h=h;el.width=Math.round(w*this.ratio);el.height=Math.round(h*this.ratio);}
  };
  const P=new THREE.Vector3();
  function projected(x,y,z,cam){
    P.set(x,y,z).project(cam);
    return {x:(P.x+1)*renderer.w/2,y:(1-P.y)*renderer.h/2,z:P.z};
  }
  function tri(a,b,c,depth,img,uv,color,paint){
    if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>0&&!paint)return;
    return {a,b,c,depth,img,uv,color};
  }
  function draw(t){
    const {a,b,c,img,uv,color}=t;
    ctx.save();
    ctx.beginPath();
    if(img&&uv){
      // Overlap each tile slightly to hide antialiasing gaps, without moving its texture.
      const cx=(a.x+b.x+c.x)/3,cy=(a.y+b.y+c.y)/3;
      for(const [i,v] of [a,b,c].entries()){
        const dx=v.x-cx,dy=v.y-cy,len=Math.max(1,Math.hypot(dx,dy)),x=v.x+dx/len*1.65,y=v.y+dy/len*1.65;
        i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.closePath();ctx.clip();
      const [u0,v0,u1,v1,u2,v2]=uv,iw=img.width||img.naturalWidth,ih=img.height||img.naturalHeight;
      const x0=u0*iw,y0=(1-v0)*ih,x1=u1*iw,y1=(1-v1)*ih,x2=u2*iw,y2=(1-v2)*ih;
      const det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
      if(Math.abs(det)>1e-7){
        const A=((b.x-a.x)*(y2-y0)-(c.x-a.x)*(y1-y0))/det;
        const B=((b.y-a.y)*(y2-y0)-(c.y-a.y)*(y1-y0))/det;
        const C=((x1-x0)*(c.x-a.x)-(x2-x0)*(b.x-a.x))/det;
        const D=((x1-x0)*(c.y-a.y)-(x2-x0)*(b.y-a.y))/det;
        ctx.transform(A,B,C,D,a.x-A*x0-C*y0,a.y-B*x0-D*y0);ctx.drawImage(img,0,0);
      }
    }else{
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    ctx.restore();
  }
  function faceTriangles(l,mesh,back,cam,arr){
    const a=mesh.geometry.attributes.position.array,uv=mesh.geometry.attributes.uv.array;
    const img=mesh.material.map?.image;const ready=img&&img.width>0&&img.height>0;
    // Fewer subdivisions for interactive performance while retaining genuine perspective.
    const strideI=l.board?12:6,strideJ=l.board?6:4;
    const verts=new Map();
    function vertex(i,j){
      const k=j*cols+i;
      if(!verts.has(k)){const k3=k*3;verts.set(k,projected(a[k3],a[k3+1],a[k3+2],cam));}
      return verts.get(k);
    }
    function push(ia,ja,ib,jb,ic,jc){
      const a=vertex(ia,ja),b=vertex(ib,jb),c=vertex(ic,jc),ka=ja*cols+ia,kb=jb*cols+ib,kc=jc*cols+ic;
      const tex=[uv[2*ka],uv[2*ka+1],uv[2*kb],uv[2*kb+1],uv[2*kc],uv[2*kc+1]];
      const t=tri(a,b,c,(a.z+b.z+c.z)/3,ready?img:null,tex,l.board?'#3b3936':'#d5d2c9');if(t)arr.push(t);
    }
    for(let j=0;j<m;j+=strideJ)for(let i=0;i<n;i+=strideI){
      const ni=Math.min(n,i+strideI),nj=Math.min(m,j+strideJ);
      if(!back){push(i,j,i,nj,ni,j);push(ni,j,i,nj,ni,nj);}
      else{push(i,j,ni,j,i,nj);push(ni,j,ni,nj,i,nj);}
    }
  }
  renderer.render=(scene,cam)=>{
    const {w,h,ratio}=renderer;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const moving=motion?.i??(gesture?.kind==='page'?gesture.i:-1);
    const left=leaves.filter(l=>l.i!==moving&&l.p>=.999).at(-1);
    const right=leaves.find(l=>l.i!==moving&&l.p<=.001);
    // Soft contact shadow underneath each physical stack.
    for(const side of [-1,1]){
      if(side===-1&&!left&&moving<0||side===1&&!right&&moving<0)continue;
      const x0=side<0?-W-.035:0,x1=side<0?0:W+.035;
      const points=[[x0,-H/2-.02],[x1,-H/2-.02],[x1,H/2+.02],[x0,H/2+.02]].map(([x,z])=>projected(x,-.012,z,cam));
      ctx.save();ctx.shadowColor='rgba(0,0,0,.18)';ctx.shadowBlur=13;ctx.shadowOffsetY=5;ctx.fillStyle='rgba(0,0,0,.08)';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();ctx.restore();
    }
    const arr=[], rest=[], movingEdges=[], movingFaces=[];
    for(const l of leaves){
      const a=l.edge.geometry.attributes.position.array;
      for(let k=0;k<a.length;k+=12){
        const p=[0,3,6,9].map(i=>projected(a[k+i],a[k+i+1],a[k+i+2],cam));
        const color=l.board?'#262625':(k%48===0?'#a89e8d':'#c2b5a1');
        for(const [i,j,q] of [[0,1,2],[0,2,3]])(l.i===moving?movingEdges:arr).push(tri(p[i],p[j],p[q],(p[i].z+p[j].z+p[q].z)/3,null,null,color,true));
      }
      if(l===left||l.i===moving)faceTriangles(l,l.bottom,true,cam,l.i===moving?movingFaces:rest);
      if(l===right||l.i===moving)faceTriangles(l,l.top,false,cam,l.i===moving?movingFaces:rest);
    }
    for(const layer of [arr,rest,movingEdges,movingFaces]){layer.sort((a,b)=>b.depth-a.depth);layer.forEach(draw);}
  };
  return renderer;
}
