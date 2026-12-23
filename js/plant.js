/* The wild mustard: two flowering stems over a rosette of glaucous leaves */
'use strict';
const WIND=`
vec3 windSway(vec3 p,float h,float flex,float sd){float ph=uTime*1.15*uWind.w;vec2 d=normalize(uWind.xy+1e-4);float g=.55+.45*sin(ph*.43+p.x*.10);
  float b=(sin(ph+p.x*.22)+.45*sin(ph*2.17+1.3+p.z*.3))*g+.55; float w=uWind.z*.0052*h*h; vec3 o=vec3(d.x,0.,d.y)*b*w; o.y=-dot(o.xz,o.xz)/(2.*max(h,.8));
  float f=flex*uWind.z; o+=vec3(sin(ph*4.3+sd*40.),sin(ph*3.7+sd*71.+1.),cos(ph*4.9+sd*23.))*f*.055; return o;}`;
const Plant={ q:1,   // q scales tessellation: 1 for close-ups, about .5 for small copies
  leaf({len=2.2,wid=.5,psi0=1.0,droop=1.4,fold=.35,wave=.07,lobes=.5,petiole=.22,seed=0,nu=12,nv=34,az=0,at=[0,0,0],clasp=0}){nu=Math.max(4,Math.round(nu*Plant.q/2)*2);nv=Math.max(8,Math.round(nv*Plant.q));
    const mid=[];let r=0,y=0;for(let k=0;k<=nv;k++){const s=k/nv,psi=psi0-droop*Math.pow(s,1.4);if(k){r+=Math.cos(psi)*len/nv;y+=Math.sin(psi)*len/nv;}mid.push([r,y,psi]);}
    const ca=Math.cos(az),sa=Math.sin(az);
    const W=(s,sd)=>{const pw=.05+.03*(1-s);let b=s<petiole?pw+(clasp?(1-s/petiole)*.30:0):pw+wid*Math.pow(Math.sin(Math.PI*Math.pow((s-petiole)/(1-petiole),.72)),.62);
      if(lobes&&s<petiole+.22)for(const c of [petiole-.06,petiole+.05,petiole+.16]){const d=(s-c-(sd>0?.02:0))/.034;b+=wid*.42*lobes*Math.exp(-d*d);}
      return b*(1+.10*Math.sin(s*31+seed*3+sd)+.06*Math.sin(s*57+seed*7+sd*2));};
    return Geo.grid(nu,nv,(u,v)=>{const q0=u*2-1,sd=q0<0?-1:1,q=sd*Math.pow(Math.abs(q0),.85),k=Math.round(v*nv),[R,Y,ps]=mid[k];const w=v>=1?0:W(v,sd),d=q*w;const nx=-Math.sin(ps),ny=Math.cos(ps);
      const e=Math.abs(q);const f=fold*(1-.4*v);const h=Math.abs(d)*Math.sin(f)+wave*e*e*(Math.sin(v*21+seed*5+sd*1.3)+.5*Math.sin(v*43+seed*9+sd))*smooth(petiole*.8,petiole+.2,v)-.035*(1-e)*(1-v);
      const lat=d*Math.cos(f);const x=R+nx*h,yy=Y+ny*h;return{p:[at[0]+x*ca-lat*sa,at[1]+yy,at[2]+x*sa+lat*ca],d:[mix(.42,1,smooth(0,.4,v))*mix(.8,1,e),.02,0,v*v*.9+hsh(seed)*.0],uv:[.5+q*.5,mix(.0,1,v)]};});},
  petal(o){const {L=.26,open=1,sz=1}=o||{};const n=Plant.q<1?6:11,mid=[];let r=.012,y=.03;for(let k=0;k<=n;k++){const s=k/n;const psi=mix(1.45,mix(1.2,-.08,smooth(.18,.55,s))-.55*open*Math.pow(s,3),open);if(k){r+=Math.cos(psi)*L/n;y+=Math.sin(psi)*L/n;}mid.push([r,y,psi]);}
    return Geo.grid(Plant.q<1?4:8,n,(u,v)=>{const q=u*2-1,[R,Y,ps]=mid[Math.round(v*n)];const w=L*(v<.3?mix(.07,.12,v/.3):.12+.36*Math.pow(Math.sin(Math.PI*Math.pow((v-.3)/.72,.75)),.65))*(v>=1?.45:1);const d=q*w;const nt=v>.92?-.02*(1-q*q)*L*4*smooth(.92,1,v):0;
      const h=.10*Math.abs(d)+.010*Math.sin(q*7+v*5)*v+ -.10*q*q*L*.3;const x=R-Math.sin(ps)*h+Math.cos(ps)*nt,yy=Y+Math.cos(ps)*h+Math.sin(ps)*nt;return{p:[x*sz,yy*sz,d*sz],d:[mix(.55,1,smooth(.1,.5,v)),.01,2,.15],uv:[u,v]};});},
  flower(open=1,seed=0){const g=[];for(let k=0;k<4;k++){const m=new THREE.Matrix4().makeRotationY(k*Math.PI/2+.12*(hsh(seed+k)-.5)).multiply(new THREE.Matrix4().makeRotationZ(.22*(hsh(seed*3+k)-.5)));g.push(Geo.xf(Plant.petal({open:clamp(open+.15*(hsh(seed+k*7)-.5)),L:.25+.02*hsh(seed+k*3)}),m));}
    for(let k=0;k<4;k++){const s=Geo.grid(Plant.q<1?2:4,Plant.q<1?3:5,(u,v)=>{const q=u*2-1;const w=.026*Math.sin(Math.PI*(.15+.80*v));const rr=.030+.055*v*open+.018*v;return{p:[rr-.3*q*q*w,.0+.115*v,q*w],d:[.8,.01,3,.05]};});g.push(Geo.xf(s,new THREE.Matrix4().makeRotationY(k*Math.PI/2+Math.PI/4)));}
    if(open>.3){for(let k=0;k<(Plant.q<1?4:6);k++){const a=k*TAU/6+.3,L=k%3?.155:.115;g.push(Geo.tube([[Math.cos(a)*.012,.03,Math.sin(a)*.012],[Math.cos(a)*.03,.03+L*.6,Math.sin(a)*.03],[Math.cos(a)*(.045+.02*hsh(k+seed)),.03+L,Math.sin(a)*.05]],()=>.0055,4,{mask:()=>3}));
        const an=new THREE.SphereGeometry(1,6,5);an.scale(.011,.024,.012);an.rotateZ(.5*(hsh(k)-.5));an.translate(Math.cos(a)*.052,.035+L,Math.sin(a)*.052);g.push(Geo.setData(Geo.fin(an),2,4));}
      g.push(Geo.tube([[0,.02,0],[0,.10,0],[.004,.185,0]],u=>.013*(1-.2*u)+.006*smooth(.88,1,u),5,{mask:()=>3}));}
    return Geo.merge(g);},
  bud(s=1){const b=new THREE.SphereGeometry(1,8,8);b.scale(.040*s,.078*s,.040*s);b.translate(0,.06*s,0);return Geo.setData(Geo.setData(Geo.fin(b),2,3),3,.05);},
  // one raceme on top of a stem curve
  raceme(cv,g,{from=.80,flowers=18,buds=16,pods=6,seed=1}){const up=V3(0,1,0),q=new THREE.Quaternion(),m=new THREE.Matrix4();
    const place=(geo,t,a,L,el,sc=1,thk=.013)=>{const P=cv.getPointAt(t),T=cv.getTangentAt(t);const o=V3(Math.cos(a),0,Math.sin(a));o.addScaledVector(T,-o.dot(T)).normalize();const d=o.clone().multiplyScalar(Math.cos(el)).addScaledVector(T,Math.sin(el)).normalize();const E1=P.clone().addScaledVector(o,L*.55).addScaledVector(T,L*.35),E2=E1.clone().addScaledVector(d,L*.55);
      g.push(Geo.tube([P,E1,E2],()=>thk,5,{mask:()=>1,ao:()=>.85}));if(geo){const dir=d.clone().lerp(up,.18).normalize();q.setFromUnitVectors(up,dir);m.compose(E2,q,V3(sc,sc,sc));g.push(Geo.xf(geo,m));}return E2;};
    for(let i=0;i<pods;i++){const t=from-.16+.16*i/pods,a=i*GA+seed;const E2=place(null,t,a,.22,.7);const T=cv.getTangentAt(t),o=V3(Math.cos(a),0,Math.sin(a));const L=.75-.35*i/pods;g.push(Geo.tube([E2,E2.clone().addScaledVector(o,L*.35).addScaledVector(T,L*.45),E2.clone().addScaledVector(o,L*.5).addScaledVector(T,L)],u=>.026*Math.pow(Math.sin(Math.PI*clamp(u*.86+.1)),.5)*(1+.13*Math.sin(u*46)),6,{mask:()=>1}));}
    for(let i=0;i<flowers;i++){const f=i/flowers,t=mix(from,.985,Math.pow(f,.8)),a=i*GA+seed*2;place(Plant.flower(mix(1,.55,smooth(.7,1,f)),i+seed*31),t,a,mix(.40,.20,f),mix(.25,1.0,f),mix(1.04,.80,f));}
    for(let i=0;i<buds;i++){const f=i/buds,a=i*GA*1.0+seed*3;place(Plant.bud(mix(1.15,.55,f)),mix(.955,1,f),a,mix(.20,.05,f),mix(.85,1.5,f),1,.010);}},
  // one high-resolution leaf with a waterdrop on its tip, for the opening macro shot
  hero(tex){const o={len:2.5,wid:.46,psi0:.52,droop:1.35,fold:.30,wave:.055,lobes:0,petiole:.10,seed:5,nu:30,nv:110,az:0};const g=Plant.leaf(o);const m=Plant.material(tex);m.uniforms.uDewP.value=.55;const leaf=new THREE.Mesh(g,m);leaf.castShadow=true;const P=g.attributes.position.array,k=(P.length/3-16)*3;const tip=V3(P[k],P[k+1],P[k+2]);
    const dg=Geo.grid(40,30,(u,v)=>{const a=u*TAU,th=v*Math.PI;let r=Math.sin(th),y=Math.cos(th);const nk=smooth(.55,1,y);r*=1-.62*nk;y+=nk*.55;return{p:[Math.cos(a)*r,y,Math.sin(a)*r]};});
    const dm=E.makeRaw({name:'drop',uniforms:Object.assign({uC:{value:V3(0,0,0)},uR:{value:.1}},World.u),fpars:SKYFN+`uniform vec3 uC;uniform float uR;
      vec3 bg(vec3 d){vec3 q=normalize(vec3(d.x,abs(d.y)+.01,-abs(d.z)-.02));vec3 s=skyTex(q,1.5);vec3 g=mix(skyTex(normalize(vec3(d.x,.02,-abs(d.z)-.02)),3.)*.55,vec3(.05,.10,.015),smoothstep(.0,-.55,d.y));vec3 c=d.y>0.?s:g;float m=max(dot(d,uSunDir),0.);return c+uSunCol*(pow(m,60.)*.6+pow(m,900.)*9.);}`,
      frag:`vec3 I=normalize(vP-cameraPosition),N=normalize(vN);if(dot(N,I)>0.)N=-N;vec3 r1=refract(I,N,.752);vec3 o=(vP-uC)/uR;float b=dot(o,r1);vec3 e=o-2.*b*r1;vec3 n2=normalize(e);vec3 r2=refract(r1,-n2,1.33);if(dot(r2,r2)<.2)r2=reflect(r1,-n2);float F=.02+.98*pow(1.-max(dot(-I,N),0.),5.);
       vec3 c=bg(r2)*vec3(.96,1.,.97);c=mix(c,vec3(.10,.22,.02)*uSunCol*.12,smoothstep(.35,1.,o.y)*.55);c=mix(c,bg(reflect(I,N)),F);vec3 H=normalize(uSunDir-I);c+=uSunCol*pow(max(dot(N,H),0.),900.)*8.;gl_FragColor=vec4(min(c,vec3(60.)),vZ);`});
    const drop=new THREE.Mesh(dg,dm);const gr=new THREE.Group();gr.add(leaf);const w=new THREE.Group();w.add(gr,drop);return{group:w,leaf:gr,drop,tip,mat:dm};},
  build({seed=1,basal=8,tall=1,q=1}={}){Plant.q=q;const g=[];const stems=[
      {p:[[0,-.2,0],[-.10,1.6,.05],[-.42,3.9,.10],[-.55,6.0,-.05],[-.30,8.3,-.10]],r:.105,fl:26,bd:16,pd:7,from:.79},
      {p:[[.12,-.2,.05],[.50,1.5,.0],[1.02,3.4,.12],[1.75,5.3,.05],[2.25,7.1,.12]],r:.085,fl:9,bd:22,pd:5,from:.87},
      {p:[[-.42,3.9,.10],[-.95,4.9,.25],[-1.35,6.0,.32],[-1.48,7.0,.30]],r:.045,fl:9,bd:14,pd:3,from:.80},
      {p:[[1.02,3.4,.12],[1.12,4.4,-.22],[1.02,5.5,-.42],[1.10,6.3,-.5]],r:.040,fl:4,bd:16,pd:2,from:.84}];
    stems.forEach((s,i)=>{const pts=s.p.map(p=>V3(p[0],p[1]*tall,p[2]));const cv=new THREE.CatmullRomCurve3(pts,false,'centripetal');g.push(Geo.tube(pts,u=>s.r*(1-.72*u)+.012+.012*Math.max(0,Math.sin(u*38))*(1-u),9,{ridge:.07,rn:5,mask:()=>1,ao:u=>i<2?mix(.45,1,smooth(0,.25,u)):1}));
      Plant.raceme(cv,g,{from:s.from,flowers:s.fl,buds:s.bd,pods:s.pd,seed:i*7+seed});
      const nl=[5,5,2,2][i];for(let k=0;k<nl;k++){const t=mix(.20,s.from-.10,k/nl)+(i>1?.12:0),P=cv.getPointAt(t);const f=k/nl;g.push(Plant.leaf({len:mix(2.1,.75,f)*(i>1?.45:1),wid:mix(.34,.13,f)*(i>1?.5:1),psi0:mix(.95,1.15,f),droop:mix(1.5,.9,f),lobes:f<.3?.35:0,petiole:f<.3?.16:.10,clasp:f<.3?0:1,seed:k*3+i*17+seed,az:k*GA+i*2.1+.6,at:[P.x,P.y,P.z],nu:8,nv:22,wave:.05*(1-f*.5)}));}});
    for(let i=0;i<basal;i++){const f=i/basal;g.push(Plant.leaf({len:mix(3.0,2.0,f),wid:mix(.62,.44,f),psi0:mix(.62,1.15,f),droop:mix(1.25,1.0,f),seed:i+3+seed,az:i*GA+.4,at:[0,.10+f*.35,0],wave:.10,fold:.32}));}
    const G=Geo.merge(g);Plant.q=1;return G;},
  material(tex,o={}){return E.makeMat(Object.assign({name:'mustard',twoSided:true,uniforms:{uLeaf:{value:tex},uPulse:{value:-9},uPulseC:{value:new THREE.Color(3,.7,.05)},uGrow:{value:1},uDewP:{value:.4}},vpars:WIND+'uniform float uGrow;',
    vars:'varying vec3 vOb;',deform:`vOb=position; float ty=aData.z; p+=windSway(p,max(p.y,0.),aData.w,fract(position.x*3.1+position.z*1.7)); `,
    fpars:`uniform sampler2D uLeaf;uniform float uPulse,uDewP;uniform vec3 uPulseC;`+DEW,
    surf:`float ty=floor(vData.z+.5); vec4 nz=texture2D(uNoise,vOb.xy*.35+vOb.z*.2),nf=texture2D(uNoise,vOb.xz*1.7+vOb.y*1.3); s.ao=vData.x; float vein=0.;
     vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 ux=dFdx(vUv),uy=dFdy(vUv);vec3 Tg=normalize(dx*uy.y-dy*ux.y+1e-6),Bt=normalize(dy*ux.x-dx*uy.x+1e-6); float dt=ux.x*uy.y-ux.y*uy.x; if(dt<0.){Tg=-Tg;Bt=-Bt;}
     if(ty<.5){ vec4 t=texture2D(uLeaf,vUv); vein=t.w; float q=abs(vUv.x*2.-1.); vec2 nn=(t.xy*2.-1.)*-face; vec3 up=vec3(.115,.205,.105),dn=vec3(.20,.29,.17); vec3 leaf=mix(dn,up,step(0.,face)); leaf*=.72+.6*nz.r;
        float wax=smoothstep(.35,.75,nz.g*.5+nf.r*.5); leaf=mix(leaf,vec3(.26,.36,.33),wax*.42*(1.-vein)); leaf=mix(leaf,vec3(.42,.36,.06),smoothstep(.72,.95,nf.r+q*.25)*.45); s.alb=mix(leaf,vec3(.46,.55,.33),vein*.62); s.alb=mix(s.alb,vec3(.35,.12,.20),(1.-smoothstep(.0,.16,vUv.y))*.5);
        vec2 dv=vec2(0);float dm=dewDrops(vUv*vec2(9.,21.)+vOb.y,uDewP,dv)*step(0.,face); vec3 sT=vec3(dot(uSunDir,Tg),dot(uSunDir,Bt),0.); float lens=dm*pow(sat(dot(dv,-normalize(sT.xy+1e-4))*.5+.5),3.)*smoothstep(.2,.95,length(dv));
        nn=mix(nn,dv*1.5,dm); s.N=normalize(N+(Tg*nn.x+Bt*nn.y)*.9); s.rough=mix(.52+.12*(nf.g-.5)-.1*wax,.06,dm); s.coat=dm; s.trans=mix(vec3(.40,.58,.10),vec3(.30,.38,.10),vein*.7)*(1.+lens*1.6); s.thick=.03+vein*.16; s.sss=.35; s.emis=uSunCol*lens*.03; s.sheen=.12*wax; }
     else if(ty<1.5){ s.alb=mix(vec3(.17,.27,.09),vec3(.30,.36,.20),nf.r); s.alb=mix(s.alb,vec3(.22,.07,.12),smoothstep(.55,.85,nz.r+.25-vOb.y*.04)*.6); s.N=bumpT(N,vOb*vec3(5.,1.,5.),N,.09,1.); s.rough=.46; s.sss=.6; s.trans=vec3(.42,.55,.12); s.thick=vData.y*2.2+.05; }
     else if(ty<2.5){ float fan=sin((vUv.x-.5)*46.*(1.-.45*vUv.y))*.5+.5; vec3 y0=vec3(.92,.62,.02),y1=vec3(.80,.40,.005); s.alb=mix(y1,y0,smoothstep(.15,.65,vUv.y))*(.90+.10*fan)*(.88+.2*nz.r); s.N=normalize(N+Tg*(fan-.5)*.10); s.rough=.5; s.trans=vec3(1.0,.62,.02)*(.80+.2*fan); s.thick=.0; s.sss=.5; s.sssCol=vec3(1.,.75,.1); s.sheen=.25; }
     else if(ty<3.5){ s.alb=mix(vec3(.38,.46,.08),vec3(.55,.56,.10),nf.r); s.rough=.5; s.sss=.6; s.trans=vec3(.65,.70,.08); s.thick=.03; }
     else { s.alb=vec3(.80,.48,.03)*(.8+.4*nf.g); s.rough=.8; s.sss=.5; s.trans=vec3(.6,.35,.02); }
     float pd=abs(vOb.y-uPulse); float pg=exp(-pd*pd*1.6)+.25*exp(-pd*pd*.18); s.emis+=uPulseC*pg*(.25+1.6*vein+(ty>.5&&ty<1.5?1.:0.));`},o));},
};
