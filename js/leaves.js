/* Leaf venation painted on the GPU, the cabbage (every leaf is a bendable strip), and the wild mustard plant */
'use strict';
const LeafTex={
  // grows a vein network, draws it as soft ridges, then derives a normal map. RGBA = normal.xy, height, vein mask
  make({seed=1,nSec=9,fan=.55,aspect=.66,size=1024,quilt=.5,net=.35}={}){
    const rnd=E.rng(seed*977+13),seg=[]; // each: x0,y0,x1,y1,w0,w1,amp   (x is -1..1 across, y 0..1 along)
    const A=1/aspect; // y stretched relative to x half-width
    // a vein that bends towards the tip and forks as it nears the margin
    const walk=(x,y,ang,len,w,amp,depth,side)=>{const n=Math.max(5,Math.ceil(len/.03)),st=len/n;let a=ang,px=x,py=y;const wig=rnd()*9;
      for(let i=0;i<n;i++){const t=i/n;a+=side*st*(depth===1?-.95:-.25)+Math.sin(i*.55+wig)*.035;const nx=px+Math.sin(a)*st,ny=py+Math.cos(a)*st/A;const w0=w*(1-t*.86),w1=w*(1-(t+1/n)*.86);seg.push([px,py,nx,ny,w0,w1,amp*(1-t*.35)]);
        if(Math.abs(nx)>1.02||ny>1.02||ny<0)return;
        if(depth<4&&t>.16&&i%(depth===1?5:4)===2&&rnd()<.86){const sd=((i/ (depth===1?5:4)|0)%2?1:-1)*side;walk(nx,ny,a+sd*(.42+rnd()*.28),len*(depth===1?.52:.46)*(1-t*.6)*(.75+rnd()*.5),w0*.62,amp*.72,depth+1,sd);}
        px=nx;py=ny;}};
    for(let i=0;i<30;i++)seg.push([0,i/30,0,(i+1)/30,.085*Math.pow(1-i/30,.8)+.006,.085*Math.pow(1-(i+1)/30,.8)+.006,1]);
    for(const sd of [-1,1])for(let i=0;i<nSec;i++){const t=(i+.35+(sd>0?.35:0)+(rnd()-.5)*.25)/nSec;const y=.015+.88*Math.pow(t,1+fan);walk(0,y,sd*mix(1.18,.72,t)*(1+(rnd()-.5)*.12),mix(1.65,.40,Math.pow(t,1.1)),mix(.046,.018,t),.85,1,sd);}
    const P=[],C=[],K=[],I=[];let k=0;const quad=(s,grow)=>{const [x0,y0,x1,y1,w0,w1,amp]=s;const dx=(x1-x0),dy=(y1-y0)*A;const l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l;const g0=w0*grow,g1=w1*grow;
      P.push(x0+nx*g0,y0+ny*g0/A,0,x0-nx*g0,y0-ny*g0/A,0,x1+nx*g1,y1+ny*g1/A,0,x1-nx*g1,y1-ny*g1/A,0);C.push(1,-1,1,-1);K.push(amp,amp,amp,amp);I.push(k,k+1,k+2,k+1,k+3,k+2);k+=4;};
    const build=grow=>{P.length=C.length=K.length=I.length=0;k=0;seg.forEach(s=>quad(s,grow));const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('c',new THREE.Float32BufferAttribute(C,1));g.setAttribute('k',new THREE.Float32BufferAttribute(K,1));g.setIndex(I.slice());return g;};
    const m=new THREE.ShaderMaterial({uniforms:{uMode:{value:0}},depthTest:false,depthWrite:false,side:THREE.DoubleSide,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.MaxEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
      vertexShader:'attribute float c,k;varying float vC,vK;void main(){vC=c;vK=k;gl_Position=vec4(position.x,position.y*2.-1.,0.,1.);}',
      fragmentShader:'varying float vC,vK;uniform float uMode;void main(){float x=1.-vC*vC;x=max(x,0.);float h=x*x*vK;gl_FragColor=uMode<.5?vec4(h,smoothstep(.25,.85,x)*vK,0.,0.):vec4(0.,0.,x*sqrt(vK),0.);}'});
    const sc=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);const rt=E.rt(size,size);E.r.setRenderTarget(rt);E.r.setClearColor(0,0);E.r.clear(true,false,false);
    const a=new THREE.Mesh(build(1),m);a.frustumCulled=false;sc.add(a);E.r.render(sc,cam);a.geometry=build(4.2);m.uniforms.uMode.value=1;E.r.render(sc,cam);
    const out=E.rt(size,size,{type:THREE.UnsignedByteType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,anisotropy:8});
    E.blit(E.pass(`uniform sampler2D t;uniform float uA,uQ,uNet,sd;
      float vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=fract(sin(vec2(dot(i+g+sd,vec2(127.1,311.7)),dot(i+g+sd,vec2(269.5,183.3))))*43758.5);float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
      float H(vec2 u,out float m){vec4 q=texture2D(t,u);vec2 p=vec2(u.x*2.,u.y*uA);p+=.075*(vec2(vn(p*7.+3.),vn(p*7.+31.))-.5)+.03*(vec2(vn(p*19.+3.),vn(p*19.+31.))-.5);
        float a=vor(p*7.5+sd*3.),b=vor(p*17.+sd),c=vor(p*39.); float near=1.-.6*q.b; float e1=1.-smoothstep(.0,.17,a),e2=1.-smoothstep(.0,.20,b),e3=1.-smoothstep(.0,.26,c); float open=1.-q.g;
        float quilt=(1.-q.b)*uQ*.8+smoothstep(.0,.6,a)*uQ*.42*open+smoothstep(.0,.6,b)*uQ*.16*open;
        m=max(q.g,max(e1*uNet*1.5,max(e2*uNet*.95,e3*uNet*.5))*open); return q.r*1.0+quilt*.5+(e1*.075+e2*.030+e3*.008)*uNet*2.*open;}
      void main(){vec2 d=vec2(1./${size}.);float m,mm;float h=H(vUv,m);float x=H(vUv+vec2(d.x,0.),mm)-H(vUv-vec2(d.x,0.),mm),y=H(vUv+vec2(0.,d.y),mm)-H(vUv-vec2(0.,d.y),mm);
        vec2 g=vec2(x,y*uA*.5)*${(size/1024*7).toFixed(1)}; vec3 n=normalize(vec3(-g,1.)); gl_FragColor=vec4(n.xy*.5+.5,clamp(h*.62,0.,1.),m);}`,{t:{value:rt.texture},uA:{value:A},uQ:{value:quilt},uNet:{value:net},sd:{value:seed}}),out);
    rt.dispose();E.r.setRenderTarget(null);return out.texture;}
};

