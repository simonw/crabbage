/* Engine: a small deferred-free HDR renderer on top of three.js (r160).
   - every lit surface goes through one physically based shader (makeMat)
   - soft contact-hardening sun shadows that also drive light passing through leaves
   - post: bokeh depth of field, bloom, light shafts, filmic tone curve, grain            */
'use strict';
const E = {};
(() => {
const T = THREE;
E.U = {                                   // uniforms shared by every material
  uTime:{value:0}, uSunDir:{value:new T.Vector3(0,.5,-1).normalize()}, uSunCol:{value:new T.Color(3,2.6,2)},
  uRimDir:{value:new T.Vector3(-.6,.3,-.7).normalize()}, uRimCol:{value:new T.Color(0,0,0)},
  uEnv:{value:null}, uIrr:{value:null}, uEnvI:{value:1},
  uShadow:{value:null}, uShadowM:{value:new T.Matrix4()}, uShadowP:{value:new T.Vector4(1/2048,.004,10,.01)}, uShadowOn:{value:1},
  uFog:{value:new T.Vector4(.6,.6,.7,0)}, uFogSun:{value:new T.Color(0,0,0)}, uFogH:{value:new T.Vector2(0,.0)},
  uNoise:{value:null}, uGrad:{value:null}, uWind:{value:new T.Vector4(1,0,.3,1)}, uPal:{value:Array.from({length:40},()=>new T.Color())},
};

/* ---------- shared GLSL ---------- */
E.COMMON = `
precision highp sampler2D;
#define PI 3.14159265
uniform float uTime,uEnvI,uShadowOn; uniform vec3 uSunDir,uSunCol,uRimDir,uRimCol,uFogSun; uniform vec4 uFog,uShadowP,uWind; uniform vec2 uFogH;
uniform sampler2D uEnv,uIrr,uShadow,uNoise,uGrad; uniform mat4 uShadowM; uniform vec3 uPal[40];
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float hash1(float n){return fract(sin(n*127.1)*43758.5453);} float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 hash3(float n){return fract(sin(vec3(n,n+17.3,n+41.7)*vec3(127.1,311.7,74.7))*43758.5453);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 octE(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 e=n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);return e*.5+.5;}
vec3 octD(vec2 u){u=u*2.-1.;vec3 n=vec3(u.x,1.-abs(u.x)-abs(u.y),u.y);if(n.y<0.)n.xz=(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.);return normalize(n);}
`;
const CUBEUV = `
#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH ${(1/(3*128)).toFixed(10)}
#define CUBEUV_TEXEL_HEIGHT ${(1/512).toFixed(10)}
#define CUBEUV_MAX_MIP 7.0
` + T.ShaderChunk.cube_uv_reflection_fragment;

E.LIT = CUBEUV + `
struct Surf{vec3 alb;float rough;float f0;vec3 N;vec3 Ng;float ao;vec3 trans;float thick;float sss;vec3 sssCol;vec3 emis;float coat;float sheen;};
float shadowTap(vec2 uv){return texture2D(uShadow,uv).r;}
// returns visibility; 'through' is the distance light travelled inside occluders (world units)
float sunShadow(vec3 P,vec3 N,out float through){
  through=0.; if(uShadowOn<.5) return 1.;
  vec3 q=(uShadowM*vec4(P+N*uShadowP.w,1.)).xyz;
  vec2 e=min(q.xy,1.-q.xy); if(min(e.x,e.y)<.002||q.z>=1.) return 1.;
  float phi=ign(gl_FragCoord.xy)*6.2832, zb=0., nb=0.; const float bias=.0006;
  for(int i=0;i<SH_B;i++){float r=sqrt((float(i)+.5)/float(SH_B)),a=float(i)*2.39996+phi;float z=shadowTap(q.xy+r*uShadowP.y*vec2(cos(a),sin(a)));if(z<q.z-bias){zb+=z;nb+=1.;}}
  if(nb<.5) return 1.;
  zb/=nb; through=(q.z-zb)*uShadowP.z;
  float pen=clamp((q.z-zb)*uShadowP.z*uShadowP.y*.55,uShadowP.x*1.2,uShadowP.y), s=0.;
  for(int i=0;i<SH_N;i++){float r=sqrt((float(i)+.5)/float(SH_N)),a=float(i)*2.39996+phi*1.7;s+=step(q.z-bias,shadowTap(q.xy+r*pen*vec2(cos(a),sin(a))));}
  s/=float(SH_N); return mix(1.,s,smoothstep(.002,.05,min(e.x,e.y)));
}
float D_GGX(float a,float nh){float a2=a*a,d=(nh*nh*(a2-1.)+1.);return a2/(PI*d*d+1e-6);}
float V_SG(float a,float nv,float nl){float a2=a*a;return .5/(nl*sqrt(a2+nv*nv*(1.-a2))+nv*sqrt(a2+nl*nl*(1.-a2))+1e-5);}
vec2 envBRDF(float r,float nv){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
vec3 envSpec(vec3 R,float r){return textureCubeUV(uEnv,R,r).rgb*uEnvI;}
vec3 envIrr(vec3 N){return texture2D(uIrr,octE(N)).rgb*uEnvI;}
vec3 applyFog(vec3 c,vec3 P,float dist){
  if(uFog.w<=0.) return c; vec3 d=(P-cameraPosition)/max(dist,1e-3);
  float h=uFogH.y>0.?exp(-max(0.,P.y-uFogH.x)*uFogH.y):1.; float f=1.-exp(-dist*uFog.w*h);
  float mu=max(0.,dot(d,uSunDir)); return mix(c,uFog.rgb+uFogSun*(pow(mu,8.)*.6+pow(mu,48.)*1.2),f);
}
vec3 shade(Surf s,vec3 P,vec3 V){
  vec3 N=s.N,L=uSunDir; float nv=min(abs(dot(N,V))+1e-4,1.), nl=dot(N,L); vec3 H=normalize(L+V); float nh=sat(dot(N,H)),vh=sat(dot(V,H));
  float through; float sh=sunShadow(P,s.Ng,through);
  float a=max(.045,s.rough*s.rough);
  // direct, with a coloured wrap where light bleeds round the terminator
  vec3 w=s.sss*s.sssCol; vec3 dif=sat((vec3(nl)+w)/((1.+w)*(1.+w))); float ds=mix(sh,1.,0.); 
  vec3 col=s.alb/PI*dif*uSunCol*ds;
  float F=s.f0+(1.-s.f0)*pow(1.-vh,5.);
  col+=uSunCol*sh*sat(nl)*min(D_GGX(a,nh)*V_SG(a,nv,sat(nl))*F,40.);
  if(s.coat>0.){float Fc=(.04+.96*pow(1.-vh,5.))*s.coat;col+=uSunCol*sh*sat(nl)*min(D_GGX(.06,nh)*V_SG(.06,nv,sat(nl))*Fc,8.);}
  // light through the tissue: absorption over the real distance travelled
  float d=max(through,0.)+s.thick; vec3 sig=vec3(3.4,1.5,7.5)*1.0; vec3 tr=exp(-d*sig);
  float back=sat(-nl*.75+.25), fwd=pow(sat(dot(V,-L)),5.);
  col+=s.trans*tr*uSunCol*(back*.34+fwd*.55*(.35+back))*mix(sh,1.,.55);
  // rim (unshadowed kicker)
  float rl=sat(dot(N,uRimDir)); vec3 Hr=normalize(uRimDir+V); col+=uRimCol*(s.alb/PI*rl+rl*D_GGX(max(a,.12),sat(dot(N,Hr)))*V_SG(max(a,.12),nv,rl)*.06)*mix(s.ao,1.,.3);
  col+=uRimCol*s.trans*.12*sat(-dot(N,uRimDir))*exp(-s.thick*2.);
  // image based light
  vec3 irr=envIrr(N); vec3 aoC=max(vec3(s.ao),((s.ao*(2.0404*s.alb-.3324)+(-4.7951*s.alb+.6417))*s.ao+(2.7552*s.alb+.6903))*s.ao);
  col+=s.alb*irr*aoC; col+=s.trans*envIrr(-N)*.42*exp(-s.thick*2.2)*mix(s.ao,1.,.25);
  vec2 ab=envBRDF(s.rough,nv); vec3 R=reflect(-V,N); R=normalize(mix(R,N,s.rough*s.rough*.6));
  float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao); so*=mix(1.,sat(1.+1.4*dot(R,s.Ng)),.8);
  col+=envSpec(R,s.rough)*(s.f0*ab.x+ab.y)*so;
  if(s.coat>0.){vec3 Rc=reflect(-V,normalize(mix(s.N,s.Ng,.6)));float Fc=(.04+.96*pow(1.-nv,5.))*s.coat;col=col*(1.-Fc)+envSpec(Rc,.08)*Fc*so;}
  if(s.sheen>0.){float f=pow(1.-nv,3.)*s.sheen;col+=(irr*.35+uSunCol*sh*.04*sat(nl+.5))*f*mix(vec3(1.),s.alb,.4)*s.ao;}
  return col+s.emis;
}
Surf surf0(vec3 N){Surf s;s.alb=vec3(.5);s.rough=.6;s.f0=.04;s.N=N;s.Ng=N;s.ao=1.;s.trans=vec3(0);s.thick=0.;s.sss=0.;s.sssCol=vec3(1.,.8,.3);s.emis=vec3(0);s.coat=0.;s.sheen=0.;return s;}
// triplanar bump from a tiled gradient texture; ch: 0 = soft fbm, 1 = fine grain
vec3 bumpT(vec3 N,vec3 p,vec3 n0,float amt,float ch){
  vec3 w=pow(abs(n0),vec3(4.));w/=w.x+w.y+w.z; vec4 gx=texture2D(uGrad,p.zy)*2.-1.,gy=texture2D(uGrad,p.xz)*2.-1.,gz=texture2D(uGrad,p.xy)*2.-1.;
  vec2 x=ch<.5?gx.xy:gx.zw,y=ch<.5?gy.xy:gy.zw,z=ch<.5?gz.xy:gz.zw;
  vec3 g=vec3(0.,x.y,x.x)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z.x,z.y,0.)*w.z; return normalize(N-amt*(g-N*dot(N,g)));
}
vec4 triT(vec3 p,vec3 n0){vec3 w=pow(abs(n0),vec3(4.));w/=w.x+w.y+w.z;return texture2D(uNoise,p.zy)*w.x+texture2D(uNoise,p.xz)*w.y+texture2D(uNoise,p.xy)*w.z;}
`;

const VERT = (o)=>`
${E.COMMON}
attribute vec4 aData; ${o.attrs||''}
varying vec3 vP,vN,vL; varying vec2 vUv; varying vec4 vData; varying float vZ; ${o.vars||''}
${o.vpars||''}
void main(){
  vec3 p=position,n=normal; vData=aData; vUv=uv; vL=position;
  ${o.deform||''}
  #ifdef USE_INSTANCING
    mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); p=(instanceMatrix*vec4(p,1.)).xyz;
  #endif
  mat3 mm=mat3(modelMatrix); n=mm*(n/vec3(dot(mm[0],mm[0]),dot(mm[1],mm[1]),dot(mm[2],mm[2])));
  vec4 wp=modelMatrix*vec4(p,1.); vN=normalize(n);
  ${o.world||''}
  vP=wp.xyz; vec4 mv=viewMatrix*wp; vZ=-mv.z; gl_Position=projectionMatrix*mv;
  ${o.vend||''}
}`;
const FRAG = (o)=>`
${E.COMMON}
${E.LIT}
varying vec3 vP,vN,vL; varying vec2 vUv; varying vec4 vData; varying float vZ; ${o.vars||''}
uniform float uFade; ${o.fpars||''}
void main(){
  vec3 V=normalize(cameraPosition-vP); vec3 N=dot(vN,vN)>1e-8?normalize(vN):V;
  ${o.twoSided?'float face=gl_FrontFacing?1.:-1.; N*=face;':'float face=1.;'}
  Surf s=surf0(N);
  {${o.surf||''}}
  vec3 c=shade(s,vP,V);
  c=applyFog(c,vP,distance(vP,cameraPosition));
  ${o.fend||''}
  if(!(c.r+c.g+c.b<1e6)||!(c.r+c.g+c.b>=0.)) c=vec3(.02);
  gl_FragColor=vec4(min(c,vec3(60.)),vZ);
}`;
E.quality={shB:8,shN:14,dof:46};
E.makeMat = (o)=>{
  const uniforms = Object.assign({}, E.U, {uFade:{value:1}}, o.uniforms||{});
  const defines = Object.assign({SH_B:E.quality.shB,SH_N:E.quality.shN}, o.defines||{});
  const m = new T.ShaderMaterial({name:o.name||'lit', uniforms, defines, vertexShader:VERT(o), fragmentShader:FRAG(o), side:o.twoSided?T.DoubleSide:(o.side??T.FrontSide)});
  if(o.shadow!==false){
    m.userData.depth = new T.ShaderMaterial({name:(o.name||'lit')+'-depth', uniforms, defines, vertexShader:VERT(o),
      fragmentShader:`${E.COMMON}\nvarying vec3 vP,vN,vL; varying vec2 vUv; varying vec4 vData; varying float vZ; ${o.vars||''} uniform float uFade; ${o.fpars||''}\nvoid main(){${o.clip||''} gl_FragColor=vec4(1.);}`, side:o.shadowSide??T.DoubleSide});
  }
  return m;
};
// unlit / additive / fully custom fragment, same vertex path
E.makeRaw = (o)=>{
  const uniforms = Object.assign({}, E.U, {uFade:{value:1}}, o.uniforms||{});
  const m = new T.ShaderMaterial({name:o.name||'raw', uniforms, defines:Object.assign({SH_B:E.quality.shB,SH_N:E.quality.shN},o.defines||{}), vertexShader:o.vert||VERT(o),
    fragmentShader:`${E.COMMON}\n${o.lit===false?'':E.LIT}\nvarying vec3 vP,vN,vL; varying vec2 vUv; varying vec4 vData; varying float vZ; ${o.vars||''} uniform float uFade; ${o.fpars||''}\nvoid main(){${o.frag}}`,
    side:o.side??T.DoubleSide, transparent:!!o.blend, depthWrite:o.depthWrite??!o.blend, depthTest:o.depthTest??true});
  if(o.blend){ m.blending=T.CustomBlending; m.blendEquation=T.AddEquation; m.blendSrc=o.blend==='add'?T.OneFactor:T.SrcAlphaFactor; m.blendDst=o.blend==='add'?T.OneFactor:T.OneMinusSrcAlphaFactor; m.blendSrcAlpha=T.ZeroFactor; m.blendDstAlpha=T.OneFactor; }
  return m;
};

/* ---------- full-screen passes ---------- */
const fsCam=new T.OrthographicCamera(-1,1,1,-1,0,1), fsScene=new T.Scene();
const tri=new T.BufferGeometry(); tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)); tri.setAttribute('uv',new T.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2));
const fsMesh=new T.Mesh(tri); fsMesh.frustumCulled=false; fsScene.add(fsMesh); E.tri=tri;
E.pass=(frag,uniforms,defines)=>new T.ShaderMaterial({uniforms,defines:defines||{},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:E.COMMON.replace(/uniform[^;]*;/g,'')+'varying vec2 vUv;\n'+frag});
E.blit=(mat,rt)=>{fsMesh.material=mat;E.r.setRenderTarget(rt);E.r.render(fsScene,fsCam);};
E.rt=(w,h,o={})=>new T.WebGLRenderTarget(Math.max(1,w|0),Math.max(1,h|0),Object.assign({type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,generateMipmaps:false,colorSpace:T.NoColorSpace},o));

