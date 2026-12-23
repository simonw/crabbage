/* Loading, playback, captions, the textbook table and the controls */
'use strict';
{
const $=s=>document.querySelector(s), stage=$('#stage'), intro=$('#intro'), go=$('#go'), note=$('#note'), bar=$('#bar i'), cap=$('#cap'), fig=$('#fig'), tab=$('#tab'), end=$('#end'), ctl=$('#ctl'), seek=$('#seek'), hint=$('#hint'), seq=$('#seq'), wild=$('#wild');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const S={t:0,playing:false,started:false,muted:false,off:0,scale:1,idle:0,drag:null,over:false};
const audio=new Audio();audio.preload='auto';
const fail=m=>{$('#fail').style.display='grid';$('#fail p').textContent=m;};

/* ---------- captions: [from, to, html] ---------- */
const CAPS=[
 [1.0,4.3,'<i>Brassica oleracea</i>, wild mustard'],
 [5.2,9.2,'One sea-cliff weed. We bred it into kale, cabbage, broccoli, sprouts, kohlrabi and cauliflower.'],
 [10.1,13.3,'Evolution had something else in mind.'],
 [15.2,18.5,'So we went in to help.'],
 [20.0,23.6,'Nine chromosomes, roughly 600 million letters'],
 [26.4,28.2,'Snip.'],
 [31.6,33.0,'Four new letters, all valid genetic shorthand'],
 [41.0,42.9,'A perfectly normal cabbage.'],
 [49.5,53.6,'Then it all went sideways.'],
];
/* ---------- the table ---------- */
const cells=[];{const add=(a,b)=>{const e=document.createElement('span');for(const t of b?[a,b]:[a]){const i=document.createElement('i');i.textContent=t;e.append(i);}if(!b)e.className='h';tab.append(e);return e;};add('Strain');add('Modified trait');NAMES.forEach((n,i)=>{cells.push({i,e:add(n[0],n[1])},{i,w:1,e:add(n[2],'Crab')});});}
const all=[...tab.children];
let wasPort=null,wasSize='';const measure=()=>{const k=innerWidth+'x'+innerHeight+fig.offsetHeight;if(k!==wasSize){wasSize=k;Film.cover=(innerHeight-fig.offsetTop+16)/innerHeight;}};const layoutTable=p=>{if(p===wasPort)return;wasPort=p;tab.style.cssText=p?'grid-template-columns:1.15fr 1fr':'grid-template-rows:auto auto;grid-auto-flow:column;grid-template-columns:1.05fr repeat(6,1fr)';};
const setHTML=(e,h)=>{if(e._h!==h){e._h=h;e.innerHTML=h;}}, setO=(e,o)=>{o=o<.01?0:o>.99?1:+o.toFixed(2);if(e._o!==o){e._o=o;e.style.opacity=o;}};
const proj=(x,y,z)=>{const v=_f.set(x,y,z).project(Film.cam);return[(v.x*.5+.5)*innerWidth,(.5-v.y*.5)*innerHeight,v.z<1];};
const LET=[['C','cytosine',29.4],['R','A or G',30.0],['A','adenine',30.6],['B','not A',31.2]];
seq.innerHTML=LET.map(()=>'<g><line/><circle r="3.5" fill="#ffe9d6"/><text></text><text class="s"></text></g>').join('');
const gs=[...seq.children];LET.forEach((l,i)=>{gs[i].children[2].textContent=l[0];gs[i].children[3].textContent=l[1];});
function overlay(T){
  // captions
  let h='',o=0;for(const[a,b,x]of CAPS)if(T>a&&T<b){h=x;o=Math.min(1,(T-a)/.35,(b-T)/.35);}
  if(T>35.3&&T<40.9){h='<b>Day '+Math.round(1+89*clamp((T-35.4)/4.7))+'</b>';o=Math.min(1,(T-35.3)/.3,(40.9-T)/.2);}
  if(!S.started)o=0;if(h)setHTML(cap,h);setO(cap,o);
  // four letters, each tied to its base pair
  const on=S.started&&T>29.2&&T<33.1;seq.style.display=on?'block':'none';if(on){const u=DNA.u,W=innerWidth,H=innerHeight,gap=Math.min(120,W*.215);LET.forEach((l,i)=>{const k=T-l[2]+.05,g=gs[i];const vis=clamp(k*6)*clamp((33.0-T)*4);g.style.opacity=vis;if(!vis)return;const x=(i-1.5)*.338,O=u.uInsOff.value,y=.55*Math.sin(x*.21+.4)+.10*Math.sin(x*.9+E.U.uTime.value*.8),z=.5*Math.cos(x*.17);const p=proj(x+O.x,y+O.y+.25,z+O.z+.9);const X=W/2+(i-1.5)*gap,Y=Math.max(110,H*.20)-26*(1-spring(k,12,6)),fs=Math.min(76,W*.155);const[ln,ci,t1,t2]=g.children;ln.setAttribute('x1',X);ln.setAttribute('y1',Y+30);ln.setAttribute('x2',p[0]);ln.setAttribute('y2',p[1]);ci.setAttribute('cx',p[0]);ci.setAttribute('cy',p[1]);t1.setAttribute('x',X);t1.setAttribute('y',Y);t1.style.fontSize=fs+'px';t2.setAttribute('x',X);t2.setAttribute('y',Y+19);});}
  // the figure
  const port=innerWidth/innerHeight<.95;layoutTable(port);measure();const show=S.started&&T>57.75&&T<79;fig.classList.toggle('off',!show);
  if(show){setHTML(fig.firstElementChild,T<62.4?'<b>Fig. 1</b>&ensp;Selective breeding of wild mustard':'<b>Fig. 1</b>&ensp;Carcinisation of wild mustard');setO(fig,Math.min(1,(T-57.75)/.4));
    for(const c of cells){const f=T>62.46+c.i*.6;if(c.f!==f){c.f=f;c.e.className=f?(c.w?'c w':'c'):'';}}
    const rum=smooth(74.0,74.6,T)*(T<75.6?1:0);const f=T-75.6;all.forEach((e,i)=>{let tr='';if(f>0){const r=port?i>>1:i%7,d=Math.max(0,f-.04*r-.03*(i%3)),s=hsh(i+2)-.5;tr=`translate(${(s*420*d).toFixed(1)}px,${(-420*d*(.6+hsh(i*3))+1500*d*d).toFixed(1)}px) rotate(${(s*260*d).toFixed(1)}deg)`;}else if(rum)tr=`translate(${(Math.sin(T*47+i*2)*2.2*rum).toFixed(1)}px,${(Math.cos(T*53+i)*2.2*rum).toFixed(1)}px)`;if(e._t!==tr){e._t=tr;e.style.transform=tr;}});
    setO(fig.firstElementChild,1-clamp(f*3));fig.style.setProperty('--drop',f>0?(1500*f*f-60*f).toFixed(0)+'px':'0px');}
  // plant label under the mustard, as in the book
  const wl=S.started?smooth(58.2,58.7,T)*(1-smooth(61.6,61.95,T)):0;setO(wild,wl);if(wl&&Film.L){const L=Film.L,p=proj(L.mus[0]+(port?.2:0),port?8.0*L.musS*.98:-L.h-.1,port?L.mus[1]:L.d/2);const mw=wild.offsetWidth/2+10;wild.style.transform=`translate(${Math.max(mw,p[0]).toFixed(1)}px,${(p[1]-(port?wild.offsetHeight+16:-14)).toFixed(1)}px)`;wild.style.left='0';wild.style.top='0';}
  setO(end,S.started?smooth(82.2,82.9,T):0);const ag=S.started&&T>83.4;setO($('#again'),ag?smooth(83.4,84,T):0);$('#again').style.pointerEvents=ag?'auto':'none';
  ctl.classList.toggle('page',S.started&&T>57.6);
}
/* ---------- playback ---------- */
const PLAY='<path d="M6 3.5 20 12 6 20.5Z"/>',PAUSE='<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>',AGAIN='<path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M12.5 1v8L7.5 5Z"/>';
const icon=()=>{const b=$('#play');b.firstElementChild.innerHTML=S.over?AGAIN:S.playing?PAUSE:PLAY;b.setAttribute('aria-label',S.over?'Play again':S.playing?'Pause':'Play');};
const wake=()=>{S.idle=performance.now();ctl.classList.remove('off');};
function play(){if(S.over){S.t=0;S.over=false;}S.playing=true;S.last=performance.now();try{audio.currentTime=S.t;}catch(e){}const p=audio.play();if(p)p.catch(()=>{});icon();wake();}
function pause(){S.playing=false;audio.pause();icon();wake();}
function jump(t){S.t=clamp(t,0,Film.D);S.over=S.t>=Film.D-.01;if(S.over){S.playing=false;audio.pause();}try{audio.currentTime=Math.min(S.t,Film.D-.05);}catch(e){}icon();wake();}
$('#play').onclick=()=>S.playing?pause():play();$('#again').onclick=()=>{S.over=true;play();};
seek.addEventListener('input',()=>jump(+seek.value));
$('#snd').onclick=()=>{S.muted=!S.muted;audio.muted=S.muted;snd();wake();};const snd=()=>{const b=$('#snd');b.setAttribute('aria-label',S.muted?'Unmute':'Mute');b.querySelector('.on').style.display=S.muted?'none':'';b.querySelector('.no').style.display=S.muted?'':'none';};snd();
const fsOK=document.fullscreenEnabled||document.webkitFullscreenEnabled;if(!fsOK)$('#full').style.display='none';$('#full').onclick=()=>{try{const d=document;if(d.fullscreenElement||d.webkitFullscreenElement)(d.exitFullscreen||d.webkitExitFullscreen).call(d);else{const e=d.documentElement;const p=(e.requestFullscreen||e.webkitRequestFullscreen).call(e);if(p&&p.catch)p.catch(()=>{});}}catch(e){}wake();};
addEventListener('keydown',e=>{if(!S.started||e.target===seek&&/Arrow/.test(e.key))return;if(e.key===' '){if(e.target.tagName==='BUTTON')return;e.preventDefault();S.playing?pause():play();}else if(e.key==='ArrowRight')jump(S.t+5);else if(e.key==='ArrowLeft')jump(S.t-5);else if(e.key==='m')$('#snd').click();else if(e.key==='f'&&fsOK)$('#full').click();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.playing)pause();});
// drag to look around; a tap shows the controls
stage.addEventListener('pointerdown',e=>{S.drag={x:e.clientX,y:e.clientY,ox:Film.orbit.x,oy:Film.orbit.y,m:0};stage.setPointerCapture(e.pointerId);});
stage.addEventListener('pointermove',e=>{const d=S.drag;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;d.m=Math.max(d.m,Math.hypot(dx,dy));const k=2.4/Math.min(innerWidth,innerHeight);const lim=S.t>57.6&&S.started?1.5:.62;Film.orbit.x=clamp(d.ox-dx*k,-lim,lim);Film.orbit.y=clamp(d.oy+dy*k,-.12,.7);hint.classList.add('off');});
const up=()=>{const d=S.drag;S.drag=null;if(d&&d.m<8&&S.started){if(ctl.classList.contains('off'))wake();else if(S.playing)ctl.classList.add('off');}};stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);
// a sideways crab for a playhead
const legs=$('#legs');{let s='';for(let i=0;i<6;i++)s+='<path/>';legs.innerHTML=s;}
const crawl=(x,moving)=>{[...legs.children].forEach((p,i)=>{const sd=i<3?-1:1,k=i%3,ph=x*.35+k*2.1+(sd>0?1.6:0);const l=moving?Math.max(0,Math.sin(ph))*2.6:0,d=moving?Math.cos(ph)*2.2:0;p.setAttribute('d',`M${sd*6} ${1+k*1.5}L${sd*(12+k*.3)} ${-1+k*3.6-l}L${sd*(15.5-k*1.2)+d} ${7+k*2.6-l}`);});};
/* ---------- size and speed ---------- */
let W=0,H=0;const MAXPX=()=>E.hi?1.75e6:.95e6;
function size(force){const cw=stage.clientWidth,ch=stage.clientHeight;if(!cw||!ch)return;const dpr=Math.min(devicePixelRatio||1,2.5);let r=Math.min(dpr,Math.sqrt(MAXPX()/(cw*ch)))*S.scale;const w=Math.max(2,Math.round(cw*r/2)*2),h=Math.max(2,Math.round(ch*r/2)*2);if(w!==W||h!==H||force){W=w;H=h;E.resize(w,h);}}
let ft=[],spent=0,cool=0;const pace=dt=>{if(dt>1500)return;ft.push(dt);spent+=dt;if(ft.length<45&&!(spent>1400&&ft.length>7))return;ft.sort((a,b)=>a-b);const m=ft[ft.length>>1];ft=[];spent=0;if(cool>0){cool--;return;}if(m>25&&S.scale>.45){S.scale=Math.max(.45,S.scale*(m>40?.72:.85));if(S.rose)S.up=true;size();cool=1;}   // too slow: drop resolution
  else if(m<18.5&&S.scale<1&&!S.up){S.scale=Math.min(1,S.scale*1.12);S.rose=true;size();cool=2;}};             // steady: climb back, once
