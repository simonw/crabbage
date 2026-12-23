/* The crab rig: instanced limbs, inverse kinematics, a sideways gait that is a pure function of distance walked */
'use strict';
const SKIN={
  attrs:'attribute float aPal;', vars:'varying vec3 vNl,vC0,vC1,vC2,vC3; varying float vSd;',
  deform:'vNl=normal; int b=int(aPal+.5)*4; vC0=uPal[b];vC1=uPal[b+1];vC2=uPal[b+2];vC3=uPal[b+3]; vSd=0.;\n#ifdef USE_INSTANCING\n vSd=fract(sin(dot(instanceMatrix[3].xyz,vec3(0.,0.,0.))+float(gl_InstanceID)*12.9898)*43758.5453);\n#endif\n',
  fpars:'uniform float uFib,uGradA,uGradB,uWet;',
  surf:`
   vec3 q=vL; vec3 nl=normalize(vNl); float mk=vData.z, ao=vData.x;
   vec4 a=triT(q*vec3(1.6,1.1,1.6)*1.3+vSd*3.,nl), b=triT(q*vec3(7.,2.2,7.)+vSd,nl), f=triT(q*vec3(9.,.55,9.)*uFib+vSd,nl);
   float g=smoothstep(uGradA,uGradB,q.y+(a.r-.5)*.35);
   vec3 base=mix(vC0,vC1,g); base*=.82+.36*f.g; base=mix(base,base*vec3(1.12,1.05,.72),a.r*.5);
   // blush gathers in creases and speckles the upper side
   float sp=smoothstep(.66,.80,b.g+.10*a.r)*(1.-mk); base=mix(base,vC3,sp*.42); base=mix(base,vC3,sat((1.-ao)*.9-.12)*.65);
   float edge=smoothstep(.78,1.,ao)*smoothstep(.45,.75,b.r)*.3; base=mix(base,vC0*1.15,edge);
   vec3 tip=mix(vC3,vC2,smoothstep(.25,.95,mk)); float m=smoothstep(.08,.85,mk+(a.r-.5)*.3); s.alb=mix(base,tip,m);
   s.N=bumpT(N,q*vec3(7.,1.1,7.)*uFib+vSd,nl,.11,1.); s.N=bumpT(s.N,q*2.3+vSd,nl,.10,0.);
   s.ao=ao; s.rough=mix(.44,.24,m)+.18*(f.g-.5)+.10*(b.r-.5); s.f0=.045; s.coat=.28*uWet+.25*m; s.sss=.45*(1.-m); s.sssCol=vec3(.75,.95,.25);
   s.thick=vData.y*2.6+.05; s.trans=vC0*.85*(1.-.85*m);`,
};
/* eyes: a mustard flower bud. Four sepals are the eyelids, the eyeball sits inside */
const EyeGeo={
  stalk(){return Geo.tube([[0,-.25,0],[.012,.12,.0],[0,.55,.02],[0,1,0]],u=>.13*(1-.28*u)+.10*smooth(.80,1,u)+.02*Math.sin(u*40)*(1-u)*.3,14,{ridge:.05,rn:7,ao:u=>mix(.45,1,smooth(0,.35,u)),mask:u=>.35*smooth(.7,1,u)});},
  sepal(lo){return Geo.grid(lo?5:10,lo?7:14,(u,v)=>{const q=u*2-1,s=v;const w=.98*Math.pow(Math.sin(Math.PI*Math.min(1,s*.93+.07)),.62);const th=s*2.75+.15;const r=1.10+.05*Math.sin(s*3.1)-.07*q*q+.035*(1-q*q)*Math.cos(q*9);const la=q*w*.80;
      const cy=-Math.cos(th),cz=Math.sin(th);const x=Math.sin(la)*(.25+.75*Math.sin(Math.min(th,2.2))),k=Math.cos(la*.9);return{p:[x*r,cy*r+1.02,cz*r*k],d:[mix(.55,1,smooth(0,.3,s)),.06,.45*smooth(.7,1,s),0]};});},
};
const EYEMAT={attrs:'attribute float aPal;',vars:'varying vec3 vEl;',deform:'vEl=normalize(position);',
  surf:`vec3 e=normalize(vEl);float a=acos(clamp(e.z,-1.,1.)),an=atan(e.y,e.x);float fib=texture2D(uNoise,vec2(an*.9,a*.22)).r*.6+texture2D(uNoise,vec2(an*2.5,a*.5)).g*.4;
    float pu=1.-smoothstep(.66,.74,a),ir=(1.-smoothstep(1.05,1.22,a))*(1.-pu); vec3 iris=mix(vec3(.62,.24,.03),vec3(1.,.66,.14),fib*smoothstep(.70,1.0,a)); iris*=mix(1.2,.35,smoothstep(.95,1.2,a));
    s.alb=mix(mix(vec3(.05,.035,.02),iris,ir),vec3(.004),pu); s.rough=.35; s.coat=1.; s.f0=.03; s.emis=iris*ir*.16*pow(sat(dot(-V,uSunDir)*.5+.6),2.)*uSunCol*.25;
    // a soft catch-light keeps the eye alive in any lighting
    vec3 k=normalize(vec3(-.40,.50,.78)); vec3 kx=normalize(cross(vec3(0.,1.,0.),k)),ky=cross(k,kx); vec2 w=vec2(dot(e,kx),dot(e,ky)); float cl=smoothstep(.23,.12,length(w*vec2(1.,.72)+vec2(.10*w.y,0.)))*step(0.,dot(e,k)); float c2=smoothstep(.16,.02,distance(e,normalize(vec3(.42,-.34,.84))));
    s.emis+=vec3(1.,.96,.90)*(cl*(.75+.16*uSunCol.g)+c2*.16);`};