/* ---------- init ---------- */
E.init=(canvas,opt={})=>{
  T.ColorManagement.enabled=false;
  const r=E.r=new T.WebGLRenderer({canvas,antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:!!opt.keep});
  r.outputColorSpace=T.LinearSRGBColorSpace; r.toneMapping=T.NoToneMapping; r.autoClear=false; r.info.autoReset=false;
  makeNoise();
  const S=E.shadowSize=opt.shadow||2048;
  E.shadowRT=new T.WebGLRenderTarget(S,S,{format:T.RGBAFormat,type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const dt=new T.DepthTexture(S,S,T.UnsignedIntType); dt.minFilter=dt.magFilter=T.NearestFilter; E.shadowRT.depthTexture=dt;
  E.U.uShadow.value=dt; E.shadowCam=new T.OrthographicCamera(-4,4,4,-4,.1,30); E.shadowCam.layers.set(1);
  E.pmrem=new T.PMREMGenerator(r);
};
E.resize=(w,h)=>{
  if(E.W===w&&E.H===h) return; E.W=w;E.H=h; E.r.setPixelRatio(1); E.r.setSize(w,h,false);
  for(const k of ['sceneRT','halfRT','dofRT','dofT','rayA','rayB']) E[k]&&E[k].dispose(); (E.bl||[]).forEach(x=>x.dispose());
  E.sceneRT=E.rt(w,h,{depthBuffer:true,samples:E.msaa??4}); E.halfRT=E.rt(w/2,h/2); E.dofRT=E.rt(w/2,h/2); E.dofT=E.rt(w/2,h/2); E.rayA=E.rt(w/4,h/4); E.rayB=E.rt(w/4,h/4);
  E.bl=[];let bw=w/4,bh=h/4;for(let i=0;i<6;i++){E.bl.push(E.rt(bw,bh));bw/=2;bh/=2;if(Math.min(bw,bh)<3)break;}
};

/* ---------- tiled noise + its gradient ---------- */
function makeNoise(){
  const n=256, rnd=mulberry(7), lat=[]; const g=(s,x,y)=>{x=((x%s)+s)%s;y=((y%s)+s)%s;return lat[s][y*s+x];};
  for(const s of [4,8,16,32,64,128]) lat[s]=Float32Array.from({length:s*s},()=>rnd());
  const vn=(s,x,y)=>{x*=s;y*=s;const X=Math.floor(x),Y=Math.floor(y);let fx=x-X,fy=y-Y;fx=fx*fx*fx*(fx*(fx*6-15)+10);fy=fy*fy*fy*(fy*(fy*6-15)+10);return (g(s,X,Y)*(1-fx)+g(s,X+1,Y)*fx)*(1-fy)+(g(s,X,Y+1)*(1-fx)+g(s,X+1,Y+1)*fx)*fy;};
  const pts=[];const cs=24;for(let j=0;j<cs;j++)for(let i=0;i<cs;i++)pts.push([(i+rnd())/cs,(j+rnd())/cs,rnd()]);
  const R=new Float32Array(n*n),G=new Float32Array(n*n),B=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n,i=y*n+x;
    R[i]=vn(4,u,v)*.42+vn(8,u+.3,v)*.28+vn(16,u,v+.7)*.16+vn(32,u,v)*.09+vn(64,u,v)*.05;
    G[i]=vn(32,u,v)*.35+vn(64,u,v)*.4+vn(128,u,v)*.25;
    let a=9,b=9;const ci=Math.floor(u*cs),cj=Math.floor(v*cs);for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const p=pts[((cj+dj+cs)%cs)*cs+(ci+di+cs)%cs];let dx=Math.abs(p[0]-u),dy=Math.abs(p[1]-v);dx=Math.min(dx,1-dx);dy=Math.min(dy,1-dy);const d=Math.hypot(dx,dy)*cs;if(d<a){b=a;a=d;}else if(d<b)b=d;}
    B[i]=Math.min(1,(b-a)*1.1);}
  const tex=(f)=>{const d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++)f(d,(y*n+x)*4,x,y);const t=new T.DataTexture(d,n,n,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;};
  const at=(A,x,y)=>A[((y+n)%n)*n+(x+n)%n];
  E.U.uNoise.value=tex((d,k,x,y)=>{const i=y*n+x;d[k]=Math.max(0,Math.min(255,(R[i]-.5)*1.9*255+127));d[k+1]=Math.max(0,Math.min(255,(G[i]-.5)*2.2*255+127));d[k+2]=B[i]*255;d[k+3]=rnd()*255;});
  E.U.uGrad.value=tex((d,k,x,y)=>{const e=(A,m)=>[(at(A,x+1,y)-at(A,x-1,y))*m,(at(A,x,y+1)-at(A,x,y-1))*m];const a=e(R,9),b=e(G,2.6);for(let c=0;c<2;c++){d[k+c]=127.5+127*Math.max(-1,Math.min(1,a[c]));d[k+2+c]=127.5+127*Math.max(-1,Math.min(1,b[c]));}});
}
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
E.rng=mulberry;

