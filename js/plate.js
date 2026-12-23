/* The textbook figure: a soil slab on a white page, black arrows, and what the slab turns out to be */
'use strict';
const Plate={
  layout(portrait){return portrait?{w:11.6,d:9.6,h:2.0,mus:[-4.7,-3.0],musS:.62,S:.70,at:[[-1.95,-1.95],[1.15,-1.75],[4.15,-1.85],[3.15,2.25],[-.40,2.55],[-3.85,1.95]],gs:4.1}
    :{w:27.2,d:6.6,h:1.8,mus:[-11.3,-.6],musS:.66,S:.74,at:[[-7.4,.35],[-3.95,.35],[-.5,.35],[3.05,.35],[6.65,.35],[10.35,.35]],gs:4.3};},
  n2(x,z){return Math.sin(x*1.7+z*.9)*.4+Math.sin(x*3.1-z*2.3+1)*.3+Math.sin(x*5.3+z*4.9+2)*.18+Math.sin(x*9.1-z*8.3)*.12;},
  top(x,z){return .10*Plate.n2(x*.7,z*.7)+.045*Plate.n2(x*2.1+4,z*2.1);},
  slab(L){const {w,d,h}=L,nx=Math.round(w*7),nv=72;const g=Geo.grid(nx,nv,(u,v)=>{const a=u*2-1;let x=a*w/2;const r=1.5,ex=Math.max(0,Math.abs(x)-(w/2-r))/r,k=Math.sqrt(Math.max(0,1-ex*ex));  // rounded ends
        // cross-section from the back edge, over the top, down the front
        const s=v*(d+h*2+0);let y,z,face;const c=.34;if(s<h){z=-d/2;y=-h+s;face=2;}else if(s<h+d){z=-d/2+(s-h);y=0;face=0;}else{z=d/2;y=-(s-h-d);face=1;}
        const e=Math.min(c,0);const zz=clamp(z,-d/2+c,d/2-c),yy=Math.min(y,-c);if(y>-c||Math.abs(z)>d/2-c){const dz=z-zz,dy=y-yy;const l=Math.hypot(dz,dy);if(l>1e-4&&y>-c-1e-6){z=zz+dz/l*Math.min(l,c);y=yy+dy/l*Math.min(l,c);}}
        z*=mix(.55,1,k);y=y<0?mix(-h,y,mix(.55,1,k)):y*k; const tp=face===0?1:smooth(-c*1.6,0,y);
        const nn=Plate.n2(x*1.3,y*2.3+z),n3=Plate.n2(x*3.7+3,y*5.1+z*2);y+=Plate.top(x,z)*tp;const out=(1-tp)*(.10*nn+.05*n3);z+=(z>0?1:-1)*out;x+=a*out*(1-k);
        const cr=.5+.5*clamp(Plate.n2(x*2.1+4,z*2.1)*1.2);return{p:[x,y,z],d:[mix(.55,1,cr)*mix(.72,1,tp),0,1-tp,clamp(-y/h)]};});
    const m=E.makeMat({name:'slab',twoSided:true,uniforms:{uH:{value:h}},fpars:'uniform float uH;',surf:`vec3 q=vL;vec4 a=triT(q*.23,N),b=triT(q*.9,N),d=triT(q*2.7,N);float dp=vData.w;vec3 topc=mix(vec3(.055,.034,.020),vec3(.17,.108,.066),b.r*.55+d.g*.45);vec3 sub=mix(vec3(.16,.092,.050),vec3(.36,.24,.145),b.r*.6+d.g*.4);
      float line=dp+.10*(a.r-.5)+.05*(b.r-.5);vec3 c=mix(topc,mix(vec3(.10,.060,.035),sub,smoothstep(.30,.75,line)),vData.z);c=mix(c,vec3(.50,.43,.33),smoothstep(.76,.88,b.b*.55+d.g*.45)*.7*smoothstep(.1,.5,line+.2));c=mix(c,vec3(.62,.55,.40),smoothstep(.93,.98,1.-abs(b.r-.5)*4.)*vData.z*.20);
      s.alb=c;s.ao=vData.x*mix(.55,1.,d.b*.5+.5);s.rough=.93;s.N=bumpT(N,q*.8,N,.30,0.);s.N=bumpT(s.N,q*2.4,N,.34,1.);`});
    const me=new THREE.Mesh(g,m);me.castShadow=true;return me;},
  crumbs(L,n){const gr=new THREE.Group(),rnd=E.rng(21);for(const k of ['rock1','rock2']){const m=E.makeMat({name:'crumb',surf:`vec4 a=triT(vL*.6,normalize(vL)),b=triT(vP*1.3,N);s.alb=mix(vec3(.060,.037,.022),vec3(.19,.12,.075),a.r*.5+b.g*.5);s.alb=mix(s.alb,vec3(.46,.42,.35),step(.90,fract(vData.w*7.3)));s.rough=.93;s.ao=vData.x*.9;s.N=bumpT(N,vL*1.4,N,.28,1.);`,deform:'\n#ifdef USE_INSTANCING\nvData.w=fract(sin(float(gl_InstanceID)*12.9898)*43758.5453);\n#endif\n'});
      const im=new THREE.InstancedMesh(Sculpt[k],m,n);const M=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();for(let i=0;i<n;i++){let x,z,y;const front=rnd()<.22;const s=front?.07+.17*rnd()*rnd():.05+.15*Math.pow(rnd(),2.2);if(front){x=(rnd()-.5)*(L.w-2.4);y=-L.h*(.18+.72*rnd());z=L.d/2-.02;}else{x=(rnd()-.5)*(L.w-1);z=(rnd()-.5)*(L.d-.8);y=Plate.top(x,z)+s*.25;}e.set(rnd()*6,rnd()*6,rnd()*6);q.setFromEuler(e);M.compose(V3(x,y,z),q,V3(s,s*.8,s));im.setMatrixAt(i,M);}im.castShadow=true;im.frustumCulled=false;gr.add(im);}return gr;},
  // pale roots showing in the cut face
  roots(L){const g=[],rnd=E.rng(8);for(const [x,z] of [...L.at,L.mus]){if(L.d/2-z>6.5)continue;for(let i=0;i<5;i++){let px=x+(rnd()-.5)*.5,py=-.12,pts=[[px,py,L.d/2-.10]];const dir=(i-2)*.24;for(let k=0;k<6;k++){px=clamp(px+dir*(.8+rnd())*.5+(rnd()-.5)*.16,1.3-L.w/2,L.w/2-1.3);py-=(.15+.16*rnd())*L.h*.6*(1-Math.abs(i-2)*.16);pts.push([px,Math.max(py,-L.h*.94),L.d/2+.06+.05*rnd()+Plate.n2(px*1.3,py*2.3+L.d/2)*.10]);}
      g.push(Geo.tube(pts,u=>.045*(1-.9*u)*(i===2?1.5:1)+.004,5,{ao:()=>.8}));}}
    const m=E.makeMat({name:'roots',surf:`vec4 b=triT(vL*2.,N);s.alb=mix(vec3(.50,.40,.24),vec3(.74,.64,.44),b.r);s.rough=.8;s.sss=.4;s.ao=.8;`});const me=new THREE.Mesh(Geo.merge(g),m);me.castShadow=true;return me;},
  // page: a floor that only shows shadow, so it melts into the backdrop
  paper:{value:new THREE.Color(1.52,1.47,1.36)},
  page(){return E.makeRaw({name:'page',uniforms:{uPaper:Plate.paper,uAO:{value:new THREE.Vector4(0,0,1,1)},uAOk:{value:.55}},fpars:'uniform vec3 uPaper;uniform vec4 uAO;uniform float uAOk;',side:THREE.FrontSide,frag:`float th;float sh=sunShadow(vP,vec3(0.,1.,0.),th);vec2 q=abs(vP.xz-uAO.xy)-uAO.zw;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float ao=1.-uAOk*exp(-max(d,0.)*.75);vec3 c=uPaper*mix(vec3(.60,.62,.68),vec3(1.),sh)*mix(vec3(.52,.50,.50),vec3(1.),ao);float far=smoothstep(26.,60.,length(vP.xz));gl_FragColor=vec4(mix(c,uPaper,far),vZ);`});},
  backdrop(){return E.backdrop('c=uPaper;z=70.;',{uPaper:Plate.paper},'uniform vec3 uPaper;');},
  env(){return E.makeEnv(`vec3 sky(vec3 d){vec3 c=mix(vec3(.62,.58,.52)*.62,vec3(.92,.95,1.)*.70,smoothstep(-.3,.6,d.y));c+=vec3(1.,.96,.90)*6.5*smoothstep(.72,.9,dot(d,normalize(vec3(-.6,.7,.4))));c+=vec3(.85,.93,1.)*2.2*smoothstep(.80,.92,dot(d,normalize(vec3(.9,.25,-.2))));return c;}`);},
  // a black textbook arrow that draws itself
  arrow(a,b,lift,k){const A=V3(...a),B=V3(...b);const c1=A.clone().lerp(B,.22);c1.y=Math.max(A.y,B.y)+lift;const c2=A.clone().lerp(B,.80);c2.y=Math.max(A.y,B.y)+lift*.92;const cv=new THREE.CubicBezierCurve3(A,c1,c2,B);const g=new THREE.TubeGeometry(cv,72,.034,7,false);Geo.fin(g);
    const m=E.makeMat({name:'arrow',fpars:'uniform float uDraw,uErase;',uniforms:{uDraw:{value:0},uErase:{value:0}},clip:'if(vUv.x>uDraw||vUv.x<uErase)discard;',surf:'if(vUv.x>uDraw||vUv.x<uErase)discard;s.alb=vec3(.012);s.rough=.45;'});
    const tube=new THREE.Mesh(g,m);tube.castShadow=true;tube.frustumCulled=false;const head=new THREE.Mesh(Geo.fin(new THREE.ConeGeometry(.115,.36,14).translate(0,.06,0)),E.makeMat({name:'head',surf:'s.alb=vec3(.012);s.rough=.45;'}));head.castShadow=true;const gr=new THREE.Group();gr.add(tube,head);const up=V3(0,1,0);
    return{group:gr,set(draw,erase=0){const e=clamp(draw);gr.visible=e>0&&erase<1;m.uniforms.uDraw.value=e;m.uniforms.uErase.value=erase;const P=cv.getPointAt(Math.max(.001,e)),T=cv.getTangentAt(Math.max(.001,e));head.position.copy(P);head.quaternion.setFromUnitVectors(up,T);head.visible=erase<.98;}};},
};
