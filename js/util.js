/* Small helpers: easing, colours, geometry building, sculpt loading */
'use strict';
const TAU=Math.PI*2, GA=2.399963229728653;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}, lin01=(a,b,x)=>clamp((x-a)/(b-a));
const easeOut=t=>1-Math.pow(1-clamp(t),3), easeIn=t=>Math.pow(clamp(t),3), easeIO=t=>{t=clamp(t);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;};
const easeBack=(t,k=1.70158)=>{t=clamp(t);return 1+(k+1)*Math.pow(t-1,3)+k*Math.pow(t-1,2);};
const spring=(t,f=9,d=5)=>t<=0?0:1-Math.exp(-d*t)*Math.cos(f*t);            // 0 -> 1 with overshoot
const bump01=(t,a,b)=>t<=a||t>=b?0:Math.sin(Math.PI*(t-a)/(b-a));
const fr=x=>x-Math.floor(x), hsh=n=>fr(Math.sin(n*127.1+11.7)*43758.5453);
const wob=(t,s=0)=>Math.sin(t*1.7+s*5.1)*.5+Math.sin(t*2.9+s*9.7)*.3+Math.sin(t*4.7+s*3.3)*.2;  // smooth pseudo noise, -1..1
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const s2l=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
const col=(hex,k=1)=>{const n=parseInt(hex.slice(1),16);return new THREE.Color(s2l((n>>16&255)/255)*k,s2l((n>>8&255)/255)*k,s2l((n&255)/255)*k);};

const Geo={
  // finish: make sure every attribute the shader needs exists
  fin(g,ao=1){const n=g.attributes.position.count;if(!g.attributes.normal)g.computeVertexNormals();if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));
    if(!g.attributes.aData){const a=new Float32Array(n*4);for(let i=0;i<n;i++)a[i*4]=ao;g.setAttribute('aData',new THREE.BufferAttribute(a,4));}return g;},
  // parametric grid: f(u,v) -> {p:[x,y,z], d:[ao,thick,mask,seed]}, normals by finite differences of the grid
  grid(nu,nv,f,{closeV=false}={}){const P=new Float32Array((nu+1)*(nv+1)*3),D=new Float32Array((nu+1)*(nv+1)*4),U=new Float32Array((nu+1)*(nv+1)*2),I=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const k=j*(nu+1)+i,r=f(i/nu,j/nv);P.set(r.p,k*3);D.set(r.d||[1,0,0,0],k*4);U[k*2]=r.uv?r.uv[0]:i/nu;U[k*2+1]=r.uv?r.uv[1]:j/nv;}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;I.push(a,b,d,a,d,c);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('uv',new THREE.BufferAttribute(U,2));g.setAttribute('aData',new THREE.BufferAttribute(D,4));g.setIndex(I);g.computeVertexNormals();
    if(closeV){const N=g.attributes.normal.array;for(let i=0;i<=nu;i++){const a=i*3,b=(nv*(nu+1)+i)*3;for(let c=0;c<3;c++){const m=N[a+c]+N[b+c];N[a+c]=N[b+c]=m;}const l=Math.hypot(N[a],N[a+1],N[a+2])||1;for(let c=0;c<3;c++){N[a+c]/=l;N[b+c]/=l;}}}
    return g;},
  // tube along a list of points with radii; adds ridges
  tube(pts,rad,seg=10,{ridge=0,rn=5,ao=()=>1,mask=()=>0,seed=0,cap=false}={}){const cv=new THREE.CatmullRomCurve3(pts.map(p=>p.isVector3?p:V3(...p)),false,'centripetal');const n=Math.max(6,pts.length*6);const F=cv.computeFrenetFrames(n,false);
    const C=[];for(let i=0;i<=n;i++)C.push(cv.getPointAt(i/n));
    return Geo.grid(n,seg,(u,v)=>{const i=Math.round(u*n),a=v*TAU,r=rad(u)*(1+ridge*Math.cos(rn*a));const N=F.normals[i],B=F.binormals[i],c=Math.cos(a)*r,s=Math.sin(a)*r,p=C[i];return{p:[p.x+N.x*c+B.x*s,p.y+N.y*c+B.y*s,p.z+N.z*c+B.z*s],d:[ao(u),rad(u),mask(u),seed],uv:[u,v]};},{closeV:true});},
  merge(list){let nv=0,ni=0;for(const g of list){nv+=g.attributes.position.count;ni+=g.index.count;}
    const o=new THREE.BufferGeometry(),A={position:3,normal:3,uv:2,aData:4};for(const k in A){const a=new Float32Array(nv*A[k]);let p=0;for(const g of list){a.set(g.attributes[k].array,p);p+=g.attributes[k].array.length;}o.setAttribute(k,new THREE.BufferAttribute(a,A[k]));}
    const ix=nv>65535?new Uint32Array(ni):new Uint16Array(ni);let p=0,b=0;for(const g of list){const s=g.index.array;for(let i=0;i<s.length;i++)ix[p++]=s[i]+b;b+=g.attributes.position.count;}o.setIndex(new THREE.BufferAttribute(ix,1));return o;},
  xf(g,m){g.applyMatrix4(m);return g;},
  setData(g,ch,f){const a=g.attributes.aData.array,p=g.attributes.position.array;for(let i=0;i<a.length/4;i++)a[i*4+ch]=typeof f==='function'?f(p[i*3],p[i*3+1],p[i*3+2],a[i*4+ch]):f;return g;},
};
const Sculpt={};
async function loadSculpts(src){   // a url, or already parsed data
  const j=typeof src==='string'?await (await fetch(src)).json():src;
  const b64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
  for(const k in j){const o=j[k],b=b64(o.v),dv=new DataView(b.buffer),n=o.n,P=new Float32Array(n*3),N=new Float32Array(n*3),D=new Float32Array(n*4);
    for(let i=0;i<n;i++){for(let c=0;c<3;c++){P[i*3+c]=o.lo[c]+dv.getUint16(i*12+c*2,true)/65535*(o.hi[c]-o.lo[c]);N[i*3+c]=dv.getInt8(i*12+6+c)/127;}D[i*4]=b[i*12+9]/255;D[i*4+1]=b[i*12+10]/255*.8;D[i*4+2]=b[i*12+11]/255;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('aData',new THREE.BufferAttribute(D,4));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64(o.i).buffer),1));Sculpt[k]=g;}
  for(const k of ['face','face_lo'])if(Sculpt[k])Geo.setData(Sculpt[k],2,(x,y,z,v)=>v*.30);
}