/* ---------- environment: paint an equirect in a shader, prefilter it ---------- */
E.makeEnv=(skyGLSL,uniforms={})=>{
  const eq=E.rt(512,256,{wrapS:T.RepeatWrapping}); eq.texture.mapping=T.EquirectangularReflectionMapping;
  E.blit(E.pass(`${skyGLSL}\nvoid main(){float ph=(vUv.x-.5)*2.*PI,th=(vUv.y-.5)*PI;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));gl_FragColor=vec4(min(sky(d),vec3(40.)),1.);}`,uniforms),eq);
  const pm=E.pmrem.fromEquirectangular(eq.texture);
  const irr=E.rt(32,32);
  E.blit(E.pass(`uniform sampler2D t;void main(){vec3 n=octD(vUv);vec3 s=vec3(0);float w=0.;for(int j=0;j<24;j++)for(int i=0;i<48;i++){float ph=((float(i)+.5)/48.-.5)*2.*PI,th=((float(j)+.5)/24.-.5)*PI;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));float c=max(0.,dot(n,d))*cos(th);s+=min(textureLod(t,vec2((float(i)+.5)/48.,(float(j)+.5)/24.),0.).rgb,vec3(12.))*c;w+=c;}gl_FragColor=vec4(s/w,1.);}`,{t:{value:eq.texture}}),irr);
  E.r.setRenderTarget(null);
  return {spec:pm.texture,irr:irr.texture,eq:eq.texture};
};
E.useEnv=(e,i=1)=>{E.U.uEnv.value=e.spec;E.U.uIrr.value=e.irr;E.U.uEnvI.value=i;};