// instanced pools, one per limb part. Two sets: full detail for close-ups, light for the line-up
class LimbKit{
  constructor(){this.parts=null;this.wet={value:1};}
  build(nCrabs,lo=false){const Kit=this,LOD=k=>lo&&Sculpt[k+'_lo']?Sculpt[k+'_lo']:Sculpt[k];const caps={legA:8,legB:8,legC:8,armA:2,armB:2,palm:2,dactyl:2,face:1,stalk:2,sepal:8,ball:2};Kit.parts={};Kit.group=new THREE.Group();
    const P={legA:[1,0,1.1],legB:[1,-.2,1.],legC:[1,-.3,.7],armA:[.8,.1,1.2],armB:[.7,.1,1.2],palm:[.62,.15,1.35],dactyl:[.7,-.1,.7],face:[1.2,-.3,.4],stalk:[1,-.2,1.3],sepal:[.5,.2,2.2]};const G2={stalk:EyeGeo.stalk(),sepal:EyeGeo.sepal(lo),ball:Geo.fin(new THREE.SphereGeometry(1,lo?18:36,lo?13:26))};
    for(const k in caps){const [fib,ga,gb]=P[k]||[1,0,1];const mat=k==='ball'?E.makeMat(Object.assign({name:k},EYEMAT)):E.makeMat(Object.assign({name:k,twoSided:k==='sepal',uniforms:{uFib:{value:fib},uGradA:{value:ga},uGradB:{value:gb},uWet:Kit.wet}},SKIN));
      const cap=caps[k]*nCrabs,g=(G2[k]||LOD(k)).clone();const pal=new THREE.InstancedBufferAttribute(new Float32Array(cap),1);g.setAttribute('aPal',pal);
      const im=new THREE.InstancedMesh(g,mat,cap);im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);im.frustumCulled=false;im.castShadow=true;im.count=0;im.userData.pal=pal;Kit.parts[k]=im;Kit.group.add(im);}
    return Kit.group;}
  begin(){for(const k in this.parts)this.parts[k].count=0;}
  put(k,m,pal){const im=this.parts[k],i=im.count++;m.toArray(im.instanceMatrix.array,i*16);im.userData.pal.array[i]=pal;}
  end(){for(const k in this.parts){const im=this.parts[k];im.instanceMatrix.needsUpdate=true;im.userData.pal.needsUpdate=true;}}
}
const Kit=new LimbKit(),KitLo=new LimbKit();
const _m=new THREE.Matrix4(),_x=V3(),_y=V3(),_z=V3(),_a=V3(),_b=V3(),_c=V3(),_d=V3(),_e=V3(),_f=V3();
// matrix with +Y along a->b, +X towards 'up'
function boneM(out,a,b,up,th,len){_y.subVectors(b,a);const L=len??_y.length();_y.normalize();_x.copy(up).addScaledVector(_y,-up.dot(_y)).normalize();_z.crossVectors(_x,_y);
  out.makeBasis(_x.multiplyScalar(th),_y.multiplyScalar(L),_z.multiplyScalar(th));out.setPosition(a);return out;}