/* ---------- main loop ---------- */
let prev=0,lastX=0;function frame(now){requestAnimationFrame(frame);if(S.hold)return;S.n=(S.n||0)+1;if(!S.playing&&!S.drag&&(S.started||now-S.ready>20000)&&S.n%(S.over?6:2))return;const dt=prev?now-prev:16;prev=now;size();
  if(S.playing){let t=S.t+Math.min(dt,100)/1000;const a=audio.currentTime;if(!audio.paused&&audio.readyState>2&&!audio.seeking){const e=a-t;if(Math.abs(e)>.30)t=a;else t+=e*.08;}S.t=t;if(S.t>=Film.D){S.t=Film.D;S.playing=false;S.over=true;audio.pause();icon();wake();}pace(dt);}else S.off+=Math.min(dt,100)/1000;
  if(!S.drag){const k=Math.exp(-dt/(S.playing?700:100000));Film.orbit.x*=k;Film.orbit.y*=k;}
  if(!S.started){const w=now/1000;Film.clock=w;Film.frame(11.2+1.1*Math.sin(w*.16),W,H);if(now-S.ready>800&&now-S.ready<20000)pace(dt);}
  else{Film.clock=S.t+S.off;Film.frame(Math.min(S.t,Film.D-.001),W,H);}
  overlay(S.t);
  if(S.started){const u=S.t/Film.D,x=u*100;$('.fill').style.width=x+'%';const px=u*seek.clientWidth;$('.thumb').style.left=px+'px';crawl(px,Math.abs(px-lastX)>.001);lastX=px;if(document.activeElement!==seek||S.playing)seek.value=S.t;seek.setAttribute('aria-valuetext',Math.floor(S.t)+' of 86 seconds');if(S.playing&&now-S.idle>2600&&document.activeElement!==seek)ctl.classList.add('off');}
}
seek.addEventListener('pointerup',()=>seek.blur());
for(const x of[14.4,33.6,57.6]){const i=document.createElement('i');i.className='tick';i.style.left=x/86.4*100+'%';$('#scrub').insertBefore(i,seek);}
/* ---------- load ---------- */
const FILES={'assets/sculpts.json':729e3,'assets/sky_a.jpg':322e3,'assets/sky_b.jpg':272e3,'assets/land.png':12e2,'assets/score.mp3':1730e3};
const tot=Object.values(FILES).reduce((a,b)=>a+b);let got=0;const prog=p=>{bar.style.width=(p*100).toFixed(1)+'%';};
async function grab(u){const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);if(!r.body||!r.body.getReader){const b=await r.blob();got+=FILES[u];prog(got/tot*.55);return b;}const rd=r.body.getReader(),ch=[];for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;prog(Math.min(1,got/tot)*.55);note.textContent=`Loading, ${(got/1e6).toFixed(1)} of ${(tot/1e6).toFixed(1)} MB`;}return new Blob(ch,{type:u.endsWith('jpg')?'image/jpeg':u.endsWith('png')?'image/png':u.endsWith('mp3')?'audio/mpeg':'application/json'});}
const breathe=()=>new Promise(r=>setTimeout(r,16));
async function boot(){
  const c=document.createElement('canvas');const probe=document.createElement('canvas').getContext('webgl2');if(!probe||!probe.getExtension('EXT_color_buffer_float')&&!probe.getExtension('EXT_color_buffer_half_float'))return fail('This film is drawn live in 3D and needs WebGL 2, which this browser has switched off. Try a current version of Safari, Chrome, Edge or Firefox.');
  const mem=navigator.deviceMemory||8,cores=navigator.hardwareConcurrency||6;const apple=/iPhone|iPad|Macintosh/.test(navigator.userAgent);E.hi=(apple||!(mem<4||cores<6))&&probe.getParameter(probe.MAX_TEXTURE_SIZE)>=4096;probe.getExtension('WEBGL_lose_context')?.loseContext();if(!E.hi)E.quality={shB:5,shN:9,dof:28};
  stage.append(c);c.addEventListener('webglcontextlost',e=>{e.preventDefault();S.hold=true;audio.pause();fail('Your device ran short of graphics memory. Reload the page to carry on.');});
  E.init(c,{shadow:E.hi?2048:1536});E.calm=calm;
  const b={};await Promise.all(Object.keys(FILES).map(async u=>{b[u]=await grab(u);}));
  const url=u=>URL.createObjectURL(b[u]);audio.src=url('assets/score.mp3');
  await loadSculpts(JSON.parse(await b['assets/sculpts.json'].text()));await World.load(url);
  size();Film.portrait=W/H<.95;let n=0;await Film.build(async m=>{note.textContent=m;prog(.55+.25*(n++/8));await breathe();});
  // draw one small frame of every shot so nothing stutters at a cut
  const w=W,h=H;E.resize(Math.max(64,Math.round(w/6)),Math.max(64,Math.round(h/6)));S.hold=true;note.textContent='Rehearsing';let q=0;for(const sc of[Film.cliff,Film.dna,Film.plate]){await E.precompile(sc,Film.cam);prog(.80+.04*++q);await breathe();}
  const warm=[1.5,6,11,16.5,22,25.6,27,30.4,32,37,39.5,43.6,47.8,51,56,60,63.5,69,76.6,83];for(let i=0;i<warm.length;i++){Film.frame(warm[i],E.W,E.H);prog(.92+.08*(i+1)/warm.length);await breathe();}
  W=H=0;size(true);S.hold=false;
  go.disabled=false;go.lastElementChild.textContent='Edit the plant';bar.parentNode.style.display='none';note.textContent='1 min 26, with sound';
  S.ready=performance.now();requestAnimationFrame(frame);
}
go.onclick=()=>{S.started=true;intro.classList.add('off');ft=[];spent=0;play();setTimeout(()=>hint.classList.remove('off'),6200);setTimeout(()=>hint.classList.add('off'),9800);};
icon();crawl(0,false);window.PLAYER={S,jump,play,pause,overlay,size,frameAt(t){S.started=true;intro.classList.add('off');S.t=t;Film.clock=t;size();Film.frame(t,W,H);overlay(t);const u=t/Film.D;$('.fill').style.width=u*100+'%';$('.thumb').style.left=u*seek.clientWidth+'px';}};
boot().catch(e=>{console.error(e);fail('Something stopped the film from loading. Reload the page to try again.');});
}