/* ---------- sun shadow pass ---------- */
const SM=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
E.shadow={center:new T.Vector3(),radius:4,depth:16,soft:.05,on:true};
E.renderShadow=(scene)=>{
  const s=E.shadow; E.U.uShadowOn.value=s.on?1:0; if(!s.on) return;
  const c=E.shadowCam,R=s.radius; c.left=-R;c.right=R;c.top=R;c.bottom=-R;c.near=.05;c.far=s.depth;
  c.position.copy(s.center).addScaledVector(E.U.uSunDir.value,s.depth*.5);c.up.set(0,1,0);c.lookAt(s.center);
  c.updateMatrixWorld();c.updateProjectionMatrix();
  E.U.uShadowM.value.copy(SM).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  E.U.uShadowP.value.set(1/E.shadowSize,s.soft/(2*R),s.depth,s.bias??.006*R/4);
  const sw=[]; scene.traverseVisible(o=>{if(o.isMesh&&o.castShadow&&o.material.userData.depth){o.layers.enable(1);sw.push(o,o.material);o.material=o.material.userData.depth;}else if(o.isMesh)o.layers.disable(1);});
  E.r.setRenderTarget(E.shadowRT);E.r.setClearColor(0xffffff,1);E.r.clear(true,true,false);E.r.render(scene,c);
  for(let i=0;i<sw.length;i+=2)sw[i].material=sw[i+1];
};