const LEG_TH=[.62,.16,-.30,-.78], FOOT_TH=[.72,.22,-.28,-.80], PH=[0,.5,.08,.58];
const _q=new THREE.Quaternion(),_n=new THREE.Matrix4(),_o=new THREE.Matrix4(),_eu=new THREE.Euler();
class Crab{
  eyes(W,BW){const Kit=this.kit,p=this.p,ey=p.eye;if(ey.out<=.001)return;const out=ey.out,r=this.eyeR,L=this.eyeL;
    for(let i=0;i<2;i++){const sd=i?-1:1;const at=this.eyeAt;
      _eu.set(ey.pitch*.5+.10,ey.yaw*.35,-sd*(ey.spread+.10*(1-out))+ey.roll,'YXZ');_q.setFromEuler(_eu);
      _n.compose(_a.set(sd*at[0],at[1]-(1-out)*L*1.35,at[2]-(1-out)*.12),_q,_b.set(1,1,1));_n.premultiply(BW).premultiply(W);         // stalk base
      _m.copy(_n).multiply(_o.makeScale(L*.62,L*Math.max(.15,out),L*.62));Kit.put('stalk',_m,this.pal);
      const blink=i?ey.blinkR??ey.blink:ey.blinkL??ey.blink;
      _n.multiply(_o.makeTranslation(0,L*Math.max(.15,out)+r*.86,0));
      _eu.set(ey.pitch,ey.yaw,0,'YXZ');_m.copy(_n).multiply(_o.makeRotationFromEuler(_eu)).multiply(_o.makeScale(r,r,r));Kit.put('ball',_m,this.pal);
      for(let k=0;k<4;k++){const op=mix(-.02,[1.02,1.18,.86,1.18][k],1-blink)*clamp(ey.open);   // folded back when open
        _m.copy(_n).multiply(_o.makeTranslation(0,-r*1.02,0)).multiply(_o.makeRotationY(k*Math.PI/2)).multiply(_o.makeRotationX(op)).multiply(_o.makeScale(r,r,r));Kit.put('sepal',_m,this.pal);}
    }}
  constructor(o={}){Object.assign(this,{kit:Kit,pal:0,a:1.02,b:.92,size:1,L:[1.02,.86,.62],reach:1.42,hip:-.30,stand:.98,thick:1.32,claw:[.88,.70],shoulder:[.66,-.20,.62],eyeAt:[.27,.36,.80],eyeR:.165,eyeL:.46,faceAt:[0,-.26,.98],faceS:.86,clawLen:[.60,.42]},o);
    this.root=new THREE.Group();this.body=new THREE.Group();this.root.add(this.body);
    this.p={x:0,y:0,z:0,yaw:0,lift:1,pitch:0,roll:0,bx:0,by:0,bz:0,squash:0,ext:[1,1,1,1,1,1,1,1],s:0,move:0,arm:[{},{}],show:1,faceOut:1,eye:{out:1,open:1,blink:0,yaw:0,pitch:0,spread:.20,roll:0}};
    for(const A of this.p.arm)Object.assign(A,{ext:1,A:[.72,.10,.68],B:[.30,.18,.95],P:[-.62,.10,.78],U:[.1,1,.1],open:.18});}
  // p.lift: 0 resting on the ground .. 1 standing
  update(){const Kit=this.kit,p=this.p,S=this.size;const root=this.root;root.position.set(p.x,p.y,p.z);root.rotation.set(0,p.yaw,0);root.scale.setScalar(S);root.updateMatrix();
    const bodyY=mix(this.rest??.80,this.stand,p.lift)+p.by;this.body.position.set(p.bx,bodyY,p.bz);this.body.rotation.set(p.pitch,0,p.roll,'YXZ');const q=p.squash;this.body.scale.set(1+q*.5,1-q,1+q*.5);this.body.updateMatrix();
    root.updateMatrixWorld(true);if(!p.show||!Kit.parts)return;const W=root.matrixWorld,BW=this.body.matrix;
    const [L1,L2,L3]=this.L;
    for(let i=0;i<8;i++){const e=p.ext[i];if(e<=.001)continue;const sd=i<4?1:-1,k=i%4,th=LEG_TH[k],ft=FOOT_TH[k];
      if(this.cox)_a.fromArray(this.cox[i]);else _a.set(sd*this.a*.74*Math.cos(th),this.hip,this.b*.80*Math.sin(th));_a.applyMatrix4(BW);          // coxa, crab space
      // gait
      const st=.95,D=.58,ph=p.s/st+PH[k]+(sd<0?.5:0),f=ph-Math.floor(ph);let ox,ly=0;if(f<D)ox=st*(D/2-f);else{const u=(f-D)/(1-D);ox=mix(-st*D/2,st*D/2,u*u*(3-2*u));ly=Math.sin(Math.PI*u)*.42;}
      const rch=this.a+this.reach*(k===0||k===3?.92:1);
      const fx=(this.ft?this.ft[i][0]:sd*rch*Math.cos(ft))+ox*p.move,fz=this.ft?this.ft[i][2]:(this.b*.55+this.reach*.98)*Math.sin(ft)*1.05;let fy=ly*p.move;
      if(this.ground){const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw);fy+=(this.ground(p.x+(fx*cy+fz*sy)*S,p.z+(-fx*sy+fz*cy)*S)-p.y)/S;}
      const ee=e,tk=1-ee; // tucked pose: folded under the body
      _b.set(mix(this.cox?_a.x*.92:sd*.30,fx,ee),mix(bodyY-.35,fy,ee)+Math.sin(Math.PI*Math.min(1,ee))*.55*Math.max(0,tk)*2,mix(this.cox?_a.z:fz*.15,fz,ee));
      _d.set(_b.x-_a.x,0,_b.z-_a.z);const hd=_d.length()||1e-3;_d.divideScalar(hd); // outward dir in plan
      const sc=.35+.65*Math.min(1.05,ee),l1=L1*sc,l2=L2*sc,l3=L3*sc;
      const lean=.30;_c.copy(_b).addScaledVector(_d,-Math.sin(lean)*l3);_c.y+=Math.cos(lean)*l3;   // ankle
      const r=(_c.x-_a.x)*_d.x+(_c.z-_a.z)*_d.z,h=_c.y-_a.y,dd=Math.min(Math.hypot(r,h),(l1+l2)*.998),base=Math.atan2(h,r),al=Math.acos(clamp((l1*l1+dd*dd-l2*l2)/(2*l1*dd),-1,1));
      const an=base+al;_e.copy(_a).addScaledVector(_d,Math.cos(an)*l1);_e.y+=Math.sin(an)*l1;   // knee
      const t=this.thick*(.45+.55*Math.min(1,ee));
      _f.copy(_d).multiplyScalar(-Math.sin(an));_f.y+=Math.cos(an);boneM(_m,_a,_e,_f,t);_m.premultiply(W);Kit.put('legA',_m,this.pal);
      const an2=Math.atan2(_c.y-_e.y,(_c.x-_e.x)*_d.x+(_c.z-_e.z)*_d.z);_f.copy(_d).multiplyScalar(-Math.sin(an2));_f.y+=Math.cos(an2);boneM(_m,_e,_c,_f,t);_m.premultiply(W);Kit.put('legB',_m,this.pal);
      _f.copy(_d).multiplyScalar(Math.cos(lean));_f.y+=Math.sin(lean);boneM(_m,_c,_b,_f,t);_m.premultiply(W);Kit.put('legC',_m,this.pal);
    }
    this.eyes(W,BW);
    if(p.faceOut>.01){_m.makeRotationX(-.18+(1-p.faceOut)*.6);const f=this.faceS*p.faceOut;_m.scale(_a.set(f,f,f));_m.setPosition(this.faceAt[0],this.faceAt[1],this.faceAt[2]-(1-p.faceOut)*.35);_m.premultiply(BW).premultiply(W);Kit.put('face',_m,this.pal);}
    for(let i=0;i<2;i++){const A=p.arm[i];if(A.ext<=.001)continue;const sd=i?-1:1,e=A.ext,cs=this.claw[i]*(.3+.7*e);
      _a.set(sd*this.shoulder[0],this.shoulder[1],this.shoulder[2]);const D=(v,o)=>o.set(v[0]*sd,v[1],v[2]).normalize();
      const la=this.clawLen[0]*(.3+.7*e),lb=this.clawLen[1]*(.3+.7*e);
      D(A.A,_b).multiplyScalar(la).add(_a);D(A.B,_c).multiplyScalar(lb).add(_b);D(A.P,_d).multiplyScalar(cs).add(_c);D(A.U,_f);
      _a.applyMatrix4(BW);_b.applyMatrix4(BW);_c.applyMatrix4(BW);_d.applyMatrix4(BW);_f.transformDirection(BW);
      boneM(_m,_a,_b,_f,1.02*cs);_m.premultiply(W);Kit.put('armA',_m,this.pal);
      boneM(_m,_b,_c,_f,.80*cs);_m.premultiply(W);Kit.put('armB',_m,this.pal);
      boneM(_m,_c,_d,_f,cs*.98,cs);const pm=_m.clone();_m.premultiply(W);Kit.put('palm',_m,this.pal);this['palm'+i]=_m.clone();
      const dm=new THREE.Matrix4().makeRotationZ(-A.open*1.05+.03);dm.setPosition(.17,.93,0);_m.copy(pm).multiply(dm).premultiply(W);Kit.put('dactyl',_m,this.pal);
    }
  }
}