/* dew: hemispherical droplets scattered in uv space, returns mask and bends the normal */
const DEW=`
// returns coverage; nn = surface slope of the droplet (points outward from its centre)
float dewDrops(vec2 uv,float dens,inout vec2 nn){float m=0.;for(int k=0;k<3;k++){float sc=k==0?1.:k==1?2.1:4.3;vec2 p=uv*sc+float(k)*7.3;vec2 i=floor(p),f=fract(p);float h=hash2(i+3.1+float(k));if(h<dens){vec2 c=.32+.36*vec2(hash2(i+9.2),hash2(i+1.7));float r=.09+.20*hash2(i+5.5);vec2 d=f-c;float l=length(d);if(l<r){float x=l/r;nn=d/r;m=max(m,smoothstep(1.,.9,x));}}}return m;}`;

/* ---------- a cabbage whose leaves can open, close and breathe ---------- */
const LEAF_FN=`
uniform sampler2D uLut; uniform float uNL,uRufT;
vec3 leafP(float id,float q,float s){
  float v=(id*2.+.5)/(uNL*2.), x=(clamp(s,0.,1.)*31.+.5)/32.; vec4 a=texture2D(uLut,vec2(x,v)), b=texture2D(uLut,vec2(x,v+1./(uNL*2.)));
  vec2 T=vec2(cos(a.z),sin(a.z)),O=vec2(T.y,-T.x); float d=q*b.x,k=max(a.w,.02),e=abs(q),tip=smoothstep(.82,1.,s);
  float ph=id*2.7,ed=max(smoothstep(.42,1.,e),tip); float ruf=b.y*ed*(sin(d*7.+s*11.+ph)*.55+sin(d*3.1-s*19.+ph*2.)*.5+sin(s*41.+q*9.+ph)*.22*ed+sin(uRufT*2.3+s*6.+ph)*.05);
  vec2 pm=a.xy+O*(ruf+b.z*(e*e*e+tip*.6)-(1.-cos(k*d))/k); return vec3(pm,sin(k*d)/k);
}`;
class Cabbage{
  constructor(o={}){Object.assign(this,{head:9,outer:8,nu:30,nv:38,shape:[1.10,.88,1.02],tex:null,cHead:'#9dbd72',cOuter:'#46735a',cRib:'#dfe6c2',curd:false},o);
    const n=this.n=this.head+this.outer;this.leaves=[];const rnd=E.rng(o.seed||5);
    for(let i=0;i<this.head;i++)this.leaves.push({az:i*GA+.3,R:.905+.0145*i,a0:.42,arc:2.62+.32*rnd(),W:1.02+.32*rnd(),open:0,ruf:.018+.017*rnd(),lift:.035+.02*rnd(),out:0});
    const AZ=[25,155,-28,-152,-75,-112,62,118,-95];   // degrees; +90 faces front, left clear for the face
    for(let i=0;i<this.outer;i++){const f=AZ[i%9]>40;this.leaves.push({az:(AZ[i%9]+(rnd()-.5)*10)*Math.PI/180,R:1.03+.013*i,a0:.45,arc:(f?1.35:1.95)+.2*rnd(),W:(f?.62:.98)+.15*rnd(),open:(f?.42:.34)+.12*rnd(),ruf:.05+.03*rnd(),lift:.06,out:1});}
    this.lut=new Uint16Array(32*n*2*4);this.lutTex=new THREE.DataTexture(this.lut,32,n*2,THREE.RGBAFormat,THREE.HalfFloatType);this.lutTex.minFilter=this.lutTex.magFilter=THREE.LinearFilter;
    // leaf strip
    const nu=this.nu,nv=this.nv,P=[],I=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const q=i/nu*2-1;P.push(Math.sign(q)*Math.pow(Math.abs(q),.9),j/nv,0);}for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i;I.push(a,a+1,a+nu+2,a,a+nu+2,a+nu+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);const id=new Float32Array(n),inf=new Float32Array(n*4);this.leaves.forEach((l,i)=>{id[i]=i;inf.set([Math.cos(l.az),Math.sin(l.az),l.out,hsh(i+3)],i*4);});
    g.setAttribute('aId',new THREE.InstancedBufferAttribute(id,1));g.setAttribute('aInf',new THREE.InstancedBufferAttribute(inf,4));this.inf=g.attributes.aInf;
    this.ao=new Uint8Array((nu+1)*(nv+1)*n);this.aoTex=new THREE.DataTexture(this.ao,(nu+1)*(nv+1),n,THREE.RedFormat,THREE.UnsignedByteType);this.aoTex.unpackAlignment=1;this.aoTex.minFilter=this.aoTex.magFilter=THREE.NearestFilter;
    const vpars=LEAF_FN+`uniform vec3 uShape;uniform sampler2D uAO;uniform float uSquash;varying vec3 vTg,vBt;varying float vS;
      vec3 place(vec3 p,vec4 f){return vec3(p.x*f.x-p.z*f.y,p.y,p.x*f.y+p.z*f.x)*uShape;}`;
    this.u={uLut:{value:this.lutTex},uNL:{value:n},uRufT:{value:0},uShape:{value:V3(...this.shape)},uAO:{value:this.aoTex},uLeaf:{value:this.tex},uSquash:{value:0},uCH:{value:col(this.cHead)},uCO:{value:col(this.cOuter)},uCR:{value:col(this.cRib)},uDew:{value:.35},uGlow:{value:new THREE.Color(0,0,0)},uYoung:{value:0},uDirt:{value:0}};
    const attrs='attribute float aId;attribute vec4 aInf;',vars='varying vec4 vInf;varying vec2 vQ;varying float vAO;';
    const deform=`{float q=position.x,s=position.y;const float h=.012;vec3 a=place(leafP(aId,q,s),aInf),b=place(leafP(aId,q+h,s),aInf)-place(leafP(aId,q-h,s),aInf),c=place(leafP(aId,q,s+h),aInf)-place(leafP(aId,q,s-h),aInf);
      p=a; n=normalize(cross(b,c)); vTg=normalize(b); vBt=normalize(c); vInf=aInf; vQ=position.xy; vUv=vec2(q*.5+.5,s); vAO=texelFetch(uAO,ivec2(gl_VertexID,int(aId)),0).r; vData=vec4(1.);}`;
    this.mat=E.makeMat({name:'cabbage',uniforms:this.u,attrs,vars,vpars,deform,twoSided:true,world:'vTg=mat3(modelMatrix)*vTg;vBt=mat3(modelMatrix)*vBt;',
      fpars:`uniform sampler2D uLeaf;uniform vec3 uCH,uCO,uCR,uGlow;uniform float uDew,uYoung,uDirt;varying vec3 vTg,vBt;`+DEW,
      surf:`
      vec4 t=texture2D(uLeaf,vUv); float q=abs(vQ.x),sv=vQ.y,out_=vInf.z; vec4 nz=texture2D(uNoise,vUv*vec2(1.3,2.)+vInf.w*5.),nf=texture2D(uNoise,vUv*vec2(6.,9.)+vInf.w*3.);
      vec3 Tg=normalize(vTg),Bt=normalize(vBt); vec2 nn=(t.xy*2.-1.)*mix(.95,1.15,out_); 
      vec3 leaf=mix(uCH,uCO,out_); leaf=mix(leaf,uCH*vec3(1.1,1.08,.75),(1.-out_)*smoothstep(.55,1.,sv)*.35); leaf*=.72+.55*nz.r; leaf=mix(leaf,leaf*vec3(1.25,1.12,.55),smoothstep(.5,.9,nz.g)*.25);
      leaf*=mix(.80,1.14,t.z);
      float vein=t.w; vec3 rib=mix(uCR,mix(uCR,leaf,.55),smoothstep(.0,.9,sv*.75+q*.45)); vec3 c0=mix(leaf,rib,vein*mix(.88,.62,out_)); 
      c0=mix(c0,uCR,(1.-smoothstep(.0,.26,sv))*.75);                       // blanched base
      float bloomW=smoothstep(.42,.78,nz.r*.7+nf.r*.4)*(1.-vein*.6); c0=mix(c0,vec3(.33,.47,.43),bloomW*mix(.10,.30,out_)); // wax
      float rim=smoothstep(.955,.995,max(q,sv)); c0=mix(c0,uCR*.85,rim*.40);
      // nibbled freckles and soil splashes
      c0=mix(c0,vec3(.24,.17,.07),smoothstep(.80,.92,nf.g*.7+nz.b*.35)*.35*out_); c0=mix(c0,vec3(.13,.08,.045),uDirt*smoothstep(.45,.75,nf.r+(.55-sv)*.8));
      if(out_>.5&&q>.62&&sv>.3){float bt=texture2D(uNoise,vUv*vec2(1.7,2.6)+vInf.w*11.).b;if(bt*.55+(q-.62)*1.05>.86+.2*vInf.w)discard;}   // nibbled margins
      vec2 dn=vec2(0); float dm=uDew>0.?dewDrops(vUv*vec2(13.,18.)+vInf.w*31.,uDew,dn):0.;
      vec3 sT=vec3(dot(uSunDir,Tg),dot(uSunDir,Bt),dot(uSunDir,N)); float lens=dm*pow(sat(dot(dn,-normalize(sT.xy+1e-4))*.5+.5),3.)*smoothstep(.2,.95,length(dn));   // light focused on the far side
      nn=mix(nn,dn*1.5,dm); s.N=normalize(N+Tg*nn.x+Bt*nn.y); s.N=mix(bumpT(s.N,vP*3.,N,.05,1.),s.N,dm);
      s.alb=mix(c0,c0*(.72+.9*lens),dm); s.ao=vAO*mix(.72,1.,t.z*.6+.4); s.rough=mix(mix(.40,.50,bloomW)+.10*(nf.g-.5),.06,dm); s.f0=.045; s.coat=dm;
      s.sss=.5; s.sssCol=vec3(.8,1.,.22); s.thick=mix(.55,.07,out_)*mix(1.,.3,smoothstep(.75,1.,max(q,sv)))+vein*.12; s.trans=mix(vec3(.46,.66,.13),uCR*.8,vein*.3)*mix(vec3(1.),vec3(.8,.9,.9),out_)*(1.+1.5*lens); s.emis=uSunCol*lens*.035;
      s.sheen=.15*bloomW; s.emis+=uGlow*(vein*1.5+.025)*(.4+.6*vAO);`});
    const m=this.mesh=new THREE.Mesh(g,this.mat);g.instanceCount=n;m.frustumCulled=false;m.castShadow=true;
    // instanced plain mesh: use InstancedBufferGeometry
    const ig=new THREE.InstancedBufferGeometry();ig.index=g.index;for(const k in g.attributes)ig.setAttribute(k,g.attributes[k]);ig.setAttribute('normal',new THREE.Float32BufferAttribute(new Float32Array(P.length),3));ig.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(P.length/3*2),2));ig.setAttribute('aData',new THREE.Float32BufferAttribute(new Float32Array(P.length/3*4),4));ig.instanceCount=n;m.geometry=ig;
    // something solid inside so no gap shows daylight
    const core=new THREE.Mesh(Geo.fin(new THREE.SphereGeometry(.86,32,24).scale(...this.shape),.25),E.makeMat({name:'core',surf:`s.alb=vec3(.10,.17,.03);s.ao=.3;s.rough=.8;`}));core.castShadow=true;this.core=core;
    this.group=new THREE.Group();this.group.add(m,core);this.pose();this.bakeAO();}
  // write each midrib curve into the lookup table
  pose(open=null){const L=this.leaves,H=THREE.DataUtils.toHalfFloat;L.forEach((l,i)=>{const o=clamp(open?open(l,i):l.open),g=l.grow??1,R=l.R*g;const len=l.arc*l.R*g*(1+.0*o);let x=Math.sin(l.a0)*R,y=-Math.cos(l.a0)*R;const oy=0;
      for(let k=0;k<32;k++){const s=k/31;const closed=l.a0+s*len/R;const bend=.62+.62*s-1.35*s*s*s*(.5+o*.6);const psi=mix(closed,bend+ (l.pitch||0),o);if(k){const pm=mix(this._p,psi,.5);x+=Math.cos(pm)*len/31;y+=Math.sin(pm)*len/31;}this._p=psi;
        const sm=.60;let w=s<sm?mix(.30,1,Math.pow(Math.sin(s/sm*Math.PI/2),.8)):Math.sqrt(Math.max(0,1-Math.pow((s-sm)/(1.004-sm),2.4)));w*=l.W*l.R*g*(1+.035*Math.sin(s*23+i*2)+.02*Math.sin(s*51+i));
        const a=(i*2*32+k)*4,b=((i*2+1)*32+k)*4;this.lut[a]=H(x);this.lut[a+1]=H(y+oy);this.lut[a+2]=H(psi);this.lut[a+3]=H(mix(1/R,.42/R,o)*(1));this.lut[b]=H(w);this.lut[b+1]=H(l.ruf*g*(1+o*.8));this.lut[b+2]=H(l.lift*g*(1+o));this.lut[b+3]=H(0);}});
    this.lutTex.needsUpdate=true;}
  // cavity shading: compare each vertex with the outermost surface around it on a direction map
  bakeAO(){const nu=this.nu,nv=this.nv,n=this.n,W=192,Hh=96,M=new Float32Array(W*Hh),F=THREE.DataUtils.fromHalfFloat,R=[];const cnt=(nu+1)*(nv+1);
    for(let i=0;i<n;i++){const l=this.leaves[i],ca=Math.cos(l.az),sa=Math.sin(l.az);for(let j=0;j<=nv;j++){const s=j/nv,t=s*31,k=Math.min(30,Math.floor(t)),f=t-k;const g=(row,c)=>{const a=((i*2+row)*32+k)*4+c;return mix(F(this.lut[a]),F(this.lut[a+4]),f);};const X=g(0,0),Y=g(0,1),Z=g(0,2),K=Math.max(.02,g(0,3)),w=g(1,0),lift=g(1,2);
        for(let q0=0;q0<=nu;q0++){let q=q0/nu*2-1;q=Math.sign(q)*Math.pow(Math.abs(q),.9);const d=q*w,ox=Math.sin(Z),oy=-Math.cos(Z),e=Math.abs(q),c=lift*(e*e*e+smooth(.82,1,s)*.6)-(1-Math.cos(K*d))/K;const x=X+ox*c,y=Y+oy*c,z=Math.sin(K*d)/K;const px=x*ca-z*sa,pz=x*sa+z*ca,r=Math.hypot(px,y,pz);R.push([px/r,y/r,pz/r,r]);}}}
    const dir=(p)=>[((Math.atan2(p[2],p[0])/TAU+1)%1)*W,(Math.asin(clamp(p[1],-1,1))/Math.PI+.5)*Hh];
    for(const p of R){const [u,v]=dir(p);const ui=Math.floor(u)%W,vi=Math.min(Hh-1,Math.floor(v)),rr=Math.min(p[3],1.12);for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const vv=clamp(vi+b,0,Hh-1),k=vv*W+(ui+a+W)%W;if(rr>M[k])M[k]=rr;}}
    const blur=(A,rad)=>{let B=A;for(let it=0;it<2;it++){const C=new Float32Array(W*Hh);for(let y=0;y<Hh;y++)for(let x=0;x<W;x++){let s=0;for(let k=-rad;k<=rad;k++)s+=B[y*W+(x+k+W)%W];C[y*W+x]=s/(2*rad+1);}const D=new Float32Array(W*Hh);for(let y=0;y<Hh;y++)for(let x=0;x<W;x++){let s=0;for(let k=-rad;k<=rad;k++)s+=C[clamp(y+k,0,Hh-1)*W+x];D[y*W+x]=s/(2*rad+1);}B=D;}return B;};
    const b1=blur(M,2),b2=blur(M,6);
    for(let i=0;i<R.length;i++){const p=R[i],[u,v]=dir(p),k=Math.min(Hh-1,Math.floor(v))*W+Math.floor(u)%W;const l=this.leaves[Math.floor(i/cnt)],s=(Math.floor((i%cnt)/(nu+1)))/nv;let a=Math.exp(-Math.max(0,b1[k]-p[3]+.012)*16)*Math.exp(-Math.max(0,b2[k]-p[3]+.01)*7);if(l.out)a=mix(.32,1,smooth(.05,.75,s));a*=mix(.35,1,smooth(-1.05,-.25,p[1]*p[3]));this.ao[i]=clamp(a*1.12,.05,1)*255;}
    this.aoTex.needsUpdate=true;}
}