/* ---------- post ---------- */
const P=E.post={focus:5,aperture:0,maxCoc:18,bloom:.07,threshold:1,rays:0,exposure:1,sat:1,contrast:1,lift:new T.Color(0,0,0),gain:new T.Color(1,1,1),vignette:.35,grain:.035,ca:.6,fade:1,fadeCol:new T.Color(0,0,0),flash:0,flashCol:new T.Color(1,1,1),white:0,streak:0,sunUv:new T.Vector2(-9,-9),warp:0,mul:1};
let mats=null;
const mk=()=>{
  const t=()=>({value:null}),px={value:new T.Vector2()};
  mats={px,
  half:E.pass(`uniform sampler2D t;uniform vec2 px;uniform float uF,uA,uM;
    float coc(float z){return clamp(uA*(1./uF-1./max(z,.01)),-uM,uM);}
    vec4 ok(vec4 v){return (v.r+v.g+v.b<1e6)?max(v,vec4(vec3(0.),-1e5)):vec4(0.,0.,0.,v.a);}
    void main(){vec4 a=ok(texture2D(t,vUv+px*vec2(-.5,-.5))),b=ok(texture2D(t,vUv+px*vec2(.5,-.5))),c=ok(texture2D(t,vUv+px*vec2(-.5,.5))),d=ok(texture2D(t,vUv+px*vec2(.5,.5)));
      vec4 k=vec4(coc(a.a),coc(b.a),coc(c.a),coc(d.a)); float m=min(min(k.x,k.y),min(k.z,k.w)),M=max(max(k.x,k.y),max(k.z,k.w)); float C=-m>M?m:M;
      vec4 w=1./(1.+vec4(dot(a.rgb,vec3(.3,.6,.1)),dot(b.rgb,vec3(.3,.6,.1)),dot(c.rgb,vec3(.3,.6,.1)),dot(d.rgb,vec3(.3,.6,.1)))*.15);w/=dot(w,vec4(1.));
      gl_FragColor=vec4(a.rgb*w.x+b.rgb*w.y+c.rgb*w.z+d.rgb*w.w,C);}`,{t:t(),px,uF:{value:5},uA:{value:0},uM:{value:18}}),
  dof:E.pass(`uniform sampler2D t;uniform vec2 px;uniform float uM;
    void main(){vec4 c=texture2D(t,vUv);float cc=abs(c.a);if(uM<.5){gl_FragColor=vec4(c.rgb,0.);return;}
      vec3 acc=c.rgb;float tot=1.,cov=0.;float phi=ign(gl_FragCoord.xy)*6.2832;
      for(int i=0;i<DOF_N;i++){float r=uM*sqrt((float(i)+.7)/float(DOF_N)),a=float(i)*2.39996323+phi;vec4 s=texture2D(t,vUv+vec2(cos(a),sin(a))*r*px);float sc=abs(s.a);
        if(s.a>c.a)sc=min(sc,cc*2.);float m=smoothstep(r-1.,r+1.,sc);acc+=mix(acc/tot,s.rgb,m);tot+=1.;if(s.a<0.)cov+=m;}
      gl_FragColor=vec4(acc/tot,max(smoothstep(.35,1.6,cc),sat(cov/float(DOF_N)*2.6)));}`,{t:t(),px,uM:{value:18}},{DOF_N:E.quality.dof}),
  dofB:E.pass(`uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,vUv);vec4 s=c*2.;float w=2.;for(int i=0;i<8;i++){float a=float(i)*.7853982;vec2 o=vec2(cos(a),sin(a))*(i%2==0?1.35:2.1);vec4 q=texture2D(t,vUv+o*px*(.35+.65*c.a));float k=.2+q.a;s+=q*k;w+=k;}s/=w;gl_FragColor=vec4(mix(c.rgb,s.rgb,sat(c.a*1.2)),mix(c.a,s.a,.7));}`,{t:t(),px}),
  down:E.pass(`uniform sampler2D t;uniform vec2 px;uniform float first,uTh;void main(){vec2 p=px;
      vec3 a=texture2D(t,vUv+p*vec2(-1,-1)).rgb,b=texture2D(t,vUv+p*vec2(1,-1)).rgb,c=texture2D(t,vUv+p*vec2(-1,1)).rgb,d=texture2D(t,vUv+p*vec2(1,1)).rgb,e=texture2D(t,vUv).rgb;
      vec3 f=texture2D(t,vUv+p*vec2(-2,0)).rgb+texture2D(t,vUv+p*vec2(2,0)).rgb+texture2D(t,vUv+p*vec2(0,-2)).rgb+texture2D(t,vUv+p*vec2(0,2)).rgb;
      vec3 s=(a+b+c+d)*.15+e*.16+f*.06; if(first>.5){float l=max(s.r,max(s.g,s.b));s*=max(0.,l-uTh)/max(l,1e-3);s=min(s,vec3(14.));} gl_FragColor=vec4(s,1.);}`,{t:t(),px,first:{value:0},uTh:{value:1}}),
  up:E.pass(`uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec2 p=px;vec3 s=texture2D(t,vUv).rgb*4.;
      s+=(texture2D(t,vUv+p*vec2(-1,0)).rgb+texture2D(t,vUv+p*vec2(1,0)).rgb+texture2D(t,vUv+p*vec2(0,-1)).rgb+texture2D(t,vUv+p*vec2(0,1)).rgb)*2.;
      s+=texture2D(t,vUv+p*vec2(-1,-1)).rgb+texture2D(t,vUv+p*vec2(1,-1)).rgb+texture2D(t,vUv+p*vec2(-1,1)).rgb+texture2D(t,vUv+p*vec2(1,1)).rgb;gl_FragColor=vec4(s/16.*k,1.);}`,{t:t(),px,k:{value:1}}),
  rayM:E.pass(`uniform sampler2D t;uniform sampler2D h;void main(){vec4 s=texture2D(t,vUv);float sky=smoothstep(200.,900.,s.a);gl_FragColor=vec4(min(s.rgb,vec3(9.))*sky,1.);}`,{t:t(),h:t()}),
  ray:E.pass(`uniform sampler2D t;uniform vec2 uC;uniform float uL;void main(){vec2 d=(uC-vUv)*uL;float j=ign(gl_FragCoord.xy);vec3 s=vec3(0);float w=0.;for(int i=0;i<14;i++){float f=(float(i)+j)/14.;float k=1.-f*.75;s+=texture2D(t,vUv+d*f).rgb*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`,{t:t(),uC:{value:P.sunUv},uL:{value:.5}}),
  fin:E.pass(`uniform sampler2D tS,tD,tB,tR;uniform vec2 res,uC;uniform float uExp,uBloom,uRays,uSat,uCon,uVig,uGrain,uCA,uFadeK,uFlash,uT,uDof,uWhite,uStreak,uWarp,uMul;uniform vec3 uLift,uGain,uFadeC,uFlashC;
    vec3 agx(vec3 c){c=mat3(.842479062,.0423282423,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661275,.879142974)*max(c,1e-6);c=clamp((log2(c)+12.47393)/16.5,0.,1.);
      vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;return c;}
    vec3 agxE(vec3 c){return mat3(1.196879005,-.0528968518,-.0529716355,-.0980208811,1.151903130,-.0980434501,-.0990297441,-.0989611768,1.151073673)*c;}
    vec3 scene(vec2 u){vec4 s=texture2D(tS,u);if(uDof<.5)return s.rgb;vec4 d=texture2D(tD,u);return mix(s.rgb,d.rgb,sat(d.a));}
    void main(){vec2 u=vUv,q=u-.5;float r2=dot(q,q);
      if(uWarp>0.)u=.5+q*(1.-uWarp*r2);
      vec2 o=q*r2*uCA*.02; vec3 c=uCA>0.?vec3(scene(u+o).r,scene(u).g,scene(u-o).b):scene(u);
      vec3 b=texture2D(tB,u).rgb; c+=b*uBloom; c+=texture2D(tR,u).rgb*uRays;
      if(uStreak>0.){vec3 st=vec3(0);for(int i=-7;i<=7;i++)st+=texture2D(tB,u+vec2(float(i)*.032,0.)).rgb*exp(-abs(float(i))*.32);c+=st*vec3(.35,.7,1.)*uStreak*.12;}
      c*=uExp; c*=1.-uVig*smoothstep(.12,.75,r2*1.55);
      c=max(vec3(0.),c*uGain+uLift*.05);
      c=agx(c); c=pow(max(c,0.),vec3(uCon)); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,uSat)); c=agxE(c);
      c=min(c*uMul,vec3(1.)); c=mix(c,vec3(1.),uWhite);
      c=mix(uFadeC,c,uFadeK); c=mix(c,uFlashC,uFlash);
      float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*vec2(371.,197.),vec2(12.9898,78.233)))*43758.5453)-.5;
      c+=g*uGrain*(1.-.6*l)*uFadeK+g/255.; gl_FragColor=vec4(c,1.);}`,
      {tS:t(),tD:t(),tB:t(),tR:t(),res:{value:new T.Vector2()},uC:{value:P.sunUv},uExp:{value:1},uBloom:{value:0},uRays:{value:0},uSat:{value:1},uCon:{value:1},uVig:{value:0},uGrain:{value:0},uCA:{value:0},uFadeK:{value:1},uFlash:{value:0},uT:{value:0},uDof:{value:1},uWhite:{value:0},uStreak:{value:0},uWarp:{value:0},uMul:{value:1},uLift:{value:P.lift},uGain:{value:P.gain},uFadeC:{value:P.fadeCol},uFlashC:{value:P.flashCol}}),
  };
  mats.up.blending=T.AdditiveBlending;mats.up.blendSrc=T.OneFactor;mats.up.blendDst=T.OneFactor;mats.up.blending=T.CustomBlending;mats.up.transparent=true;
};
E.black=null;
E.render=(scene,cam)=>{
  if(!mats) mk(); const r=E.r; r.info.reset();
  if(!E.black){E.black=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);E.black.needsUpdate=true;}
  scene.updateMatrixWorld(); cam.updateMatrixWorld();
  E.renderShadow(scene);
  r.setRenderTarget(E.sceneRT); r.setClearColor(0x000000,0); r.clear(true,true,false); r.render(scene,cam);
  const h=E.H, dof=P.aperture>0, scale=h/1080;
  const u=mats; u.half.uniforms.t.value=E.sceneRT.texture; u.px.value.set(1/E.W,1/E.H); u.half.uniforms.uF.value=P.focus;u.half.uniforms.uA.value=P.aperture*h*.5;const mc=P.maxCoc*scale;u.half.uniforms.uM.value=Math.max(.01,mc);
  E.blit(u.half,E.halfRT);
  u.dof.uniforms.t.value=E.halfRT.texture;u.px.value.set(2/E.W,2/E.H);u.dof.uniforms.uM.value=dof?mc:0;E.blit(u.dof,dof?E.dofT:E.dofRT);if(dof){u.dofB.uniforms.t.value=E.dofT.texture;E.blit(u.dofB,E.dofRT);}
  // bloom pyramid
  let src=E.dofRT,sw=E.W/2,sh=E.H/2; E.bl.forEach((b,i)=>{u.down.uniforms.t.value=src.texture;u.px.value.set(1/sw,1/sh);u.down.uniforms.first.value=i?0:1;u.down.uniforms.uTh.value=P.threshold;E.blit(u.down,b);src=b;sw/=2;sh/=2;});
  r.autoClear=false; for(let i=E.bl.length-1;i>0;i--){u.up.uniforms.t.value=E.bl[i].texture;u.px.value.set(1/E.bl[i].width,1/E.bl[i].height);u.up.uniforms.k.value=1.0;E.blit(u.up,E.bl[i-1]);}
  if(P.rays>0){u.rayM.uniforms.t.value=E.sceneRT.texture;E.blit(u.rayM,E.rayA);u.ray.uniforms.t.value=E.rayA.texture;u.ray.uniforms.uL.value=.9;E.blit(u.ray,E.rayB);u.ray.uniforms.t.value=E.rayB.texture;u.ray.uniforms.uL.value=.12;E.blit(u.ray,E.rayA);}
  const f=u.fin.uniforms; f.tS.value=E.sceneRT.texture;f.tD.value=E.dofRT.texture;f.tB.value=E.bl[0].texture;f.tR.value=P.rays>0?E.rayA.texture:E.black;f.uDof.value=dof?1:0;
  f.uExp.value=P.exposure;f.uBloom.value=P.bloom;f.uRays.value=P.rays;f.uSat.value=P.sat;f.uCon.value=P.contrast;f.uVig.value=P.vignette;f.uGrain.value=P.grain;f.uCA.value=P.ca;f.uFadeK.value=P.fade;f.uFlash.value=P.flash;f.uT.value=E.U.uTime.value;f.uWhite.value=P.white;f.uStreak.value=P.streak;f.uWarp.value=P.warp;f.uMul.value=P.mul;
  E.blit(u.fin,null);
};
/* compile colour and shadow programs before the first frame */
E.precompile=async(scene,cam)=>{const r=E.r,go=async()=>{if(r.compileAsync)await Promise.race([r.compileAsync(scene,cam),new Promise(f=>setTimeout(f,9000))]);else r.compile(scene,cam);};
  r.setRenderTarget(E.sceneRT);await go();const sw=[];scene.traverse(o=>{if(o.isMesh&&o.castShadow&&o.material.userData.depth){sw.push(o,o.material);o.material=o.material.userData.depth;}});await go();for(let i=0;i<sw.length;i+=2)sw[i].material=sw[i+1];};
