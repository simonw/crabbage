/* The sea cliff: painted skies, a live ocean, turf, wind-blown grass, thrift, chalk and pollen */
'use strict';
const SKYFN=`
uniform sampler2D uSkyA,uSkyB,uLand; uniform float uSkyMix,uSkyGain,uDisc,uTL;
vec3 dec(vec3 e){return (exp2(e*10.0014)-1.)/32.;}
vec2 secUV(vec3 d){float az=atan(d.x,-d.z),el=asin(clamp(d.y,-1.,1.));return vec2(az/2.6179939+.5,(el*57.29578+8.)/70.);}
vec3 skyTex(vec3 d,float lod){vec2 u=secUV(d);u.y=min(u.y,.985);vec3 a=dec(textureLod(uSkyA,u,lod).rgb),b=dec(textureLod(uSkyB,u,lod).rgb)*1.7;return mix(a,b,uSkyMix)*uSkyGain;}
`;
const World={
  u:{uSkyA:{value:null},uSkyB:{value:null},uLand:{value:null},uSkyMix:{value:0},uSkyGain:{value:1},uDisc:{value:1},uTL:{value:0}},
  async load(url=u=>u){const L=(u,mip=true)=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const t=new THREE.Texture(im);t.colorSpace=THREE.NoColorSpace;t.wrapS=THREE.ClampToEdgeWrapping;t.wrapT=THREE.ClampToEdgeWrapping;t.generateMipmaps=mip;t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;ok(t);};im.onerror=no;im.src=url(u);});
    const [a,b,l]=await Promise.all([L('assets/sky_a.jpg'),L('assets/sky_b.jpg'),L('assets/land.png',false)]);World.u.uSkyA.value=a;World.u.uSkyB.value=b;World.u.uLand.value=l;},
  // two prefiltered environments (golden hour, dusk); the renderer blends by swapping at the cut
  env(mix){World.u.uSkyMix.value=mix;return E.makeEnv(SKYFN+`
    vec3 sky(vec3 d){vec3 g=vec3(.050,.055,.018);vec3 hz=skyTex(normalize(vec3(d.x,.03,-abs(d.z)-.02)),6.);vec3 c;
      if(d.y>0.){vec3 q=d;float back=smoothstep(-.35,.35,d.z);vec3 front=skyTex(normalize(vec3(q.x,q.y,-abs(q.z)-.001)),5.);vec3 up=skyTex(normalize(vec3(.2,1.6,-1.)),7.);c=mix(front,mix(up*.9,hz*vec3(.35,.42,.62),exp(-d.y*5.)),back);c=min(c,vec3(9.));}
      else{c=mix(hz*.55,g*(hz*1.5+.1),smoothstep(0.,-.10,d.y));if(d.z<-.2)c=mix(c,hz*.45,smoothstep(-.35,0.,d.y)*.8);}
      return c;}`,World.u);},
  backdrop(){return E.backdrop(`
    vec3 S=uSunDir; float mu=dot(rd,S); vec3 hz=skyTex(normalize(vec3(rd.x,.006,rd.z)),3.);
    if(rd.y>=0.){ float px=length(fwidth(rd)); float lod=max(0.,log2(px/(2.618/4096.)));
      if(uTL>0.){ // time-lapse: the clouds smear sideways
        for(int i=0;i<5;i++){float k=(float(i)+ign(gl_FragCoord.xy))/5.-.5;vec3 q=rd;float a=k*uTL*(.10+.35*rd.y);q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*rd.xz;c+=skyTex(q,lod)*.2;} }
      else c=skyTex(rd,lod);
      float r=mix(.0105,.0155,uSkyMix); float disc=smoothstep(cos(r),cos(r*.90),mu); vec3 dc=mix(vec3(60.,42.,24.),vec3(34.,13.,3.2),uSkyMix); c+=dc*disc*uDisc*smoothstep(0.,.004,rd.y); c+=uSunCol*uDisc*(.030*pow(max(mu,0.),180.)+.10*pow(max(mu,0.),2200.));
    }else{
      vec2 u=secUV(rd); float land=texture2D(uLand,vec2(u.x,(rd.y*57.29578+8.)/8.567)).r; vec3 landC=skyTex(rd,0.);
      float H=600.+cameraPosition.y, t=H/max(-rd.y,2e-5); vec2 X=cameraPosition.xz+rd.xz*t; float tt=uTime;
      vec2 g=vec2(0); vec2 dir=normalize(vec2(.35,1.));
      g+=(texture2D(uGrad,X/2600.+dir*tt*.006).xy*2.-1.)*.55; g+=(texture2D(uGrad,X.yx/980.-dir.yx*tt*.012+.3).xy*2.-1.)*.55; g+=(texture2D(uGrad,X/410.+vec2(-dir.y,dir.x)*tt*.022).xy*2.-1.)*.45; g+=(texture2D(uGrad,X.yx/170.+dir*tt*.045).xy*2.-1.)*.38; g+=(texture2D(uGrad,X/60.-dir*tt*.10).zw*2.-1.)*.20;
      float far=smoothstep(1500.,60000.,t); vec3 n=normalize(vec3(g.x*.34,1.,g.y*.34)); float ro=mix(.10,.30,far);
      vec3 R=reflect(rd,n);R.y=abs(R.y)+.012+.10*far;R=normalize(R); float nv=max(dot(-rd,n),.0); float F=.02+.98*pow(1.-nv,5.)/(1.+6.*ro);
      vec3 ref=skyTex(R,4.5); vec3 deep=mix(vec3(.006,.030,.036),vec3(.010,.018,.034),uSkyMix)*(.5+hz*.55); vec3 w=mix(deep,ref,F);
      vec3 Hv=normalize(S-rd); vec3 nf=normalize(vec3(g.x*(.34+.10*far),1.,g.y*(.34+.10*far))); float nh=max(dot(nf,Hv),0.); float a=ro*ro*mix(.55,1.,far); float D=a*a/(3.14159*pow(nh*nh*(a*a-1.)+1.,2.)+1e-7); float Fh=.02+.98*pow(1.-max(dot(Hv,S),0.),5.);
      float tw=.35+1.3*texture2D(uNoise,X/95.+dir*tt*.12).g*texture2D(uNoise,X/57.-dir.yx*tt*.10).g*2.2; w+=uSunCol*uDisc*min(D*Fh*.50*tw,9.);
      float cap=smoothstep(.80,.95,texture2D(uNoise,X/520.+dir*tt*.01).r*.5+texture2D(uNoise,X/140.+dir*tt*.02).g*.5)*(1.-far); w+=hz*.35*cap;
      w=mix(w,hz*.96,1.-exp(-t/90000.)); w=mix(w,w*.55+hz*.10,smoothstep(.02,.35,texture2D(uLand,vec2(u.x,(rd.y*57.29578+8.)/8.567+.05)).r)*.7*(1.-land));
      c=mix(w,landC,smoothstep(.35,.65,land)); }
    `,World.u,SKYFN);},
  // ground height, units of 10 cm. The land falls away behind the plant
  edgeZ(x){return -15.5-2.2*Math.sin(x*.11+.7)-1.1*Math.sin(x*.31+2)-.5*Math.sin(x*.83);},
  h(x,z){const r=Math.hypot(x,z);let y=.55*Math.sin(x*.09+1.3)*Math.cos(z*.075)+.28*Math.sin(x*.23+.4)*Math.sin(z*.21+1.1)+.09*Math.sin(x*.71+z*.5)+.05*Math.sin(x*1.7-z*1.3);const y0=.55*Math.sin(1.3)+.28*Math.sin(.4)*Math.sin(1.1);y=mix(y0,y,smooth(1.6,7,r));y-=y0;
    const e=World.edgeZ(x);const d=e+1.6-z;if(d>0)y-=.10*d*d+.9*Math.max(0,d-1.4)*Math.max(0,d-1.4);y+=.10*smooth(2.1,1.5,r)*smooth(.7,1.3,r);return y;},
  ground(leafy){const nx=150,nz=120;const g=Geo.grid(nx,nz,(u,v)=>{const a=u*2-1,b=v;const x=Math.sign(a)*Math.pow(Math.abs(a),1.7)*70;const z=mix(-21,46,Math.pow(b,1.5)*.55+b*.45);const y=World.h(x,z);return{p:[x,y,z],d:[1,0,0,0]};});
    const m=E.makeMat({name:'turf',twoSided:true,fpars:'uniform float uBare;',uniforms:{uBare:{value:1}},surf:`
      vec2 q=vP.xz; vec4 a=texture2D(uNoise,q*.045),b=texture2D(uNoise,q*.21),d=texture2D(uNoise,q*.9); float r=length(q); float soil=smoothstep(2.3,1.25,r+(b.r-.5)*1.6)*uBare; soil=max(soil,smoothstep(.62,.80,a.r*.6+b.b*.35)*.8);
      vec3 gr=mix(vec3(.060,.085,.022),vec3(.16,.15,.055),smoothstep(.35,.75,a.g*.4+b.r*.6)); gr*=.55+.7*d.g; vec3 so=mix(vec3(.105,.066,.040),vec3(.21,.155,.105),d.r*.6+b.g*.4); so=mix(so,vec3(.55,.52,.45),smoothstep(.72,.86,d.b*.55+d.g*.45)*.7);
      float steep=smoothstep(.82,.55,N.y); vec3 chalk=mix(vec3(.60,.57,.50),vec3(.38,.33,.25),b.r); s.alb=mix(mix(gr,so,soil),chalk,steep); s.rough=.88; s.ao=mix(.55+.45*d.b,.8,soil)*(.6+.4*b.r); s.ao*=mix(1.,mix(.35,1.,smoothstep(.15,1.5,r)),uBare);
      s.N=bumpT(N,vP*.35,N,.22,0.);s.N=bumpT(s.N,vP*1.4,N,.20,1.);`});
    const me=new THREE.Mesh(g,m);me.castShadow=false;return me;},
  // grass: one bent blade, instanced
  grass(n,{seed=2,xr=26,z0=-16,z1=13,near=null}={}){const rnd=E.rng(seed),P=[],I=[];const S=4;for(let i=0;i<=S;i++){const t=i/S;if(i===S)P.push(0,1,0);else P.push(-1,t,0,1,t,0);}for(let i=0;i<S-1;i++){const a=i*2;I.push(a,a+1,a+3,a,a+3,a+2);}I.push((S-1)*2,(S-1)*2+1,S*2);
    const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(0).map((_,i)=>i%3===2?1:0),3));g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(P.length/3*2),2));g.setAttribute('aData',new THREE.Float32BufferAttribute(new Float32Array(P.length/3*4),4));g.setIndex(I);
    const A=new Float32Array(n*4),B=new Float32Array(n*4);let k=0,guard=0;while(k<n&&guard++<n*30){const x=(rnd()*2-1)*xr*Math.pow(rnd(),.35),z=mix(z0,z1,rnd());const r=Math.hypot(x,z);const cl=.5+.5*Math.sin(x*.55+Math.sin(z*.7)*1.7)*Math.sin(z*.61+1+Math.sin(x*.4)*1.3);if(r<1.45+.55*rnd())continue;if(z<World.edgeZ(x)-1.2)continue;if(rnd()>.30+.70*cl)continue;
      const y=World.h(x,z);const tall=rnd()<.06?2.0:1;A.set([x,y-.03,z,rnd()*TAU],k*4);B.set([(.42+.75*rnd()*cl+.25*rnd())*tall*mix(.55,1,smooth(1.5,4.5,r)),.020+.018*rnd(),.25+.65*rnd(),rnd()],k*4);k++;}
    g.setAttribute('iA',new THREE.InstancedBufferAttribute(A,4));g.setAttribute('iB',new THREE.InstancedBufferAttribute(B,4));g.instanceCount=k;
    const m=E.makeMat({name:'grass',twoSided:true,shadow:true,defines:{SH_B:3,SH_N:6},attrs:'attribute vec4 iA,iB;',vars:'varying float vT,vS;varying vec3 vCr;',uniforms:{uPush:{value:new THREE.Vector4(0,0,0,0)},uCam:{value:V3(0,0,99)},uLane:{value:0}},vpars:WIND+'uniform vec4 uPush;uniform vec3 uCam;uniform float uLane;',
      deform:`{float t=position.y,h=iB.x; vec2 f=vec2(cos(iA.w),sin(iA.w)); float gust=texture2D(uNoise,iA.xz*.022-uWind.xy*uTime*.05*uWind.w).r; float ph=uTime*2.2*uWind.w+iB.w*6.; vec2 wd=normalize(uWind.xy+1e-4)*(gust*1.25-.15+.10*sin(ph))*uWind.z*.75; vec2 lean=f*iB.z*.62+wd;
        vec2 aw=iA.xz-uPush.xy; float pd=length(aw); lean+=aw/max(pd,.05)*uPush.w*smoothstep(uPush.z,uPush.z*.35,pd);
        float pk=uPush.w*smoothstep(uPush.z,uPush.z*.35,pd); h*=1.-.42*sat(pk); h*=smoothstep(1.0,3.8,distance(iA.xz,uCam.xz)); h*=1.-.62*uLane*smoothstep(4.2,2.4,abs(iA.x))*smoothstep(1.6,3.2,iA.z); float L=length(lean); vec3 c0=vec3(iA.x,iA.y,iA.z); vec3 b=vec3(lean.x*t*t*h*.92,h*t*(1.-.32*min(L,1.6)*t),lean.y*t*t*h*.92);
        vec3 sd=vec3(-f.y,0.,f.x); float w=iB.y*(1.-t*t*.92); p=c0+b+sd*position.x*w; vec3 tg=normalize(vec3(lean.x*2.*t*.92,1.-.64*min(L,1.6)*t,lean.y*2.*t*.92)); vec3 nn=normalize(cross(sd,tg)); n=normalize(nn+sd*position.x*.55); vT=t;vS=iB.w;vCr=c0;vData=vec4(1.);}`,
      surf:`float t=vT; vec4 z=texture2D(uNoise,vCr.xz*.045); vec3 g0=vec3(.050,.085,.020),g1=vec3(.17,.215,.055),dry=vec3(.36,.27,.12); vec3 c0=mix(g0,g1,t*.8+.2*vS); c0=mix(c0,dry,smoothstep(.52,.80,z.r*.7+vS*.35)*(.35+.65*t)); s.alb=c0; s.ao=mix(.22,1.,smoothstep(0.,.75,t)); s.rough=.50; s.trans=mix(vec3(.38,.50,.08),vec3(.62,.42,.12),smoothstep(.52,.80,z.r*.7+vS*.35))*(.3+.7*t); s.thick=.02; s.sheen=.08; s.sss=.25;`});
    const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.castShadow=true;return me;},
  rocks(n,{seed=4,r0=2.2,r1=20,soil=false}={}){const rnd=E.rng(seed),gr=new THREE.Group();for(const k of ['rock1','rock2']){const m=E.makeMat({name:'chalk',surf:soil?`vec4 a=triT(vL*.6,normalize(vL)),b=triT(vP*1.3,N);s.alb=mix(vec3(.075,.045,.026),vec3(.20,.14,.09),a.r*.5+b.g*.5);s.rough=.92;s.ao=vData.x;s.N=bumpT(N,vP*1.8,N,.22,1.);`
        :`vec4 a=triT(vL*.5,normalize(vL)),b=triT(vP*.9,N);s.alb=mix(vec3(.40,.35,.27),vec3(.68,.65,.58),a.r);s.alb=mix(s.alb,vec3(.30,.31,.10),smoothstep(.55,.75,a.g*.5+b.r*.5)*smoothstep(-.1,.6,N.y)*.8);s.alb=mix(s.alb,vec3(.62,.40,.10),smoothstep(.70,.80,b.b*.5+a.b*.5)*.6);s.rough=.9;s.ao=vData.x;s.N=bumpT(N,vP*1.1,N,.20,1.);`});
      const im=new THREE.InstancedMesh(Sculpt[k],m,n);const M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();let c=0;im.userData.base=[];for(let i=0;i<n*8&&c<n;i++){const a=rnd()*TAU,r=mix(r0,r1,Math.pow(rnd(),.8));const x=Math.cos(a)*r,z=Math.sin(a)*r;if(z<World.edgeZ(x)-.4||z>14)continue;const s=soil?.05+.14*Math.pow(rnd(),2):.10+.55*Math.pow(rnd(),3);e.set(rnd()*6,rnd()*6,rnd()*6);q.setFromEuler(e);const P=V3(x,World.h(x,z)+s*(soil?.35:.15),z);M.compose(P,q,V3(s,s*.8,s));im.setMatrixAt(c++,M);im.userData.base.push({P,q:q.clone(),s});}
      im.count=c;im.castShadow=true;im.frustumCulled=false;gr.add(im);}return gr;},
  // sea thrift: pink pompoms on wiry stalks
  thrift(n,{seed=9}={}){const rnd=E.rng(seed),L=[];const ball=()=>{const g=[];for(let i=0;i<34;i++){const y=1-(i+.5)/34*1.45,r=Math.sqrt(Math.max(0,1-y*y)),a=i*GA;const p=Geo.grid(2,2,(u,v)=>{const q=(u*2-1)*.34*(.4+.6*Math.sin(Math.PI*(.2+.7*v)));const k=.55+.55*v;const nx=Math.cos(a)*r,nz=Math.sin(a)*r;return{p:[nx*k-Math.sin(a)*q,y*k+.12*v,nz*k+Math.cos(a)*q],d:[.35+.65*v,.01,1,0]};});g.push(p);}return Geo.merge(g);};
    const hd=ball();for(let c=0;c<n;c++){let x,z;do{x=(rnd()*2-1)*17;z=mix(-15,4,rnd());}while(Math.hypot(x,z)<4.5||z<World.edgeZ(x));const k=3+rnd()*6|0;for(let i=0;i<k;i++){const px=x+(rnd()-.5)*1.5,pz=z+(rnd()-.5)*1.3,h=.75+rnd()*.7,y=World.h(px,pz);const lx=(rnd()-.5)*.4,lz=(rnd()-.5)*.4;L.push(Geo.tube([[px,y-.05,pz],[px+lx*.3,y+h*.5,pz+lz*.3],[px+lx,y+h,pz+lz]],()=>.014,4,{mask:()=>0}));const b=hd.clone();const s=.13+.07*rnd();b.scale(s,s*.82,s);b.translate(px+lx,y+h,pz+lz);L.push(b);}}
    const m=E.makeMat({name:'thrift',twoSided:true,defines:{SH_B:3,SH_N:6},vpars:WIND,deform:'p+=windSway(p,2.2,.25,fract(position.x*.7))*vec3(1.,.3,1.);',surf:`float k=vData.z;s.alb=mix(vec3(.16,.20,.07),mix(vec3(.55,.16,.30),vec3(.80,.38,.52),vData.x),k);s.ao=vData.x;s.rough=.6;s.trans=mix(vec3(.2,.3,.05),vec3(.9,.28,.42),k);s.sss=.4;s.sssCol=vec3(1.,.5,.6);`});
    const me=new THREE.Mesh(Geo.merge(L),m);me.castShadow=true;return me;},
  // drifting pollen, a pure function of time
  pollen(n,{box=[16,9,14],c=[0,4,0],size=.030,colr=[1,.78,.36]}={}){const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);const s=new Float32Array(n);for(let i=0;i<n;i++)s[i]=i;g.setAttribute('aI',new THREE.InstancedBufferAttribute(s,1));g.instanceCount=n;
    const m=new THREE.ShaderMaterial({uniforms:Object.assign({},E.U,{uBox:{value:V3(...box)},uC:{value:V3(...c)},uSz:{value:size},uCol:{value:new THREE.Color(...colr)},uAmt:{value:1}}),transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
      vertexShader:E.COMMON+`attribute float aI;uniform vec3 uBox,uC;uniform float uSz;varying vec2 vQ;varying float vA;void main(){vec3 r=hash3(aI+1.);vec3 v=vec3(uWind.x*.55+.15,.10,uWind.y*.5)*(.5+r.z);vec3 p=fract(r+v*uTime*.055+.05*sin(uTime*.3+r.yzx*20.))-.5;p=p*uBox+uC;p+=.25*sin(uTime*(.5+r)+r.zxy*30.);vec4 m=viewMatrix*vec4(p,1.);float s=uSz*(.4+1.2*hash1(aI*3.));m.xy+=position.xy*s;gl_Position=projectionMatrix*m;vQ=position.xy;
        vec3 d=normalize(p-cameraPosition);float mu=max(dot(d,uSunDir),0.);vA=(.10+1.5*pow(mu,6.)+5.*pow(mu,60.))*(.5+.5*sin(uTime*(1.+r.x*3.)+r.y*40.))*smoothstep(.3,1.2,-m.z);}`,
      fragmentShader:E.COMMON+`varying vec2 vQ;varying float vA;uniform vec3 uCol;uniform float uAmt;void main(){float r=length(vQ);float a=smoothstep(1.,.2,r);gl_FragColor=vec4(uCol*uSunCol*.16*a*vA*uAmt,0.);}`});
    const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.renderOrder=50;return me;},
};