/* a full-screen backdrop drawn inside the HDR pass; frag gets vec3 rd (view ray) and must set c */
E.backdrop=(frag,uniforms={},pars='')=>{
  const m=new T.ShaderMaterial({name:'backdrop',uniforms:Object.assign({},E.U,{uPI:{value:new T.Matrix4()},uCW:{value:new T.Matrix4()}},uniforms),defines:{SH_B:2,SH_N:2},depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=vec4(position.xy,.9999,1.);}',
    fragmentShader:`${E.COMMON}\n${CUBEUV}\nvarying vec2 vQ;uniform mat4 uPI,uCW;\n${pars}\nvoid main(){vec4 q=uPI*vec4(vQ,1.,1.);vec3 rd=normalize(mat3(uCW)*(q.xyz/q.w));vec3 c=vec3(0);float z=2000.;{${frag}}\ngl_FragColor=vec4(min(c,vec3(60.)),z);}`});
  const mesh=new T.Mesh(E.tri,m);mesh.frustumCulled=false;mesh.renderOrder=-1000;
  mesh.onBeforeRender=(r,s,cam)=>{m.uniforms.uPI.value.copy(cam.projectionMatrixInverse);m.uniforms.uCW.value.copy(cam.matrixWorld);};
  return mesh;
};
})();
