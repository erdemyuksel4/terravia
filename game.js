import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {MTLLoader} from 'three/addons/loaders/MTLLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';
import {initAudio,sfx,toggleMute,isMuted,setSfxVolume,setBgmVolume,setBgmMode,getBgmMode,audioStats} from './audio.js?v=10';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createDirector} from './action.js?v=4';
import {createLands,floatBalloon} from './lands.js?v=28';
import {createInvestors} from './investors.js?v=10';
import {createMoneySystem} from './money_pile.js?v=2';
import {OnlineClient,checkOnlineServer,getSavedOnlineSession,clearOnlineSession} from './net.js?v=7';
import {drawHighResTile,drawTerraviaPlaza,preloadPlotTextures} from './tiles_art.js?v=3';
import {Engine,GROUPS,LEVEL_NAMES,MAX_HOUSES,HOTEL_LEVEL,MAX_HAND_CARDS,LINE,TILE_DEFS,TEAMS,START_BONUS,TAX_RATE,BAIL_COST,RESORT_RENTS,RAID_MAX_SQUAD,RAID_MAX_DEFENSE_CLICKS,RAID_DEFENSE_STEP,formatK,rentAtLevel,calcRent,canBuyout,buyoutCost,upgradeCost,maxBuildLevel,flightPassesStart,flightPassesStartFrom,flightOptions,activeFestivalTile,eligibleFreeHouseCities,eligibleRentDoubleCities,isMonopoly,purchasable,MONOPOLY_COUNT,teamMonopolyCount,teamNetWorth,ownerKey,sameSide,orderTeamPlayers,invested,sellValue,canRaid,resolveRaid,AIRPORT,TOURISM_WIN,trBelirtme,trIyelik,trAyrilma,trYonelme,trBulunma} from './core.js?v=14';

const $=s=>document.querySelector(s);
const escHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const teamBadge=(tm,long=false)=>tm&&TEAMS[tm]?`<span class="tbadge t${tm}">${long?TEAMS[tm].name:tm}</span>`:'';
const URL_PARAMS=new URLSearchParams(location.search);
const URL_AUTO=!!URL_PARAMS.get('auto');
const URL_TEAMS=URL_PARAMS.get('teams')==='1';
const URL_SPEED=+URL_PARAMS.get('speed')||0;
const SKIP_MENU=URL_AUTO||URL_SPEED>0;

/* ========================================================= kalici ayarlar + duraklatma */
const SETTINGS_KEY='gg-settings';
const SAVE_KEY='gg-save-v2'; // yeni saat-yonu kare dizilimiyle uyumsuz eski kayitlar otomatik temizlenir
try{localStorage.removeItem('gg-save-v1')}catch(_){}
const DEFAULT_SETTINGS={sfxVol:80,bgmVol:70,speed:1,actionCam:false,poseCam:true,investorsOn:true,quality:'auto'};
function loadSettings(){
  try{
    const raw=localStorage.getItem(SETTINGS_KEY);
    if(raw){
      const p=JSON.parse(raw);
      return {
        sfxVol:Math.max(0,Math.min(100,Number(p.sfxVol??80))),
        bgmVol:Math.max(0,Math.min(100,Number(p.bgmVol??70))),
        speed:[1,1.5,2,3].includes(Number(p.speed))?Number(p.speed):1,
        actionCam:!!p.actionCam,
        poseCam:p.poseCam!==false,
        investorsOn:p.investorsOn!==false,
        quality:['auto','high','low'].includes(p.quality)?p.quality:'auto',
      };
    }
  }catch(_){}
  return {...DEFAULT_SETTINGS,actionCam:localStorage.getItem('gg-action')==='1'};
}
const settings=loadSettings();
function persistSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings))}catch(_){}}
setSfxVolume(settings.sfxVol/100);
setBgmVolume(settings.bgmVol/100);

const online={
  active:false,
  seatIndex:-1,
  code:null,
  lobby:null,
  seatsMeta:[],
  animQueue:Promise.resolve(),
  decisionAbort:null,
  pendingDecisionId:null,
  promptSeq:0,
  pendingPromptSeq:0,
  activeWaitDecisionId:null,
  movingPlayerId:null,
  net:null,
  status:'disconnected',
  profileColorIdx:0,
  nameTimer:null,
};
const getSpeed=()=>online.active?Math.min(3,settings.speed):(URL_SPEED>0?URL_SPEED:settings.speed);
let paused=false,inMenu=false,sessionId=0,winCamTarget=null,winCamAng=0;
const pauseWaiters=[];
const sessionAborts=[];
function onSessionAbort(fn){sessionAborts.push(fn);return ()=>{const i=sessionAborts.indexOf(fn);if(i>=0)sessionAborts.splice(i,1)}}
function abortSessionWaiters(){while(sessionAborts.length){const fn=sessionAborts.pop();try{fn()}catch(_){}}}
function waitIfPaused(){return paused?new Promise(r=>pauseWaiters.push(r)):Promise.resolve()}
function flushPauseWaiters(){while(pauseWaiters.length){const r=pauseWaiters.shift();r()}}

function sleep(ms){
  const sid=sessionId,spd=getSpeed();
  if(!paused&&document.hidden)return Promise.resolve();
  if(!paused&&(spd>=20||(spd>=10&&ms/spd<16))){
    return new Promise(res=>{setTimeout(()=>res(),Math.max(1,Math.round(ms/spd)))});
  }
  return new Promise(res=>{
    let elapsed=0,prev=performance.now(),done=false;
    const finish=()=>{if(done)return;done=true;unsub();document.removeEventListener('visibilitychange',onVis);res()};
    const onVis=()=>{if(document.hidden&&!paused)finish()};
    const unsub=onSessionAbort(finish);
    document.addEventListener('visibilitychange',onVis);
    (function tick(now){
      if(done||sid!==sessionId){finish();return}
      const dt=now-prev;prev=now;
      if(!paused)elapsed+=dt*getSpeed();
      if(elapsed>=ms){finish();return}
      requestAnimationFrame(tick);
    })(prev);
  });
}
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
const money=formatK;
function tween(ms,fn){
  const sid=sessionId,spd=getSpeed();
  if(!paused&&document.hidden){fn(1);return Promise.resolve()}
  if(!paused&&(spd>=20||(spd>=10&&ms/spd<18))){
    fn(1);return new Promise(res=>setTimeout(res,Math.max(1,Math.round(ms/spd))));
  }
  return new Promise(res=>{
    let elapsed=0,prev=performance.now(),done=false;
    const finish=snap=>{if(done)return;done=true;unsub();document.removeEventListener('visibilitychange',onVis);if(snap)fn(1);res()};
    const onVis=()=>{if(document.hidden&&!paused)finish(true)};
    const unsub=onSessionAbort(()=>finish(false));
    document.addEventListener('visibilitychange',onVis);
    (function f(n){
      if(done||sid!==sessionId){finish(false);return}
      const dt=n-prev;prev=n;
      if(!paused)elapsed+=dt*getSpeed();
      const k=Math.max(0,Math.min(1,elapsed/Math.max(1,ms)));
      fn(k);
      if(k<1)requestAnimationFrame(f);else finish(false);
    })(prev);
  });
}

/* ===================================================================== yukleme */
const manager=new THREE.LoadingManager();
let maxLoadPct=0;
manager.onProgress=(u,i,n)=>{
  const pct=Math.max(maxLoadPct,Math.min(100,Math.round(i/Math.max(1,n)*100)));
  maxLoadPct=pct;
  const b=$('#loadbar'),t=$('#loadtxt');
  if(b)b.style.width=pct+'%';
  if(t)t.textContent=`Modeller yükleniyor… %${pct} (${i}/${n})`;
};
const BASE='assets/models/';
const objCache=new Map();
const mtlCache=new Map();
const SHARED_MTL=n=>/^(monument_|fountain|trees|garage|street_lamp|tall_trees|hotel_landmark)/.test(n)?'colormap':n;
function loadMTL(mtlName){
  if(mtlCache.has(mtlName))return mtlCache.get(mtlName);
  const p=new Promise(res=>{
    let tries=0;
    const go=()=>{
      new MTLLoader(manager).setPath(BASE).load(mtlName+'.mtl',mats=>{
        mats.preload();res(mats);
      },undefined,()=>{
        if(++tries<3)setTimeout(go,220*tries);
        else{mtlCache.delete(mtlName);res(null)}
      });
    };
    go();
  });
  mtlCache.set(mtlName,p);return p;
}
function loadOBJ(name){
  if(objCache.has(name))return objCache.get(name);
  const p=(async()=>{
    const mats=await loadMTL(SHARED_MTL(name));
    for(let attempt=0;attempt<3;attempt++){
      const o=await new Promise(res=>{
        const loader=new OBJLoader(manager).setPath(BASE);
        if(mats)loader.setMaterials(mats);
        loader.load(name+'.obj',obj=>{standardize(obj);res(obj)},undefined,()=>res(null));
      });
      if(o)return o;
      await new Promise(r=>setTimeout(r,240*(attempt+1)));
    }
    objCache.delete(name); // basarisiz sonucu kalici onbellekleme
    return null;
  })();
  objCache.set(name,p);return p;
}
function standardize(o){
  o.traverse(m=>{
    if(!m.isMesh)return;
    m.castShadow=m.receiveShadow=true;
    const conv=mt=>{
      const s=new THREE.MeshStandardMaterial({color:mt.color?mt.color.clone():0xffffff,roughness:.55,metalness:mt.name&&/gold|metal|brass/i.test(mt.name)?.7:.05,map:mt.map||null,side:THREE.DoubleSide});
      if(mt.map)mt.map.colorSpace=THREE.SRGBColorSpace;
      if(mt.name&&/glass/i.test(mt.name)){s.transparent=true;s.opacity=.55;s.roughness=.1}
      s.name=mt.name;return s};
    m.material=Array.isArray(m.material)?m.material.map(conv):conv(m.material);
  });
}
async function getModel(name){const o=await loadOBJ(name);return o?o.clone():null}

/* ==================================================================== oyuncular */
const COLOR_PALETTE=[
  {id:'red',   name:'Kırmızı', hex:'#e5484d', tex:'red'},
  {id:'blue',  name:'Mavi',    hex:'#3b82f6', tex:'blue'},
  {id:'gold',  name:'Altın',   hex:'#f5b83d', tex:'gold'},
  {id:'green', name:'Yeşil',   hex:'#30a46c', tex:'green'},
  {id:'purple',name:'Mor',     hex:'#8b5cf6', tex:'purple'},
  {id:'orange',name:'Turuncu', hex:'#f2772e', tex:'orange'},
];
const PLAYERS=[
  {name:'Ahmet',tag:'Vezir',color:'#e5484d',tex:'red',isBot:false},
  {name:'Bora',tag:'At',color:'#3b82f6',tex:'blue',isBot:true},
  {name:'Ceren',tag:'Fil',color:'#f5b83d',tex:'gold',isBot:true},
  {name:'Deniz',tag:'Kale',color:'#30a46c',tex:'green',isBot:true},
];
const DEFAULT_CONFIG=()=>({
  players:PLAYERS.map((p,i)=>({name:p.name,color:p.color,tex:p.tex,isBot:p.isBot,team:URL_TEAMS?(i%2===0?'A':'B'):null})),
  teamMode:URL_TEAMS,
  difficulty:'normal',
  maxTurns:0,
  mode:URL_PARAMS.get('mode')||'classic',
});

/* ======================================================================= sahne */
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
const MAX_ANISO=Math.min(16,renderer.capabilities.getMaxAnisotropy?.()||8);
// Kalite kademesi + piksel butcesi (~2560x1440 esdegeri ust sinir: tam ekranda/F11'de akici performans, yazilar jilet gibi)
const MAX_RENDER_PIXELS=2560*1440;
let autoTier=0,activeTier=0,lastDpr=0,fpsEma=16.6,slowAccum=0;
function getTargetDpr(){
  const dpr=Math.max(1,window.devicePixelRatio||1);
  const maxCap=settings.quality==='low'?1.25:2;
  const budget=Math.sqrt(MAX_RENDER_PIXELS/Math.max(1,innerWidth*innerHeight));
  const capped=Math.max(1,Math.min(maxCap,budget));
  if(settings.quality==='auto'&&activeTier>=3)return 1;
  return Math.min(dpr,capped);
}
function applyRendererTier(){
  const tier=settings.quality==='high'?0:(settings.quality==='low'?2:autoTier);
  activeTier=tier;
  const wantShadow=tier<=1;
  const wantMap=tier===0?2048:1024;
  if(renderer.shadowMap.enabled!==wantShadow){
    renderer.shadowMap.enabled=wantShadow;
    sun.castShadow=wantShadow;
    renderer.shadowMap.needsUpdate=true;
    scene.traverse(o=>{if(o.isMesh&&o.material)for(const mt of [].concat(o.material))if(mt)mt.needsUpdate=true});
  }
  if(wantShadow&&(sun.shadow.mapSize.width!==wantMap||sun.shadow.mapSize.height!==wantMap)){
    sun.shadow.mapSize.set(wantMap,wantMap);
    if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
    renderer.shadowMap.needsUpdate=true;
  }
  const targetDpr=getTargetDpr();
  if(Math.abs(targetDpr-lastDpr)>.01){
    lastDpr=targetDpr;
    renderer.setPixelRatio(targetDpr);
    renderer.setSize(innerWidth,innerHeight);
  }
  const qTag=tier>=2?'low':'high';
  lands?.setQuality?.(qTag);
  investors?.setQuality?.(qTag);
  moneySys?.setQuality?.(qTag);
  const qNote=$('#setQualNote');
  if(qNote){
    const tierDesc=['2048 gölge · tam netlik','1024 gölge · tam netlik','gölgesiz · tam netlik','gölgesiz · 1× ölçek'][tier]||'';
    qNote.textContent=settings.quality==='auto'
      ?`Otomatik (aktif: ${tierDesc})`
      :(settings.quality==='high'?'Yüksek: 2048 gölge ve tam çözünürlük':'Düşük: gölgesiz akıcı mod, net yazılar korunur');
  }
}
renderer.setPixelRatio(getTargetDpr());lastDpr=getTargetDpr();renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
$('#stage').appendChild(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color('#e6d3ad'); // Karton masa arka plani
const camera=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,1,200);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.maxPolarAngle=1.38;controls.minDistance=8;controls.maxDistance=112;controls.enablePan=false;
scene.add(new THREE.HemisphereLight('#dfeaff','#2a3350',1.15));
const sun=new THREE.DirectionalLight('#fff3dc',2.5);sun.position.set(-12,24,14);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-16.5,right:16.5,top:16.5,bottom:-16.5,near:1,far:68});sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;sun.shadow.radius=2;
scene.add(sun);
const ground=new THREE.Mesh(new THREE.CircleGeometry(90,64),new THREE.MeshStandardMaterial({color:'#f0dfba',roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-.35;ground.receiveShadow=true;scene.add(ground);

/* ================================================================ tahta olculeri */
const CORNER=3.2,PER=LINE-1,CW=11.6/PER,TL=2.4,SIDE=2*CORNER+PER*CW,HALF=SIDE/2,TOPY=.1;
// Saat yonunde dizilim: Baslangic (0) sol altta, ilk hamle sol kenardan YUKARI (-z), sonra ust (+x), sag (+z), alt (-x)
function slotXZ(i){
  const side=Math.floor(i/LINE),s=i%LINE,co=CORNER/2;let x,z;
  if(side===0){
    if(s===0){x=-HALF+co;z=HALF-co}
    else{x=-HALF+TL/2;z=HALF-CORNER-(s-.5)*CW}
  }else if(side===1){
    if(s===0){x=-HALF+co;z=-HALF+co}
    else{x=-HALF+CORNER+(s-.5)*CW;z=-HALF+TL/2}
  }else if(side===2){
    if(s===0){x=HALF-co;z=-HALF+co}
    else{x=HALF-TL/2;z=-HALF+CORNER+(s-.5)*CW}
  }else{
    if(s===0){x=HALF-co;z=HALF-co}
    else{x=HALF-CORNER-(s-.5)*CW;z=HALF-TL/2}
  }
  return new THREE.Vector3(x,0,z);
}
const ROT=[Math.PI/2,0,-Math.PI/2,Math.PI]; // yerel +z = tahta merkezine (isim seridi ic kenarda!)
const isCorner=i=>i%LINE===0;
const tileRot=i=>isCorner(i)?Math.PI:ROT[Math.floor(i/LINE)]; // koseler kameradan daima duz okunur

/* ====================================================================== motor */
const MODE=URL_PARAMS.get('mode')||'classic';
let currentConfig=DEFAULT_CONFIG();
let E=new Engine(PLAYERS.map(p=>({name:p.name,color:p.color,isBot:p.isBot,origIsBot:p.isBot})),{},MODE);
let P=E.players;P.forEach((p,i)=>{p.tex=PLAYERS[i].tex});
let spectate=false;

/* ============================================================ kare dokulari */
await document.fonts.load('700 40px TourFont');await document.fonts.load('800 30px Fraunces').catch(()=>{});
function rr(x,a,b,w,h,r){x.beginPath();x.roundRect(a,b,w,h,r);x.closePath()}
function canvasTex(c){const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=MAX_ANISO;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;return t}
function fitText(x,txt,maxW,start,font,minS=16){let s=start;do{x.font=`700 ${s}px ${font}`;s-=2}while(x.measureText(txt).width>maxW&&s>minS);return s+2}
function splitTitle(txt){
  const u=txt.toUpperCase();
  if(u.length<=10||!u.includes(' '))return [u];
  const parts=u.split(' ');
  if(parts.length===2)return parts;
  return [parts[0],parts.slice(1).join(' ')];
}
function drawOutlinedText(x,txt,cx,cy,strokeW=10,fill='#ffffff',stroke='#1c130d'){
  x.lineJoin='round';x.miterLimit=2;
  x.lineWidth=strokeW;x.strokeStyle=stroke;x.strokeText(txt,cx,cy);
  x.fillStyle=fill;x.fillText(txt,cx,cy);
}
function drawCornerIcon(x,type,W,H){
  const cx=W/2,cy=H/2+18;
  x.save();
  x.strokeStyle='#231812';x.fillStyle='#fff9eb';x.lineWidth=14;x.lineJoin='round';x.lineCap='round';
  if(type==='Start'){
    // Sade ileri ok ikonu
    const sy=cy+28;
    x.beginPath();
    x.moveTo(cx-125,sy-34);x.lineTo(cx+18,sy-34);x.lineTo(cx+18,sy-90);
    x.lineTo(cx+138,sy);x.lineTo(cx+18,sy+90);x.lineTo(cx+18,sy+34);
    x.lineTo(cx-125,sy+34);x.closePath();
    x.fill();x.stroke();
  }else if(type==='IslandPrison'){
    // Sade ada + palmiye silueti
    x.fillStyle='#f4d48c';
    x.beginPath();x.ellipse(cx,cy+72,132,46,0,Math.PI,0,false);x.closePath();x.fill();x.stroke();
    x.fillStyle='#8c5a32';
    x.beginPath();x.moveTo(cx-12,cy+52);x.quadraticCurveTo(cx-4,cy-18,cx+14,cy-68);x.lineTo(cx+32,cy-62);x.quadraticCurveTo(cx+16,cy-12,cx+12,cy+52);x.closePath();x.fill();x.stroke();
    x.fillStyle='#2f855a';
    for(const ang of [-2.55,-1.85,-1.05,-0.35,0.25]){
      x.save();x.translate(cx+22,cy-66);x.rotate(ang);
      x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(46,-28,96,-4);x.quadraticCurveTo(48,14,0,0);x.closePath();
      x.fill();x.stroke();x.restore();
    }
  }else if(type==='WorldChampionship'){
    // Sade 5 koseli festival yildizi
    x.fillStyle='#fff7d6';
    x.beginPath();
    for(let k=0;k<10;k++){
      const r=k%2===0?112:50,a=-Math.PI/2+k*Math.PI/5;
      const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;
      if(k===0)x.moveTo(px,py);else x.lineTo(px,py);
    }
    x.closePath();x.fill();x.stroke();
  }else if(type==='Airport'){
    // Sade pist isareti (3B ucak ustunde duruyor)
    x.fillStyle='rgba(35,24,18,.18)';
    rr(x,cx-150,cy-38,300,76,18);x.fill();x.stroke();
    x.fillStyle='#fff9eb';
    for(let k=-2;k<=2;k++)x.fillRect(cx+k*52-14,cy-7,28,14);
  }
  x.restore();
}
function drawTileCanvas(t){
  drawHighResTile(t,{E,P,GROUPS,TEAMS,START_BONUS,TAX_RATE,formatK,calcRent,isMonopoly,purchasable,isCorner});
}
function tileTexSig(t){
  if(!purchasable(t.def))return 'static';
  const st=E?.board?.tiles?.[t.i];
  if(!st||st.owner===null)return 'unowned';
  const ow=P[st.owner-1];
  const rent=calcRent(E.board,st);
  const mono=t.def.type==='City'&&st.level===0&&isMonopoly(E.board,t.def.group)?1:0;
  return `${st.owner}|${ow?.color||''}|${E.teamMode?(ow?.team||''):''}|${st.level}|${st.festival}|${st.bonusMult||1}|${rent}|${mono}`;
}
function refreshTileTexture(t,force=false){
  const sig=tileTexSig(t);
  if(!force&&t.texSig===sig)return;
  t.texSig=sig;
  drawTileCanvas(t);
  t.tex.needsUpdate=true;
}
function refreshAllTileTextures(force=false){
  for(const t of tiles)refreshTileTexture(t,force);
}
const mat=(c,r=.6,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});

/* ============================================================== tahta kurulumu */
const world=new THREE.Group();scene.add(world);
// masa
{
  const frame=new THREE.Mesh(new THREE.BoxGeometry(SIDE+.8,.32,SIDE+.8),mat('#3d4350',.4));frame.position.y=-.2;frame.receiveShadow=frame.castShadow=true;world.add(frame);
  const bevel=new THREE.Mesh(new THREE.BoxGeometry(SIDE+.08,.33,SIDE+.08),mat('#e0c78a',.3,.5));bevel.position.y=-.18;world.add(bevel);
}
/* ------------------------------------------- orta alan: dort oyuncu bolgesi */
const INNER=SIDE-2*TL+.04;
const QUAD=[[-1,1],[1,1],[1,-1],[-1,-1]]; // oyuncu sirasiyla: on-sol, on-sag, arka-sag, arka-sol (+z kamera tarafi)
const U0=.3,U1=5.75;
{
  const bed=new THREE.Mesh(new THREE.BoxGeometry(INNER,.1,INNER),mat('#2f6f84',.9));bed.position.y=TOPY-.25;bed.receiveShadow=true;world.add(bed);
}

const tiles=[]; // {i,def,group,top,border,w,l,texCanvas,tex,texSig,house,slab,aura,state}
for(let i=0;i<TILE_DEFS.length;i++){
  const def=TILE_DEFS[i],corner=isCorner(i),w=corner?CORNER:CW,l=corner?CORNER:TL;
  const g=new THREE.Group();g.position.copy(slotXZ(i));g.rotation.y=tileRot(i);world.add(g);
  const border=new THREE.Mesh(new THREE.BoxGeometry(w-.03,.21,l-.03),mat('#2d251e',.65));border.position.y=0;border.castShadow=false;border.receiveShadow=true;g.add(border);
  const texCanvas=document.createElement('canvas');
  texCanvas.width=corner?1024:704;texCanvas.height=1024;
  const tex=canvasTex(texCanvas);
  const top=new THREE.Mesh(new THREE.PlaneGeometry(w-.08,l-.08).rotateX(-Math.PI/2).rotateY(Math.PI),new THREE.MeshStandardMaterial({map:tex,roughness:.78,metalness:.02}));
  top.position.y=TOPY+.008;top.receiveShadow=true;top.userData.tile=i;g.add(top);
  const t={i,def,group:g,top,border,w,l,texCanvas,tex,texSig:'',house:null,slab:null,aura:null,state:{owner:null,level:0,festival:1}};
  refreshTileTexture(t,true);
  tiles.push(t);
}
const tileTops=tiles.map(t=>t.top);

/* ------------------------------------------------------- anitlar (yalnizca orta adalar icin) ve havalimani ucagi */
function procMonument(kind,color){
  const g=new THREE.Group(),S=2;
  const box=(w,h,d,y,c,z=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w*S,h*S,d*S),mat(c,.5));m.position.set(0,y*S,z*S);m.castShadow=true;g.add(m);return m};
  if(kind==='bigben'){
    box(.18,.32,.18,.16,'#d9cfb8');box(.22,.08,.22,.34,'#d9cfb8');
    const f=new THREE.Mesh(new THREE.CylinderGeometry(.09*S/2*1.0,.09*S/2,.01,24).rotateX(Math.PI/2),mat('#fff',.3));f.position.set(0,.34*S,.112*S);g.add(f);
    const sp=new THREE.Mesh(new THREE.ConeGeometry(.20*S/Math.SQRT2,.18*S,4),mat('#576170',.5));sp.rotation.y=Math.PI/4;sp.position.y=(.38+.09)*S;sp.castShadow=true;g.add(sp);
  }else{
    box(.28,.04,.28,.02,'#e0dbd1');box(.20,.18,.20,.13,'#e0dbd1');
    const d=new THREE.Mesh(new THREE.SphereGeometry(.5,24,16),mat(color,.4));d.scale.set(.22*S,.14*S,.22*S);d.position.y=.26*S;d.castShadow=true;g.add(d);
  }
  return g;
}
const MONUMENT={"Xi'an":'xian','Şanghay':'sanghay','Pekin':'pekin','Tokyo':'tokyo','Gize':'kahire','Roma':'roma','Paris':'paris','Londra':'londra','New York':'new_york','Kapadokya':'kapadokya','İstanbul':'istanbul',
  'Kyoto':'kyoto','Luksor':'luksor','Pisa':'pisa','Venedik':'venedik','Mont Saint-Michel':'mont_saint_michel','Salisbury':'salisbury','San Francisco':'san_francisco','Efes':'efes'};
const RESORT_THUMB={Bali:'bali',Santorini:'santorini',Antalya:'antalya',Maldivler:'maldivler'};
const thumbFor=def=>{
  if(!def)return null;
  const k=def.type==='SpecialCity'?RESORT_THUMB[def.name]:MONUMENT[def.name];
  return k?`assets/monuments/${k}.png`:null;
};
async function monumentFor(def){
  const key=MONUMENT[def.name];
  if(key){const m=await getModel(`monument_${key}`);if(m){m.scale.setScalar(.40);return m}}
  return procMonument('classic',GROUPS[def.group]?.c||'#d8cbb0');
}
const plane={o:null,home:null,busy:false,next:performance.now()+20000};
const CORNER_MODEL={Start:'kose_baslangic',IslandPrison:'kose_ada',WorldChampionship:'kose_festival',Airport:'kose_havalimani'};
const spinners=[],cornerModels=[];
async function buildCorner(t){
  const m=await getModel('monument_'+CORNER_MODEL[t.def.type]);if(!m)return;
  const tp=t.group.position;
  // Kose diorama modelleri yazilari ve on piyon seridini kapatmayacak olcude yerlesir
  const sc={Start:.68,IslandPrison:.76,WorldChampionship:.76,Airport:.74}[t.def.type]||.76;
  const ox={Start:.34,IslandPrison:0,WorldChampionship:0,Airport:.06}[t.def.type]||0;
  const oz={Start:.10,IslandPrison:-.42,WorldChampionship:-.44,Airport:-.62}[t.def.type]||-.36;
  m.scale.setScalar(sc);
  if(t.def.type==='Start')m.rotation.y=Math.PI/2; // Baslangic takisi ve oku saat yonunde YUKARI (-z) bakar!
  m.position.set(tp.x+ox,TOPY+.01,tp.z+oz);
  world.add(m);cornerModels.push(m);
  m.traverse(o=>{
    const axis=/donme_dolap/i.test(o.name)?'z':/radar/i.test(o.name)?'y':null;if(!axis||!o.isMesh)return;
    o.geometry=o.geometry.clone();o.geometry.computeBoundingBox();const c=o.geometry.boundingBox.getCenter(new THREE.Vector3());
    o.geometry.translate(-c.x,-c.y,-c.z);o.position.copy(c);spinners.push({o,axis,speed:axis==='z'?.45:1.8});
  });
}
// Orta adalar icin 19 sehir simgesi + 4 kose diorama modeli + havalimani ucagi (sag-alt kose, sola -x kalkis)
const specialJobs=[
  ...Object.values(MONUMENT).map(k=>loadOBJ(`monument_${k}`)),
  ...tiles.filter(t=>CORNER_MODEL[t.def.type]).map(t=>buildCorner(t)),
  (async()=>{
    const ap=tiles[AIRPORT];
    const pl=await getModel('monument_ucak');
    if(pl&&ap){
      pl.scale.setScalar(.86);
      plane.o=pl;
      plane.home=new THREE.Vector3(ap.group.position.x+.58,TOPY+.03,ap.group.position.z+.16);
      pl.position.copy(plane.home);
      pl.rotation.y=Math.PI; // pistten sola (-x) tahta icine bakar
      world.add(pl);
    }
  })(),
];

/* --------------------------------------------------------------------- piyonlar */
const pawnTex={};
const tl=new THREE.TextureLoader(manager);
for(const c of ['red','blue','gold','green','hair']){pawnTex[c]=tl.load(`assets/tex/pawn_${c}.${c==='hair'?'png':'jpg'}`);pawnTex[c].colorSpace=THREE.SRGBColorSpace;pawnTex[c].flipY=false;pawnTex[c].anisotropy=8}
function getPawnTexture(texKey,hexColor){
  if(pawnTex[texKey])return pawnTex[texKey];
  // Ek renkler (Mor/Turuncu) icin mavi dokudaki takim elbise piksellerini hedef renge boya
  const srcImg=pawnTex.blue?.image;
  if(srcImg&&srcImg.width){
    const cv=document.createElement('canvas');
    cv.width=Math.min(512,srcImg.width);cv.height=Math.min(512,srcImg.height);
    const ctx2=cv.getContext('2d');ctx2.drawImage(srcImg,0,0,cv.width,cv.height);
    const id=ctx2.getImageData(0,0,cv.width,cv.height),d=id.data;
    const tc=new THREE.Color(hexColor||'#8b5cf6');
    const tr=tc.r*255,tg=tc.g*255,tb=tc.b*255;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2];
      // Mavi takim elbise pikselleri (ten rengi/beyaz gomlek korunur)
      if(b>r+18&&b>g+8){
        const lum=(0.299*r+0.587*g+0.114*b)/130;
        d[i]=Math.min(255,Math.round(tr*lum));
        d[i+1]=Math.min(255,Math.round(tg*lum));
        d[i+2]=Math.min(255,Math.round(tb*lum));
      }
    }
    ctx2.putImageData(id,0,0);
    const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=8;
    pawnTex[texKey]=t;return t;
  }
  return pawnTex.gold;
}
const pawnGltf=await new Promise(res=>new GLTFLoader(manager).setPath(BASE).load('pawn.glb',res,undefined,()=>res(null)));
const pawnProto=pawnGltf?.scene;
function makePawn(p){
  let root=new THREE.Group();
  const bodyTex=getPawnTexture(p.tex,p.color);
  if(pawnProto){
    const m=skClone(pawnProto);
    m.traverse(o=>{
      if(!o.isMesh&&!o.isSkinnedMesh)return;o.castShadow=true;o.frustumCulled=false;
      const arr=Array.isArray(o.material)?o.material:[o.material];
      const out=arr.map(mt=>{
        const n=(mt.name||'').toLowerCase();const hair=/hair/.test(n);
        const s=new THREE.MeshStandardMaterial({roughness:.6,metalness:.0,side:THREE.DoubleSide});
        if(/body|ch33|suit|skin|cloth/.test(n)||!hair){s.map=bodyTex}
        if(hair){s.map=pawnTex.hair;s.transparent=false;s.alphaTest=.4}
        return s});
      o.material=Array.isArray(o.material)?out:out[0];
    });
    // skinned mesh kutusu yanlis olctugu icin boy kemiklerden; GLB'de ayaklar zaten Y=0
    m.updateMatrixWorld(true);let top=0;const v=new THREE.Vector3();
    m.traverse(o=>{if(o.isBone)top=Math.max(top,o.getWorldPosition(v).y)});
    if(top>0)m.scale.multiplyScalar(1.55/top);
    root.add(m);
    const mixer=new THREE.AnimationMixer(m),acts={};
    for(const c of pawnGltf.animations)acts[c.name]=mixer.clipAction(c);
    p.anim={mixer,acts,cur:null,hold:false};
    mixer.addEventListener('finished',()=>{if(!p.anim.hold)play(p,'Idle')});
  }else{
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(.25,.7,6,16),mat(p.color,.4));body.position.y=.65;body.castShadow=true;root.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.22,20,16),mat('#f0c9a4'));head.position.y=1.3;root.add(head);
  }
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.4,.04,10,32).rotateX(Math.PI/2),mat(p.color,.3,.2));ring.position.y=.05;root.add(ring);
  return root;
}
// iskelet klipleri: Idle, Walk, Hop, Roll_Dice, Celebrate, Sad, Bankrupt
function play(p,name,{once=false,hold=false,speed=1,fade=.15}={}){
  const a=p.anim,next=a?.acts[name];if(!next)return;
  if(a.cur===next&&!once)return;
  a.hold=hold;next.reset();next.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);
  next.clampWhenFinished=once;next.timeScale=speed;
  if(a.cur&&a.cur!==next)next.crossFadeFrom(a.cur,fade,false);
  next.play();a.cur=next;
}
function pawnSlot(p,i){
  const corner=isCorner(i),sx=.34,sz=.5,k=p.id-1,cnt=Math.max(1,P.length);
  if(corner){const c=tiles[i].group.position;return new THREE.Vector3(c.x+(k-(cnt-1)/2)*.64,TOPY,c.z+1.05+(k%2)*.22)} // kose sahnesinin on seridi
  const lx=(k%2?1:-1)*sx,lz=(k<2?-1:1)*sz;
  const t=tiles[i].group;const v=new THREE.Vector3(lx,0,lz).applyAxisAngle(new THREE.Vector3(0,1,0),t.rotation.y);
  return new THREE.Vector3(t.position.x+v.x,TOPY,t.position.z+v.z);
}
function spawnPawns(){
  for(const p of P){
    p.mesh=makePawn(p);p.mesh.position.copy(pawnSlot(p,p.pos));p.mesh.visible=!p.bankrupt;
    scene.add(p.mesh);p.vis=p.pos;play(p,'Idle');p.anim?.mixer.update(p.id*.7);
  }
}

async function hopTo(p,to,arc=.45,ms=300,spin=true){
  if(!p?.mesh)return;
  const walk=arc===0;if(walk)play(p,'Walk');else play(p,'Hop',{once:true,speed:450/ms,fade:.05});
  const a=p.mesh.position.clone(),b=pawnSlot(p,to);
  if(spin){const yaw=Math.atan2(b.x-a.x,b.z-a.z);p.mesh.rotation.y=yaw}
  sfx('pawnHop');
  await tween(ms,k=>{if(!p.mesh)return;p.mesh.position.lerpVectors(a,b,ease(k));p.mesh.position.y=TOPY+Math.sin(k*Math.PI)*arc});
  if(!p.mesh)return;
  p.mesh.position.y=TOPY;p.vis=to;
  sfx('pawnLand');if(arc<1)ring(p.mesh.position,p.color);
}

/* -------------------------------------------------- bina / sahiplik gorunumu */
const dropBounce=(o,final)=>tween(650,k=>{const y=1.8*(1-k*k),b=Math.abs(Math.sin(k*Math.PI*3))*.25*(1-k);o.position.y=TOPY+.04+Math.max(0,y*(1-k))+b;o.scale.setScalar(final*(.6+.4*Math.min(1,k*2)))});

/* -------------------------------------------------- InstancedMesh bina havuzu (town_buildings.glb) */
const _instDummy=new THREE.Object3D(),_instPos=new THREE.Vector3(),_instQuat=new THREE.Quaternion(),_instScale=new THREE.Vector3();
const _tmpAccCol=new THREE.Color(),_tmpHsl={};
function accentColorFor(hex){
  _tmpAccCol.set(hex||'#d6452a');
  _tmpAccCol.getHSL(_tmpHsl);
  // Boyali zeminle kaybolmamasi icin cati/panjur/bayrak tonunu belirgin ama canli sekilde koyulastir
  return new THREE.Color().setHSL(_tmpHsl.h,Math.min(.96,_tmpHsl.s*1.08),Math.max(.22,_tmpHsl.l*.6));
}
const bldGltf=await new Promise(res=>new GLTFLoader(manager).setPath(BASE).load('town_buildings.glb?v=1',res,undefined,()=>res(null)));
function extractParts(rootObj){
  if(!rootObj)return null;
  const parts=[];
  rootObj.updateMatrixWorld(true);
  rootObj.traverse(o=>{
    if(!o.isMesh||!o.geometry)return;
    const nm=(o.material?.name||'').toLowerCase();
    const m=o.material.clone();
    m.side=THREE.FrontSide;
    if(nm==='accent'){m.color.set('#ffffff');m.roughness=.46}
    else if(nm==='window'){m.roughness=.24}
    parts.push({geo:o.geometry,mat:m,isAccent:nm==='accent',cast:nm==='wall'||nm==='stone'||nm==='accent'});
  });
  return parts.length?parts:null;
}
function createBuildingPool(gltf){
  const houseParts=extractParts(gltf?.scene?.getObjectByName('House'));
  const hotelParts=extractParts(gltf?.scene?.getObjectByName('Hotel'));
  if(!houseParts||!hotelParts)return {ready:false,setTile:()=>{},clearTile:()=>{},clearAllTiles:()=>{},addIsland:()=>null,removeIsland:()=>{},update:()=>{},counts:()=>({houses:0,hotels:0})};

  const MAX_H=200,MAX_HT=28;
  const makeMeshes=(parts,cap)=>parts.map(pt=>{
    const im=new THREE.InstancedMesh(pt.geo,pt.mat,cap);
    im.count=0;im.castShadow=pt.cast;im.receiveShadow=true;im.frustumCulled=false;
    world.add(im);
    return {im,isAccent:pt.isAccent};
  });
  const houseMeshes=makeMeshes(houseParts,MAX_H);
  const hotelMeshes=makeMeshes(hotelParts,MAX_HT);
  // Kare uzerindeki binalarin altinda arsa turune uyumlu ince temel/oturma tabani (cimen ustunde bej kutu durmaz)
  const PAD_COLORS={
    England:new THREE.Color('#476233'),Japan:new THREE.Color('#526e3a'),France:new THREE.Color('#566d40'),Turkey:new THREE.Color('#667441'),
    China:new THREE.Color('#a49c8d'),Italy:new THREE.Color('#b0a18c'),USA:new THREE.Color('#959ca3'),Egypt:new THREE.Color('#b69c72'),
  };
  const PAD_DEF=new THREE.Color('#8e897c');
  const pads=new THREE.InstancedMesh(new THREE.BoxGeometry(1.06,.022,.88).translate(.02,.011,0),new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.94}),MAX_H);
  pads.count=0;pads.receiveShadow=true;pads.frustumCulled=false;world.add(pads);

  const tileItems=new Map(); // tileIndex -> [{kind,pos,quat,baseScale,color,animStart,animDur}]
  const islandItems=new Map(); // id -> {pos,quat,baseScale,color,visible,animStart,animDur}
  let nextIslandId=1,dirty=false;

  function flushList(meshes,items,now){
    let animating=false,idx=0;
    const cap=meshes[0].im.instanceMatrix.count;
    for(const it of items){
      if(it.visible===false||idx>=cap)continue;
      let sc=it.baseScale;
      if(it.animStart>0){
        const k=Math.min(1,(now-it.animStart)/Math.max(1,it.animDur));
        if(k<1){
          animating=true;
          sc=it.baseScale*Math.max(.01,(1-Math.pow(1-k,3))*(1+Math.sin(k*Math.PI)*.18));
        }else{
          it.animStart=0;
        }
      }
      _instDummy.position.copy(it.pos);
      _instDummy.quaternion.copy(it.quat);
      _instDummy.scale.setScalar(sc);
      _instDummy.updateMatrix();
      for(const mm of meshes){
        mm.im.setMatrixAt(idx,_instDummy.matrix);
        if(mm.isAccent)mm.im.setColorAt(idx,it.color);
      }
      idx++;
    }
    for(const mm of meshes){
      mm.im.count=idx;
      mm.im.instanceMatrix.needsUpdate=true;
      if(mm.isAccent&&mm.im.instanceColor)mm.im.instanceColor.needsUpdate=true;
    }
    return animating;
  }

  function update(now=performance.now()){
    if(!dirty&&!hasAnim())return;
    const houses=[],hotels=[];
    for(const arr of tileItems.values()){
      for(const it of arr){if(it.kind==='hotel')hotels.push(it);else houses.push(it)}
    }
    for(const it of islandItems.values())houses.push(it);
    const a1=flushList(houseMeshes,houses,now);
    const a2=flushList(hotelMeshes,hotels,now);
    let n=0;
    for(const arr of tileItems.values())for(const it of arr){
      if(n>=MAX_H)break;
      const hot=it.kind==='hotel';
      _instDummy.position.copy(it.pos);_instDummy.quaternion.copy(it.quat);
      _instDummy.scale.set(it.baseScale*(hot?1.72:1),it.baseScale,it.baseScale*(hot?1.46:1));
      _instDummy.updateMatrix();
      pads.setMatrixAt(n,_instDummy.matrix);
      pads.setColorAt(n,it.padColor||PAD_DEF);
      n++;
    }
    pads.count=n;pads.instanceMatrix.needsUpdate=true;
    if(pads.instanceColor)pads.instanceColor.needsUpdate=true;
    dirty=a1||a2;
  }
  function hasAnim(){
    for(const arr of tileItems.values())for(const it of arr)if(it.animStart>0)return true;
    for(const it of islandItems.values())if(it.animStart>0)return true;
    return false;
  }

  return {
    ready:true,
    setTile(t,ownerColor,lv,animate){
      tileItems.delete(t.i);
      if(!ownerColor||lv<1){dirty=true;return}
      const col=accentColorFor(ownerColor);
      const now=animate&&getSpeed()<15?performance.now():0;
      const dur=Math.max(140,Math.round(420/Math.max(1,getSpeed())));
      const arr=[];
      t.group.updateMatrixWorld(true);
      const tQuat=new THREE.Quaternion();
      t.group.getWorldQuaternion(tQuat);
      // on cephe tahtanin disina (oyuncuya) baksin, hafif yan donuk olsun ki duvar da gorunsun
      tQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI+.42));
      const padColor=PAD_COLORS[t.def?.group]||PAD_DEF;
      const put=(kind,x,z,baseScale)=>arr.push({kind,pos:new THREE.Vector3(x,TOPY+.012,z).applyMatrix4(t.group.matrixWorld),quat:tQuat.clone(),baseScale,color:col,padColor,animStart:now,animDur:dur,visible:true});
      if(lv>=HOTEL_LEVEL)put('hotel',0,-.55,.60);
      else{
        // 2x2 yerlesim: sayisi uzaktan da okunsun
        const spots=[[[0,-.55]],[[-.37,-.55],[.37,-.55]],[[-.37,-.30],[.37,-.30],[0,-.82]],[[-.37,-.30],[.37,-.30],[-.37,-.82],[.37,-.82]]][lv-1];
        for(const [x,z] of spots)put('house',x,z,lv===1?.68:.53);
      }
      tileItems.set(t.i,arr);
      dirty=true;
    },
    clearTile(i){if(tileItems.delete(i))dirty=true},
    clearAllTiles(){if(tileItems.size){tileItems.clear();dirty=true}},
    addIsland(pos,rotY,colorHex,animate){
      const id=nextIslandId++;
      const quat=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rotY);
      const it={
        pos:pos.clone(),quat,baseScale:.20,color:accentColorFor(colorHex),visible:true,
        animStart:animate&&getSpeed()<15?performance.now():0,animDur:400,
      };
      islandItems.set(id,it);dirty=true;
      return {
        id,
        sync:(newPos,vis)=>{it.pos.copy(newPos);it.visible=vis;dirty=true},
      };
    },
    removeIsland(id){if(islandItems.delete(id))dirty=true},
    update,
    counts:()=>({houses:houseMeshes[0].im.count,hotels:hotelMeshes[0].im.count}),
  };
}
const buildingPool=createBuildingPool(bldGltf);

/* ------------------------------------------------- oyuncu topraklari (lands.js) */
let investors=null;
const lands=createLands({world,renderer,topY:TOPY,size:INNER,quad:QUAD,tween,getModel,monumentFor,groups:GROUPS,colors:PLAYERS.map(p=>p.color),
  drawPlaza:drawTerraviaPlaza,
  groupSize:TILE_DEFS.reduce((a,d)=>{if(d.group)a[d.group]=(a[d.group]||0)+1;return a},{}),
  addIslandHouse:buildingPool.ready?(pos,rotY,col,anim)=>buildingPool.addIsland(pos,rotY,col,anim):null,
  removeIslandHouse:buildingPool.ready?id=>buildingPool.removeIsland(id):null,
  onWonder:(pi,name,team)=>{
    const who=team&&TEAMS[team]?TEAMS[team].name:P[pi].name;
    sfx('victory');investors?.onEvent({player:P[pi],type:'Wonder'});
  },
  onHotelComplete:pos=>{
    if(!pos)return;
    burst(pos,'#ffd54a',18);ring(pos,'#ffd54a');sfx('fanfare');
  }});
/* ---- Kontrastli evler (1-4) ve otel (5): yalniz dikildiginde belirir ---- */
const BLD_GEO={
  base:new THREE.BoxGeometry(.35,.06,.34),
  wall:new THREE.BoxGeometry(.30,.28,.29),
  eave:new THREE.BoxGeometry(.36,.045,.35),
  roof:new THREE.ConeGeometry(.275,.24,4),
  door:new THREE.BoxGeometry(.08,.12,.025),
  win:new THREE.BoxGeometry(.075,.075,.025),
  hotelBase:new THREE.BoxGeometry(1.04,.06,.56),
  hotelBody:new THREE.BoxGeometry(.92,.44,.44),
  hotelTrim:new THREE.BoxGeometry(.98,.05,.50),
  hotelTop:new THREE.BoxGeometry(.62,.18,.34),
  hotelTopTrim:new THREE.BoxGeometry(.68,.045,.40),
  hotelRoof:new THREE.ConeGeometry(.46,.24,4),
  hotelStar:new THREE.OctahedronGeometry(.12,0),
  hotelAwning:new THREE.BoxGeometry(.30,.045,.12),
};
const BLD_MAT={
  white:mat('#ffffff',.48),
  dark:mat('#231812',.55),
  redRoof:mat('#cf2a20',.38),
  hotelRoof:mat('#9e1b22',.32),
  windowLit:new THREE.MeshStandardMaterial({color:'#ffe484',emissive:'#f5b83d',emissiveIntensity:.38,roughness:.32}),
  gold:new THREE.MeshStandardMaterial({color:'#f7c948',roughness:.25,metalness:.55,emissive:'#9a6c08',emissiveIntensity:.22}),
};

function makeMiniHouse(){
  const g=new THREE.Group();
  const base=new THREE.Mesh(BLD_GEO.base,BLD_MAT.dark);base.position.y=.03;base.castShadow=base.receiveShadow=true;g.add(base);
  const wall=new THREE.Mesh(BLD_GEO.wall,BLD_MAT.white);wall.position.y=.20;wall.castShadow=wall.receiveShadow=true;g.add(wall);
  const eave=new THREE.Mesh(BLD_GEO.eave,BLD_MAT.dark);eave.position.y=.35;eave.castShadow=true;g.add(eave);
  const roof=new THREE.Mesh(BLD_GEO.roof,BLD_MAT.redRoof);roof.position.y=.49;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);
  const door=new THREE.Mesh(BLD_GEO.door,BLD_MAT.dark);door.position.set(0,.12,-.145);g.add(door);
  for(const sz of [-.145,.145]){
    const w1=new THREE.Mesh(BLD_GEO.win,BLD_MAT.windowLit);w1.position.set(sz<0?.08:-.08,.22,sz);g.add(w1);
    if(sz>0){const w2=new THREE.Mesh(BLD_GEO.win,BLD_MAT.windowLit);w2.position.set(.08,.22,sz);g.add(w2)}
  }
  return g;
}
function makeMiniHotel(){
  const g=new THREE.Group();
  const base=new THREE.Mesh(BLD_GEO.hotelBase,BLD_MAT.dark);base.position.y=.03;base.castShadow=base.receiveShadow=true;g.add(base);
  const body=new THREE.Mesh(BLD_GEO.hotelBody,BLD_MAT.white);body.position.y=.28;body.castShadow=body.receiveShadow=true;g.add(body);
  const trim=new THREE.Mesh(BLD_GEO.hotelTrim,BLD_MAT.dark);trim.position.y=.52;trim.castShadow=true;g.add(trim);
  const top=new THREE.Mesh(BLD_GEO.hotelTop,BLD_MAT.white);top.position.y=.63;top.castShadow=true;g.add(top);
  const topTrim=new THREE.Mesh(BLD_GEO.hotelTopTrim,BLD_MAT.gold);topTrim.position.y=.74;topTrim.castShadow=true;g.add(topTrim);
  const roof=new THREE.Mesh(BLD_GEO.hotelRoof,BLD_MAT.hotelRoof);roof.position.y=.88;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);
  const crown=new THREE.Mesh(BLD_GEO.hotelStar,BLD_MAT.gold);crown.position.y=1.08;crown.castShadow=true;g.add(crown);
  for(const sz of [-.222,.222]){
    for(const rx of [-.29,-.10,.10,.29])for(const ry of [.20,.36]){
      const w=new THREE.Mesh(BLD_GEO.win,BLD_MAT.windowLit);w.position.set(rx,ry,sz);g.add(w);
    }
  }
  const awning=new THREE.Mesh(BLD_GEO.hotelAwning,BLD_MAT.hotelRoof);awning.position.set(0,.12,-.25);g.add(awning);
  return g;
}
function disposeSubGroup(parent,key){
  const obj=parent[key];if(!obj)return;
  obj.traverse(o=>{
    if(!o.isMesh)return;
    if(o.geometry&&!Object.values(BLD_GEO).includes(o.geometry))o.geometry.dispose();
    for(const mt of [].concat(o.material))if(mt&&!Object.values(BLD_MAT).includes(mt))mt.dispose();
  });
  parent.group.remove(obj);parent[key]=null;
}
function disposeTileOwnership(t){
  buildingPool.clearTile(t.i);
  disposeSubGroup(t,'house');
}
/* ---- Surekli Festival Efektleri (paylasimli geometri/materyal: kare + orta ada aniti) ---- */
const FEST_BEAM_TEX=(()=>{
  const c=document.createElement('canvas');c.width=64;c.height=256;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,256,0,0);
  g.addColorStop(0,'rgba(255,214,96,.42)');
  g.addColorStop(.5,'rgba(255,204,72,.16)');
  g.addColorStop(1,'rgba(255,204,72,0)');
  x.fillStyle=g;x.fillRect(0,0,64,256);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
})();
const FEST_GEO={
  beamTile:new THREE.CylinderGeometry(.26,.54,2.3,16,1,true).translate(0,1.15,0),
  beamIsle:new THREE.CylinderGeometry(.36,.72,2.9,16,1,true).translate(0,1.45,0),
  balloon:new THREE.SphereGeometry(.10,10,8),
  string:new THREE.CylinderGeometry(.007,.007,.50,5).translate(0,-.25,0),
};
const FEST_MAT={
  beam:new THREE.MeshBasicMaterial({map:FEST_BEAM_TEX,transparent:true,opacity:.38,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),
  balloons:['#ff595e','#ffca3a','#1982c4','#ff85c0'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.35,metalness:.08})),
  str:new THREE.MeshBasicMaterial({color:'#fff4d2'}),
};
const festivalFxMap=new Map(); // tileIndex -> {tileRig, islandRig, nextBurst}
function makeFestivalRig(isIsland){
  const g=new THREE.Group();
  const beam=new THREE.Mesh(isIsland?FEST_GEO.beamIsle:FEST_GEO.beamTile,FEST_MAT.beam);
  beam.renderOrder=4;g.add(beam);
  const bGroup=new THREE.Group();
  const cnt=isIsland?4:3,rad=isIsland?.56:.44,baseY=isIsland?1.85:1.35;
  for(let k=0;k<cnt;k++){
    const a=k*(Math.PI*2/cnt),holder=new THREE.Group();
    holder.position.set(Math.cos(a)*rad,baseY+(k%2)*.18,Math.sin(a)*rad);
    holder.userData={baseY:holder.position.y,phase:k*1.7};
    const b=new THREE.Mesh(FEST_GEO.balloon,FEST_MAT.balloons[k%FEST_MAT.balloons.length]);
    b.scale.set(1,1.18,1);holder.add(b);
    const s=new THREE.Mesh(FEST_GEO.string,FEST_MAT.str);holder.add(s);
    bGroup.add(holder);
  }
  g.add(bGroup);
  g.userData={beam,bGroup};
  return g;
}
function disposeTileFestival(t){
  if(t.slab){t.slab.geometry?.dispose?.();t.slab.material?.dispose?.();t.group.remove(t.slab);t.slab=null}
  if(t.aura){t.aura.material?.map?.dispose?.();t.aura.material?.dispose?.();t.group.remove(t.aura);t.aura=null}
  const fx=festivalFxMap.get(t.i);
  if(fx){
    if(fx.tileRig)t.group.remove(fx.tileRig);
    if(fx.islandRig)world.remove(fx.islandRig);
    festivalFxMap.delete(t.i);
  }
}
function syncFestivalRig(t,st){
  disposeTileFestival(t);
  if(st.festival<=1||st.owner===null)return;
  const sl=new THREE.Mesh(new THREE.BoxGeometry(t.w*.92,.035,t.l*.92),new THREE.MeshStandardMaterial({color:'#f2d173',transparent:true,opacity:.22,roughness:.3}));
  sl.position.y=TOPY+.022;t.group.add(sl);t.slab=sl;
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  x.fillStyle='#231812';x.beginPath();x.arc(64,64,60,0,7);x.fill();
  x.fillStyle='#f5c542';x.beginPath();x.arc(64,64,53,0,7);x.fill();
  x.fillStyle='#231812';x.font='700 62px TourFont';x.textAlign='center';x.fillText(st.festival+'x',64,86);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:canvasTex(c)}));s.scale.set(.48,.48,1);s.position.set(.46,1.88,-.68);t.group.add(s);t.aura=s;

  const tileRig=makeFestivalRig(false);
  tileRig.position.set(0,TOPY+.02,-.42);
  t.group.add(tileRig);
  let islandRig=null;
  const ipos=lands.cityPos(t.i);
  if(ipos){
    islandRig=makeFestivalRig(true);
    islandRig.position.copy(ipos);
    world.add(islandRig);
  }
  festivalFxMap.set(t.i,{t,tileRig,islandRig,nextBurst:performance.now()+800+Math.random()*900});
}
function stepFestivalFx(now){
  if(!festivalFxMap.size)return;
  for(const [idx,fx] of festivalFxMap.entries()){
    // Sehir orta adaya biraz gec gelirse ada efektini ekle
    if(!fx.islandRig){
      const ipos=lands.cityPos(idx);
      if(ipos){
        fx.islandRig=makeFestivalRig(true);
        fx.islandRig.position.copy(ipos);
        world.add(fx.islandRig);
      }
    }
    for(const rig of [fx.tileRig,fx.islandRig]){
      if(!rig)continue;
      rig.userData.bGroup.rotation.y=now*.00065;
      for(const h of rig.userData.bGroup.children){
        h.position.y=h.userData.baseY+Math.sin(now*.0032+h.userData.phase)*.11;
      }
    }
    if(now>fx.nextBurst&&!document.hidden&&getSpeed()<10){
      fx.nextBurst=now+2100+Math.random()*1400;
      const wp=new THREE.Vector3();fx.tileRig.getWorldPosition(wp);wp.y+=1.55;
      burst(wp,'#ffca3a',activeTier>=2?4:8,{vy:2.2,sp:2.2,life:1100,geo:confGeo,rand:true,grav:4.2});
      if(fx.islandRig){
        const ip=fx.islandRig.position.clone();ip.y+=2.05;
        burst(ip,'#ffca3a',activeTier>=2?4:10,{vy:2.6,sp:2.6,life:1200,geo:confGeo,rand:true,grav:4.2});
      }
    }
  }
}
/* ---- Yikim Efektleri: toz bulutu + parca dagilma + ses ---- */
const DEMOLISH_GEO={
  dust:new THREE.IcosahedronGeometry(.18,1),
  chunk:new THREE.BoxGeometry(.13,.09,.11),
};
const DEMOLISH_DUST_MAT=new THREE.MeshBasicMaterial({color:'#e8dcc4',transparent:true,opacity:.68,depthWrite:false});
const DEMOLISH_CHUNK_MATS=['#b89e7d','#9e4332','#d6cab4','#5c4a38'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.85}));
function playDemolishFx(pos,colorHex=null){
  if(!pos||document.hidden||getSpeed()>=20)return;
  sfx('demolish');
  const now=performance.now();
  // Toz bulutu kureleri (genisleyip kaybolur)
  const dCnt=activeTier>=2?5:10;
  for(let i=0;i<dCnt;i++){
    const a=i*(Math.PI*2/dCnt)+Math.random()*.4,r=.15+Math.random()*.32;
    const mt=DEMOLISH_DUST_MAT.clone();
    const m=new THREE.Mesh(DEMOLISH_GEO.dust,mt);
    m.position.set(pos.x+Math.cos(a)*r,pos.y+.18+Math.random()*.18,pos.z+Math.sin(a)*r);
    scene.add(m);
    fxList.push({m,shared:false,dustFx:true,v:new THREE.Vector3(Math.cos(a)*(.6+Math.random()*.9),.55+Math.random()*.6,Math.sin(a)*(.6+Math.random()*.9)),t0:now,life:720+Math.random()*240,grav:-.3});
  }
  // Ucusan enkaz parcalari (yercekimiyle duser)
  const cCnt=activeTier>=2?6:14;
  for(let i=0;i<cCnt;i++){
    const mt=i%4===0&&colorHex?getFxMat(colorHex):DEMOLISH_CHUNK_MATS[i%DEMOLISH_CHUNK_MATS.length];
    const m=new THREE.Mesh(DEMOLISH_GEO.chunk,mt);
    m.position.set(pos.x+(Math.random()-.5)*.45,pos.y+.24+Math.random()*.22,pos.z+(Math.random()-.5)*.45);
    scene.add(m);
    fxList.push({m,shared:true,v:new THREE.Vector3((Math.random()-.5)*2.8,2.2+Math.random()*2.2,(Math.random()-.5)*2.8),t0:now,life:780+Math.random()*260,spin:new THREE.Vector3(Math.random()*12,Math.random()*12,Math.random()*12),grav:9.8});
  }
}

async function refreshTile(t,animate=true){
  const st=E.board.tiles[t.i],old=t.state;
  const changedOwner=old.owner!==st.owner,changedLv=old.level!==st.level;
  const wasDemolished=old.owner!==null&&(st.owner===null||st.level<old.level)&&(old.level>=1||st.owner===null);
  let waitBuild=false;
  if(changedOwner||changedLv){
    if(wasDemolished&&animate&&getSpeed()<20&&!document.hidden){
      const oldCol=P[old.owner-1]?.color||null;
      const wp=new THREE.Vector3(0,TOPY+.08,-.48);t.group.localToWorld(wp);
      playDemolishFx(wp,oldCol);
      const ipos=lands.cityPos(t.i);
      if(ipos)playDemolishFx(ipos,oldCol);
      if(t.house){
        const hRef=t.house;
        await tween(240,k=>{hRef.scale.y=Math.max(.02,1-k*k);hRef.scale.x=1+k*.18;hRef.scale.z=1+k*.18});
      }else{
        await sleep(220);
      }
    }
    disposeTileOwnership(t);
    const owner=st.owner?P[st.owner-1]:null;
    if(owner&&t.def.type==='City'){
      const lv=Math.min(HOTEL_LEVEL,st.level);
      // Yalniz oyuncu "dik" deyince (lv >= 1) ev veya otel belirir; lv 0 bos arazi + boyali isim seridi
      if(lv>=1){
        if(buildingPool.ready){
          buildingPool.setTile(t,owner.color,lv,animate);
          buildingPool.update();
          if(animate&&getSpeed()<20&&!document.hidden)waitBuild=true;
        }else{
          // Yedek basit ev/otel (GLB yuklenemezse)
          const grp=new THREE.Group();
          if(lv>=HOTEL_LEVEL){
            const hotel=makeMiniHotel();
            hotel.position.set(0,TOPY+.012,-.66);
            grp.add(hotel);
          }else{
            const spacing=.365,startX=-((lv-1)*spacing)/2;
            for(let k=0;k<lv;k++){
              const h=makeMiniHouse();
              h.position.set(startX+k*spacing,TOPY+.012,-.62);
              grp.add(h);
            }
          }
          t.group.add(grp);t.house=grp;
          if(animate&&getSpeed()<20&&!document.hidden){
            grp.scale.setScalar(.01);
            await tween(420,k=>grp.scale.setScalar(Math.max(.01,(1-Math.pow(1-k,3))*(1+Math.sin(k*Math.PI)*.18))));
          }
        }
      }
    }
    if(t.def.type==='City'){
      lands.sync(t.i,t.def,st.owner,st.level,animate).catch(e=>console.error(e));
    }
  }
  if(old.festival!==st.festival||changedOwner){
    syncFestivalRig(t,st);
  }
  t.state={owner:st.owner,level:st.level,festival:st.festival,bonusMult:st.bonusMult||1};
  refreshTileTexture(t);
  if(waitBuild)await sleep(420);
  else if(wasDemolished&&animate&&getSpeed()<20&&!document.hidden)await sleep(260);
}

/* -------------------------------------------------------------- oyuncu kasalari + 4 kenar ahsap iskele platformlari */
const envMap=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture; // yumusak saten parilti

// 4 kenar ahsap iskele platformu: alt, sol, ust, sag (her oyuncuya kendi kenari; 2/3 oyuncuda dengeli dagilim)
const DOCK_H=.14,DOCK_LEN=5.0,DOCK_DEP=2.40,DOCK_DIST=10.50;
const SIDE_DEFS=[
  {sideName:'bottom',x:0,         z: DOCK_DIST,rotY:0,          ox: 0,oz: 1,halfW:DOCK_LEN/2,halfD:DOCK_DEP/2},
  {sideName:'left',  x:-DOCK_DIST,z:0,         rotY:-Math.PI/2, ox:-1,oz: 0,halfW:DOCK_DEP/2,halfD:DOCK_LEN/2},
  {sideName:'top',   x:0,         z:-DOCK_DIST,rotY:Math.PI,    ox: 0,oz:-1,halfW:DOCK_LEN/2,halfD:DOCK_DEP/2},
  {sideName:'right', x: DOCK_DIST,z:0,         rotY: Math.PI/2, ox: 1,oz: 0,halfW:DOCK_DEP/2,halfD:DOCK_LEN/2},
];
function dockSideOrder(count){
  if(count<=2)return [0,2];       // 2 oyuncu: alt <-> ust simetrik
  if(count===3)return [0,1,3];    // 3 oyuncu: alt, sol, sag dengeli ucgen
  return [0,1,2,3];               // 4 oyuncu: alt, sol, ust, sag (4 ayri kenar)
}
const DOCK_GEO={
  log:new THREE.CylinderGeometry(.085,.085,DOCK_LEN-.12,8).rotateZ(Math.PI/2),
  plank:new THREE.BoxGeometry(DOCK_LEN,.07,(DOCK_DEP-.04)/6-.04),
  post:new THREE.CylinderGeometry(.075,.085,.42,8),
  rope:new THREE.TorusGeometry(.088,.022,6,12).rotateX(Math.PI/2),
  pole:new THREE.CylinderGeometry(.032,.038,1.55,8),
  finial:new THREE.SphereGeometry(.065,10,8),
  flag:(()=>{const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(.92,.14);s.lineTo(.76,.30);s.lineTo(.92,.46);s.lineTo(0,.54);s.closePath();return new THREE.ShapeGeometry(s)})(),
  stripe:new THREE.BoxGeometry(.14,.54,.03),
  hit:new THREE.BoxGeometry(DOCK_LEN,.95,DOCK_DEP),
};
const DOCK_MAT={
  plankA:mat('#b58450',.82),
  plankB:mat('#a67542',.84),
  beam:mat('#6e4826',.88),
  post:mat('#5b3a1d',.88),
  rope:mat('#e6d5a9',.9),
  pole:mat('#3f2915',.75),
  hit:new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),
};
function makeDockPlatform(p,pi){
  const g=new THREE.Group();
  for(const oz of [-DOCK_DEP*.32,DOCK_DEP*.32]){
    const log=new THREE.Mesh(DOCK_GEO.log,DOCK_MAT.beam);
    log.position.set(0,.05,oz);log.receiveShadow=true;g.add(log);
  }
  const nPlanks=6,pd=(DOCK_DEP-.04)/nPlanks;
  for(let k=0;k<nPlanks;k++){
    const pl=new THREE.Mesh(DOCK_GEO.plank,k%2?DOCK_MAT.plankA:DOCK_MAT.plankB);
    pl.position.set(0,DOCK_H-.035,-DOCK_DEP/2+(k+.5)*pd);
    pl.receiveShadow=true;g.add(pl);
  }
  for(const cx of [-1,1])for(const cz of [-1,1]){
    const px=cx*(DOCK_LEN/2-.18),pz=cz*(DOCK_DEP/2-.18);
    const post=new THREE.Mesh(DOCK_GEO.post,DOCK_MAT.post);
    post.position.set(px,.21,pz);post.castShadow=true;g.add(post);
    const rope=new THREE.Mesh(DOCK_GEO.rope,DOCK_MAT.rope);
    rope.position.set(px,.30,pz);g.add(rope);
  }
  // Oyuncu bayragi iskelenin sag-dis kosesinde (para yiginini ve yatirimcilari kapatmaz)
  const fx=DOCK_LEN/2-.22,fz=DOCK_DEP/2-.22;
  const pole=new THREE.Mesh(DOCK_GEO.pole,DOCK_MAT.pole);
  pole.position.set(fx,.82,fz);pole.castShadow=true;g.add(pole);
  const finial=new THREE.Mesh(DOCK_GEO.finial,BLD_MAT.gold);
  finial.position.set(fx,1.62,fz);g.add(finial);
  const flagM=new THREE.MeshStandardMaterial({color:p.color,roughness:.55,side:THREE.DoubleSide});
  const flag=new THREE.Mesh(DOCK_GEO.flag,flagM);
  flag.userData.disposeMat=true;
  flag.position.set(fx,1.02,fz);
  g.add(flag);
  if(E.teamMode&&p.team&&TEAMS[p.team]){
    const stripe=new THREE.Mesh(DOCK_GEO.stripe,mat(TEAMS[p.team].color,.5));
    stripe.userData.disposeMat=true;
    stripe.position.set(fx+.08,1.29,fz);g.add(stripe);
  }
  // Iskeleye tiklanabilmesi icin gorunmez secim kutusu
  const hit=new THREE.Mesh(DOCK_GEO.hit,DOCK_MAT.hit);
  hit.position.set(0,.48,0);
  hit.userData.dockPi=pi;
  g.add(hit);
  g.userData.dock=true;
  return {g,hit};
}

let trays=[];
const moneySys=createMoneySystem({world,getTrays:()=>trays,envMap});
function rebuildTrays(){
  for(const tr of trays){
    tr.g.traverse(o=>{if(o.isMesh&&o.userData.disposeMat)o.material?.dispose?.()});
    world.remove(tr.g);
  }
  moneySys.reset();
  const order=dockSideOrder(P.length);
  trays=P.map((p,i)=>{
    const sd=SIDE_DEFS[order[i%order.length]];
    const g=new THREE.Group();
    g.position.set(sd.x,-.35,sd.z);
    g.rotation.y=sd.rotY;
    const {g:plat,hit}=makeDockPlatform(p,i);
    g.add(plat);
    world.add(g);
    return {
      g,
      deckHit:hit,
      lastCash:-1,
      deck:{halfW:sd.halfW,halfD:sd.halfD,len:DOCK_LEN,dep:DOCK_DEP,topY:-.35+DOCK_H,ox:sd.ox,oz:sd.oz,rotY:sd.rotY,sideName:sd.sideName},
    };
  });
}
function updateTray(i,opts={}){
  const p=P[i],tr=trays[i];if(!tr||!p)return;
  if(tr.lastCash===p.cash&&!opts.force)return;
  const first=tr.lastCash<0;
  tr.lastCash=p.cash;
  moneySys.syncCash(i,p.cash,{immediate:first||!!opts.immediate,fromPi:opts.fromPi??-1,toPi:opts.toPi??-1});
}
function syncAllTrays(immediate=false){
  // Ayni adimda nakit kaybeden + kazanan cift varsa paralarin karsi iskeleye ucmasini eslestir
  const losers=[],winners=[];
  P.forEach((p,i)=>{
    const prev=trays[i]?.lastCash;
    if(prev!=null&&prev>=0){
      if(p.cash<prev)losers.push(i);
      else if(p.cash>prev)winners.push(i);
    }
  });
  const pairFrom=losers.length===1&&winners.length===1?losers[0]:-1;
  const pairTo=losers.length===1&&winners.length===1?winners[0]:-1;
  P.forEach((_,i)=>updateTray(i,{
    immediate,
    toPi:i===pairFrom?pairTo:-1,
    fromPi:i===pairTo?pairFrom:-1,
  }));
}

/* ========================================================================== kamera */
let pose=null,poseSeq=0,poseTok=null;
const camModes=['Izometrik','Üstten','Yakın'];let camIdx=0;
function applyCam(){
  const asp=innerWidth/innerHeight;
  const portraitFit=asp<0.85?Math.max(2.05,1.26/asp):Math.max(1,1.52/asp,720/innerHeight);
  const baseD=camIdx===0?31.6:camIdx===1?40.5:22.5;
  const d=baseD*Math.min(Math.max(.94,portraitFit),2.85);
  const dir=camIdx===0?new THREE.Vector3(0,.81,.585):camIdx===1?new THREE.Vector3(0,1,.05):new THREE.Vector3(0,.55,.83);
  dir.normalize();
  const tgtZ=camIdx===0?(asp<0.85?0.25:1.45):0;
  const from=camera.position.clone();
  const to=dir.multiplyScalar(d).add(new THREE.Vector3(0,0,tgtZ));
  tween(600,k=>{if(!document.body.classList.contains('action')&&!pose&&!inMenu&&!winCamTarget)camera.position.lerpVectors(from,to,ease(k))});
  controls.target.set(0,0,tgtZ);
}
function resize(){
  const dpr=getTargetDpr();
  lastDpr=dpr;
  renderer.setPixelRatio(dpr);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
}
let resizeTimer=null;
function scheduleResize(){
  if(resizeTimer)clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{
    resizeTimer=null;
    resize();
    if(!inMenu)applyCam();
    if($('#ledger')?.classList.contains('show'))renderLedger();
  },120);
}
addEventListener('resize',scheduleResize);
function toggleFullscreen(){
  if(!document.fullscreenElement){
    document.documentElement.requestFullscreen?.().catch(()=>{});
  }else{
    document.exitFullscreen?.().catch(()=>{});
  }
}
function syncFullscreenBtn(){
  const b=$('#bFull');if(!b)return;
  const on=!!document.fullscreenElement;
  b.classList.toggle('on',on);
  b.innerHTML=on?'Çık <kbd style="margin:0">F</kbd>':'Tam Ekran <kbd style="margin:0">F</kbd>';
}
$('#bFull')?.addEventListener('click',toggleFullscreen);
document.addEventListener('fullscreenchange',()=>{syncFullscreenBtn();scheduleResize()});
camera.position.set(0,22.5,17.2);resize();applyCam();
$('#bCam').onclick=()=>{if(inMenu||paused)return;cancelPose();chase=null;controls.enabled=true;director.set(false);camIdx=(camIdx+1)%3;$('#bCam').textContent='Kamera: '+camModes[camIdx];applyCam()};

/* ============================================================= aksiyon kamerasi */
const director=createDirector({camera,layer:$('#action'),speed:getSpeed(),crowd:()=>P.map(p=>p.mesh).filter(Boolean),onOff:on=>{
  controls.enabled=!on&&!isAnyModalOpen();$('#bAct').classList.toggle('on',on);document.body.classList.toggle('action',on);
  settings.actionCam=on;persistSettings();localStorage.setItem('gg-action',on?'1':'0');
  syncSettingsUI();
  if(on&&!inMenu){cancelPose();$('#tip').style.display='none';director.cut('hero',E.player?.mesh)}else if(!inMenu){controls.target.set(0,0,0);applyCam()}
}});
$('#bAct').onclick=()=>{if(inMenu||paused)return;director.set(!director.on)};

/* ==================================================================== zar (3D) */
function pipTex(v){
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#f8f6ef';x.fillRect(0,0,128,128);x.fillStyle='#161a26';
  const m={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}[v];
  m.forEach(k=>{x.beginPath();x.arc(30+(k%3)*34,30+Math.floor(k/3)*34,v===1?15:10,0,7);x.fill()});return canvasTex(c)}
const dieMats=[3,4,1,6,2,5].map(v=>new THREE.MeshStandardMaterial({map:pipTex(v),roughness:.35}));
const FACE={3:[1,0,0],4:[-1,0,0],1:[0,1,0],6:[0,-1,0],2:[0,0,1],5:[0,0,-1]};
const dice=[0,1].map(i=>{const m=new THREE.Mesh(new THREE.BoxGeometry(.62,.62,.62),dieMats);m.castShadow=true;m.visible=false;scene.add(m);return m});
async function throwDice(a,b){
  dice.forEach(d=>d.visible=true);sfx('diceRoll');
  const vals=[a,b];
  if(getSpeed()>=20){
    dice.forEach((d,i)=>{
      d.position.set(i?-.9:.9,TOPY+.34,i?.3:-.3);
      d.quaternion.setFromUnitVectors(new THREE.Vector3(...FACE[vals[i]]),new THREE.Vector3(0,1,0));
    });
    return;
  }
  setTimeout(()=>{if(!paused){sfx('diceLand');sfx('diceLand',1.1)}},850/getSpeed());
  await Promise.all(dice.map((d,i)=>{
    const from=new THREE.Vector3(i?-2.6:2.6,5.5,i?3.5:-3.5),to=new THREE.Vector3(i?-.9:.9,TOPY+.34,i?.3:-.3);
    const q0=new THREE.Quaternion().random();
    const qEnd=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACE[vals[i]]),new THREE.Vector3(0,1,0));
    qEnd.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.random()*Math.PI*2));
    const spinAx=new THREE.Vector3(Math.random(),Math.random(),Math.random()).normalize();
    return tween(1100,k=>{
      const e=1-Math.pow(1-k,2);d.position.lerpVectors(from,to,e);
      d.position.y=TOPY+.34+Math.max(0,(1-k))*(Math.abs(Math.sin(k*Math.PI*3))*1.1+2.2*(1-e));
      if(k<.8){d.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(spinAx,k*18))}
      else{d.quaternion.slerp(qEnd,.25+(k-.8)*3)}
    }).then(()=>d.quaternion.copy(qEnd));
  }));
}


/* ================================================================ VFX + animasyonlar (paylasimli materyal) */
const fxList=[];const fxGeo=new THREE.SphereGeometry(.07,8,6),confGeo=new THREE.BoxGeometry(.12,.02,.07),ringGeo=new THREE.RingGeometry(.15,.22,28).rotateX(-Math.PI/2);
const fxMatCache=new Map();
const fxRandMats=['#ff595e','#ffca3a','#8ac926','#1982c4','#ff85c0','#fff4d2'].map(c=>new THREE.MeshBasicMaterial({color:c}));
const puffMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.58,depthWrite:false});
function getFxMat(c){
  if(!fxMatCache.has(c))fxMatCache.set(c,new THREE.MeshBasicMaterial({color:c}));
  return fxMatCache.get(c);
}
function burst(pos,color,n=12,o={}){
  const {vy=3.2,sp=1.8,life=900,geo=fxGeo}=o;
  const maxN=activeTier>=2?Math.ceil(n*.5):n;
  if(fxList.length>120)return;
  for(let i=0;i<maxN;i++){
    const mt=o.rand?fxRandMats[i%fxRandMats.length]:getFxMat(color);
    const m=new THREE.Mesh(geo,mt);
    m.position.copy(pos);m.position.y+=.3;scene.add(m);
    fxList.push({m,shared:true,v:new THREE.Vector3((Math.random()-.5)*sp,vy*(.6+Math.random()*.6),(Math.random()-.5)*sp),t0:performance.now(),life,spin:o.rand?new THREE.Vector3(Math.random()*9,Math.random()*9,Math.random()*9):null,grav:o.grav??9.8});
  }
}
function ring(pos,color){
  if(fxList.length>120)return;
  const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85,side:THREE.DoubleSide}));
  m.position.set(pos.x,TOPY+.03,pos.z);scene.add(m);fxList.push({m,shared:false,t0:performance.now(),life:520,ringFx:true});
}
function confetti(){const sid=sessionId;for(let k=0;k<4;k++)setTimeout(()=>{if(sid===sessionId&&E.over)burst(new THREE.Vector3((Math.random()-.5)*8,6,(Math.random()-.5)*8),'#fff',20,{vy:1,sp:6,life:2200,geo:confGeo,rand:true,grav:3})},k*320)}
function stepFx(dt){
  const now=performance.now();
  for(let i=fxList.length-1;i>=0;i--){
    const f=fxList[i],k=(now-f.t0)/f.life;
    if(k>=1){scene.remove(f.m);if(!f.shared)f.m.material.dispose();fxList.splice(i,1);continue}
    if(f.ringFx){f.m.scale.setScalar(1+k*4.5);f.m.material.opacity=.85*(1-k);continue}
    if(f.dustFx){f.m.position.addScaledVector(f.v,dt);f.v.multiplyScalar(.96);f.m.scale.setScalar(1+k*2.4);f.m.material.opacity=.65*(1-k);continue}
    f.v.y-=f.grav*dt;f.m.position.addScaledVector(f.v,dt);f.m.scale.setScalar(Math.max(.05,1-k*k*.85));
    if(f.spin){f.m.rotation.x+=f.spin.x*dt;f.m.rotation.y+=f.spin.y*dt;f.m.rotation.z+=f.spin.z*dt}
  }
}
async function wobble(p){play(p,'Sad',{once:true})}
async function collapse(p){play(p,'Bankrupt',{once:true,hold:true});await sleep(2400)}
async function alertHop(p){if(!p?.mesh)return;play(p,'Hop',{once:true});await tween(450,k=>{if(p.mesh)p.mesh.position.y=TOPY+Math.sin(k*Math.PI)*.25})}
function celebrate(p){const sid=sessionId;p.mesh.visible=true;play(p,'Celebrate');(async()=>{for(let i=0;i<10;i++){if(sid!==sessionId||!E.over)return;burst(p.mesh.position,p.color,6);await sleep(850)}})()}
// Vurgu yazisi (BENIM! / GUUUM! / KIRA! vb.) ve sonrasindaki nefes suresi — bot ve insan ESIT tempo
const IMPACT_GAP_MS=700;
const EVENT_BREATH_MS=320;
function actionBeat(ev){
  if(!director.on)return Promise.resolve(false);
  const p=ev.player,m=p?.mesh;if(!m)return Promise.resolve(false);
  const sub=ev.tile?`${p.name} · ${ev.tile.name}`:p.name;
  const B={
    RentPaid:['KİRA!',{tone:'violet',menace:true,shake:.28}],
    PropertyBought:[ev.title.startsWith('ZORLA')?'EL KOYDUM!':'BENİM!',{tone:ev.title.startsWith('ZORLA')?'violet':'tomato',menace:ev.title.startsWith('ZORLA')}],
    UpgradeBuilt:['GÜÜÜM!',{tone:'mustard',shake:.3}],
    TaxPaid:['VERGİ!',{tone:'violet',menace:true}],
    ChanceCard:['ŞANS!',{tone:'teal'}],
    CardUsed:['KART!',{tone:'teal'}],
    FestivalOrganized:['FESTİVAL!',{tone:'mustard'}],
    AirportFlight:['BİLET!',{tone:'teal'}],
  }[ev.type];
  if(!B)return Promise.resolve(false);
  return director.impact(m,B[0],{...B[1],sub,face:true,ms:1200});
}
function eventFx(ev,opts={}){
  const p=ev.player,pos=p.mesh.position;
  if(!opts.skipImpact)actionBeat(ev);
  if(!opts.skipReactions)reactions(ev);
  if(ev.amount>0)sfx('coinGain');else if(ev.amount<0)sfx('coinPay');
  if(ev.type==='PropertyBought'||ev.type==='UpgradeBuilt'){sfx('build');burst(pos,'#ffe27a',12,{vy:2.4});if(ev.type==='UpgradeBuilt')burst(pos,'#ffffff',8)}
  if(ev.type==='ChanceCard'||ev.type==='CardUsed')sfx('cardFlip');
  if(ev.type==='RentPaid'){burst(pos,'#ffd54a',10);wobble(p)}
  if(ev.type==='FestivalOrganized'){sfx('build');burst(tiles[ev.tile.index].group.position,'#ff9ad5',18,{rand:true,vy:4})}
  if(ev.type==='AirportFlight')sfx('turnBell');
}
// ucagin burnu +x: gidis yonune cevir, tirmanirken burnu kaldir, donuslerde yana yat
function aimPlane(o,d){
  const yaw=Math.atan2(-d.z,d.x),u=o.userData,turn=u.yaw===undefined?0:Math.atan2(Math.sin(yaw-u.yaw),Math.cos(yaw-u.yaw));
  u.yaw=yaw;u.bank=(u.bank||0)*.88+Math.max(-.7,Math.min(.7,-turn*14))*.12;
  o.rotation.set(u.bank,yaw,Math.atan2(d.y,Math.hypot(d.x,d.z))*.75,'YZX');
}
// iki jet motorunun arkasinda dagilan egzoz izi (paylasimli materyal)
const puffGeo=new THREE.IcosahedronGeometry(.045,1);
function jetTrail(o){
  if(activeTier>=2)return;
  const last=o.userData.puffAt;if(last&&last.distanceTo(o.position)<.18)return;
  o.userData.puffAt=o.position.clone();o.updateMatrixWorld();
  for(const side of [-.11,.11]){
    const m=new THREE.Mesh(puffGeo,puffMat);
    m.position.copy(o.localToWorld(V(-.5,.2,side)));world.add(m);
    tween(950,k=>{m.scale.setScalar(Math.max(.05,(.7+k*2.0)*(1-k*.85)))}).then(()=>{world.remove(m)});
  }
}
function flyPath(o,pts,ms,shape=k=>k){
  const curve=new THREE.CatmullRomCurve3(pts,false,'centripetal');
  return tween(ms,k=>{const u=Math.min(1,shape(k));o.position.copy(curve.getPointAt(u));aimPlane(o,curve.getTangentAt(u));if(o.position.y>.3)jetTrail(o)});
}
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
// pistte hizlanip havalanir (sag-alt Havalimanindan sola -x tahta ustune dogru) ve hedefe ucar
async function takeOff(o,to,withSound=true){
  const h=plane.home;
  if(withSound)sfx('planeTake');
  o.rotation.set(0,Math.PI,0);o.userData={yaw:Math.PI};
  await tween(1100,k=>{o.position.set(h.x-k*k*1.5,h.y,h.z);if(k>.35)jetTrail(o)});
  const a=o.position.clone(); // tahtanin ortasindan, sehirlerin ustunden gecer
  await flyPath(o,[a,V(a.x-.9,h.y+.35,a.z),V(a.x-2.6,1.9,a.z-.6),V(1.4,3.6,1.8),V(to.x*.45-.8,3.3,to.z*.45-.6),to],4600,k=>k*(.55+.45*k)*(1.6-.6*k));
}
// uzaktan dolanip sag-alt pistin basina iner, park yerine yurur (inis sesi yok)
async function landBack(o){
  const h=plane.home,a=o.position.clone();
  await flyPath(o,[a,V(a.x*.5,3.6,a.z*.5-1.6),V(h.x+1.5,3,h.z-2.8),V(h.x+3.1,1.9,h.z),V(h.x+1.3,.7,h.z),V(h.x+.3,h.y,h.z),V(h.x-1.0,h.y,h.z)],4200,k=>1-Math.pow(1-k,1.5));
  await tween(900,k=>{o.position.set(h.x-1.0*(1-ease(k)),h.y,h.z);o.rotation.set(0,Math.PI,0)});
}
// aksiyon kamerasi kapaliyken de ucusta kamera jeti izler, sonra eski yerine doner
let chase=null;
function startChase(o){if(director.on)return;cancelPose();chase={o,home:chase?.home||camera.position.clone(),homeLook:chase?.homeLook||controls.target.clone(),look:controls.target.clone()};controls.enabled=false}
function stopChase(){if(chase){chase.o=null}}
function chaseCam(dt){
  if(!chase)return false;
  const o=chase.o,a=1-Math.exp(-Math.min(dt,.05)*(o?3.5:3)*Math.min(getSpeed(),3));
  camera.position.lerp(o?V(o.position.x+1.2,o.position.y+2.6,o.position.z+7.5):chase.home,a);
  chase.look.lerp(o?o.position:chase.homeLook,a);camera.lookAt(chase.look);
  if(!o&&camera.position.distanceTo(chase.home)<.2){camera.position.copy(chase.home);controls.target.copy(chase.homeLook);controls.enabled=true;chase=null}
  return !!chase;
}
/* ================================================================ poz kamerasi */
const BASE_FOV=camera.fov,POSE_UP=V(0,1,0),poseRay=new THREE.Raycaster();
const shortName=p=>p.name.replace(/\s*\([^)]*\)$/,'');
// 3 farkli kahraman acisi: soldan alcak, sagdan alcak, hafif orbit (sirayla)
const POSE_ANGLES=[
  {name:'left', side0:-1.22,side1:-.98,dist0:3.1, dist1:2.58,h0:.64,h1:.58,orbit0:-.16,orbit1:-.06,lookY:1.14,fov:34},
  {name:'right',side0:1.22, side1:.98, dist0:3.1, dist1:2.58,h0:.60,h1:.55,orbit0:.16, orbit1:.06, lookY:1.14,fov:34},
  {name:'orbit',side0:-.48, side1:.58, dist0:2.95,dist1:2.62,h0:.68,h1:.60,orbit0:-.36,orbit1:.36, lookY:1.13,fov:34},
];
function poseBaseDir(p){
  const i=p.vis??p.pos,t=tiles[i];
  if(isCorner(i))return V(0,0,1); // kose sahnelerinde piyonlar hep +z on seridinde
  const r=t.group.rotation.y;
  return V(-Math.sin(r),0,-Math.cos(r)).normalize();
}
function poseObstacles(pos){
  const list=[];
  for(const t of tiles){
    if(t.group.position.distanceTo(pos)>5.5)continue;
    if(t.house&&t.house.visible)list.push(t.house);
  }
  return list;
}
function isLineClear(from,to,obs){
  if(!obs.length)return true;
  const d=V(to.x-from.x,to.y-from.y,to.z-from.z),len=d.length();
  if(len<.1)return true;
  poseRay.set(from,d.divideScalar(len));poseRay.near=.08;poseRay.far=len-.12;
  return poseRay.intersectObjects(obs,true).length===0;
}
function planPoseShot(p,pr){
  const base=p.mesh.position.clone(),out0=poseBaseDir(p);
  const obs=poseObstacles(base);
  const chest=V(base.x,TOPY+1.05,base.z),head=V(base.x,TOPY+1.45,base.z);
  const evalAt=(k,sign,hBoost,dScale)=>{
    const ang=(pr.orbit0+(pr.orbit1-pr.orbit0)*k)*sign;
    const out=out0.clone().applyAxisAngle(POSE_UP,ang);
    const right=new THREE.Vector3().crossVectors(POSE_UP,out).normalize();
    const dist=(pr.dist0+(pr.dist1-pr.dist0)*k)*dScale;
    const side=(pr.side0+(pr.side1-pr.side0)*k)*sign;
    const h=Math.max(.42,(pr.h0+(pr.h1-pr.h0)*k)+hBoost);
    return base.clone().addScaledVector(out,dist).addScaledVector(right,side).setY(TOPY+h);
  };
  const tries=[[1,0,1],[1,.28,1],[-1,0,1],[-1,.28,1],[1,.58,.9],[-1,.58,.9],[1,.85,.82]];
  let chosen=tries[0];
  for(const tr of tries){
    const clear=[0,.5,1].every(k=>{const c=evalAt(k,tr[0],tr[1],tr[2]);return isLineClear(chest,c,obs)&&isLineClear(head,c,obs)});
    if(clear){chosen=tr;break}
  }
  const [sign,hBoost,dScale]=chosen;
  const look=V(base.x,TOPY+(pr.lookY||1.06),base.z);
  return {posAt:k=>evalAt(k,sign,hBoost,dScale),lookAt:()=>look};
}
function declutterPose(subject){
  if(director.on)return;
  for(const o of P){
    if(!o?.mesh)continue;
    const hide=!!(subject&&o!==subject&&o.mesh.position.distanceTo(subject.mesh.position)<2.6);
    if(o.mesh.userData.poseHidden!==hide){o.mesh.userData.poseHidden=hide;o.mesh.traverse(x=>x.layers.set(hide?1:0))}
  }
}
function poseBar(text,color,buyout=false){
  const el=$('#posebar');if(!el)return;
  if(!text){el.classList.remove('show','buyout');document.body.classList.remove('posing');return}
  el.querySelector('.pdot').style.background=color;
  el.querySelector('.ptxt').textContent=text;
  el.classList.toggle('buyout',buyout);
  document.body.classList.add('posing');el.classList.add('show');
}
function poseTween(ms,tok,fn){
  const sid=sessionId;
  return new Promise(res=>{
    let elapsed=0,prev=performance.now();
    const unsub=onSessionAbort(()=>res());
    (function f(n){
      if(tok.cancelled||sid!==sessionId){unsub();return res()}
      const dt=n-prev;prev=n;
      if(!paused)elapsed+=dt*getSpeed();
      const k=Math.max(0,Math.min(1,elapsed/Math.max(1,ms)));
      fn(k);
      if(k<1)requestAnimationFrame(f);else{unsub();res()}
    })(prev);
  });
}
function cancelPose(){
  if(poseTok){poseTok.cancelled=true;poseTok=null}
  const prev=pose;pose=null;
  declutterPose(null);poseBar(null);investors?.endPoseCameo();
  if(prev){
    for(const p of prev.pawns)if(p&&!p.bankrupt)play(p,'Idle',{fade:.2});
    if(!director.on){camera.fov=BASE_FOV;camera.updateProjectionMatrix();controls.enabled=true}
  }
}
function poseCam(){
  if(!pose)return false;
  camera.position.copy(pose.pos);camera.lookAt(pose.look);
  if(Math.abs(camera.fov-pose.fov)>.05){camera.fov=pose.fov;camera.updateProjectionMatrix()}
  return true;
}
async function runPose(ev,victim){
  const buyer=ev.player;
  if(!settings.poseCam||getSpeed()>=8||director.on||!buyer?.mesh?.visible)return;
  const home=chase?.home?chase.home.clone():camera.position.clone();
  const homeLook=chase?.homeLook?chase.homeLook.clone():controls.target.clone();
  chase=null;cancelPose();
  const tok={cancelled:false};poseTok=tok;
  const isBuyout=!!(victim&&victim.mesh?.visible);
  const pr=POSE_ANGLES[poseSeq++%POSE_ANGLES.length];
  const shot=planPoseShot(buyer,pr);
  const pawns=isBuyout?[buyer,victim]:[buyer];
  pose={pos:camera.position.clone(),look:controls.target.clone(),fov:camera.fov,pawns,phase:'approach',angle:pr.name,buyout:isBuyout};
  controls.enabled=false;
  dismissEventCard();$('#tip').style.display='none';
  declutterPose(buyer);
  const city=ev.tile?ev.tile.name:'';
  /* Turkce ek uyumu: Sanghay'i, Bora'dan */
  const sonUnlu=ad=>(ad.toLocaleLowerCase('tr').match(/[aeıioöuü]/g)||['e']).pop();
  const belirtme=ad=>{const v=sonUnlu(ad),i='aı'.includes(v)?'ı':'ei'.includes(v)?'i':'ou'.includes(v)?'u':'ü';return `${ad}'${'aeıioöuü'.includes(ad.slice(-1).toLocaleLowerCase('tr'))?'y':''}${i}`};
  const ayrilma=ad=>`${ad}'${'fstkçşhp'.includes(ad.slice(-1).toLocaleLowerCase('tr'))?'t':'d'}${'aıou'.includes(sonUnlu(ad))?'a':'e'}n`;
  poseBar(isBuyout?`${shortName(buyer)}, ${belirtme(city)} ${ayrilma(shortName(victim))} kaptı!`:`${shortName(buyer)} · ${city} artık benim!`,buyer.color,isBuyout);
  const p0=shot.posAt(0),l0=shot.lookAt(0);
  turnPawn(buyer,yawTo(buyer.mesh.position,shot.posAt(.35)),240);
  play(buyer,'Celebrate',{once:false,speed:isBuyout?1.05:.88,fade:.12});
  emote(buyer,isBuyout?'cool':'happy',isBuyout?1900:2000,{scale:.34,y:1.78});
  investors.startPoseCameo(buyer,'cheer',shot.posAt(.5),{isBuyout,topY:TOPY});
  const startP=camera.position.clone(),startL=controls.target.clone(),startF=camera.fov;
  // 1) yaklasma (~0.38s / 0.36s)
  await poseTween(isBuyout?360:380,tok,k=>{
    const e=1-Math.pow(1-k,3);
    pose.pos.lerpVectors(startP,p0,e);pose.look.lerpVectors(startL,l0,e);pose.fov=startF+(pr.fov-startF)*e;
  });
  if(tok.cancelled)return;
  // 2) poz tutma / hafif yaklasma veya orbit (~1.38s / 1.22s)
  pose.phase='buyer';
  await poseTween(isBuyout?1220:1380,tok,k=>{
    const e=ease(k),cp=shot.posAt(e);
    pose.pos.copy(cp);pose.look.copy(shot.lookAt(e));pose.fov=pr.fov;
    if(pr.name==='orbit')buyer.mesh.rotation.y=yawTo(buyer.mesh.position,cp);
  });
  if(tok.cancelled)return;
  // 3) elinden alma ise kaybedene kisa kesme (~1.14s)
  if(isBuyout){
    pose.phase='victim';
    const vsign=poseSeq%2?1:-1;
    const vPr={side0:.72*vsign,side1:.48*vsign,dist0:3.05,dist1:2.42,h0:.88,h1:.76,orbit0:.08*vsign,orbit1:.02*vsign,lookY:1.14,fov:33};
    const vShot=planPoseShot(victim,vPr);
    declutterPose(victim);
    const vp0=vShot.posAt(0);
    pose.pos.copy(vp0);pose.look.copy(vShot.lookAt(0));pose.fov=vPr.fov;
    turnPawn(victim,yawTo(victim.mesh.position,vShot.posAt(.5)),180);
    play(victim,'Sad',{once:false,speed:.95,fade:.1});
    emote(victim,'angry',1600,{scale:.34,y:1.76});sfx('huff');
    investors.startPoseCameo(victim,'sad',vShot.posAt(.5),{topY:TOPY});
    await poseTween(1140,tok,k=>{
      const e=ease(k);pose.pos.copy(vShot.posAt(e));pose.look.copy(vShot.lookAt(e));
    });
    if(tok.cancelled)return;
  }
  // 4) eski kameraya yumusak donus (~0.44s / 0.48s)
  pose.phase='return';poseBar(null);investors.endPoseCameo();
  const fromP=pose.pos.clone(),fromL=pose.look.clone(),fromF=pose.fov;
  await poseTween(isBuyout?480:440,tok,k=>{
    const e=ease(k);
    pose.pos.lerpVectors(fromP,home,e);pose.look.lerpVectors(fromL,homeLook,e);pose.fov=fromF+(BASE_FOV-fromF)*e;
  });
  if(tok.cancelled)return;
  camera.position.copy(home);camera.fov=BASE_FOV;camera.updateProjectionMatrix();
  controls.target.copy(homeLook);controls.enabled=!director.on;
  declutterPose(null);
  for(const p of pawns)if(p&&!p.bankrupt)play(p,'Idle',{fade:.2});
  pose=null;poseTok=null;
}
async function flyPlane(p,idx,onPassStart){
  const own=plane.o&&!plane.busy,o=own?plane.o:(plane.o?plane.o.clone():new THREE.Group());
  if(own)plane.busy=true;else{world.add(o);o.position.copy(plane.home||tiles[AIRPORT].group.position)}
  const drop=pawnSlot(p,idx).add(V(0,1.1,0));
  p.mesh.visible=false;director.cut('fly',o);director.fx('UÇUŞ!',{tone:'teal',sub:p.name});
  startChase(o);
  let passPromise=null;
  if(onPassStart){
    // Ucak saat yonunde Baslangic uzerinden gecerken maasi hemen yatir
    setTimeout(()=>{if(onPassStart&&!passPromise)passPromise=Promise.resolve(onPassStart())},Math.max(250,Math.round(900/Math.max(1,getSpeed()))));
  }
  await takeOff(o,drop);
  stopChase();
  director.cut('follow',p.mesh);const sl=pawnSlot(p,idx);p.mesh.position.copy(sl);p.mesh.visible=true;p.vis=idx;sfx('pawnLand');ring(sl,p.color);emote(p,'cool');
  if(onPassStart&&!passPromise)await onPassStart();
  else if(passPromise)await passPromise;
  // ucak arkada kendi basina geri doner
  landBack(o).then(()=>{if(own){plane.busy=false;plane.next=performance.now()+30000}else world.remove(o)});
}
// bos zamanlarda ucak kendi turunu atar (sessiz)
async function sightseeing(){
  plane.busy=true;
  await takeOff(plane.o,V(-HALF*.55,4,-HALF*.35),false);
  await landBack(plane.o);
  plane.busy=false;plane.next=performance.now()+35000;
}

/* ------------------------------------------------------------- yuz ifadeleri */
const faces={};
function faceTexture(kind){
  if(faces[kind])return faces[kind];
  const c=document.createElement('canvas');c.width=c.height=160;const x=c.getContext('2d');
  const line=(pts,w=9,col='#2b1d14')=>{x.strokeStyle=col;x.lineWidth=w;x.lineCap='round';x.beginPath();x.moveTo(pts[0],pts[1]);if(pts.length===4)x.lineTo(pts[2],pts[3]);else x.quadraticCurveTo(pts[2],pts[3],pts[4],pts[5]);x.stroke()};
  const dot=(a,b,r,col='#2b1d14')=>{x.fillStyle=col;x.beginPath();x.arc(a,b,r,0,7);x.fill()};
  dot(80,80,74,'#2b1d14');dot(80,80,67,kind==='angry'?'#ff7a4d':kind==='sad'?'#9fc7ee':'#ffd54a');
  if(kind==='angry'){line([36,46,68,64]);line([124,46,92,64]);dot(56,76,9);dot(104,76,9);line([52,118,80,96,108,118])}
  else if(kind==='cool'){x.fillStyle='#14161c';x.beginPath();x.roundRect(26,56,48,32,12);x.roundRect(86,56,48,32,12);x.fill();line([70,64,90,64],7,'#14161c');line([36,63,48,63],5,'#8fd3ff');line([56,112,88,128,114,102])}
  else if(kind==='happy'){line([42,70,56,50,70,70]);line([90,70,104,50,118,70]);x.fillStyle='#7a2a1e';x.beginPath();x.arc(80,94,34,0,Math.PI);x.fill();line([46,94,114,94],6)}
  else if(kind==='shock'){dot(56,66,14,'#fff');dot(104,66,14,'#fff');dot(56,66,6);dot(104,66,6);dot(80,112,19,'#7a2a1e');line([40,36,68,30]);line([92,30,120,36])}
  else{line([40,58,68,48]);line([120,58,92,48]);dot(56,74,8);dot(104,74,8);line([54,118,80,98,106,118]);dot(112,98,9,'#2f86d6')}
  return faces[kind]=canvasTex(c);
}
// piyonun basinin ustunde kisa sureli ifade balonu
function emote(p,kind,ms=1600,{scale=.56,y=1.86}={}){
  if(!p?.mesh?.visible)return;
  if(p.bubble){p.bubble.material?.dispose?.();p.mesh.remove(p.bubble);p.bubble=null}
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:faceTexture(kind),depthTest:false}));
  s.position.set(0,y,0);s.renderOrder=20;p.mesh.add(s);p.bubble=s;
  tween(260,k=>s.scale.setScalar(scale*k*(1+Math.sin(k*Math.PI)*.35)));
  setTimeout(()=>{if(p.bubble===s){s.material?.dispose?.();p.mesh?.remove(s);p.bubble=null}},Math.max(500,ms/Math.sqrt(getSpeed())));
}
const yawTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
function turnPawn(p,yaw,ms=220){const from=p.mesh.rotation.y,d=Math.atan2(Math.sin(yaw-from),Math.cos(yaw-from));return tween(ms,k=>p.mesh.rotation.y=from+d*k)}
// baska bir piyonun yanindan havali yuruyusle gecer; digeri sinirli sinirli arkasindan bakar
async function swagger(p,idx,other){
  const a=p.mesh.position.clone(),o=other.mesh.position,end=pawnSlot(p,idx);
  const dir=V(o.x-a.x,0,o.z-a.z).normalize(),mid=V(o.x-dir.z*.52,TOPY,o.z+dir.x*.52);
  const curve=new THREE.CatmullRomCurve3([a,mid,end],false,'centripetal'),yaw0=other.mesh.rotation.y;
  play(p,'Walk',{speed:.85});emote(p,'cool');emote(other,'angry');sfx('whistle');
  await tween(1250,k=>{
    const q=curve.getPoint(k),t=curve.getTangent(k);p.mesh.position.set(q.x,TOPY,q.z);
    p.mesh.rotation.y=Math.atan2(t.x,t.z);p.mesh.rotation.z=Math.sin(k*Math.PI*4)*.09; // omuz salinimi
    other.mesh.rotation.y=yawTo(o,q);
  });
  p.mesh.rotation.z=0;p.vis=idx;turnPawn(other,yaw0,500);
}
// ayni karede bulusunca bakisma
async function faceOff(p,other){
  play(p,'Idle');turnPawn(p,yawTo(p.mesh.position,other.mesh.position));turnPawn(other,yawTo(other.mesh.position,p.mesh.position));
  emote(p,'angry');emote(other,'angry');sfx('huff');setTimeout(()=>{if(!paused)sfx('huff',1.25)},260/getSpeed());
  await sleep(900);
}
// olaylara gore ifadeler
function reactions(ev){
  const p=ev.player,others=P.filter(o=>o!==p&&!o.bankrupt);
  if(ev.type==='RentPaid'){const owner=P[ev.tile.owner-1];emote(p,'sad');if(owner){emote(owner,'happy');sfx('laugh')}}
  else if(ev.type==='PropertyBought'){const victim=others.find(o=>ev.description.includes(o.name));if(victim){emote(p,'cool');emote(victim,'angry');sfx('huff')}else emote(p,'happy')}
  else if(ev.type==='TeammateVisit')emote(p,'happy');
  else if(ev.type==='TaxPaid')emote(p,'sad');
  else if(ev.type==='ChanceCard')emote(p,p.inIsland?'shock':ev.amount<0?'sad':'happy');
  else if(ev.type==='FestivalOrganized'){emote(p,'happy');sfx('fanfare')}
  if(p.inIsland&&ev.type!=='TaxPaid'){emote(p,'shock');sfx('jail')}
}

/* aktif kare vurgusu */
const hl=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.28,depthWrite:false}));
hl.position.y=TOPY+.02;scene.add(hl);
function setHighlight(){const p=E.player;if(!p||p.bankrupt){hl.visible=false;return}const t=tiles[p.vis??p.pos];hl.visible=true;hl.position.x=t.group.position.x;hl.position.z=t.group.position.z;hl.rotation.y=t.group.rotation.y;hl.scale.set(t.w-.1,1,t.l-.1);hl.material.color.set(p.color)}

/* =========================================================================== UI */
addEventListener('pointerdown',()=>initAudio(),{once:true});addEventListener('keydown',()=>initAudio(),{once:true});
function log(){}
let shownCash=P.map(p=>p.cash);
const isHumanPlayer=p=>!(p.origIsBot??p.isBot);
const humanCount=()=>P.filter(isHumanPlayer).length;
const roleTag=p=>{
  if(online.active){
    const idx=p.id-1,sm=online.seatsMeta[idx];
    if(idx===online.seatIndex)return ' · sen';
    if(sm&&sm.human&&!sm.connected)return ' · geçici bot';
    if(sm&&sm.human)return ' · online';
    return ' · bot';
  }
  if(p.isBot)return '';
  return humanCount()===1?' · sen':' · insan';
};
function updateTurnBadge(){
  const tb=$('#turnBadge');if(!tb)return;
  tb.textContent=E.maxTurns?`Tur ${E.turn}/${E.maxTurns}`:`Tur ${E.turn}`;
}
let activeRollCardCtx=null; // { player, onUseCard(card) } — zar beklerken tiklanabilir proaktif kartlar
function isProactiveCardEligibleNow(p,card){
  if(!p||!card||card.trigger!=='proactive'||!E)return false;
  if(card.key==='free_house')return eligibleFreeHouseCities(E.board,p).length>0;
  if(card.key==='rent_double')return eligibleRentDoubleCities(E.board,p).length>0;
  if(card.key==='free_flight')return flightOptions(E.board,p,p.pos).length>0;
  return false;
}
function renderPlayers(){
  const box=$('#players');box.innerHTML='';
  if(E.teamMode){
    const tb=document.createElement('div');tb.className='team-board panel';
    tb.innerHTML=['A','B'].map(tm=>{
      const nw=teamNetWorth(E.board,P,tm),mono=teamMonopolyCount(E.board,tm),props=E.teamOwned(tm).length;
      return `<div class="tb-col t${tm}"><div class="tb-h"><span>${TEAMS[tm].name}</span><span>${mono?`★${mono}`:''}</span></div><div class="tb-v">${money(nw)}</div><div class="tb-s">${props} mülk</div></div>`;
    }).join('');
    box.appendChild(tb);
  }
  const showFullCardsFor=(p,i)=>{
    if(online.active)return i===online.seatIndex;
    if(p.isBot)return false;
    return humanCount()<=1||E.player===p;
  };
  P.forEach((p,i)=>{
    const d=document.createElement('div');
    d.className='pl panel'+(E.player===p?' active':'')+(p.bankrupt?' out':'')+(E.teamMode&&p.team?` team-${p.team}`:'');
    const own=E.owned(p).length,mono=E.teamMode?0:MONOPOLY_COUNT(E.board,p.id);
    const fullCards=showFullCardsFor(p,i);
    const hand=Array.isArray(p.cards)?p.cards:[];
    const cardCnt=fullCards?hand.length:(p.cardCount??hand.length);
    const badges=[p.inIsland?'🏝 adada':'',p.ticket?'✈ bilet':'',mono?`★${mono} tekel`:'',(!fullCards&&cardCnt>0)?`🃏 ${cardCnt}`:''].filter(Boolean).join(' · ');
    const rt=roleTag(p);
    d.innerHTML=`<i class="dot" style="background:${p.color}"></i><div class="nm">${E.teamMode?teamBadge(p.team):''}${escHtml(p.name)}${rt?`<span style="color:var(--muted);font-weight:500">${rt}</span>`:''}</div><div class="cash" data-i="${i}">${money(Math.round(shownCash[i]??p.cash))}</div><div class="sub">${own} mülk${p.cashflow?` · ${p.cashflow.profession}`:''}</div><div class="badges">${badges}</div>`;
    if(fullCards&&hand.length>0&&!p.bankrupt){
      const row=document.createElement('div');
      row.className='pl-cards';
      for(const c of hand){
        const canUse=!!(activeRollCardCtx&&activeRollCardCtx.player===p&&c.trigger==='proactive'&&isProactiveCardEligibleNow(p,c));
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='hcard'+(c.trigger==='reactive'?' reactive':'')+(canUse?' usable':'');
        btn.innerHTML=`<span class="hc-ic">${c.icon||'🃏'}</span><span>${escHtml(c.shortTitle||c.title)}</span>`;
        btn.title=c.title+': '+c.desc+(canUse?' (Kullanmak için tıkla)':(c.trigger==='reactive'?' (Gerektiğinde otomatik sorulur)':' (Kendi turunda zar atmadan önce kullanılır)'));
        if(canUse){
          btn.onclick=e=>{
            e.stopPropagation();
            activeRollCardCtx?.onUseCard(c);
          };
        }
        row.appendChild(btn);
      }
      d.appendChild(row);
    }
    box.appendChild(d);
  });
  if(E.player)$('#turnname').innerHTML=`${E.teamMode?teamBadge(E.player.team):''}${escHtml(E.player.name)}`;
  updateTurnBadge();setHighlight();
}
// Nakit animasyonu yalniz fark varken calisir (bosta DOM sorgusu yok)
let cashDirty=false;
function stepCashAnim(){
  if(paused||!cashDirty)return;
  let any=false;
  P.forEach((p,i)=>{
    const t=Math.max(p.cash,-9999);
    if(shownCash[i]===undefined)shownCash[i]=t;
    if(Math.abs(shownCash[i]-t)>0.5){
      any=true;
      shownCash[i]+=(t-shownCash[i])*.25;
      if(Math.abs(shownCash[i]-t)<2)shownCash[i]=t;
      const el=document.querySelector(`.cash[data-i="${i}"]`);
      if(el)el.textContent=money(Math.round(shownCash[i]));
    }
  });
  cashDirty=any;
}
let refreshQueue=Promise.resolve();
async function onChanged(){
  cashDirty=true;
  renderPlayers();syncAllTrays(false);
  recordWealth(E.turn);
  if($('#ledger').classList.contains('show'))renderLedger();
  refreshQueue=refreshQueue.then(async()=>{
    for(const t of tiles){
      const st=E.board.tiles[t.i];
      if(st.owner!==t.state.owner||st.level!==t.state.level||st.festival!==t.state.festival||(st.bonusMult||1)!==(t.state.bonusMult||1))await refreshTile(t);
    }
    refreshAllTileTextures();
  }).catch(e=>console.error(e));
  await refreshQueue;
  if($('#port').classList.contains('show'))renderPortfolio();
}
function floatText(p,txt,cls){
  if(!txt||director.showing)return;
  const v=p.mesh.position.clone();v.y+=1.8;v.project(camera);
  const e=document.createElement('div');e.className='float '+cls;e.textContent=txt;e.style.left=((v.x+1)/2*innerWidth)+'px';e.style.top=((1-v.y)/2*innerHeight)+'px';document.body.appendChild(e);setTimeout(()=>e.remove(),1600);
}
for(const evName of ['pointerdown','mousedown','wheel','touchstart']){
  $('#veil').addEventListener(evName,e=>e.stopPropagation());
}
async function modal(html,abortVal=''){
  if(director.showing){await director.waitClear();await sleep(IMPACT_GAP_MS)}
  return new Promise(res=>{
    let settled=false;
    // Karar penceresi acilirken ust uste binen yardimci panelleri kapat
    if($('#port').classList.contains('show'))togglePortfolio(false);
    if($('#ledger').classList.contains('show'))toggleLedger(false);
    dismissEventCard();
    hideTurnBanner();
    $('#tip').style.display='none';investors?.closeMenu();
    const finish=v=>{if(settled)return;settled=true;unsub();$('#veil').classList.remove('show');syncControlsLock();res(v)};
    const unsub=onSessionAbort(()=>finish(abortVal));
    $('#deedwrap').innerHTML=html;$('#veil').classList.add('show');syncControlsLock();
    $('#deedwrap').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>finish(b.dataset.v));
  });
}
function rentRows(t){
  const live=E.board.tile(t.index),mono=t.group!=='Tourism'&&isMonopoly(E.board,t.group);
  if(t.type==='SpecialCity')return [1,2,3].map(n=>`<div class="row"><span>${n} tatil yeri</span><b>${money(rentAtLevel(t,n,false,1))}</b></div>`).join('')+`<div class="row"><span>${TOURISM_WIN} tatil yeri</span><b>${money(rentAtLevel(t,TOURISM_WIN,false,1))} · Turizm Zaferi</b></div>`;
  return LEVEL_NAMES.map((n,lv)=>`<div class="row ${live.owner!==null&&lv===live.level?'cur':''}"><span>${n}${lv===0&&mono?' (2× Tekel)':''}</span><b>${money(rentAtLevel(t,lv,mono,1))}</b></div>`).join('')}
const deedHead=t=>{const th=thumbFor(t);return `<div class="deed-band" style="background:${GROUPS[t.group].c}"><div class="deed-band-l"><div class="eyebrow">Tapu · ${GROUPS[t.group].n}</div><h2>${t.name}</h2></div>${th?`<img class="deed-thumb" src="${th}" alt="${escHtml(t.name)}">`:''}</div>`};

/* ------------------------------------------------- sira duyurusu & merkezi uyari */
let turnBannerTm=null,lastTurnBannerSig='';
function hideTurnBanner(){
  if(turnBannerTm){clearTimeout(turnBannerTm);turnBannerTm=null}
  const el=$('#turnBanner');
  if(el){el.classList.remove('show','mine')}
}
function showTurnBanner(p,{force=false,sig=null}={}){
  if(!p||inMenu||document.hidden||getSpeed()>=20)return;
  if($('#veil').classList.contains('show')||$('#evt').classList.contains('show'))return;
  const key=sig??`${E?.turn||1}-${p.id}-${E?.consec||0}`;
  if(!force&&key===lastTurnBannerSig)return;
  lastTurnBannerSig=key;
  const el=$('#turnBanner');if(!el)return;
  const isMine=online.active?(p.id-1===online.seatIndex):(!p.isBot&&humanCount()===1);
  const turnLbl=E?.maxTurns?`Tur ${E.turn}/${E.maxTurns}`:`Tur ${E?.turn||1}`;
  const ey=isMine?`${turnLbl} · ${shortName(p)}`:turnLbl;
  const main=isMine?'SIRA SENDE!':`Sıra: ${shortName(p)}`;
  el.style.setProperty('--tb-col',p.color||'#d6452a');
  el.classList.toggle('mine',isMine);
  el.innerHTML=`<i class="tb-dot"></i><div class="tb-txt"><div class="tb-ey">${escHtml(ey)}</div><div class="tb-main">${escHtml(main)}</div></div>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  if(turnBannerTm)clearTimeout(turnBannerTm);
  const dur=Math.max(800,Math.round(1500/Math.min(2,Math.max(1,getSpeed()))));
  turnBannerTm=setTimeout(()=>{turnBannerTm=null;el.classList.remove('show')},dur);
}

let centerNoticeTm=null;
function hideCenterNotice(){
  if(centerNoticeTm){clearTimeout(centerNoticeTm);centerNoticeTm=null}
  const el=$('#centerNotice');
  if(el){el.classList.remove('show','err');el.textContent=''}
}
function showCenterNotice(text,kind='',ms=3800){
  const el=$('#centerNotice');if(!el||!text)return;
  if(centerNoticeTm){clearTimeout(centerNoticeTm);centerNoticeTm=null}
  el.textContent=text;
  el.classList.toggle('err',kind==='err');
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  centerNoticeTm=setTimeout(()=>{centerNoticeTm=null;el.classList.remove('show')},Math.max(1200,ms));
}

/* ------------------------------------------------- merkez bildirim karti (Business Tour) */
let evtDismiss=null;
function dismissEventCard(){
  if(evtDismiss){const fn=evtDismiss;evtDismiss=null;fn()}
  const e=$('#evt');if(e){e.classList.remove('show');e.innerHTML=''}
}
function eventCardStyle(ev){
  const t=ev.tile;
  if(ev.type==='ChanceCard')return {band:'#c93628',eyebrow:'ŞANS KARTI',title:ev.extra||ev.title.replace(/^ŞANS:\s*/i,''),icon:'<img src="assets/ui/chance_card_art.png" alt="">',chance:true};
  if(ev.type==='CardUsed')return {band:'#6d28d9',eyebrow:ev.extra||'ÖZEL KART',title:ev.title||'Kart Kullanıldı',icon:'<span class="ev-em">🃏</span>'};
  if(ev.type==='Bankrupt')return {band:'#6b1d2f',eyebrow:'OYUNCU ELENDİ',title:'İFLAS!',icon:'<span class="ev-em">💀</span>'};
  if(ev.type==='DecisionTimeout')return {band:'#a1421b',eyebrow:ev.extra||'KARAR SÜRESİ DOLDU',title:ev.title||'Süre Doldu',icon:'<span class="ev-em">⏱️</span>'};
  if(ev.type==='PropertySold'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:'#9a4d1e',eyebrow:`BORÇ SATIŞI${t?' · '+t.name.toUpperCase():''}`,title:ev.title||'Mülk Satıldı',icon:th?`<img src="${th}" alt="">`:'<span class="ev-em">🏚️</span>'};
  }
  if(ev.type==='RentPaid'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:g?.c||'#b53720',eyebrow:`${g?g.n.toUpperCase()+' · ':''}${t?.name||'KİRA'}`,title:'Kira Ödendi',icon:th?`<img src="${th}" alt="">`:'<img src="assets/ui/coin_gold.png" alt="">'};
  }
  if(ev.type==='TaxPaid')return {band:'#8c7650',eyebrow:ev.extra||'VERGİ DAİRESİ',title:ev.title||'Servet Vergisi (%10)',icon:'<span class="ev-em">🏛️</span>'};
  if(ev.type==='IslandPrison')return {band:'#1f7a6d',eyebrow:ev.extra||'KAYIP ADA',title:ev.title||'Kayıp Ada',icon:'<img src="assets/ui/icon_island.png" alt="">'};
  if(ev.type==='FestivalOrganized'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:'#c98a18',eyebrow:`DÜNYA FESTİVALİ${t?' · '+t.name.toUpperCase():''}`,title:ev.title||'Festival Başladı!',icon:th?`<img src="${th}" alt="">`:'<img src="assets/ui/icon_festival.png" alt="">'};
  }
  if(ev.type==='AirportFlight')return {band:'#35509e',eyebrow:'VIP HAVALİMANI',title:ev.title||'Uçuş Bileti',icon:'<img src="assets/ui/icon_airport.png" alt="">'};
  if(ev.type==='TeammateVisit'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:g?.c||'#1f7a6d',eyebrow:`ORTAK ZİYARETİ · ${t?.name||''}`,title:'Kira Yok!',icon:th?`<img src="${th}" alt="">`:'<span class="ev-em">🤝</span>'};
  }
  if(ev.type==='PropertyBought'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:g?.c||'#2b7a4b',eyebrow:`${g?g.n.toUpperCase()+' · ':''}${t?.name||''}`,title:ev.title||'Satın Alındı',icon:th?`<img src="${th}" alt="">`:'<img src="assets/ui/coin_gold.png" alt="">'};
  }
  if(ev.type==='UpgradeBuilt'){
    const g=t&&GROUPS[t.group];const th=thumbFor(t);
    return {band:g?.c||'#2f7d4a',eyebrow:`${g?g.n.toUpperCase()+' · ':''}${t?.name||''}`,title:ev.title||'İnşaat Tamamlandı',icon:th?`<img src="${th}" alt="">`:'<img src="assets/ui/icon_house.png" alt="">'};
  }
  if(ev.type==='PassRest')return {band:'#3e8a59',eyebrow:'BAŞLANGIÇ KARESİ',title:'Başlangıç Çizgisi',icon:'<span class="ev-em">🚩</span>'};
  return {band:'#3f5d99',eyebrow:t?.name||'OLAY',title:ev.title||'Bildirim',icon:'<span class="ev-em">🎲</span>'};
}
function showEventCard(ev,msOverride){
  dismissEventCard();
  const spd=getSpeed();
  if(document.hidden||spd>=20)return Promise.resolve();
  // Karar penceresi (#veil) aciksa ustune binme
  if($('#veil').classList.contains('show'))return Promise.resolve();
  hideTurnBanner();
  const sid=sessionId;
  const quick=['PassRest','TeammateVisit'].includes(ev.type);
  const baseMs=msOverride??(ev.type==='ChanceCard'?5500:(quick?3000:4500));
  const dur=Math.max(380,Math.round(baseMs/Math.max(1,spd)));
  const st=eventCardStyle(ev);
  const p=ev.player;
  const owner=ev.type==='RentPaid'&&ev.tile?.owner!=null?E.byId(ev.tile.owner):null;
  const whoHtml=p?`<div class="ev-who"><i style="background:${p.color}"></i>${E.teamMode?teamBadge(p.team):''}<span>${escHtml(shortName(p))}</span>${owner&&owner!==p?`<span style="opacity:.6">→</span><i style="background:${owner.color}"></i><span>${escHtml(shortName(owner))}</span>`:''}</div>`:'';
  const amtHtml=ev.amount?`<div class="ev-amt ${ev.amount>0?'pos':'neg'}">${ev.amount>0?'+':''}${money(ev.amount)}</div>`:'';
  const innerCard=`<div class="ev-card">
    <div class="ev-band" style="background:${st.band}">
      <div><div class="ey">${escHtml(st.eyebrow)}</div><h3>${escHtml(st.title)}</h3></div>
    </div>
    <div class="ev-body">
      <div class="ev-vis">${st.icon}</div>
      <div class="ev-desc">${escHtml(ev.description||'')}</div>
      ${amtHtml}
      ${whoHtml}
    </div>
    <div class="ev-foot"><span>Tıkla veya SPACE ile geç</span><span>${(dur/1000).toFixed(1)} sn</span></div>
    <div class="ev-bar"><i style="transition:transform ${dur}ms linear;transform:scaleX(1)"></i></div>
  </div>`;
  const e=$('#evt');
  e.innerHTML=`<div class="ev-scrim"></div>`+(st.chance
    ?`<div class="ev-flip"><div class="ev-face-back"><div class="q">?</div><div class="lbl">ŞANS</div></div>${innerCard}</div>`
    :innerCard);
  e.classList.add('show');
  if(st.chance)sfx('cardFlip');
  requestAnimationFrame(()=>{
    const bar=e.querySelector('.ev-bar i');
    if(bar)bar.style.transform='scaleX(0)';
  });
  return new Promise(res=>{
    let done=false;
    const finish=()=>{
      if(done)return;done=true;
      clearTimeout(tm);unsub();
      removeEventListener('keydown',onKey,true);
      e.onclick=null;
      if(evtDismiss===finish)evtDismiss=null;
      e.classList.remove('show');e.innerHTML='';
      res();
    };
    const onKey=ke=>{
      if(ke.code==='Space'&&!$('#veil').classList.contains('show')){
        ke.preventDefault();ke.stopPropagation();finish();
      }
    };
    evtDismiss=finish;
    const unsub=onSessionAbort(finish);
    e.onclick=()=>finish();
    addEventListener('keydown',onKey,true);
    const tm=setTimeout(()=>{if(sid===sessionId)finish();else finish()},dur);
  });
}
async function showEvent(ev){
  const sid=sessionId;
  await refreshQueue;
  if(sid!==sessionId)return;
  const isBuy=ev.type==='PropertyBought';
  const victim=isBuy?P.find(o=>o!==ev.player&&!o.bankrupt&&ev.description.includes(o.name)):null;
  investors?.onEvent(ev,{victim,monopoly:!!(ev.tile?.group&&isMonopoly(E.board,ev.tile.group))});
  const willPose=isBuy&&settings.poseCam&&getSpeed()<8&&!director.on&&ev.player?.mesh?.visible&&!document.hidden;
  if(willPose){
    dismissEventCard();
    eventFx(ev,{skipReactions:true,skipImpact:true});
    await runPose(ev,victim);
    if(sid!==sessionId)return;
    await sleep(320);
    if(sid!==sessionId)return;
    if(ev.amount&&ev.player?.mesh)floatText(ev.player,(ev.amount>0?'+':'')+money(ev.amount),ev.amount>0?'pos':'neg');
    await showEventCard(ev,3500);
    if(sid!==sessionId)return;
    await sleep(EVENT_BREATH_MS);
    return;
  }
  // Once vurgu yazisi (BENIM! / GUUUM! / KIRA! vb.) tamamen oynayip kaybolsun, ~700 ms nefes, sonra kart!
  dismissEventCard();
  eventFx(ev,{skipImpact:true});
  const hadImpact=await actionBeat(ev);
  if(sid!==sessionId)return;
  if(hadImpact){
    await sleep(IMPACT_GAP_MS);
    if(sid!==sessionId)return;
  }
  if(ev.amount&&ev.player?.mesh)floatText(ev.player,(ev.amount>0?'+':'')+money(ev.amount),ev.amount>0?'pos':'neg');
  await showEventCard(ev);
  if(sid!==sessionId)return;
  await sleep(EVENT_BREATH_MS);
}


/* ================================================== Defter (Servet Grafigi) & Portfoy */
const net=p=>p.cash+E.owned(p).reduce((s,t)=>s+invested(t),0);
let wealthHistory=[];
function recordWealth(turn=E.turn){
  const vals=P.map(p=>net(p));
  const last=wealthHistory[wealthHistory.length-1];
  if(last&&last.turn===turn)last.vals=vals;
  else wealthHistory.push({turn,label:turn===0?'Başl.':`T${turn}`,vals});
}
recordWealth(0);

/* ---- Inline SVG yardimcilari (Portfoy: PEAK yatirimci, ev/otel) ---- */
function peakInvestorSvg(color,size=32,puzzled=false){
  return `<svg width="${size}" height="${size}" viewBox="0 0 44 44" fill="none" aria-hidden="true" style="flex:none">
    <ellipse cx="22" cy="40" rx="11" ry="2.6" fill="rgba(43,29,20,.22)"/>
    <path d="M11 32 C10 19 13 9 22 9 C31 9 34 19 33 32 C32.6 36.5 28.5 39 22 39 C15.5 39 11.4 36.5 11 32 Z" fill="${color}" stroke="#2b1d14" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M13 15 C15 9.5 29 9.5 31 15 Z" fill="#eab43a" stroke="#2b1d14" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="17.8" cy="21.5" rx="3.4" ry="3.8" fill="#fffaf0" stroke="#2b1d14" stroke-width="1.8"/>
    <ellipse cx="26.2" cy="21.5" rx="3.4" ry="3.8" fill="#fffaf0" stroke="#2b1d14" stroke-width="1.8"/>
    <circle cx="${puzzled?18.4:18.2}" cy="${puzzled?20.8:22}" r="1.6" fill="#2b1d14"/>
    <circle cx="${puzzled?26.8:26.6}" cy="${puzzled?20.8:22}" r="1.6" fill="#2b1d14"/>
    ${puzzled
      ?'<path d="M19 29 Q22 27 25 29" stroke="#2b1d14" stroke-width="2.1" stroke-linecap="round"/><text x="35" y="13" font-size="11" font-weight="800" fill="#d6452a" font-family="Rubik,sans-serif">?</text>'
      :'<path d="M18.5 28 Q22 31.2 25.5 28" stroke="#2b1d14" stroke-width="2.1" stroke-linecap="round"/>'}
  </svg>`;
}
function levelIconsHtml(t){
  if(t.type==='SpecialCity'){
    return `<span class="dm-lv" title="Tatil Yeri"><svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M10 17V9" stroke="#6f4e2b" stroke-width="2.2" stroke-linecap="round"/><path d="M10 9C6.5 6.5 4 7.5 3 9.5C5.5 9.2 7.5 9.6 10 9Z" fill="#2b9d5b" stroke="#2b1d14" stroke-width="1.2"/><path d="M10 9C13.5 6.5 16 7.5 17 9.5C14.5 9.2 12.5 9.6 10 9Z" fill="#2b9d5b" stroke="#2b1d14" stroke-width="1.2"/><path d="M10 9C8 5.2 12 5.2 10 9Z" fill="#37b86c" stroke="#2b1d14" stroke-width="1.1"/></svg> Tatil</span>`;
  }
  if(t.level===0){
    return `<span class="dm-lv" title="Boş arsa"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="12" height="9" rx="2" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2"/></svg> Arsa</span>`;
  }
  if(t.level===HOTEL_LEVEL){
    return `<span class="dm-lv" title="Otel / Simge Yapı (Devralınamaz)"><svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M3 16V7L10 3L17 7V16H3Z" fill="#eab43a" stroke="#2b1d14" stroke-width="1.8" stroke-linejoin="round"/><rect x="8" y="10" width="4" height="6" fill="#d6452a" stroke="#2b1d14" stroke-width="1.3"/></svg> Otel 🔒</span>`;
  }
  const h=`<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M2 8L8 3L14 8V14H2V8Z" fill="#2fa35e" stroke="#2b1d14" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  return `<span class="dm-lv" title="${t.level} Ev">${h.repeat(t.level)} ${t.level} Ev</span>`;
}

function investorCountOf(pi){return investors?investors.list.filter(inv=>inv.team===pi).length:0}

/* ---- Ortak overlay yonetimi & tiklama yalitimi ---- */
function isOverlayOpen(){
  return $('#ledger').classList.contains('show')||$('#port').classList.contains('show')
    ||$('#pause').classList.contains('show')||$('#settings').classList.contains('show')
    ||$('#howto').classList.contains('show')||$('#setup').classList.contains('show')
    ||$('#online').classList.contains('show')
    ||$('#menu').classList.contains('show')||$('#win').classList.contains('show')
    ||$('#tut').classList.contains('show');
}
function isAnyModalOpen(){return isOverlayOpen()||$('#veil').classList.contains('show')}
function syncControlsLock(){
  if(isAnyModalOpen()||paused){
    $('#tip').style.display='none';
    investors?.closeMenu();
    controls.enabled=inMenu&&!$('#setup').classList.contains('show')&&!$('#online').classList.contains('show')&&!$('#settings').classList.contains('show')&&!$('#howto').classList.contains('show');
  }else{
    controls.enabled=!director.on&&!pose&&!chase&&!winCamTarget;
  }
}
function bindOverlayIsolation(el,closeFn){
  el.addEventListener('click',e=>{if(e.target===el)closeFn()});
  for(const evName of ['pointerdown','mousedown','wheel','touchstart'])el.addEventListener(evName,e=>e.stopPropagation());
}

/* =================== DEFTER PANELI (YALNIZCA SERVET GRAFIGI) =================== */
const ledHidden=new Set();
let ledShellReady=false,ledHoverIdx=null,ledChartMeta=null;

function niceStep(range,targetTicks=5){
  const raw=Math.max(range,1)/Math.max(targetTicks,1);
  const steps=[50,100,200,250,500,1000,2000,2500,5000,10000,20000,50000];
  return steps.find(s=>s>=raw)||Math.ceil(raw/10000)*10000;
}

function updateLedgerHover(idx){
  ledHoverIdx=idx;
  const svg=$('#lgSvg'),tip=$('#lgTip'),m=ledChartMeta;
  if(!svg||!tip||!m)return;
  const hl=svg.querySelector('#lgHoverG');
  if(idx===null||idx<0||idx>=m.pts.length){
    if(hl)hl.innerHTML='';
    tip.classList.add('hidden');
    return;
  }
  const pt=m.pts[idx],x=m.xAt(idx);
  const dots=P.map((p,pi)=>{
    if(ledHidden.has(p.id))return '';
    const y=m.yAt(pt.vals[pi]);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${p.color}" stroke="var(--m-paper)" stroke-width="2.4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.8" fill="none" stroke="var(--m-border)" stroke-width="1.3"/>`;
  }).join('');
  if(hl){
    hl.innerHTML=`<line x1="${x.toFixed(1)}" y1="${m.MT}" x2="${x.toFixed(1)}" y2="${m.MT+m.PH}" stroke="var(--m-text)" stroke-opacity=".35" stroke-width="1.6" stroke-dasharray="4 4"/>${dots}`;
  }
  const sorted=P.map((p,pi)=>({p,pi,v:pt.vals[pi]})).sort((a,b)=>b.v-a.v);
  tip.innerHTML=`<div class="lg-tip-hd"><span>${pt.turn===0?'Başlangıç':`Tur ${pt.turn}`}</span><span style="font-size:10.5px;color:var(--m-muted);font-family:var(--ui);font-weight:700">Servet</span></div>`+
    sorted.map(({p,v})=>`<div class="lg-tip-row ${ledHidden.has(p.id)?'dim':''}">
      <span class="lg-tip-l"><i style="background:${p.color}"></i>${E.teamMode?teamBadge(p.team):''}${escHtml(shortName(p))}${!p.isBot?' (İnsan)':''}</span>
      <b>${money(v)}</b>
    </div>`).join('');
  tip.classList.remove('hidden');
  const box=$('#lgBox');
  if(box){
    const bw=box.clientWidth,bh=box.clientHeight,tw=tip.offsetWidth||200,th=tip.offsetHeight||130;
    const left=x+18+tw<=bw-8?x+18:Math.max(8,x-tw-18);
    const visYs=P.map((p,pi)=>ledHidden.has(p.id)?null:m.yAt(pt.vals[pi])).filter(y=>y!==null);
    const avgY=visYs.length?visYs.reduce((a,b)=>a+b,0)/visYs.length:m.MT+m.PH*.35;
    const top=Math.max(10,Math.min(bh-th-10,avgY-th*.5));
    tip.style.left=Math.round(left)+'px';
    tip.style.top=Math.round(top)+'px';
  }
}

function ensureLedgerShell(){
  if(ledShellReady)return;
  const modalEl=$('#ledger .gg-modal');
  modalEl.innerHTML=`
    <div class="gg-head">
      <div class="gg-title">
        <div class="gg-title-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg></div>
        <h2>DEFTER</h2>
        <span class="gg-sub" id="lgSub">Servet Grafiği</span>
      </div>
      <div class="gg-head-r">
        <button class="gg-close" id="lgClose" title="Kapat (ESC)">✕ <kbd>ESC</kbd></button>
      </div>
    </div>
    <div class="lg-legbar" id="lgLegBar"></div>
    <div class="lg-stage">
      <div class="lg-canvas-box" id="lgBox">
        <svg class="lg-svg" id="lgSvg" aria-label="Oyuncu servet grafiği"></svg>
        <div class="lg-tip hidden" id="lgTip"></div>
      </div>
    </div>`;
  modalEl.querySelector('#lgClose').onclick=()=>toggleLedger(false);
  const svg=modalEl.querySelector('#lgSvg');
  svg.addEventListener('pointermove',e=>{
    const m=ledChartMeta;if(!m||!m.pts.length)return;
    const r=svg.getBoundingClientRect();if(!r.width)return;
    const mx=(e.clientX-r.left)*(m.W/r.width);
    if(mx<m.ML-14||mx>m.ML+m.PW+18){updateLedgerHover(null);return}
    const idx=m.pts.length<=1?0:Math.max(0,Math.min(m.pts.length-1,Math.round(((mx-m.ML)/m.PW)*(m.pts.length-1))));
    updateLedgerHover(idx);
  });
  svg.addEventListener('pointerleave',()=>updateLedgerHover(null));
  ledShellReady=true;
}

function renderLedger(){
  ensureLedgerShell();
  const pts=wealthHistory;
  const sub=$('#lgSub');
  if(sub)sub.textContent=E.teamMode
    ?`Tur ${E.turn} · A Takımı ${money(teamNetWorth(E.board,P,'A'))} vs B Takımı ${money(teamNetWorth(E.board,P,'B'))}`
    :`Tur ${E.turn} · Servet Grafiği`;

  // Lejant: guncel servete gore buyukten kucuge
  const ranked=P.map((p,pi)=>({p,pi,w:net(p)})).sort((a,b)=>b.w-a.w);
  const legBar=$('#lgLegBar');
  legBar.innerHTML=ranked.map(({p,w},rk)=>`
    <button class="lg-leg ${ledHidden.has(p.id)?'off':''}" data-lgp="${p.id}" title="Çizgiyi gizle / göster">
      <i class="lg-leg-sw" style="background:${p.color}"></i>
      <div class="lg-leg-mid">
        <div class="lg-leg-nm">${E.teamMode?teamBadge(p.team):''}${escHtml(shortName(p))}<span>${p.bankrupt?'İflas':(!p.isBot?(humanCount()===1?'Sen':'İnsan'):'Bot')}</span></div>
        <div class="lg-leg-val">${money(w)}</div>
      </div>
      <span class="lg-leg-rk">#${rk+1}</span>
    </button>`).join('');
  legBar.querySelectorAll('[data-lgp]').forEach(btn=>{
    btn.onclick=()=>{
      const id=+btn.dataset.lgp;
      if(ledHidden.has(id))ledHidden.delete(id);else ledHidden.add(id);
      renderLedger();
    };
  });

  // Buyuk SVG grafik olculeri (gercek piksel oranina gore)
  const box=$('#lgBox'),svg=$('#lgSvg');
  const W=Math.max(420,Math.round(box?.clientWidth||1040));
  const H=Math.max(260,Math.round(box?.clientHeight||490));
  const ML=78,MR=158,MT=26,MB=38;
  const PW=Math.max(140,W-ML-MR),PH=Math.max(120,H-MT-MB);

  const activePlayers=P.map((p,pi)=>({p,pi})).filter(({p})=>!ledHidden.has(p.id));
  const scalePlayers=activePlayers.length?activePlayers:P.map((p,pi)=>({p,pi}));
  let rawMin=Infinity,rawMax=-Infinity;
  for(const pt of pts){
    for(const {pi} of scalePlayers){
      const v=pt.vals[pi];
      if(v<rawMin)rawMin=v;
      if(v>rawMax)rawMax=v;
    }
  }
  if(!Number.isFinite(rawMin)){rawMin=0;rawMax=2000}
  if(rawMax-rawMin<300){rawMin=Math.max(0,rawMin-250);rawMax+=250}
  const step=niceStep(rawMax-rawMin,5);
  const yMin=Math.max(0,Math.floor(rawMin/step)*step);
  let yMax=Math.ceil(rawMax/step)*step;
  if(yMax<=yMin)yMax=yMin+step*2;

  const xAt=i=>pts.length<=1?ML+PW*.48:ML+(i/(pts.length-1))*PW;
  const yAt=v=>MT+PH-((v-yMin)/(yMax-yMin||1))*PH;

  // Y ekseni & yatay kilavuz cizgileri
  const yTicks=[];
  for(let v=yMin;v<=yMax+.5;v+=step)yTicks.push(Math.round(v));
  const yGridSvg=yTicks.map(v=>{
    const y=yAt(v).toFixed(1);
    const isBase=v===yMin;
    return `<line x1="${ML}" y1="${y}" x2="${ML+PW}" y2="${y}" stroke="currentColor" stroke-opacity="${isBase?.28:.14}" stroke-width="${isBase?1.5:1.1}" ${isBase?'':'stroke-dasharray="4 4"'}/>`+
      `<text x="${ML-10}" y="${+y+4}" text-anchor="end" font-size="11.5" font-weight="700" fill="currentColor" fill-opacity=".68" font-family="var(--ui)">${money(v)}</text>`;
  }).join('');

  // X ekseni (uzun oyunda 60+ tur sikismadan akilli aralik)
  const xTickIdxs=[];
  if(pts.length<=1){
    xTickIdxs.push(0);
  }else{
    const maxTicks=Math.max(2,Math.floor(PW/74));
    const xSteps=[1,2,5,10,15,20,25,50,100,200];
    const xs=xSteps.find(s=>(pts.length-1)/s<=maxTicks)||Math.ceil((pts.length-1)/maxTicks);
    for(let i=0;i<pts.length;i+=xs)xTickIdxs.push(i);
    const lastI=pts.length-1;
    if(xTickIdxs[xTickIdxs.length-1]!==lastI){
      const prevX=xAt(xTickIdxs[xTickIdxs.length-1]);
      if(xAt(lastI)-prevX<48&&xTickIdxs.length>1)xTickIdxs[xTickIdxs.length-1]=lastI;
      else xTickIdxs.push(lastI);
    }
  }
  const xGridSvg=xTickIdxs.map(i=>{
    const x=xAt(i).toFixed(1);
    return `<line x1="${x}" y1="${MT}" x2="${x}" y2="${MT+PH}" stroke="currentColor" stroke-opacity=".08" stroke-width="1"/>`+
      `<line x1="${x}" y1="${MT+PH}" x2="${x}" y2="${MT+PH+5}" stroke="currentColor" stroke-opacity=".35" stroke-width="1.4"/>`+
      `<text x="${x}" y="${MT+PH+20}" text-anchor="middle" font-size="11.5" font-weight="700" fill="currentColor" fill-opacity=".72" font-family="var(--ui)">${pts[i].label}</text>`;
  }).join('');

  // Cizgiler (lider en ustte cizilsin)
  const drawOrder=[...activePlayers].sort((a,b)=>pts[pts.length-1].vals[a.pi]-pts[pts.length-1].vals[b.pi]);
  const showNodeDots=pts.length>1&&pts.length<=22;
  const linesSvg=drawOrder.map(({p,pi})=>{
    if(pts.length===1)return '';
    const d=pts.map((pt,i)=>`${i===0?'M':'L'}${xAt(i).toFixed(1)},${yAt(pt.vals[pi]).toFixed(1)}`).join(' ');
    const dash=p.bankrupt?' stroke-dasharray="8 6"':'';
    const dots=showNodeDots?pts.slice(0,-1).map((pt,i)=>`<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(pt.vals[pi]).toFixed(1)}" r="3.1" fill="${p.color}" stroke="var(--m-paper)" stroke-width="1.5"/>`).join(''):'';
    return `<path d="${d}" fill="none" stroke="var(--m-paper)" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`+
      `<path d="${d}" fill="none" stroke="${p.color}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" opacity="${p.bankrupt?.55:1}"${dash}/>${dots}`;
  }).join('');

  // Sag uctaki noktalar + ust uste binmeyi onleyen etiket yerlesimi
  const lastI=pts.length-1;
  const endItems=activePlayers.map(({p,pi})=>{
    const val=pts[lastI].vals[pi];
    return {p,pi,val,x:xAt(lastI),y:yAt(val),ly:yAt(val),dx:0};
  }).sort((a,b)=>a.y-b.y||a.pi-b.pi);

  // Cakisan uc noktalari kucuk yatay ofsetle okunur kil
  for(let i=1;i<endItems.length;i++){
    if(Math.abs(endItems[i].y-endItems[i-1].y)<8){
      endItems[i].dx=endItems[i-1].dx===0?-5:endItems[i-1].dx>0?-endItems[i-1].dx-4:-endItems[i-1].dx+4;
    }
  }
  // Etiketleri dikeyde cakismayacak sekilde ayir (top-down + bottom-up clamp)
  const minGap=26,topLim=MT+12,botLim=MT+PH-12;
  for(let i=0;i<endItems.length;i++){
    endItems[i].ly=Math.max(topLim,Math.min(botLim,endItems[i].ly));
    if(i>0&&endItems[i].ly-endItems[i-1].ly<minGap)endItems[i].ly=endItems[i-1].ly+minGap;
  }
  if(endItems.length&&endItems[endItems.length-1].ly>botLim){
    endItems[endItems.length-1].ly=botLim;
    for(let i=endItems.length-2;i>=0;i--){
      if(endItems[i+1].ly-endItems[i].ly<minGap)endItems[i].ly=endItems[i+1].ly-minGap;
    }
  }

  const labelX=ML+PW+16;
  const labelW=Math.max(122,MR-24);
  const endsSvg=endItems.map(it=>{
    const dotX=it.x+it.dx;
    const leader=`<path d="M${(dotX+6).toFixed(1)},${it.y.toFixed(1)} C${(dotX+13).toFixed(1)},${it.y.toFixed(1)} ${(labelX-10).toFixed(1)},${it.ly.toFixed(1)} ${(labelX-2).toFixed(1)},${it.ly.toFixed(1)}" fill="none" stroke="${it.p.color}" stroke-width="1.6" stroke-opacity=".75"/>`;
    const dot=`<circle cx="${dotX.toFixed(1)}" cy="${it.y.toFixed(1)}" r="5.4" fill="${it.p.color}" stroke="var(--m-paper)" stroke-width="2.2"/><circle cx="${dotX.toFixed(1)}" cy="${it.y.toFixed(1)}" r="6.2" fill="none" stroke="var(--m-border)" stroke-width="1.3"/>`;
    const pill=`<g transform="translate(${labelX},${(it.ly-11).toFixed(1)})">
      <rect width="${labelW}" height="22" rx="6" fill="var(--m-card)" stroke="var(--m-border)" stroke-width="1.5"/>
      <circle cx="10" cy="11" r="4" fill="${it.p.color}" stroke="var(--m-border)" stroke-width="1.1"/>
      <text x="19" y="14.5" font-size="11" font-weight="700" fill="var(--m-text)" font-family="var(--ui)">${shortName(it.p)}</text>
      <text x="${labelW-7}" y="14.5" text-anchor="end" font-size="11" font-weight="800" fill="var(--m-text)" font-family="var(--ui)">${money(it.val)}</text>
    </g>`;
    return leader+dot+pill;
  }).join('');

  const earlyHint=pts.length<=1?`<text x="${ML+PW*.48}" y="${MT+PH-12}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" fill-opacity=".55" font-family="var(--ui)">Oyun ilerledikçe her tur otomatik eklenir</text>`:'';
  const emptyHint=!activePlayers.length?`<text x="${ML+PW*.5}" y="${MT+PH*.5}" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor" fill-opacity=".55" font-family="var(--ui)">Üstten en az bir oyuncu seçin</text>`:'';

  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=`
    <g>${yGridSvg}${xGridSvg}</g>
    <g>${linesSvg}</g>
    <g>${endsSvg}</g>
    ${earlyHint}${emptyHint}
    <g id="lgHoverG"></g>`;

  ledChartMeta={pts,W,H,ML,MT,PW,PH,xAt,yAt};
  if(ledHoverIdx!==null)updateLedgerHover(Math.min(ledHoverIdx,pts.length-1));
}

function toggleLedger(show){
  const l=$('#ledger'),on=show??!l.classList.contains('show');
  if(on&&$('#port').classList.contains('show'))togglePortfolio(false);
  l.classList.toggle('show',on);
  $('#bLedger').classList.toggle('on',on);
  if(!on)updateLedgerHover(null);
  syncControlsLock();
  if(on){sfx('cardFlip');renderLedger()}
}
$('#bLedger').onclick=()=>toggleLedger();
bindOverlayIsolation($('#ledger'),()=>toggleLedger(false));
addEventListener('resize',()=>{if($('#ledger').classList.contains('show'))renderLedger()});

/* =================== PORTFOY PANELI (TEK EKRAN YAN YANA SUTUNLAR) =================== */
let portOpenTile=null;

function focusTileOnBoard(tileIdx){
  const t=tiles[tileIdx];if(!t)return;
  togglePortfolio(false);
  cancelPose();chase=null;if(director.on)director.set(false);
  const target=t.group.position.clone();
  const fromT=controls.target.clone();
  tween(500,k=>{controls.target.lerpVectors(fromT,target,ease(k))});
  ring(target,'#eab43a');
}

function renderCardDrawer(t){
  const mono=t.group!=='Tourism'&&isMonopoly(E.board,t.group);
  const owner=t.owner!==null?E.byId(t.owner):null;
  const ownedResorts=owner&&t.group==='Tourism'?E.board.byGroup('Tourism').filter(x=>x.owner!==null&&ownerKey(E.board,x.owner)===ownerKey(E.board,owner.id)).length:0;
  const rows=t.type==='SpecialCity'
    ?[1,2,3].map(n=>`<div class="pt-c-r ${ownedResorts===n?'cur':''}"><span>${n} tatil yeri</span><b>${money(rentAtLevel(t,n,false,t.festival))}</b></div>`).join('')+`<div class="pt-c-r ${ownedResorts>=TOURISM_WIN?'cur':''}"><span>${TOURISM_WIN} tatil yeri</span><b>${money(rentAtLevel(t,TOURISM_WIN,false,t.festival))} · Zafer</b></div>`
    :LEVEL_NAMES.map((nm,lv)=>{
      const r=rentAtLevel(t,lv,mono,t.festival);
      return `<div class="pt-c-r ${t.level===lv?'cur':''}"><span>${nm}</span><b>${money(r)}</b></div>`;
    }).join('');
  const buyTxt=(t.type==='SpecialCity'||t.level===HOTEL_LEVEL)?'Devralınamaz 🔒':`Devralma ${money(buyoutCost(t))}`;
  return `<div class="pt-c-drawer">${rows}<div class="pt-c-foot"><span>${buyTxt}</span><button type="button" class="pt-c-loc" data-focus="${t.index}">📍 Göster</button></div></div>`;
}

function renderPortfolio(){
  const wrap=$('#port');
  const prevScrolls=[...wrap.querySelectorAll('.pt-col-list')].map(el=>el.scrollTop);
  const modalEl=wrap.querySelector('.gg-modal');

  const colsHtml=P.map((pl)=>{
    const owned=E.owned(pl).sort((a,b)=>a.index-b.index);
    const isCur=E.player===pl;
    const cardsHtml=owned.length
      ?owned.map(t=>{
        const g=GROUPS[t.group],th=thumbFor(t),isOpen=portOpenTile===t.index;
        const mono=t.group!=='Tourism'&&isMonopoly(E.board,t.group);
        return `<div class="pt-card ${isOpen?'open':''}" data-tile="${t.index}">
          <div class="pt-c-band" style="background:${g.c}">
            <span class="pt-c-name">${escHtml(t.name)}</span>
            <span class="pt-c-badges">${(t.bonusMult||1)>1?'<span class="pt-c-fest" title="Kira 2× Kartı">⚡2×</span>':''}${mono?'<span class="pt-c-mono" title="Tekel 2×">★</span>':''}${t.festival>1?`<span class="pt-c-fest">${t.festival}×</span>`:''}</span>
          </div>
          <div class="pt-c-main">
            ${th?`<img class="pt-c-img" src="${th}" alt="${escHtml(t.name)}">`:''}
            <div class="pt-c-info">
              <div class="pt-c-top">
                <span class="pt-c-rent">${money(calcRent(E.board,t))}</span>
              </div>
              <div class="pt-c-lv">${levelIconsHtml(t)}</div>
            </div>
          </div>
          ${isOpen?renderCardDrawer(t):''}
        </div>`;
      }).join('')
      :`<div class="pt-none">${pl.bankrupt?'İflas etti':'Henüz mülk yok'}</div>`;

    return `<div class="pt-col ${pl.bankrupt?'out':''} ${isCur?'active':''}" style="--pcol:${pl.color}">
      <div class="pt-col-hd">
        <div class="pt-col-who">
          <i class="pt-dot" style="background:${pl.color}"></i>
          <span class="pt-pname">${E.teamMode?teamBadge(pl.team):''}${escHtml(shortName(pl))}</span>
        </div>
        <span class="pt-pcash">${money(pl.cash)}</span>
      </div>
      <div class="pt-col-list gg-scroll">${cardsHtml}</div>
    </div>`;
  }).join('');

  modalEl.innerHTML=`
    <div class="gg-head">
      <div class="gg-title">
        <div class="gg-title-ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="8" y1="14" x2="16" y2="14"/></svg></div>
        <h2>PORTFÖY</h2>
        <span class="gg-sub">Tüm Oyuncular · Kartlara tıkla: kira basamakları</span>
      </div>
      <div class="gg-head-r">
        <button class="gg-close" id="ptClose" title="Kapat (ESC)">✕ <kbd>ESC</kbd></button>
      </div>
    </div>
    <div class="pt-cols" style="--pcols:${Math.max(2,P.length)}">${colsHtml}</div>`;

  wrap.querySelector('#ptClose').onclick=()=>togglePortfolio(false);
  wrap.querySelectorAll('.pt-card[data-tile]').forEach(card=>{
    card.addEventListener('click',e=>{
      if(e.target.closest('[data-focus]'))return;
      const idx=+card.dataset.tile;
      portOpenTile=portOpenTile===idx?null:idx;
      renderPortfolio();
    });
  });
  wrap.querySelectorAll('[data-focus]').forEach(btn=>{
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      focusTileOnBoard(+btn.dataset.focus);
    });
  });
  const lists=[...wrap.querySelectorAll('.pt-col-list')];
  lists.forEach((el,i)=>{if(prevScrolls[i])el.scrollTop=prevScrolls[i]});
}

function togglePortfolio(show){
  const p=$('#port'),on=show??!p.classList.contains('show');
  if(on&&$('#ledger').classList.contains('show'))toggleLedger(false);
  p.classList.toggle('show',on);
  $('#bPort').classList.toggle('on',on);
  syncControlsLock();
  if(on){
    sfx('cardFlip');renderPortfolio();
  }
}
$('#bPort').onclick=()=>togglePortfolio();
bindOverlayIsolation($('#port'),()=>togglePortfolio(false));

/* ================================================== Ayarlar, Kurulum, Duraklat, Kayit */
let settingsReturnTo=null; // 'menu' | 'pause' | null
function syncSettingsUI(){
  const sfxEl=$('#setSfx'),bgmEl=$('#setBgm');
  if(sfxEl){sfxEl.value=settings.sfxVol;$('#setSfxVal').textContent=settings.sfxVol+'%'}
  if(bgmEl){bgmEl.value=settings.bgmVol;$('#setBgmVal').textContent=settings.bgmVol+'%'}
  document.querySelectorAll('#setQuality [data-qual]').forEach(b=>b.classList.toggle('on',b.dataset.qual===settings.quality));
  document.querySelectorAll('#setSpeed [data-spd]').forEach(b=>b.classList.toggle('on',Number(b.dataset.spd)===settings.speed));
  const bAct=$('#setAct');if(bAct){bAct.textContent=settings.actionCam?'Açık':'Kapalı';bAct.classList.toggle('on',settings.actionCam)}
  const bPose=$('#setPose');if(bPose){bPose.textContent=settings.poseCam?'Açık':'Kapalı';bPose.classList.toggle('on',settings.poseCam)}
  const bInv=$('#setInv');if(bInv){bInv.textContent=settings.investorsOn?'Açık':'Kapalı';bInv.classList.toggle('on',settings.investorsOn)}
}
function applyAllSettings(){
  setSfxVolume(settings.sfxVol/100);
  setBgmVolume(settings.bgmVol/100);
  director.setSpeed(getSpeed());
  investors?.setSpeed(getSpeed());
  investors?.setVisible(settings.investorsOn);
  if(E)E.raidsEnabled=settings.investorsOn;
  if(!settings.investorsOn)cancelLocalRaids();
  if(!inMenu&&director.on!==settings.actionCam)director.set(settings.actionCam);
  applyRendererTier();
  persistSettings();
  syncSettingsUI();
}
function openSettings(from){
  settingsReturnTo=from||null;
  if(from==='pause')$('#pause').classList.remove('show');
  syncSettingsUI();
  $('#settings').classList.add('show');
  syncControlsLock();
}
function closeSettings(){
  $('#settings').classList.remove('show');
  if(settingsReturnTo==='pause'&&!inMenu){$('#pause').classList.add('show')}
  settingsReturnTo=null;
  syncControlsLock();
}
$('#setSfx').oninput=e=>{initAudio();settings.sfxVol=+e.target.value;applyAllSettings()};
$('#setBgm').oninput=e=>{initAudio();settings.bgmVol=+e.target.value;applyAllSettings()};
document.querySelectorAll('#setQuality [data-qual]').forEach(b=>b.onclick=()=>{settings.quality=b.dataset.qual;if(settings.quality==='auto'){autoTier=0;slowAccum=0}applyAllSettings()});
document.querySelectorAll('#setSpeed [data-spd]').forEach(b=>b.onclick=()=>{settings.speed=+b.dataset.spd;applyAllSettings()});
$('#setAct').onclick=()=>{settings.actionCam=!settings.actionCam;applyAllSettings()};
$('#setPose').onclick=()=>{settings.poseCam=!settings.poseCam;applyAllSettings()};
$('#setInv').onclick=()=>{settings.investorsOn=!settings.investorsOn;applyAllSettings()};
$('#setClose').onclick=$('#setDone').onclick=closeSettings;
bindOverlayIsolation($('#settings'),closeSettings);

/* ---- Nasil Oynanir ---- */
function openHowTo(){$('#howto').classList.add('show');syncControlsLock()}
function closeHowTo(){$('#howto').classList.remove('show');syncControlsLock()}
$('#howtoClose').onclick=$('#howtoOk').onclick=closeHowTo;
bindOverlayIsolation($('#howto'),closeHowTo);

/* ---- Duraklatma Menusu ---- */
function setPaused(on){
  if(inMenu||E.over)return;
  const next=!!on;
  if(!online.active&&paused===next&&$('#pause').classList.contains('show')===next)return;
  if(online.active&&$('#pause').classList.contains('show')===next)return;
  paused=online.active?false:next;
  if(next){
    const curName=E.player?`${shortName(E.player)}${E.teamMode&&E.player.team?` (${E.player.team})`:''}`:'—';
    const turnStr=E.maxTurns?`Tur ${E.turn} / ${E.maxTurns}`:`Tur ${E.turn}`;
    $('#pauseInfo').textContent=`${online.active?`Online Oda ${online.code} · `:''}${E.teamMode?'2v2 Takımlı · ':''}${turnStr} · Sıra: ${curName}`;
    $('#pRestart').classList.toggle('hidden',online.active);
    $('#pMainMenu').textContent=online.active?'Odadan Ayrıl':'Ana Menü';
    $('#pause').classList.add('show');
  }else{
    $('#pause').classList.remove('show');
    flushPauseWaiters();
  }
  syncControlsLock();
}
$('#bPause').onclick=()=>{if(!inMenu&&!E.over&&!$('#veil').classList.contains('show'))setPaused(!$('#pause').classList.contains('show'))};
$('#pauseClose').onclick=$('#pResume').onclick=()=>setPaused(false);
$('#pSettings').onclick=()=>openSettings('pause');
$('#pRestart').onclick=()=>{if(online.active)return;setPaused(false);startMatch(currentConfig)};
$('#pMainMenu').onclick=()=>{
  setPaused(false);
  if(online.active){leaveOnlineAndMenu();return}
  if(!E.over)saveGame();
  enterMenu();
};
bindOverlayIsolation($('#pause'),()=>setPaused(false));

/* ---- Otomatik Kayit (localStorage) ---- */
function saveGame(){
  if(inMenu||E.over||URL_AUTO||online.active)return;
  try{
    const payload={
      version:1,
      savedAt:Date.now(),
      config:currentConfig,
      engine:E.exportState(),
      landSlots:lands.getSlots(),
      wealthHistory,
      investorTeams:investors?investors.getTeams():null,
    };
    localStorage.setItem(SAVE_KEY,JSON.stringify(payload));
  }catch(e){console.warn('Kayit yazilamadi:',e)}
}
function loadSave(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);if(!raw)return null;
    const d=JSON.parse(raw);
    if(!d||d.version!==1||!d.engine||!Array.isArray(d.engine.players)||d.engine.players.length<2||d.engine.players.length>4)return null;
    if(!Array.isArray(d.engine.tiles)||d.engine.tiles.length!==TILE_DEFS.length)return null;
    return d;
  }catch(_){return null}
}
function clearSave(){try{localStorage.removeItem(SAVE_KEY)}catch(_){}}

/* ---- Oyun Kurulumu ---- */
const DIFF_NOTES={
  easy:'Temkinli botlar: yüksek nakit tutar, daha az yükseltme ve devralma yapar.',
  normal:'Dengeli alım, geliştirme ve stratejik devralma kararları verir.',
  hard:'Agresif botlar: tekel tamamlar, rakibi engeller, hızlı otel kurar.',
};
const LEN_NOTES={
  0:'Zafer koşullarından biri gerçekleşene kadar sürer.',
  15:'Hızlı maç: 15. tur sonunda en yüksek servete sahip oyuncu kazanır.',
  25:'Orta maç: 25. tur sonunda en yüksek servete sahip oyuncu kazanır.',
  40:'Uzun maç: 40. tur sonunda en yüksek servete sahip oyuncu kazanır.',
};
let setupDraft={
  teamMode:false,
  count:4,
  players:[
    {name:'Ahmet',colorIdx:0,isBot:false,team:'A'},
    {name:'Bora', colorIdx:1,isBot:true, team:'B'},
    {name:'Ceren',colorIdx:2,isBot:true, team:'A'},
    {name:'Deniz',colorIdx:3,isBot:true, team:'B'},
  ],
  difficulty:'normal',
  maxTurns:0,
};
function ensureDistinctColors(count){
  const seen=new Set();
  for(let i=0;i<count;i++){
    if(seen.has(setupDraft.players[i].colorIdx)){
      const free=COLOR_PALETTE.findIndex((_,ci)=>!seen.has(ci));
      if(free>=0)setupDraft.players[i].colorIdx=free;
    }
    seen.add(setupDraft.players[i].colorIdx);
  }
}
function renderSetup(){
  const tm=!!setupDraft.teamMode;
  if(tm&&setupDraft.count!==4){setupDraft.count=4;ensureDistinctColors(4)}
  const n=setupDraft.count;
  const base=Math.floor(20/n),rem=20%n;
  const dist=Array.from({length:n},(_,i)=>base+(i<rem?1:0)).join(' + ');
  $('#setupModeNote').textContent=tm?'2v2 Takımlı · Ortak tekel & zafer, ayrı kasa':'Herkes kendi adına yarışır';
  $('#setupInvNote').textContent=tm?'2v2 modunda tam 4 oyuncu (5+5+5+5 yatırımcı)':`20 yatırımcı (${dist}) paylaştırılır`;
  $('#setupPlayersLbl').textContent=tm?'Oyuncular (Tür · Takım · İsim · Renk)':'Oyuncular (Tür · İsim · Renk)';
  document.querySelectorAll('#setupMode [data-tmode]').forEach(b=>b.classList.toggle('on',(b.dataset.tmode==='team')===tm));
  document.querySelectorAll('#setupCounts [data-n]').forEach(b=>{
    const val=+b.dataset.n;
    b.classList.toggle('on',val===n);
    b.disabled=tm&&val!==4;
  });
  document.querySelectorAll('#setupDiff [data-diff]').forEach(b=>b.classList.toggle('on',b.dataset.diff===setupDraft.difficulty));
  document.querySelectorAll('#setupLen [data-len]').forEach(b=>b.classList.toggle('on',+b.dataset.len===setupDraft.maxTurns));
  $('#setupDiffNote').textContent=DIFF_NOTES[setupDraft.difficulty]||DIFF_NOTES.normal;
  const lenBase=LEN_NOTES[setupDraft.maxTurns]||LEN_NOTES[0];
  $('#setupLenNote').textContent=tm&&setupDraft.maxTurns?lenBase.replace('sahip oyuncu','sahip takım'):lenBase;

  const activePlayers=setupDraft.players.slice(0,n);
  const usedColors=new Set(activePlayers.map(p=>p.colorIdx));
  const box=$('#setupPlayers');
  box.innerHTML=activePlayers.map((pl,idx)=>`
    <div class="sp-row ${tm?'with-team':''}" data-pi="${idx}">
      <div class="sp-num">#${idx+1}</div>
      <button type="button" class="sp-type ${pl.isBot?'bot':''}" data-act="type" data-pi="${idx}">${pl.isBot?'🤖 Bot':'👤 İnsan'}</button>
      ${tm?`<button type="button" class="sp-team t${pl.team}" data-act="team" data-pi="${idx}">Takım ${pl.team}</button>`:''}
      <input type="text" class="sp-name" maxlength="16" value="${escHtml(pl.name)}" placeholder="Oyuncu ${idx+1}" data-act="name" data-pi="${idx}">
      <div class="sp-colors">${COLOR_PALETTE.map((c,ci)=>`<button type="button" class="sp-sw ${pl.colorIdx===ci?'on':''} ${usedColors.has(ci)?'used':''}" style="background:${c.hex}" title="${c.name}" data-act="color" data-pi="${idx}" data-ci="${ci}"></button>`).join('')}</div>
    </div>`).join('');

  const bar=$('#setupTeamBar');
  if(tm){
    const cntA=activePlayers.filter(p=>p.team==='A').length;
    const cntB=activePlayers.filter(p=>p.team==='B').length;
    const ok=cntA===2&&cntB===2;
    bar.classList.remove('hidden');
    bar.classList.toggle('err',!ok);
    if(ok){
      const ord=orderTeamPlayers(activePlayers);
      const seq=ord.map((p,i)=>`${escHtml((p.name||`Oyuncu ${i+1}`).trim())} (${p.team})`).join(' → ');
      bar.innerHTML=`<span>${teamBadge('A')}2 · ${teamBadge('B')}2 ✓</span><span style="font-size:11px;opacity:.85">Sıra: ${seq}</span>`;
    }else{
      bar.innerHTML=`<span>⚠️ Her takımda 2 oyuncu olmalı (2+2 zorunlu)</span><span>A: ${cntA} · B: ${cntB}</span>`;
    }
    $('#setupStart').disabled=!ok;
  }else{
    bar.classList.add('hidden');
    $('#setupStart').disabled=false;
  }

  box.querySelectorAll('[data-act="type"]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.pi;setupDraft.players[i].isBot=!setupDraft.players[i].isBot;renderSetup();
  });
  box.querySelectorAll('[data-act="team"]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.pi;setupDraft.players[i].team=setupDraft.players[i].team==='A'?'B':'A';renderSetup();
  });
  box.querySelectorAll('[data-act="name"]').forEach(inp=>inp.oninput=()=>{
    setupDraft.players[+inp.dataset.pi].name=inp.value;
    if(setupDraft.teamMode){
      const active=setupDraft.players.slice(0,4);
      if(active.filter(p=>p.team==='A').length===2&&active.filter(p=>p.team==='B').length===2){
        const seq=orderTeamPlayers(active).map((p,i)=>`${escHtml((p.name||`Oyuncu ${i+1}`).trim())} (${p.team})`).join(' → ');
        const span=$('#setupTeamBar span:last-child');if(span)span.textContent=`Sıra: ${seq}`;
      }
    }
  });
  box.querySelectorAll('[data-act="color"]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.pi,ci=+b.dataset.ci,prev=setupDraft.players[i].colorIdx;
    if(prev===ci)return;
    // Baska oyuncuda bu renk varsa takas et — hicbir zaman renk cakismaz
    const other=setupDraft.players.findIndex((p,idx)=>idx<setupDraft.count&&idx!==i&&p.colorIdx===ci);
    if(other>=0)setupDraft.players[other].colorIdx=prev;
    setupDraft.players[i].colorIdx=ci;
    renderSetup();
  });
}
document.querySelectorAll('#setupMode [data-tmode]').forEach(b=>b.onclick=()=>{
  setupDraft.teamMode=(b.dataset.tmode==='team');
  if(setupDraft.teamMode){setupDraft.count=4;ensureDistinctColors(4)}
  renderSetup();
});
document.querySelectorAll('#setupCounts [data-n]').forEach(b=>b.onclick=()=>{
  if(setupDraft.teamMode)return;
  setupDraft.count=+b.dataset.n;
  ensureDistinctColors(setupDraft.count);
  renderSetup();
});
document.querySelectorAll('#setupDiff [data-diff]').forEach(b=>b.onclick=()=>{setupDraft.difficulty=b.dataset.diff;renderSetup()});
document.querySelectorAll('#setupLen [data-len]').forEach(b=>b.onclick=()=>{setupDraft.maxTurns=+b.dataset.len;renderSetup()});
function openSetup(){renderSetup();$('#setup').classList.add('show');syncControlsLock()}
function closeSetup(){$('#setup').classList.remove('show');syncControlsLock()}
$('#setupClose').onclick=$('#setupBack').onclick=closeSetup;
bindOverlayIsolation($('#setup'),closeSetup);
$('#setupStart').onclick=()=>{
  const tm=!!setupDraft.teamMode;
  const n=tm?4:setupDraft.count;
  let players=setupDraft.players.slice(0,n).map((pl,i)=>{
    const pal=COLOR_PALETTE[pl.colorIdx]||COLOR_PALETTE[i];
    const nm=(pl.name||'').trim()||`Oyuncu ${i+1}`;
    return {name:nm,color:pal.hex,tex:pal.tex,isBot:!!pl.isBot,team:tm?pl.team:null};
  });
  if(tm){
    if(players.filter(p=>p.team==='A').length!==2||players.filter(p=>p.team==='B').length!==2)return;
    players=orderTeamPlayers(players);
  }
  closeSetup();
  startMatch({players,teamMode:tm,difficulty:setupDraft.difficulty,maxTurns:setupDraft.maxTurns,mode:MODE});
};

/* ---- Ana Menu Butonlari ---- */
function refreshContinueBtn(){
  const s=loadSave(),btn=$('#mCont');
  if(!s){btn.classList.add('hidden');return}
  btn.classList.remove('hidden');
  const curP=s.engine.players[s.engine.cur]||s.engine.players[0];
  const turnLbl=s.engine.maxTurns?`Tur ${s.engine.turn}/${s.engine.maxTurns}`:`Tur ${s.engine.turn}`;
  const modeLbl=s.engine.teamMode?'2v2 Takımlı':`${s.engine.players.length} Oyuncu`;
  $('#mContSub').textContent=`${turnLbl} · ${modeLbl} · ${shortName(curP)}${s.engine.teamMode&&curP.team?` (${curP.team})`:''}`;
}
$('#mNew').onclick=()=>openSetup();
$('#mOnline').onclick=()=>openOnlineModal();
$('#mCont').onclick=()=>{
  const s=loadSave();
  if(!s){refreshContinueBtn();return}
  const tm=!!(s.engine.teamMode??s.config?.teamMode);
  const cfg=s.config
    ?{...s.config,teamMode:tm,players:(s.config.players||[]).map((p,i)=>({...p,team:tm?(s.engine.players[i]?.team||p.team||(i%2===0?'A':'B')):null}))}
    :{players:s.engine.players.map((p,i)=>({name:p.name,color:p.color,tex:p.tex||COLOR_PALETTE[i%COLOR_PALETTE.length].tex,isBot:!!(p.origIsBot??p.isBot),team:tm?(p.team||(i%2===0?'A':'B')):null})),teamMode:tm,difficulty:s.engine.difficulty||'normal',maxTurns:s.engine.maxTurns||0,mode:s.engine.mode||MODE};
  startMatch(cfg,s);
};
$('#mHow').onclick=()=>openHowTo();
$('#mSet').onclick=()=>openSettings('menu');

/* ---- Klavye Kisayollari ---- */
addEventListener('keydown',e=>{
  if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;
  if(e.key==='Escape'){
    if($('#settings').classList.contains('show')){closeSettings();return}
    if($('#howto').classList.contains('show')){closeHowTo();return}
    if($('#setup').classList.contains('show')){closeSetup();return}
    if($('#online').classList.contains('show')){
      if(!$('#onlLobby').classList.contains('hidden'))return; // lobideyken kazara ESC ile cikilmasin
      closeOnlineModal();return;
    }
    if($('#tut').classList.contains('show')){closeTutorial(true);return}
    if($('#ledger').classList.contains('show')){toggleLedger(false);return}
    if($('#port').classList.contains('show')){togglePortfolio(false);return}
    if($('#pause').classList.contains('show')){setPaused(false);return}
    // Acik panel yoksa ve oyun suruyorsa duraklatma menusunu ac
    if(!inMenu&&!E.over&&!$('#veil').classList.contains('show')&&!$('#win').classList.contains('show')){
      setPaused(true);
    }
    return;
  }
  if(inMenu||paused||$('#win').classList.contains('show'))return;
  if(e.code==='KeyC')$('#bCam').click();
  if(e.code==='KeyP')$('#bPort').click();
  if(e.code==='KeyD')toggleLedger();
  if(e.code==='KeyA')$('#bAct').click();
  if(e.code==='KeyF')toggleFullscreen();
});

/* ------------------------------------------------------ Motor baglantilari */
let timerInt=null;
function buildProactiveCardPickCfg(p,card){
  if(card.key==='free_house'){
    return {
      opts:eligibleFreeHouseCities(E.board,p),
      eyebrow:`🏠 BEDAVA 1 EV · ${escHtml(shortName(p))}`,
      title:'Ücretsiz ev dikilecek şehri seç',
      sub:'Parlayan şehirlerinden birine tıkla (ücretsiz +1 seviye) veya Vazgeç ile iptal et.',
      glowColor:'#4ade80',
      allowSkip:true,
      skipLabel:'Vazgeç',
      tipFn:st=>`<b>🏠 ${escHtml(st.name)}</b><br>${LEVEL_NAMES[st.level]} → <b>${LEVEL_NAMES[st.level+1]}</b> · Ücretsiz`,
    };
  }
  if(card.key==='rent_double'){
    return {
      opts:eligibleRentDoubleCities(E.board,p),
      eyebrow:`⚡ KİRA 2× KARTI · ${escHtml(shortName(p))}`,
      title:'Kirasını 2× yapacağın mülkü seç',
      sub:'Parlayan mülklerinden birine tıkla (bir sonraki rakip kirası 2×) veya Vazgeç ile iptal et.',
      glowColor:'#c084fc',
      allowSkip:true,
      skipLabel:'Vazgeç',
      tipFn:st=>`<b>⚡ ${escHtml(st.name)}</b><br>Kira ${money(calcRent(E.board,st))} → <b>${money(calcRent(E.board,st)*2)}</b> (tek kullanım)`,
    };
  }
  return null;
}
function waitHumanRoll(label,p=null,canUseCards=false){
  const sid=sessionId;
  return new Promise(res=>{
    let settled=false,pickingCard=false;
    const b=$('#rollbtn');b.disabled=false;$('#turnsub').textContent=label;
    sfx('turnBell');const tb=$('#timer');tb.classList.remove('hidden');let lastTick=99;const bar=tb.firstElementChild;
    const DUR=15000;let remain=DUR,prev=performance.now();
    const done=(val=null)=>{
      if(settled)return;settled=true;
      if(activeRollCardCtx?.player===p)activeRollCardCtx=null;
      unsub();clearInterval(timerInt);b.disabled=true;tb.classList.add('hidden');
      b.onclick=null;removeEventListener('keydown',key);$('#turnsub').textContent='Sıra';
      renderPlayers();
      res(val);
    };
    const onUseCard=async card=>{
      if(settled||pickingCard||paused)return;
      if(card.key==='free_flight'){
        done({useCard:{uid:card.uid,tileIndex:null}});
        return;
      }
      const cfg=buildProactiveCardPickCfg(p,card);
      if(!cfg||!cfg.opts.length)return;
      pickingCard=true;b.disabled=true;
      const chosen=await pickTileOnBoard(p,cfg.opts,{...cfg,fallbackVal:null});
      pickingCard=false;
      if(settled||sid!==sessionId)return;
      if(chosen!==null&&chosen!==undefined){
        done({useCard:{uid:card.uid,tileIndex:chosen}});
      }else{
        b.disabled=false;prev=performance.now();renderPlayers();
      }
    };
    if(canUseCards&&p){
      activeRollCardCtx={player:p,onUseCard};
      renderPlayers();
    }
    const unsub=onSessionAbort(()=>{cancelFlightPick(null);done(null)});
    const key=e=>{if(e.code==='Space'&&!isAnyModalOpen()&&!paused&&!pickingCard&&!flightPick?.active){e.preventDefault();done(null)}};
    addEventListener('keydown',key);b.onclick=()=>{if(!paused&&!pickingCard)done(null)};
    timerInt=setInterval(()=>{
      if(sid!==sessionId){done(null);return}
      const now=performance.now(),dt=now-prev;prev=now;
      if(paused||isAnyModalOpen()||pickingCard||flightPick?.active)return;
      remain=Math.max(0,remain-dt);
      const k=remain/DUR;bar.style.width=(k*100)+'%';
      const sl=Math.ceil(remain/1000);if(sl<=5&&sl!==lastTick&&sl>0){lastTick=sl;sfx('tick')}
      if(remain<=0)done(null);
    },50);
  });
}
const rnd6=()=>1+Math.floor(Math.random()*6);
// satin alinan sehrin haritadaki yerini oyuncu secer
let pickingLand=false;
async function choosePlace(p,t){
  if(t.type!=='City')return null; // tatil yeri karesinde kalir, toprakta yer secilmez
  const act=director.on;if(act)director.set(false);
  dismissEventCard();
  const h=$('#pickHint');
  h.innerHTML=`<div class="eyebrow">${escHtml(p.name)}</div><h3>${escHtml(t.name)} nereye kurulsun?</h3><p>Kendi adanda bir noktaya tıkla.</p>`;h.classList.remove('hidden');
  pickingLand=true;
  const unsub=onSessionAbort(()=>lands.cancelPick());
  let picked=null;
  try{picked=await lands.pick(p.id-1,camera,renderer.domElement);lands.reserve(t.index,picked)}
  finally{unsub();pickingLand=false;h.classList.add('hidden')}
  if(act&&!inMenu)director.set(true);
  return picked;
}
/* ---- 3B tahtadan kare secimi (ucus, baslangic insa hakki, kart hedefi — offline + online) ---- */
let flightPick=null;
function cancelFlightPick(val=null){if(flightPick?.cancel)flightPick.cancel(val)}
function flightTileStatus(t,p,fromPos=AIRPORT){
  const passTag=flightPassesStartFrom(fromPos,t.index)?` · +${money(START_BONUS)} maaş`:'';
  if(t.type==='Start')return `Başlangıç karesi (+${money(START_BONUS)} maaş)`;
  if(t.owner===null)return `${GROUPS[t.group].n} · Boş · ${money(t.land)}${passTag}`;
  if(t.owner===p.id)return `${GROUPS[t.group].n} · Senin (${LEVEL_NAMES[t.level]})${passTag}`;
  return `${GROUPS[t.group].n}${passTag}`;
}
function pickTileOnBoard(p,opts,{
  eyebrow='',title='Kare seç',sub='',glowColor='#ffd84d',
  tipFn=null,allowSkip=false,skipLabel='Atla',timeoutMs=0,fallbackVal=null
}={}){
  cancelFlightPick(null);
  if(!opts?.length)return Promise.resolve(fallbackVal);
  if($('#port').classList.contains('show'))togglePortfolio(false);
  if($('#ledger').classList.contains('show'))toggleLedger(false);
  dismissEventCard();
  cancelPose();chase=null;
  const prevDirector=director.on;if(prevDirector)director.set(false);
  controls.enabled=true;

  // Tum tahtayi goren kus bakisi aciya yumusak gecis
  const fromP=camera.position.clone(),fromT=controls.target.clone();
  const toP=new THREE.Vector3(0,25.5,17.5),toT=new THREE.Vector3(0,0,0);
  tween(480,k=>{
    const e=ease(k);
    camera.position.lerpVectors(fromP,toP,e);
    controls.target.lerpVectors(fromT,toT,e);
    controls.update();
  });

  const eligible=new Set(opts.map(t=>t.index));
  const glowOverlays=[],dimOverlays=[];
  const glowMap=new Map();
  for(const t of tiles){
    const geo=new THREE.PlaneGeometry(t.w-.08,t.l-.08).rotateX(-Math.PI/2);
    if(eligible.has(t.i)){
      const mt=new THREE.MeshBasicMaterial({color:glowColor,transparent:true,opacity:.42,depthWrite:false});
      const m=new THREE.Mesh(geo,mt);m.position.y=TOPY+.024;m.renderOrder=6;
      t.group.add(m);glowOverlays.push({t,m,mt});glowMap.set(t.i,mt);
    }else{
      const mt=new THREE.MeshBasicMaterial({color:'#0a1020',transparent:true,opacity:.62,depthWrite:false});
      const m=new THREE.Mesh(geo,mt);m.position.y=TOPY+.022;m.renderOrder=5;
      t.group.add(m);dimOverlays.push({t,m,mt});
    }
  }

  const bar=$('#flightBar'),tip=$('#tip');
  const sec0=timeoutMs>0?Math.ceil(timeoutMs/1000):null;
  bar.innerHTML=`<div class="fb-row"><div class="eyebrow">${eyebrow}</div>${sec0!==null?`<span class="fb-tm">${sec0} sn</span>`:''}</div><h3>${escHtml(title)}</h3><p>${escHtml(sub)}</p>${allowSkip?`<button type="button" class="fb-skip" id="fbSkipBtn">${escHtml(skipLabel)}</button>`:''}`;
  bar.classList.remove('hidden');

  return new Promise(res=>{
    let settled=false,down=null,hoverIdx=null,tmInt=null;
    const dom=renderer.domElement;
    const fpRay=new THREE.Raycaster(),fpMouse=new THREE.Vector2();
    const castTile=e=>{
      const r=dom.getBoundingClientRect();
      fpMouse.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
      fpRay.setFromCamera(fpMouse,camera);
      const hit=fpRay.intersectObjects(tileTops)[0];
      return hit?hit.object.userData.tile:null;
    };
    const setHover=(idx,e)=>{
      if(hoverIdx!==null&&glowMap.has(hoverIdx))glowMap.get(hoverIdx).color.set(glowColor);
      hoverIdx=(idx!==null&&eligible.has(idx))?idx:null;
      if(hoverIdx!==null){
        glowMap.get(hoverIdx).color.set('#4ce6ff');
        dom.style.cursor='pointer';
        const st=E.board.tile(hoverIdx);
        tip.innerHTML=tipFn?tipFn(st):`<b>${escHtml(st.name)}</b>`;
        tip.style.display='block';
        if(e){tip.style.left=Math.min(e.clientX+16,innerWidth-260)+'px';tip.style.top=(e.clientY+16)+'px'}
      }else{
        dom.style.cursor='';
        tip.style.display='none';
      }
    };
    const onMove=e=>{if(!settled)setHover(castTile(e),e)};
    const onDown=e=>{if(!settled)down={x:e.clientX,y:e.clientY,id:e.pointerId}};
    const onUp=e=>{
      if(settled||!down||e.pointerId!==down.id)return;
      const dist=Math.hypot(e.clientX-down.x,e.clientY-down.y);
      down=null;
      if(dist>8)return;
      const idx=castTile(e);
      if(idx!==null&&eligible.has(idx))finish(idx);
    };
    const onCancelPtr=()=>{down=null};
    const onKey=e=>{
      if(allowSkip&&e.code==='Escape'){e.preventDefault();e.stopPropagation();finish(null)}
    };
    const finish=val=>{
      if(settled)return;settled=true;
      clearInterval(tmInt);unsub();
      dom.removeEventListener('pointermove',onMove);
      dom.removeEventListener('pointerdown',onDown);
      dom.removeEventListener('pointerup',onUp);
      dom.removeEventListener('pointercancel',onCancelPtr);
      removeEventListener('keydown',onKey,true);
      dom.style.cursor='';
      tip.style.display='none';
      bar.classList.add('hidden');
      for(const o of [...glowOverlays,...dimOverlays]){o.t.group.remove(o.m);o.m.geometry.dispose();o.mt.dispose()}
      if(flightPick?.cancel===finish)flightPick=null;
      if(prevDirector&&!inMenu)director.set(true);
      syncControlsLock();
      res(val);
    };
    const skipBtn=bar.querySelector('#fbSkipBtn');
    if(skipBtn)skipBtn.onclick=()=>finish(null);
    const unsub=onSessionAbort(()=>finish(fallbackVal));
    flightPick={active:true,eligible,glowOverlays,get hoverIdx(){return hoverIdx},cancel:finish,pick:idx=>{if(eligible.has(idx))finish(idx)}};
    dom.addEventListener('pointermove',onMove);
    dom.addEventListener('pointerdown',onDown);
    dom.addEventListener('pointerup',onUp);
    dom.addEventListener('pointercancel',onCancelPtr);
    if(allowSkip)addEventListener('keydown',onKey,true);
    if(timeoutMs>0){
      const endAt=performance.now()+timeoutMs;
      tmInt=setInterval(()=>{
        const sec=Math.max(0,Math.ceil((endAt-performance.now())/1000));
        const el=bar.querySelector('.fb-tm');if(el)el.textContent=`${sec} sn`;
      },250);
    }
  });
}
function pickFlightTileOnBoard(p,opts,{timeoutMs=0,fallbackVal=null,fromPos=AIRPORT}={}){
  return pickTileOnBoard(p,opts,{
    eyebrow:`✈️ VIP UÇUŞ · ${escHtml(shortName(p))}`,
    title:'Uçacağın kareyi seç',
    sub:"Parlayan boş karelerden, geliştirebileceğin şehirlerinden veya Başlangıç'tan birine tıkla.",
    glowColor:'#ffd84d',
    tipFn:st=>`<b>✈️ ${escHtml(st.name)}</b><br>${escHtml(flightTileStatus(st,p,fromPos))}`,
    allowSkip:false,
    timeoutMs,
    fallbackVal,
  });
}
function buildFestivalModalHtml(p,board,owned){
  const curFest=activeFestivalTile(board);
  const curOwner=curFest&&curFest.owner?E.byId(curFest.owner):null;
  const curNote=curFest
    ?`🎪 Şu an festival: <b>${escHtml(curFest.name)} (${curFest.festival}×)</b>${curOwner&&curOwner.id!==p.id?` · ${escHtml(shortName(curOwner))}`:''}. Aynı şehri seçersen çarpan katlanır; başka şehir seçersen festival oraya taşınır (2×).`
    :`🎪 Tahtada henüz aktif festival yok. Seçtiğin şehirde festival <b>2×</b> ile başlar.`;
  const sorted=[...owned].sort((a,b)=>{
    const aCur=curFest&&curFest.index===a.index?1:0;
    const bCur=curFest&&curFest.index===b.index?1:0;
    if(bCur!==aCur)return bCur-aCur;
    return calcRent(board,b)-calcRent(board,a);
  });
  return `<div class="deed"><div class="deed-band" style="background:#c98a18"><div class="deed-band-l"><div class="eyebrow">Dünya Festivali · ${escHtml(shortName(p))}</div><h2>Festival Şehri Seç</h2></div></div>
    <div class="deed-scroll"><div class="note" style="padding-top:10px">${curNote}</div>
    <div class="pick-list">${sorted.map(t=>{
      const isSame=!!(curFest&&curFest.index===t.index);
      const nextF=isSame?Math.min(8,t.festival*2):2;
      const actTxt=isSame
        ?(t.festival>=8?'8× (maksimum · yerinde kalır)':`${t.festival}× → ${nextF}×`)
        :(curFest?`Buraya taşınır: 2× (${escHtml(curFest.name)} silinir)`:'Burada başlar: 2×');
      return `<button class="pick-item" data-v="${t.index}"><span class="pi-l"><i class="pi-sw" style="background:${GROUPS[t.group].c}"></i><span>${escHtml(t.name)}<span class="pi-sub">Kira ${money(calcRent(board,t))} · ${actTxt}</span></span></span><span class="pi-v">${nextF}×</span></button>`;
    }).join('')}</div></div></div>`;
}
function buildUseCardPromptHtml(p,card,ctx){
  let body='';
  if(ctx.kind==='rent_shield'){
    const ow=ctx.owner?shortName(ctx.owner):(ctx.ownerId?shortName(E.byId(ctx.ownerId)||{name:'Rakip'}):'Rakip');
    const tName=ctx.tile?.name||'Mülk';
    body=`<div class="debt-banner"><span>Ödenecek kira (${escHtml(tName)})</span><b>${money(ctx.rent||0)}</b></div>
      <div class="note" style="padding-top:8px"><b>${escHtml(ow)}</b> mülküne bastın. <b>${escHtml(card.title)}</b> kartını kullanırsan bu kirayı ödemeden geçersin!</div>`;
  }else if(ctx.kind==='tax_waiver'){
    body=`<div class="debt-banner"><span>%10 Servet Vergisi</span><b>${money(ctx.tax||0)}</b></div>
      <div class="note" style="padding-top:8px">Nakit ${money(ctx.cash||0)} + Mülk ${money(ctx.propVal||0)} = <b>${money(ctx.wealth||0)}</b> servet. <b>${escHtml(card.title)}</b> kartını kullanırsan vergiden tamamen muaf olursun!</div>`;
  }else{
    body=`<div class="note" style="padding-top:10px">${escHtml(card.desc||'Bu kartı kullanmak ister misin?')}</div>`;
  }
  return `<div class="deed"><div class="deed-band" style="background:#6d28d9"><div class="deed-band-l"><div class="eyebrow">${card.icon||'🃏'} SAKLANABİLİR KART · ${escHtml(shortName(p))}</div><h2>${escHtml(card.title)}</h2></div></div>
    <div class="deed-scroll">${body}</div>
    <div class="deed-foot"><button class="btn ghost" data-v="no">Sakla (Öde)</button><button class="btn" data-v="yes">${card.icon||'🃏'} Kartı Kullan</button></div></div>`;
}

function bindEngineHooks(eng,sid){
  eng.h.log=m=>{if(sid===sessionId)log(m)};
  eng.h.changed=()=>{if(sid===sessionId)onChanged()};
  eng.h.botRaid=(attIdx,tgtIdx)=>{
    if(sid!==sessionId||online.active||!settings.investorsOn||!E||E.over)return;
    startLocalRaid(attIdx,tgtIdx);
  };
  eng.h.rollDice=async(p,{island,canUseCards}={})=>{
    await waitIfPaused();if(sid!==sessionId||!p.mesh)return [1,2];
    renderPlayers();director.cut('hero',p.mesh);
    const lbl=island?`${humanCount()>1?shortName(p)+' · ':''}Adadan çıkmak için zar at`:`${humanCount()>1?shortName(p)+' · ':''}Sıra sende`;
    if(!p.isBot){
      const act=await waitHumanRoll(lbl,p,!!canUseCards&&!island);
      if(act&&act.useCard)return act;
    }else await sleep(500);
    await waitIfPaused();if(sid!==sessionId||!p.mesh)return [1,2];
    const a=rnd6(),b=rnd6();$('#dicetxt').textContent='';play(p,'Roll_Dice',{once:true});await sleep(650);if(sid!==sessionId)return [a,b];
    director.cut('dice',null);await throwDice(a,b);if(sid!==sessionId)return [a,b];
    if(a===b){await director.fx('ÇİFT!',{tone:'mustard',sub:p.name,ms:800});investors?.onEvent({player:p,type:'DoubleDice'})}
    $('#dicetxt').textContent=`${a} + ${b}`+(a===b?' ✦':'');await sleep(350);if(sid!==sessionId||!p.mesh)return [a,b];
    director.cut('follow',p.mesh);
    return [a,b];
  };
  eng.h.move=async(p,old,steps,onPassStart)=>{
    if(getSpeed()>=20){
      if(sid!==sessionId||!p.mesh)return;
      if(onPassStart)await onPassStart();
      if(sid!==sessionId||!p.mesh)return;
      const idx=(old+steps)%TILE_DEFS.length;
      p.mesh.position.copy(pawnSlot(p,idx));p.vis=idx;
      return;
    }
    const walk=steps<=3;
    const rivalAt=i=>P.find(o=>o!==p&&!o.bankrupt&&!sameSide(E.board,p.id,o.id)&&o.mesh?.visible&&o.vis===i);
    for(let s=1;s<=steps;s++){
      await waitIfPaused();if(sid!==sessionId||!p.mesh)return;
      const idx=(old+s)%TILE_DEFS.length,other=s<steps&&rivalAt(idx);
      if(other)await swagger(p,idx,other);else await hopTo(p,idx,walk?0:.4,walk?420:260);
      if(idx===0&&onPassStart)await onPassStart();
    }
    if(sid!==sessionId||!p.mesh)return;
    play(p,'Idle');
    const rival=rivalAt(p.vis);if(rival)await faceOff(p,rival);
    if(sid===sessionId&&p.mesh)floatText(p,'','');
  };
  eng.h.teleport=async(p,idx,onPassStart)=>{
    await waitIfPaused();if(sid!==sessionId||!p.mesh)return;
    if(p.inIsland)investors?.onEvent({player:p,type:'Island'});
    if(getSpeed()>=20){
      if(onPassStart)await onPassStart();
      if(sid!==sessionId||!p.mesh)return;
      p.mesh.position.copy(pawnSlot(p,idx));p.vis=idx;return;
    }
    if(p.vis===AIRPORT&&idx!==AIRPORT)await flyPlane(p,idx,onPassStart);
    else{
      if(onPassStart)await onPassStart();
      if(sid!==sessionId||!p.mesh)return;
      await hopTo(p,idx,2.6,900,false);
    }
    if(sid===sessionId&&p.mesh)burst(p.mesh.position,'#ffd54a',10);
  };
  eng.h.passedStart=async(p,b)=>{if(sid!==sessionId||!p.mesh)return;floatText(p,'+'+money(b),'pos');sfx('coinGain');sfx('fanfare');emote(p,'happy');investors?.onEvent({player:p,type:'PassedStart',amount:b})};
  eng.h.event=async ev=>{await waitIfPaused();if(sid!==sessionId||!ev.player?.mesh)return;return showEvent(ev)};
  eng.h.bankrupt=async(p)=>{
    if(sid!==sessionId||!p.mesh)return;
    dismissEventCard();
    investors?.onBankrupt(p);sfx('bankrupt');emote(p,'sad',2600);
    const imp=director.impact(p.mesh,'İFLAS!',{tone:'violet',menace:true,shake:.4,sub:p.name,ms:1400});
    const [hadImp]=await Promise.all([imp,collapse(p)]);
    if(sid!==sessionId||!p.mesh)return;
    p.mesh.visible=false;
    if(hadImp){await sleep(IMPACT_GAP_MS);if(sid!==sessionId)return}
    await showEventCard({type:'Bankrupt',player:p,title:'İFLAS!',description:`${p.name} tüm borçlarını ödeyemedi ve elendi. Mülkleri boşa çıktı.`},4500);
  };
  eng.h.buy=async(p,t)=>{
    let allyHint='';
    if(eng.teamMode&&t.group){
      const ts=eng.board.byGroup(t.group);
      const allyCnt=ts.filter(x=>x.owner!==null&&sameSide(eng.board,x.owner,p.id)).length;
      if(t.group!=='Tourism'&&allyCnt===ts.length-1)allyHint=' 🤝 Alırsan takım tekeli (boş arsa 2× kira) tamamlanır!';
      else if(allyCnt>0)allyHint=` 🤝 Takımının bu grupta ${allyCnt} mülkü var.`;
    }
    const v=await modal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
      <div class="note">Sahipsiz mülk. Satın alırsan rakipler uğradığında sana kira öder.${t.group!=='Tourism'?` Bina maliyeti: ev ${money(t.house)}, otel ${money(t.lm)}.`:' 🔒 Tatil yerleri rakipler tarafından devralınamaz.'}${allyHint}</div></div>
      <div class="deed-foot"><button class="btn ghost" data-v="no">Geç</button><button class="btn" data-v="yes">Satın al · ${money(t.land)}</button></div></div>`,'no');
    if(v==='yes')await choosePlace(p,t);
    return v==='yes'};
  eng.h.upgrade=async(p,t,maxLv=maxBuildLevel(t,p))=>{
    const cap=Math.min(maxBuildLevel(t,p),maxLv);
    const opts=[];for(let l=t.level+1;l<=cap;l++){const c=upgradeCost(t,l);if(p.cash>=c)opts.push([l,c])}
    if(!opts.length)return t.level;
    const isHotelStep=t.level===MAX_HOUSES;
    const isFirstLap=(p.laps||0)<1;
    const note=isFirstLap
      ?'<b>İlk tur kuralı:</b> Başlangıçtan ilk kez geçene kadar her şehre en fazla <b>1 ev</b> dikebilirsin.'
      :(isHotelStep
        ?'4 evin hazır! Bu ziyarette <b>Otel</b> kurabilirsin; otel en yüksek kiradır ve rakipler tarafından devralınamaz.'
        :(t.level===0
          ?'Arsa hazır! Hemen <b>1–4 ev</b> dikebilir veya <b>Dikme</b> ile boş bırakabilirsin. Otel, 4 ev tamamlandıktan sonraki gelişte açılır.'
          :'Bu ziyarette paran yettiğince en fazla <b>4 eve</b> çıkabilirsin. Otel, 4 ev tamamlandıktan sonraki gelişte açılır.'));
    const v=await modal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
      <div class="note">${note}</div></div>
      <div class="deed-foot"><button class="btn ghost" data-v="${t.level}">${isHotelStep?'Geç':'Dikme'}</button>${opts.map(([l,c])=>`<button class="btn" data-v="${l}">${LEVEL_NAMES[l]} · ${money(c)}</button>`).join('')}</div></div>`,String(t.level));
    const parsed=Number(v);return Number.isFinite(parsed)?parsed:t.level};
  eng.h.useCardPrompt=async(p,card,ctx)=>{
    const v=await modal(buildUseCardPromptHtml(p,card,ctx),'no');
    return v==='yes';
  };
  eng.h.buyout=async(p,t,cost)=>{
    const owner=eng.byId(t.owner);
    const v=await modal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
      <div class="note"><b>Zorla satın alma!</b> ${escHtml(trIyelik(shortName(owner)))} bu mülkünü yatırımının 1,5 katına (${money(cost)}) devralabilirsin.</div></div>
      <div class="deed-foot"><button class="btn ghost" data-v="no">Vazgeç</button><button class="btn" data-v="yes">Devral · ${money(cost)}</button></div></div>`,'no');
    if(v==='yes')await choosePlace(p,t);
    return v==='yes'};
  eng.h.flight=async(p,opts)=>{
    const chosen=await pickFlightTileOnBoard(p,opts,{fallbackVal:opts[0]?.index??0,fromPos:p.pos});
    return chosen??(opts[0]?.index??0);
  };
  eng.h.festivalPick=async(p,owned)=>{
    const sorted=[...owned].sort((a,b)=>calcRent(eng.board,b)-calcRent(eng.board,a));
    const v=await modal(buildFestivalModalHtml(p,eng.board,owned),String(sorted[0]?.index??''));
    return eng.board.tile(+v)||sorted[0];
  };
  eng.h.islandChoice=async(p,info={})=>{
    const hasCard=!!info.escapeCard;
    const canBail=info.canBail!==undefined?info.canBail:p.cash>=BAIL_COST;
    const v=await modal(`<div class="deed"><div class="deed-band" style="background:#1f7a6d"><div class="deed-band-l"><div class="eyebrow">Kayıp Ada · ${escHtml(shortName(p))}</div><h2>Adadan Nasıl Çıkalım?</h2></div></div>
      <div class="deed-scroll"><div class="note" style="padding-top:12px">Kalan bekleme süresi: <b>${p.islandTurns} tur</b>. ${hasCard?'<b>Ada Çıkış Kartını</b> ücretsiz kullanabilir, ':''}${canBail?`${money(BAIL_COST)} feribot kefaleti ödeyebilir `:''}ya da çift zar deneyebilirsin.</div></div>
      <div class="deed-foot"><button class="btn ghost" data-v="roll">Çift Zar Dene</button>${canBail?`<button class="btn" data-v="bail">Kefalet · ${money(BAIL_COST)}</button>`:''}${hasCard?'<button class="btn" style="background:#6d28d9" data-v="card">⛵ Çıkış Kartı</button>':''}</div></div>`,'roll');
    return v;
  };
  eng.h.sellToCover=async(p,needed,creditor)=>{
    const mine=eng.owned(p).filter(purchasable).sort((a,b)=>sellValue(a)-sellValue(b));
    if(!mine.length)return null;
    const who=creditor?`${escHtml(trYonelme(shortName(creditor)))} kira`:'borç';
    const v=await modal(`<div class="deed"><div class="deed-band" style="background:#b53720"><div class="deed-band-l"><div class="eyebrow">Borç Ödeme · ${escHtml(shortName(p))}</div><h2>Mülk Satışı Gerekli</h2></div></div>
      <div class="deed-scroll"><div class="debt-banner"><span>Kapanacak ${who} açığı</span><b>${money(needed)}</b></div>
      <div class="note" style="padding-top:6px">Borcunu kapatmak için satacağın mülkü seç (yatırım değerinin yarısı nakit döner):</div>
      <div class="pick-list">${mine.map(t=>`<button class="pick-item" data-v="${t.index}"><span class="pi-l"><i class="pi-sw" style="background:${GROUPS[t.group].c}"></i><span>${t.name}<span class="pi-sub">${GROUPS[t.group].n} · ${t.type==='SpecialCity'?'Tatil Yeri':LEVEL_NAMES[t.level]}</span></span></span><span class="pi-v">+${money(sellValue(t))}</span></button>`).join('')}</div></div>
      <div class="deed-foot"><button class="btn ghost" data-v="bankrupt">İflas Et</button></div></div>`,'bankrupt');
    if(v==='bankrupt'||v==='')return null;
    return +v;
  };
}

/* ---- Oyun Sonu Ekrani + Final Servet Grafigi ---- */
const VICTORY_LABELS={
  BankruptVictory:'İflas Zaferi',
  LineVictory:'Hat Zaferi',
  TourismVictory:'Turizm Zaferi',
  TripleMonopolyVictory:'Üçlü Tekel Zaferi',
  TurnLimitVictory:'Tur Sınırı Zaferi',
  FinancialFreedomVictory:'Finansal Özgürlük',
};
function renderWinChart(){
  const svg=$('#winChart');if(!svg)return;
  const pts=wealthHistory.length?wealthHistory:[{turn:0,label:'Başl.',vals:P.map(p=>net(p))}];
  const W=420,H=210,ML=56,MR=16,MT=16,MB=26,PW=W-ML-MR,PH=H-MT-MB;
  let rawMin=Infinity,rawMax=-Infinity;
  for(const pt of pts)for(let i=0;i<P.length;i++){const v=pt.vals[i]??0;if(v<rawMin)rawMin=v;if(v>rawMax)rawMax=v}
  if(!Number.isFinite(rawMin)){rawMin=0;rawMax=2000}
  if(rawMax-rawMin<300){rawMin=Math.max(0,rawMin-200);rawMax+=200}
  const step=niceStep(rawMax-rawMin,4);
  const yMin=Math.max(0,Math.floor(rawMin/step)*step);
  let yMax=Math.ceil(rawMax/step)*step;if(yMax<=yMin)yMax=yMin+step*2;
  const xAt=i=>pts.length<=1?ML+PW*.5:ML+(i/(pts.length-1))*PW;
  const yAt=v=>MT+PH-((v-yMin)/(yMax-yMin||1))*PH;

  let grid='';
  for(let v=yMin;v<=yMax+.5;v+=step){
    const y=yAt(v).toFixed(1);
    grid+=`<line x1="${ML}" y1="${y}" x2="${ML+PW}" y2="${y}" stroke="#2b1d14" stroke-opacity=".16" stroke-dasharray="3 3"/>`+
      `<text x="${ML-6}" y="${+y+3.5}" text-anchor="end" font-size="10" font-weight="700" fill="#6f5b46" font-family="Rubik,sans-serif">${money(v)}</text>`;
  }
  const xIdxs=pts.length<=1?[0]:[0,Math.floor((pts.length-1)/2),pts.length-1].filter((v,i,a)=>a.indexOf(v)===i);
  for(const i of xIdxs){
    const x=xAt(i).toFixed(1);
    grid+=`<text x="${x}" y="${MT+PH+17}" text-anchor="middle" font-size="10" font-weight="700" fill="#6f5b46" font-family="Rubik,sans-serif">${pts[i].label}</text>`;
  }
  let lines='';
  P.forEach((p,pi)=>{
    if(pts.length===1){
      lines+=`<circle cx="${xAt(0).toFixed(1)}" cy="${yAt(pts[0].vals[pi]??0).toFixed(1)}" r="4.5" fill="${p.color}" stroke="#2b1d14" stroke-width="1.5"/>`;
      return;
    }
    const d=pts.map((pt,i)=>`${i===0?'M':'L'}${xAt(i).toFixed(1)},${yAt(pt.vals[pi]??0).toFixed(1)}`).join(' ');
    const lastV=pts[pts.length-1].vals[pi]??0;
    lines+=`<path d="${d}" fill="none" stroke="#fffaf0" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>`+
      `<path d="${d}" fill="none" stroke="${p.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"${p.bankrupt?' stroke-dasharray="6 4" opacity=".6"':''}/>`+
      `<circle cx="${xAt(pts.length-1).toFixed(1)}" cy="${yAt(lastV).toFixed(1)}" r="4.2" fill="${p.color}" stroke="#2b1d14" stroke-width="1.4"/>`;
  });
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.innerHTML=`<g>${grid}</g><g>${lines}</g>`;
}
function showVictory(w){
  clearSave();
  recordWealth(E.turn);
  cancelPose();chase=null;
  sfx('victory');confetti();
  const wt=E.teamMode?E.victory?.winnerTeam:null;
  if(wt){
    P.filter(p=>p.team===wt&&!p.bankrupt).forEach(p=>celebrate(p));
  }else{
    celebrate(w);
  }
  investors?.onVictory(w,TOPY);
  winCamTarget=w.mesh;winCamAng=0;controls.enabled=false;
  const winTitle=wt?`${TEAMS[wt].name} Kazandı!`:`${shortName(w)} Kazandı!`;
  director.cut('win',w.mesh);
  const winFx=director.fx('ZAFER!',{tone:'mustard',sub:wt?TEAMS[wt].name:w.name,ms:1700});

  $('#wintype').textContent=(wt?'2v2 · ':'')+(VICTORY_LABELS[E.victory?.type]||'Zafer');
  $('#winname').textContent=winTitle;
  $('#winwhy').textContent=E.victory?.reason||'Oyun tamamlandı.';

  if(wt){
    const teams=['A','B'].sort((a,b)=>{
      if(a===wt)return -1;if(b===wt)return 1;
      return teamNetWorth(E.board,P,b)-teamNetWorth(E.board,P,a);
    });
    $('#winRanks').innerHTML=teams.map((tm,rk)=>{
      const members=P.filter(p=>p.team===tm).sort((a,b)=>(a.bankrupt?1:0)-(b.bankrupt?1:0)||net(b)-net(a));
      const tnw=teamNetWorth(E.board,P,tm),tmono=teamMonopolyCount(E.board,tm),town=E.teamOwned(tm).length;
      return `<div class="wr-team ${rk===0?'first':''}">
        <div class="wr-team-hd">
          <div class="wr-tl"><span class="wr-rk">#${rk+1}</span>${teamBadge(tm,true)}${tm===wt?' 🏆':''}<span style="font-size:11px;color:#6f5b46;font-weight:700">${town} mülk${tmono?` · ${tmono} tekel`:''}</span></div>
          <div class="wr-val">${money(tnw)}</div>
        </div>
        <div class="wr-team-mem">${members.map(p=>{
          const own=E.owned(p).length,invs=investorCountOf(p.id-1);
          const detail=p.bankrupt?'İflas etti':`${own} mülk${settings.investorsOn?` · ${invs} yatırımcı`:''}`;
          return `<div class="wr-tm-row ${p.bankrupt?'out':''}"><i class="wr-dot" style="width:11px;height:11px;background:${p.color}"></i><span><b>${escHtml(shortName(p))}</b> · ${detail}</span><b>${money(net(p))}</b></div>`;
        }).join('')}</div>
      </div>`;
    }).join('');
  }else{
    const ranked=[...P].sort((a,b)=>{
      if(a===w)return -1;if(b===w)return 1;
      if(a.bankrupt!==b.bankrupt)return a.bankrupt?1:-1;
      return net(b)-net(a);
    });
    $('#winRanks').innerHTML=ranked.map((p,rk)=>{
      const own=E.owned(p).length,mono=MONOPOLY_COUNT(E.board,p.id),invs=investorCountOf(p.id-1);
      const detail=p.bankrupt?'İflas etti':`${own} mülk${mono?` · ${mono} tekel`:''}${settings.investorsOn?` · ${invs} yatırımcı`:''}`;
      return `<div class="wr-row ${rk===0?'first':''} ${p.bankrupt?'out':''}">
        <div class="wr-rk">#${rk+1}</div>
        <i class="wr-dot" style="background:${p.color}"></i>
        <div class="wr-nm"><b>${escHtml(shortName(p))}${p===w?' 🏆':''}</b><span>${detail}</span></div>
        <div class="wr-val">${money(net(p))}</div>
      </div>`;
    }).join('');
  }
  renderWinChart();

  const amOnlineHost=online.active&&online.lobby?.seats?.[online.seatIndex]?.isHost;
  $('#winReplay').classList.toggle('hidden',online.active);
  $('#winLobby').classList.toggle('hidden',!amOnlineHost);
  $('#winMenu').textContent=online.active?'Odadan Ayrıl':'Ana Menü';

  const sid=sessionId;
  winFx.then(async played=>{
    await sleep(played?IMPACT_GAP_MS:900);
    if(sid===sessionId&&E.over)$('#win').classList.add('show');
  });
}
$('#winLobby').onclick=()=>{if(online.active&&online.net)online.net.returnLobby()};
$('#winReplay').onclick=()=>{if(!online.active)startMatch(currentConfig)};
$('#winMenu').onclick=()=>{if(online.active)leaveOnlineAndMenu();else enterMenu()};

/* ---- Ilk Oyun Ogreticisi (bir kez, atlanabilir) ---- */
const TUT_KEY='gg-tutorial-done';
const TUT_STEPS=[
  {title:'Zar At ve İlerle',body:'Sıra sendeyken alttaki <b>Zar At</b> düğmesine veya <b>SPACE</b> tuşuna bas. Çift zar atarsan bir kez daha oynarsın!',target:'#rollbtn',pos:'above-hud'},
  {title:'Şehirleri Satın Al',body:'Boş şehirlere veya tatil yerlerine indiğinde satın alabilirsin. Rakipler senin karelerine uğradığında sana kira öder.',target:null,pos:'center-top'},
  {title:'Tekel ve Ev / Otel',body:'Bir ülkenin tüm şehirlerini toplayınca <b>Tekel (boş arsa 2× kira)</b> ve özel anıt kazanırsın. Arsayı alınca hemen 0–4 ev dikebilir, sonraki gelişte Otel kurabilirsin.',target:'#players',pos:'right-players'},
  {title:'Yatırımcılar & Para Çalma',body:'Dört kenardaki iskelelerde paraların rastgele düşer, yatırımcıların istifler! Rakibin iskelesine veya yatırımcısına tıklayıp ekip saldırısı başlatabilir, gelen saldırıya tıklayarak domatesle savunabilirsin.',target:null,pos:'bottom-right'},
  {title:'Portföy ve Defter',body:'Üstteki <b>Portföy (P)</b> ile tüm tapularını, <b>Defter (D)</b> ile tur bazlı servet grafiğini dilediğin an incele.',target:'#bPort',pos:'below-side'},
];
let tutIdx=-1,tutHiEl=null;
function clearTutHi(){if(tutHiEl){tutHiEl.classList.remove('tut-hi');tutHiEl=null}}
function positionTutorial(step){
  const el=$('#tut');
  el.style.left='';el.style.right='';el.style.top='';el.style.bottom='';el.style.transform='';
  if(step.pos==='above-hud'){el.style.left='50%';el.style.bottom='108px';el.style.transform='translateX(-50%)'}
  else if(step.pos==='center-top'){el.style.left='50%';el.style.top='86px';el.style.transform='translateX(-50%)'}
  else if(step.pos==='right-players'){el.style.left='min(295px, 34vw)';el.style.top='94px'}
  else if(step.pos==='bottom-right'){el.style.right='26px';el.style.bottom='96px'}
  else if(step.pos==='below-side'){el.style.right='24px';el.style.top='136px'}
}
function renderTutorial(){
  clearTutHi();
  const el=$('#tut');
  if(tutIdx<0||tutIdx>=TUT_STEPS.length){el.classList.remove('show');syncControlsLock();return}
  const st=TUT_STEPS[tutIdx];
  $('#tutStep').textContent=`İpucu ${tutIdx+1}/${TUT_STEPS.length}`;
  $('#tutTitle').textContent=st.title;
  $('#tutBody').innerHTML=st.body;
  $('#tutDots').innerHTML=TUT_STEPS.map((_,i)=>`<i class="${i===tutIdx?'on':''}"></i>`).join('');
  $('#tutNext').textContent=tutIdx===TUT_STEPS.length-1?'Oyuna Başla ✓':'İleri →';
  if(st.target){tutHiEl=$(st.target);tutHiEl?.classList.add('tut-hi')}
  positionTutorial(st);
  el.classList.add('show');
  syncControlsLock();
}
function openTutorial(stepIndex=0){
  if(inMenu||E.over)return;
  tutIdx=Math.max(0,Math.min(TUT_STEPS.length-1,stepIndex));
  renderTutorial();
}
function closeTutorial(markDone=true){
  tutIdx=-1;clearTutHi();
  $('#tut').classList.remove('show');
  if(markDone)try{localStorage.setItem(TUT_KEY,'1')}catch(_){}
  syncControlsLock();
}
function maybeStartTutorial(){
  if(SKIP_MENU||humanCount()===0)return;
  if(localStorage.getItem(TUT_KEY)==='1')return;
  openTutorial(0);
}
$('#tutSkip').onclick=()=>closeTutorial(true);
$('#tutNext').onclick=()=>{if(tutIdx<TUT_STEPS.length-1){tutIdx++;renderTutorial()}else closeTutorial(true)};

/* ---- Arac Cubugu Baglantilari ---- */
$('#bSpec').onclick=()=>{
  if(inMenu||online.active)return;
  spectate=!spectate;
  P.forEach(p=>{p.isBot=spectate?true:!!p.origIsBot});
  $('#bSpec').classList.toggle('on',spectate);
  if(spectate){
    if($('#tut').classList.contains('show'))closeTutorial(false);
    if($('#rollbtn').onclick)$('#rollbtn').click();
    if($('#veil').classList.contains('show')){
      const fallback=$('#deedwrap').querySelector('[data-v="no"],[data-v="0"],[data-v="roll"],[data-v]');
      fallback?.click();
    }
    if(pickingLand)lands.cancelPick();
    if(flightPick)cancelFlightPick(E.board.tiles.find(t=>flightPick.eligible.has(t.index))?.index??0);
  }
  renderPlayers();
};
$('#bSnd').onclick=()=>{initAudio();const m=toggleMute();$('#bSnd').textContent=m?'Ses kapalı':'Ses'};
document.addEventListener('click',e=>{if(e.target.closest('button'))sfx('click')});

/* tile uzerinde tooltip ve tik */
const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
renderer.domElement.addEventListener('pointermove',e=>{
  if(flightPick?.active)return;
  if(inMenu||paused||director.on||isAnyModalOpen()||flightPick?.active){$('#tip').style.display='none';return}
  mouse.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);ray.setFromCamera(mouse,camera);
  const hit=ray.intersectObjects(tileTops)[0],tip=$('#tip');
  if(!hit){tip.style.display='none';return}
  const st=E.board.tiles[hit.object.userData.tile];let h=`<b>${st.name}</b>`;
  if(purchasable(st)){h+=`<br>${GROUPS[st.group].n} · arsa ${money(st.land)}`;
    if(st.owner!==null){
      const ow=E.byId(st.owner);
      h+=`<br>Sahip: ${E.teamMode?teamBadge(ow.team):''}${escHtml(ow.name)}${E.teamMode&&ow.team?` (${TEAMS[ow.team].name})`:''}<br>${st.type==='SpecialCity'?'Tatil Yeri':LEVEL_NAMES[st.level]} · kira ${money(calcRent(E.board,st))}${st.festival>1?` (festival ${st.festival}x)`:''}${(st.bonusMult||1)>1?' · ⚡ 2× Kart':''}`;
      if(st.type==='SpecialCity')h+=`<br>🔒 Tatil yeri devralınamaz`;
      if(E.teamMode&&E.player&&ow.id!==E.player.id&&sameSide(E.board,ow.id,E.player.id))h+=`<br>🤝 Ortak mülkü (kira yok)`;
      if(isMonopoly(E.board,st.group))h+=`<br>★ ${E.teamMode?'Takım Tekeli':'Tekel'} (boş arsa 2×)`;
    }
    else h+='<br>Sahipsiz'}
  tip.innerHTML=h;tip.style.display='block';tip.style.left=Math.min(e.clientX+16,innerWidth-230)+'px';tip.style.top=(e.clientY+16)+'px';
});

/* ================================================== Cevrimdisi Para Calma Saldirisi (Paralel Akis) */
const localRaids=new Map();
let localRaidSeq=0;
function cancelLocalRaids(){
  for(const r of localRaids.values()){if(r.timer)clearTimeout(r.timer)}
  localRaids.clear();
  investors?.cancelAllRaids?.();
}
function checkCanStartRaid(attIdx,tgtIdx){
  if(!settings.investorsOn||!E||E.over)return {ok:false,reason:'Yatırımcılar kapalı'};
  if(online.active){
    const chk=canRaid(E,attIdx,tgtIdx);
    return chk;
  }
  for(const r of localRaids.values()){
    if(r.attackerIdx===attIdx)return {ok:false,reason:'Zaten devam eden bir saldırın var'};
  }
  return canRaid(E,attIdx,tgtIdx);
}
function startLocalRaid(attIdx,tgtIdx){
  if(online.active){
    const chk=canRaid(E,attIdx,tgtIdx);
    if(!chk.ok)return false;
    online.net?.sendRaidStart(tgtIdx);
    return true;
  }
  const chk=checkCanStartRaid(attIdx,tgtIdx);
  if(!chk.ok)return false;
  const sid=sessionId;
  const raidId=`r_${++localRaidSeq}`;
  const attPool=investors?investors.list.filter(o=>o.team===attIdx&&o.state!=='defect').length:5;
  const defPool=investors?investors.list.filter(o=>o.team===tgtIdx&&o.state!=='defect').length:5;
  const attackerCount=Math.min(RAID_MAX_SQUAD,Math.max(1,attPool));
  const defenderCount=Math.max(0,defPool);
  E.players[attIdx].lastRaidTurn=E.turn;

  const rState={
    raidId,attackerIdx:attIdx,targetIdx:tgtIdx,
    attackerCount,defenderCount,defenseClicks:0,lastClickAt:0,timer:null,
  };
  localRaids.set(raidId,rState);
  investors?.startRaidVisual({raidId,attackerIdx:attIdx,targetIdx:tgtIdx,attackerCount});

  const winMs=Math.max(900,Math.round(2800/Math.min(3,getSpeed())));
  rState.timer=setTimeout(()=>{
    localRaids.delete(raidId);
    if(sid!==sessionId||!E||E.over||!settings.investorsOn)return;
    const defenseBonus=Math.min(RAID_MAX_DEFENSE_CLICKS,rState.defenseClicks)*RAID_DEFENSE_STEP;
    const res=resolveRaid(E,attIdx,tgtIdx,{
      attackerCount:rState.attackerCount,
      defenderCount:rState.defenderCount,
      defenseBonus,
      skipCooldownCheck:true,
    });
    if(!res.ok)return;
    cashDirty=true;
    renderPlayers();
    // Parayi saldirganlar sirtlarinda tasiyip getirecek, kasa senkronunu nazikce guncelle
    updateTray(attIdx,{immediate:true});
    updateTray(tgtIdx,{immediate:true});
    investors?.applyRaidResult({
      raidId,
      attackerIdx:attIdx,
      targetIdx:tgtIdx,
      stolen:res.stolen,
      breachedCount:res.breachedCount,
      blocked:res.blocked,
      defenderClicks:rState.defenseClicks,
    });
    if(res.stolen>0){
      const attP=P[attIdx],tgtP=P[tgtIdx];
      if(attP?.mesh)floatText(attP,'+'+money(res.stolen),'pos');
      if(tgtP?.mesh)floatText(tgtP,'-'+money(res.stolen),'neg');
    }
  },winMs);
  return true;
}
function handleLocalRaidDefend(raidId,raiderIdx=-1){
  if(online.active){
    online.net?.sendRaidDefend(raidId,raiderIdx);
    return;
  }
  const r=localRaids.get(raidId);
  if(!r)return;
  const now=performance.now();
  if(r.defenseClicks>=RAID_MAX_DEFENSE_CLICKS||now-r.lastClickAt<280)return;
  r.lastClickAt=now;
  r.defenseClicks++;
  investors?.triggerDefenseTomato(raidId,raiderIdx,r.defenseClicks);
}

/* ================================================== Sahne Kurulum / Oturum Yasam Dongusu */
function clearBoardVisuals(){
  cancelLocalRaids();
  moneySys.reset();
  for(const p of P){
    if(p.bubble){p.bubble.material?.dispose?.();p.mesh?.remove(p.bubble);p.bubble=null}
    if(p.mesh){
      p.mesh.traverse(o=>{
        if(o.isSkinnedMesh&&o.skeleton)o.skeleton.dispose();
        if(!o.isMesh&&!o.isSkinnedMesh)return;
        if(o.geometry&&o.geometry.type==='TorusGeometry')o.geometry.dispose();
        for(const mt of [].concat(o.material))mt?.dispose?.();
      });
      scene.remove(p.mesh);p.mesh=null;
    }
  }
  buildingPool.clearAllTiles();
  for(const t of tiles){
    disposeTileOwnership(t);
    disposeTileFestival(t);
    t.state={owner:null,level:0,festival:1};
    t.texSig='';
  }
  buildingPool.update();
  dice.forEach(d=>d.visible=false);
  for(let i=fxList.length-1;i>=0;i--){scene.remove(fxList[i].m);if(!fxList[i].shared)fxList[i].m.material.dispose();fxList.splice(i,1)}
}
function sceneStats(){
  let objs=0;scene.traverse(()=>objs++);
  return {
    objs,
    calls:renderer.info.render.calls,
    triangles:renderer.info.render.triangles,
    geometries:renderer.info.memory.geometries,
    textures:renderer.info.memory.textures,
    fx:fxList.length,
    cities:lands.cities.size,
    quality:settings.quality,
    tier:activeTier,
    dpr:renderer.getPixelRatio(),
    shadows:renderer.shadowMap.enabled,
    shadowMap:sun.shadow.mapSize.width,
    bldReady:buildingPool.ready,
    bldCounts:buildingPool.counts(),
  };
}
function syncGlobals(){
  window.__director=director;window.__E=E;window.__tiles=tiles;window.__P=P;window.__scene=scene;
  window.__lands=lands;window.__investors=investors;window.__moneySys=moneySys;window.__cam={camera,controls};
  window.__raid={start:startLocalRaid,defend:handleLocalRaidDefend,canStart:checkCanStartRaid,cancel:cancelLocalRaids};
  window.__pose={get active(){return !!pose},get state(){return pose},cancel:cancelPose,run:runPose};
  window.__flightPick={get active(){return !!flightPick?.active},get eligible(){return flightPick?[...flightPick.eligible]:[]},pick:i=>flightPick?.pick?.(i),cancel:v=>cancelFlightPick(v)};
  window.__online={get active(){return online.active},get seatIndex(){return online.seatIndex},get code(){return online.code},get lobby(){return online.lobby},get net(){return online.net},openOnlineModal};
  window.__gg={enterMenu,openSetup,openOnlineModal,openSettings,openHowTo,openTutorial,closeTutorial,setPaused,saveGame,loadSave,clearSave,settings,startMatch,showVictory,showEventCard,dismissEventCard,showTurnBanner,hideTurnBanner,showCenterNotice,hideCenterNotice,modal,togglePortfolio,toggleFullscreen,refreshTile,playDemolishFx,syncFestivalRig,sceneStats,audioStats,getBgmMode,get paused(){return paused},get inMenu(){return inMenu}};
}

async function setupSceneForConfig(config,saved=null){
  clearBoardVisuals();
  investors?.dispose();investors=null;

  const isTeam=!!(saved?.engine?saved.engine.teamMode:config.teamMode);
  const engPlayers=config.players.map((p,i)=>({name:p.name,color:p.color,tex:p.tex,isBot:!!p.isBot,origIsBot:!!p.isBot,team:isTeam?(p.team||(i%2===0?'A':'B')):null}));
  E=new Engine(engPlayers,{},config.mode||MODE,{difficulty:config.difficulty||'normal',maxTurns:config.maxTurns||0,teamMode:isTeam});
  if(saved?.engine)E.importState(saved.engine);
  bindEngineHooks(E,sessionId);
  P=E.players;
  P.forEach((p,i)=>{
    p.tex=p.tex||config.players[i]?.tex||'red';
    p.origIsBot=saved?.engine?.players?.[i]?.origIsBot ?? !!p.origIsBot;
    p.isBot=spectate?true:!!p.origIsBot;
  });
  lands.reset(P.map(p=>p.color),E.teamMode?P.map(p=>p.team):null);

  spawnPawns();
  rebuildTrays();
  shownCash=P.map(p=>p.cash);
  portOpenTile=null;ledHidden.clear();

  if(saved?.landSlots){
    for(const [idx,k] of Object.entries(saved.landSlots))lands.reserve(+idx,k);
  }
  if(saved?.wealthHistory?.length){
    wealthHistory=saved.wealthHistory.map(pt=>({turn:pt.turn,label:pt.label,vals:[...pt.vals]}));
  }else{
    wealthHistory=[];recordWealth(0);
  }

  for(const t of tiles)await refreshTile(t,false);
  refreshAllTileTextures(true);
  syncAllTrays(true);
  E.raidsEnabled=settings.investorsOn;

  investors=createInvestors({
    world,scene,camera,renderer,players:P,trays,quad:QUAD,moneySys,
    getNetWorth:net,isSpectate:()=>!online.active&&spectate,
    isBlocked:()=>inMenu||paused||director.on||!!pose||!!chase||pickingLand||isAnyModalOpen(),
    sfx,log,speed:getSpeed(),
    initialTeams:saved?.investorTeams||null,
    visible:settings.investorsOn,
    onCommand:online.active?(cmd,invId,tgt)=>online.net?.sendInvestorCmd(cmd,invId,tgt):null,
    getControlledSeat:online.active?()=>online.seatIndex:null,
    canStartRaid:checkCanStartRaid,
    onRaidStart:(att,tgt)=>startLocalRaid(att,tgt),
    onRaidDefend:(rid,rIdx)=>handleLocalRaidDefend(rid,rIdx),
  });
  investors.setQuality(activeTier>=2?'low':'high');
  moneySys.setQuality(activeTier>=2?'low':'high');
  syncGlobals();
  renderPlayers();
}

async function runGameLoop(sid){
  while(sid===sessionId&&!E.over){
    await waitIfPaused();
    if(sid!==sessionId)return;
    saveGame();
    renderPlayers();
    showTurnBanner(E.player);
    alertHop(E.player);
    await E.takeTurn();
    if(sid!==sessionId)return;
    await sleep(250);
  }
  if(sid!==sessionId||!E.over)return;
  const w=E.byId(E.victory.winner);
  if(w)showVictory(w);
}

async function startMatch(config,saved=null){
  online.active=false;online.seatIndex=-1;online.seatsMeta=[];online.pendingDecisionId=null;online.activeWaitDecisionId=null;
  lastTurnBannerSig='';hideTurnBanner();hideCenterNotice();
  setOnlineBar(null);
  $('#bSpec').classList.remove('hidden');
  if(E)E.aborted=true;
  sessionId++;
  const sid=sessionId;
  abortSessionWaiters();
  paused=false;flushPauseWaiters();
  winCamTarget=null;cancelPose();chase=null;director.reset();
  spectate=URL_AUTO;
  $('#bSpec').classList.toggle('on',spectate);
  $('#menu').classList.remove('show');
  $('#setup').classList.remove('show');
  $('#pause').classList.remove('show');
  $('#win').classList.remove('show');
  $('#port').classList.remove('show');
  $('#ledger').classList.remove('show');
  $('#veil').classList.remove('show');
  dismissEventCard();$('#pickHint').classList.add('hidden');
  closeTutorial(false);
  $('#dicetxt').textContent='';
  inMenu=false;document.body.classList.remove('in-menu');
  setBgmMode('game');
  controls.autoRotate=false;

  currentConfig=JSON.parse(JSON.stringify(config));
  await setupSceneForConfig(currentConfig,saved);
  if(sid!==sessionId)return;

  applyAllSettings();
  if(settings.actionCam)director.set(true);
  else{director.set(false);applyCam()}
  syncControlsLock();
  if(saved)log(`💾 Kayıtlı oyun yüklendi (${E.teamMode?'2v2 Takımlı, ':''}Tur ${E.turn}).`);
  else log(`🎲 Yeni oyun başladı (${E.teamMode?'2v2 Takımlı, ':''}${P.length} oyuncu${E.maxTurns?`, ${E.maxTurns} tur`:', Klasik'}).`);
  if(!saved)maybeStartTutorial();

  runGameLoop(sid);
}

async function enterMenu(){
  if(E)E.aborted=true;
  online.active=false;online.pendingDecisionId=null;online.activeWaitDecisionId=null;online.decisionAbort?.();online.decisionAbort=null;
  lastTurnBannerSig='';hideTurnBanner();hideCenterNotice();
  setOnlineBar(null);
  $('#bSpec').classList.remove('hidden');
  sessionId++;
  abortSessionWaiters();
  paused=false;flushPauseWaiters();
  winCamTarget=null;cancelPose();chase=null;
  closeTutorial(false);
  if(director.on)director.set(false);
  director.reset();
  inMenu=true;document.body.classList.add('in-menu');
  setBgmMode('menu');
  $('#setup').classList.remove('show');
  $('#online').classList.remove('show');
  $('#pause').classList.remove('show');
  $('#win').classList.remove('show');
  $('#port').classList.remove('show');
  $('#ledger').classList.remove('show');
  $('#veil').classList.remove('show');
  dismissEventCard();$('#pickHint').classList.add('hidden');
  $('#tip').style.display='none';

  // Arka planda guzel donen canli tahta gorunumu
  if(!P.length||!P[0]?.mesh){
    await setupSceneForConfig(DEFAULT_CONFIG());
  }
  hl.visible=false;
  camera.position.set(22,20,22);
  controls.target.set(0,0,0);
  controls.autoRotate=true;
  controls.autoRotateSpeed=0.65;
  refreshContinueBtn();
  $('#menu').classList.add('show');
  syncControlsLock();
}

/* ====================================================================== ONLINE MOD */
const ONLINE_WAIT_VERBS={
  roll:'zar atıyor…',
  buy:'satın alma kararı veriyor…',
  upgrade:'ev / otel seçiyor…',
  buyout:'devralma kararı veriyor…',
  flight:'uçuş hedefi seçiyor…',
  festival:'festival şehri seçiyor…',
  island:'ada kararı veriyor…',
  sell:'mülk satışı seçiyor…',
  use_card_prompt:'kart kararı veriyor…',
};
function setOnlineBar(text,warn=false,{color=null}={}){
  const b=$('#onlineBar');if(!b)return;
  if(!text){b.classList.add('hidden');b.classList.remove('warn');b.innerHTML='';return}
  b.innerHTML=(color?`<i class="ob-dot" style="background:${color}"></i>`:'')+`<span>${escHtml(text)}</span>`;
  b.classList.toggle('warn',!!warn);b.classList.remove('hidden');
}
function showOnlineMsg(elId,text,kind=''){
  const el=$(elId);if(!el)return;
  if(!text){el.classList.add('hidden');el.textContent='';return}
  el.textContent=text;el.className='onl-msg'+(kind?' '+kind:'');
}
function renderOnlineEntryColors(){
  const box=$('#onlColors');if(!box)return;
  box.innerHTML=COLOR_PALETTE.map((c,ci)=>`<button type="button" class="sp-sw ${online.profileColorIdx===ci?'on':''}" style="background:${c.hex}" title="${c.name}" data-oci="${ci}"></button>`).join('');
  box.querySelectorAll('[data-oci]').forEach(b=>b.onclick=()=>{online.profileColorIdx=+b.dataset.oci;renderOnlineEntryColors()});
}
function showOnlineView(view){
  const isLobby=view==='lobby';
  $('#onlEntry').classList.toggle('hidden',isLobby);
  $('#onlFootEntry').classList.toggle('hidden',isLobby);
  $('#onlLobby').classList.toggle('hidden',!isLobby);
  $('#onlFootLobby').classList.toggle('hidden',!isLobby);
}
function ensureOnlineNet(){
  if(online.net)return online.net;
  online.net=new OnlineClient({
    onMessage:msg=>handleOnlineMessage(msg),
    onStatus:st=>handleOnlineStatus(st),
  });
  return online.net;
}
function handleOnlineStatus(st){
  online.status=st;
  if(online.active){
    if(st==='reconnecting')setOnlineBar('🔄 Bağlantı koptu, yeniden bağlanılıyor…',true);
    else if(st==='connected')setOnlineBar(null);
  }
}
async function openOnlineModal(){
  showOnlineMsg('#onlMsg','');showOnlineMsg('#onlLobbyMsg','');
  renderOnlineEntryColors();
  if(online.lobby&&online.lobby.status==='lobby'&&online.code){
    showOnlineView('lobby');renderOnlineLobby();
  }else{
    showOnlineView('entry');
    $('#onlCreate').disabled=true;$('#onlJoin').disabled=true;
    const saved=getSavedOnlineSession();
    $('#onlReconn').classList.toggle('hidden',!saved);
    if(saved)$('#onlReconnTxt').textContent=`Oda ${saved.code}`;
    $('#online').classList.add('show');syncControlsLock();
    const health=await checkOnlineServer();
    if(!health.ok){
      showOnlineMsg('#onlMsg',health.reason,'err');
      $('#onlReconn').classList.add('hidden');
      return;
    }
    $('#onlCreate').disabled=false;$('#onlJoin').disabled=false;
    return;
  }
  $('#online').classList.add('show');syncControlsLock();
}
function closeOnlineModal(){
  if(!$('#onlLobby').classList.contains('hidden')&&online.code){
    online.net?.leaveRoom();online.net?.disconnect(true);
    online.code=null;online.lobby=null;online.seatIndex=-1;
  }
  $('#online').classList.remove('show');syncControlsLock();
}
function leaveOnlineAndMenu(){
  online.decisionAbort?.();online.decisionAbort=null;online.pendingDecisionId=null;
  online.active=false;online.code=null;online.lobby=null;online.seatIndex=-1;online.seatsMeta=[];
  online.net?.leaveRoom();online.net?.disconnect(true);
  setOnlineBar(null);
  enterMenu();
}
function renderOnlineLobby(){
  const lb=online.lobby;if(!lb)return;
  const me=lb.seats[online.seatIndex];
  const amHost=!!me?.isHost;
  const tm=!!lb.config.teamMode;
  $('#onlRoomCode').textContent=lb.code;
  $('#onlHeadSub').textContent=`Oda ${lb.code} · ${amHost?'Kurucu':'Oyuncu'}`;
  $('#onlRoomMeta').textContent=`${lb.seats.filter(s=>s.human&&s.connected).length} insan bağlı · Hakem Sunucu`;
  $('#onlModeNote').textContent=tm?'2v2 Takımlı · Ortak tekel & zafer, ayrı kasa':'Herkes kendi adına yarışır';

  document.querySelectorAll('#onlMode [data-otmode]').forEach(b=>{
    b.classList.toggle('on',(b.dataset.otmode==='team')===tm);
    b.disabled=!amHost;
  });
  document.querySelectorAll('#onlCounts [data-on]').forEach(b=>{
    const val=+b.dataset.on;
    b.classList.toggle('on',val===lb.config.playerCount);
    b.disabled=!amHost||(tm&&val!==4);
  });
  document.querySelectorAll('#onlDiff [data-odiff]').forEach(b=>{
    b.classList.toggle('on',b.dataset.odiff===lb.config.difficulty);
    b.disabled=!amHost;
  });
  document.querySelectorAll('#onlLen [data-olen]').forEach(b=>{
    b.classList.toggle('on',+b.dataset.olen===lb.config.maxTurns);
    b.disabled=!amHost;
  });

  const usedHumanColors=new Set(lb.seats.filter(s=>s.human).map(s=>s.colorIdx));
  const box=$('#onlSeats');
  const focusedName=document.activeElement?.dataset?.onlName==='1';
  const focusPos=focusedName?document.activeElement.selectionStart:null;
  box.innerHTML=lb.seats.map((s,idx)=>{
    const isMe=idx===online.seatIndex;
    const canPickTeam=tm&&(isMe||(amHost&&!s.human));
    const tags=[
      isMe?'<span class="onl-seat-tag me">Sen</span>':'',
      s.isHost?'<span class="onl-seat-tag host">Kurucu</span>':'',
      s.human&&!s.connected?'<span class="onl-seat-tag off">Koptu</span>':'',
    ].filter(Boolean).join('');
    const roleBtn=`<div class="sp-type ${s.human?'':'bot'}" style="cursor:default;text-align:center">${s.human?'👤 İnsan':'🤖 Bot'}</div>`;
    const teamCtrl=tm
      ?(canPickTeam
        ?`<button type="button" class="sp-team t${s.team}" data-onl-team="${idx}">Takım ${s.team}</button>`
        :`<div class="sp-team t${s.team}" style="cursor:default;opacity:.85">Takım ${s.team}</div>`)
      :'';
    const nameCtrl=isMe
      ?`<input type="text" class="sp-name" data-onl-name="1" maxlength="16" value="${escHtml(s.name)}" placeholder="İsmin">`
      :`<div style="font-weight:700;font-size:13.5px;padding:0 6px">${escHtml(s.name)}${tags}</div>`;
    const colorCtrl=isMe
      ?`<div class="sp-colors">${COLOR_PALETTE.map((c,ci)=>{
          const taken=usedHumanColors.has(ci)&&s.colorIdx!==ci;
          return `<button type="button" class="sp-sw ${s.colorIdx===ci?'on':''} ${taken?'used':''}" style="background:${c.hex}" title="${c.name}" ${taken?'disabled':''} data-onl-col="${ci}"></button>`;
        }).join('')}</div>`
      :`<div class="sp-colors"><span class="sp-sw on" style="background:${s.color};cursor:default"></span></div>`;
    return `<div class="sp-row ${tm?'with-team':''}">
      <div class="sp-num">#${idx+1}</div>${roleBtn}${teamCtrl}${nameCtrl}${colorCtrl}
    </div>`;
  }).join('');

  const nameInp=box.querySelector('[data-onl-name="1"]');
  if(nameInp){
    if(focusedName){nameInp.focus();if(focusPos!==null)nameInp.setSelectionRange(focusPos,focusPos)}
    nameInp.oninput=()=>{
      clearTimeout(online.nameTimer);
      online.nameTimer=setTimeout(()=>online.net?.setProfile({name:nameInp.value}),260);
    };
  }
  box.querySelectorAll('[data-onl-col]').forEach(b=>b.onclick=()=>{
    online.net?.setProfile({colorIdx:+b.dataset.onlCol});
  });
  box.querySelectorAll('[data-onl-team]').forEach(b=>b.onclick=()=>{
    const si=+b.dataset.onlTeam,cur=lb.seats[si]?.team==='A'?'B':'A';
    online.net?.setSeatTeam(si,cur);
  });

  const bar=$('#onlTeamBar');
  let balanced=true;
  if(tm){
    const cntA=lb.seats.filter(s=>s.team==='A').length;
    const cntB=lb.seats.filter(s=>s.team==='B').length;
    balanced=cntA===2&&cntB===2;
    bar.classList.remove('hidden');bar.classList.toggle('err',!balanced);
    if(balanced){
      const a=lb.seats.filter(s=>s.team==='A'),b=lb.seats.filter(s=>s.team==='B');
      const seq=[a[0],b[0],a[1],b[1]].map(s=>`${escHtml(s.name)} (${s.team})`).join(' → ');
      bar.innerHTML=`<span>${teamBadge('A')}2 · ${teamBadge('B')}2 ✓</span><span style="font-size:11px;opacity:.85">Sıra: ${seq}</span>`;
    }else{
      bar.innerHTML=`<span>⚠️ Her takımda 2 oyuncu olmalı (2+2 zorunlu)</span><span>A: ${cntA} · B: ${cntB}</span>`;
    }
  }else{
    bar.classList.add('hidden');
  }

  $('#onlStart').classList.toggle('hidden',!amHost);
  $('#onlGuestNote').classList.toggle('hidden',amHost);
  $('#onlStart').disabled=!amHost||!balanced;
}

// Lobi butonlari
$('#onlClose').onclick=$('#onlBackMenu').onclick=closeOnlineModal;
bindOverlayIsolation($('#online'),()=>{if($('#onlLobby').classList.contains('hidden'))closeOnlineModal()});
$('#onlCreate').onclick=async()=>{
  showOnlineMsg('#onlMsg','');
  try{
    const net=ensureOnlineNet();
    await net.createRoom({name:$('#onlName').value.trim()||'Oyuncu',colorIdx:online.profileColorIdx});
  }catch(err){showOnlineMsg('#onlMsg',err.message||'Sunucuya bağlanılamadı.','err')}
};
$('#onlJoin').onclick=async()=>{
  showOnlineMsg('#onlMsg','');
  const code=($('#onlCodeInput').value||'').trim().toUpperCase();
  if(code.length<4){showOnlineMsg('#onlMsg','Lütfen geçerli bir oda kodu girin (4-5 harf).','err');return}
  try{
    const net=ensureOnlineNet();
    await net.joinRoom({code,name:$('#onlName').value.trim()||'Oyuncu',colorIdx:online.profileColorIdx});
  }catch(err){showOnlineMsg('#onlMsg',err.message||'Sunucuya bağlanılamadı.','err')}
};
$('#onlReconnBtn').onclick=async()=>{
  const saved=getSavedOnlineSession();if(!saved)return;
  showOnlineMsg('#onlMsg','');
  try{
    const net=ensureOnlineNet();
    await net.reconnectWith(saved);
  }catch(err){showOnlineMsg('#onlMsg',err.message||'Yeniden bağlanılamadı.','err')}
};
$('#onlReconnDrop').onclick=()=>{clearOnlineSession();$('#onlReconn').classList.add('hidden')};
$('#onlCopy').onclick=async()=>{
  if(!online.code)return;
  try{await navigator.clipboard.writeText(online.code);$('#onlCopy').textContent='Kopyalandı ✓';setTimeout(()=>$('#onlCopy').textContent='Kopyala',1400)}
  catch{$('#onlCopy').textContent=online.code}
};
$('#onlLeave').onclick=()=>{
  online.net?.leaveRoom();online.net?.disconnect(true);
  online.code=null;online.lobby=null;online.seatIndex=-1;
  showOnlineView('entry');openOnlineModal();
};
$('#onlStart').onclick=()=>{online.net?.startGame()};
document.querySelectorAll('#onlMode [data-otmode]').forEach(b=>b.onclick=()=>{online.net?.setConfig({teamMode:b.dataset.otmode==='team'})});
document.querySelectorAll('#onlCounts [data-on]').forEach(b=>b.onclick=()=>{online.net?.setConfig({playerCount:+b.dataset.on})});
document.querySelectorAll('#onlDiff [data-odiff]').forEach(b=>b.onclick=()=>{online.net?.setConfig({difficulty:b.dataset.odiff})});
document.querySelectorAll('#onlLen [data-olen]').forEach(b=>b.onclick=()=>{online.net?.setConfig({maxTurns:+b.dataset.olen})});

/* ---- Sunucu anlik goruntusunu istemciye esitleme ---- */
async function applyServerSnapshot(snap,{animate=false,snapPawns=false}={}){
  if(!snap?.engine||!E)return;
  if(snap.seats)online.seatsMeta=snap.seats;
  E.importState(snap.engine);
  E.over=!!snap.over;
  E.victory=snap.victory||null;
  P.forEach((p,i)=>{
    const sp=snap.engine.players[i];if(!sp)return;
    p.isBot=!!sp.isBot;p.origIsBot=!!sp.origIsBot;
    p.cardCount=sp.cardCount??(Array.isArray(sp.cards)?sp.cards.length:0);
    if(p.mesh){
      p.mesh.visible=!p.bankrupt;
      if(snapPawns||(online.movingPlayerId!==p.id&&p.vis!==p.pos)){
        p.mesh.position.copy(pawnSlot(p,p.pos));p.vis=p.pos;
      }
    }
  });
  if(snap.landSlots){
    for(const [idx,k] of Object.entries(snap.landSlots))lands.reserve(+idx,k);
  }
  if(Array.isArray(snap.wealthHistory)&&snap.wealthHistory.length){
    wealthHistory=snap.wealthHistory.map(pt=>({turn:pt.turn,label:pt.label,vals:[...pt.vals]}));
  }
  renderPlayers();cashDirty=true;
  syncAllTrays(snapPawns);
  for(const t of tiles){
    const st=E.board.tiles[t.i];
    if(st.owner!==t.state.owner||st.level!==t.state.level||st.festival!==t.state.festival||(st.bonusMult||1)!==(t.state.bonusMult||1)){
      await refreshTile(t,animate);
    }
  }
  refreshAllTileTextures();
  if($('#ledger').classList.contains('show'))renderLedger();
  if($('#port').classList.contains('show'))renderPortfolio();
}

async function startOnlineMatch(msg){
  if(E)E.aborted=true;
  sessionId++;
  const sid=sessionId;
  abortSessionWaiters();
  online.decisionAbort?.();online.decisionAbort=null;online.pendingDecisionId=null;online.activeWaitDecisionId=null;
  lastTurnBannerSig='';hideTurnBanner();hideCenterNotice();
  paused=false;flushPauseWaiters();
  winCamTarget=null;cancelPose();chase=null;director.reset();
  spectate=false;$('#bSpec').classList.add('hidden');
  online.active=true;
  online.code=msg.lobby?.code||online.code;
  online.seatIndex=typeof msg.seatIndex==='number'?msg.seatIndex:online.seatIndex;
  online.lobby=msg.lobby||online.lobby;
  online.seatsMeta=msg.state?.seats||[];
  setOnlineBar(null);

  $('#menu').classList.remove('show');
  $('#setup').classList.remove('show');
  $('#online').classList.remove('show');
  $('#pause').classList.remove('show');
  $('#win').classList.remove('show');
  $('#port').classList.remove('show');
  $('#ledger').classList.remove('show');
  $('#veil').classList.remove('show');
  dismissEventCard();$('#pickHint').classList.add('hidden');
  closeTutorial(false);
  $('#dicetxt').textContent='';
  inMenu=false;document.body.classList.remove('in-menu');
  setBgmMode('game');
  controls.autoRotate=false;

  const snap=msg.state;
  const cfg={
    players:snap.engine.players.map(p=>({name:p.name,color:p.color,tex:p.tex,isBot:!!p.isBot,team:p.team||null})),
    teamMode:!!snap.engine.teamMode,
    difficulty:snap.engine.difficulty||'normal',
    maxTurns:snap.engine.maxTurns||0,
    mode:snap.engine.mode||'classic',
  };
  currentConfig=cfg;
  await setupSceneForConfig(cfg,{engine:snap.engine,landSlots:snap.landSlots,wealthHistory:snap.wealthHistory});
  if(sid!==sessionId)return;

  await applyServerSnapshot(snap,{animate:false,snapPawns:true});
  if(Array.isArray(snap.logs)){
    [...snap.logs].reverse().forEach(m=>log(m));
  }
  applyAllSettings();
  if(settings.actionCam)director.set(true);
  else{director.set(false);applyCam()}
  syncControlsLock();
  if(snap.over&&snap.victory){
    const w=E.byId(snap.victory.winner);
    if(w)showVictory(w);
  }
}

function enqueueOnlineAnim(fn){
  const sid=sessionId;
  online.animQueue=online.animQueue.then(async()=>{
    if(!online.active||sid!==sessionId)return;
    try{await fn(sid)}catch(e){console.error('Online anim error:',e)}
  });
  return online.animQueue;
}

function waitOnlineRoll(decisionId,island,timeoutMs,canUseCards=false,{isRetry=false,errorReason=null}={}){
  const sid=sessionId;
  online.decisionAbort?.();
  let settled=false,pickingCard=false;
  const p=E.players[online.seatIndex]||null;
  const b=$('#rollbtn');b.disabled=false;
  $('#turnsub').textContent=island?'Adadan çıkmak için zar at':'Sıra sende';
  if(!isRetry){
    sfx('turnBell');
    online.net?.sendDecisionShown(decisionId);
    if(p)showTurnBanner(p);
  }
  if(errorReason)showCenterNotice(`⚠️ ${errorReason}`,'err',4200);
  const tb=$('#timer');tb.classList.remove('hidden');
  let lastTick=99;const bar=tb.firstElementChild;
  const dur=Math.max(1000,timeoutMs||60000);
  let remain=dur,prev=performance.now();
  bar.style.width='100%';
  const cleanup=()=>{
    if(settled)return;settled=true;
    if(activeRollCardCtx?.player===p)activeRollCardCtx=null;
    cancelFlightPick(null);
    clearInterval(timerInt);b.disabled=true;tb.classList.add('hidden');
    b.onclick=null;removeEventListener('keydown',key);
    $('#turnsub').textContent='Sıra';
    if(online.decisionAbort===cleanup)online.decisionAbort=null;
    renderPlayers();
  };
  const submit=()=>{
    if(settled||pickingCard)return;
    cleanup();
    online.pendingDecisionId=null;
    online.net?.sendIntent(decisionId,'roll',{});
  };
  const onUseCard=async card=>{
    if(settled||pickingCard||online.pendingDecisionId!==decisionId)return;
    if(card.key==='free_flight'){
      cleanup();
      online.pendingDecisionId=null;
      online.net?.sendIntent(decisionId,'use_card',{cardUid:card.uid});
      return;
    }
    const cfg=buildProactiveCardPickCfg(p,card);
    if(!cfg||!cfg.opts.length)return;
    pickingCard=true;b.disabled=true;
    const chosen=await pickTileOnBoard(p,cfg.opts,{...cfg,timeoutMs:Math.max(1000,remain),fallbackVal:null});
    pickingCard=false;
    if(settled||sid!==sessionId||online.pendingDecisionId!==decisionId)return;
    if(chosen!==null&&chosen!==undefined){
      cleanup();
      online.pendingDecisionId=null;
      online.net?.sendIntent(decisionId,'use_card',{cardUid:card.uid,tileIndex:chosen});
    }else{
      b.disabled=false;renderPlayers();
    }
  };
  if(canUseCards&&!island&&p){
    activeRollCardCtx={player:p,onUseCard};
    renderPlayers();
  }
  const key=e=>{if(e.code==='Space'&&!isAnyModalOpen()&&!pickingCard&&!flightPick?.active){e.preventDefault();submit()}};
  addEventListener('keydown',key);
  b.onclick=submit;
  online.decisionAbort=cleanup;
  timerInt=setInterval(()=>{
    if(sid!==sessionId||!online.active){cleanup();return}
    const now=performance.now(),dt=now-prev;prev=now;
    remain=Math.max(0,remain-dt);
    bar.style.width=(remain/dur*100)+'%';
    const sl=Math.ceil(remain/1000);if(sl<=5&&sl!==lastTick&&sl>0){lastTick=sl;sfx('tick')}
    if(remain<=0)cleanup();
  },100);
}

async function onlineModal(html,{decisionId=null,timeoutMs=60000,errorReason=null,isRetry=false}={}){
  online.decisionAbort?.();
  if(director.showing){await director.waitClear();await sleep(IMPACT_GAP_MS)}
  return new Promise(res=>{
    let settled=false,modalTm=null;
    if($('#port').classList.contains('show'))togglePortfolio(false);
    if($('#ledger').classList.contains('show'))toggleLedger(false);
    dismissEventCard();
    hideTurnBanner();
    $('#tip').style.display='none';investors?.closeMenu();
    const finish=v=>{
      if(settled)return;settled=true;
      if(modalTm){clearInterval(modalTm);modalTm=null}
      unsub();
      if(online.decisionAbort===abort)online.decisionAbort=null;
      $('#veil').classList.remove('show');syncControlsLock();
      res(v);
    };
    const abort=()=>finish(null);
    const unsub=onSessionAbort(abort);
    online.decisionAbort=abort;
    $('#deedwrap').innerHTML=html;
    const deed=$('#deedwrap .deed');
    if(deed&&errorReason){
      const errEl=document.createElement('div');
      errEl.className='deed-err';
      errEl.textContent=`⚠️ ${errorReason}`;
      const band=deed.querySelector('.deed-band');
      if(band&&band.nextSibling)deed.insertBefore(errEl,band.nextSibling);
      else deed.prepend(errEl);
    }
    const dur=Math.max(1000,timeoutMs||60000);
    let tmBar=null,tmSec=null,tmBox=null;
    if(deed){
      tmBox=document.createElement('div');
      tmBox.className='deed-timer';
      tmBox.innerHTML=`<span>Kalan süre</span><div class="dt-bar"><i></i></div><span class="dt-sec">${Math.ceil(dur/1000)} sn</span>`;
      deed.appendChild(tmBox);
      tmBar=tmBox.querySelector('.dt-bar i');
      tmSec=tmBox.querySelector('.dt-sec');
    }
    $('#veil').classList.add('show');syncControlsLock();
    if(decisionId&&!isRetry)online.net?.sendDecisionShown(decisionId);
    const startAt=performance.now();
    let lastTick=99;
    if(tmBox){
      modalTm=setInterval(()=>{
        const remain=Math.max(0,dur-(performance.now()-startAt));
        const pct=(remain/dur)*100;
        const sec=Math.ceil(remain/1000);
        if(tmBar)tmBar.style.width=pct+'%';
        if(tmSec)tmSec.textContent=`${sec} sn`;
        tmBox.classList.toggle('low',sec<=10);
        if(sec<=5&&sec!==lastTick&&sec>0){lastTick=sec;sfx('tick')}
      },150);
    }
    $('#deedwrap').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>finish(b.dataset.v));
  });
}

function handleOnlineDecisionPrompt(msg){
  const promptSeq=++online.promptSeq;
  online.pendingDecisionId=msg.decisionId;
  online.pendingPromptSeq=promptSeq;
  const sid=sessionId;
  const isStale=()=>!online.active||sid!==sessionId||online.pendingDecisionId!==msg.decisionId||online.pendingPromptSeq!==promptSeq;
  const modalOpts={
    decisionId:msg.decisionId,
    timeoutMs:msg.timeoutMs||60000,
    errorReason:msg.errorReason||null,
    isRetry:!!msg.retry,
  };
  enqueueOnlineAnim(async()=>{
    if(isStale())return;
    const p=E.players[online.seatIndex];if(!p)return;
    setOnlineBar(null);

    if(msg.kind==='roll'){
      renderPlayers();
      waitOnlineRoll(msg.decisionId,!!msg.island,msg.timeoutMs||60000,!!msg.canUseCards,{
        isRetry:!!msg.retry,
        errorReason:msg.errorReason||null,
      });
      return;
    }
    if(msg.kind==='buy'){
      const t=E.board.tile(msg.tileIndex);
      let allyHint='';
      if(E.teamMode&&t.group){
        const ts=E.board.byGroup(t.group);
        const allyCnt=ts.filter(x=>x.owner!==null&&sameSide(E.board,x.owner,p.id)).length;
        if(t.group!=='Tourism'&&allyCnt===ts.length-1)allyHint=' 🤝 Alırsan takım tekeli (boş arsa 2× kira) tamamlanır!';
        else if(allyCnt>0)allyHint=` 🤝 Takımının bu grupta ${allyCnt} mülkü var.`;
      }
      const v=await onlineModal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
        <div class="note">Sahipsiz mülk. Satın alırsan rakipler uğradığında sana kira öder.${t.group!=='Tourism'?` Bina maliyeti: ev ${money(t.house)}, otel ${money(t.lm)}.`:' 🔒 Tatil yerleri rakipler tarafından devralınamaz.'}${allyHint}</div></div>
        <div class="deed-foot"><button class="btn ghost" data-v="no">Geç</button><button class="btn" data-v="yes">Satın al · ${money(t.land)}</button></div></div>`,modalOpts);
      if(v===null||isStale())return;
      let slot=null;
      if(v==='yes'&&t.type==='City'){
        const act=director.on;if(act)director.set(false);
        dismissEventCard();
        const h=$('#pickHint');
        h.innerHTML=`<div class="eyebrow">${escHtml(p.name)}</div><h3>${escHtml(t.name)} nereye kurulsun?</h3><p>Kendi adanda bir noktaya tıkla (8 sn).</p>`;h.classList.remove('hidden');
        pickingLand=true;
        const prevAbort=online.decisionAbort;
        online.decisionAbort=()=>{lands.cancelPick();prevAbort?.()};
        try{slot=await lands.pick(p.id-1,camera,renderer.domElement,8000)}
        finally{pickingLand=false;h.classList.add('hidden');online.decisionAbort=null}
        if(act&&!inMenu)director.set(true);
      }
      if(isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'buy',{yes:v==='yes',slot});
      return;
    }
    if(msg.kind==='upgrade'){
      const t=E.board.tile(msg.tileIndex);
      const curLv=Number.isInteger(msg.currentLevel)?msg.currentLevel:t.level;
      const cap=Number.isInteger(msg.maxLevel)?msg.maxLevel:maxBuildLevel(t,p);
      const cashAvail=Number.isFinite(msg.cash)?msg.cash:p.cash;
      const opts=[];for(let l=curLv+1;l<=cap;l++){const c=upgradeCost(t,l);if(cashAvail>=c)opts.push([l,c])}
      const isHotelStep=curLv===MAX_HOUSES;
      const isFirstLap=(msg.laps??p.laps??0)<1;
      const note=isFirstLap
        ?'<b>İlk tur kuralı:</b> Başlangıçtan ilk kez geçene kadar her şehre en fazla <b>1 ev</b> dikebilirsin.'
        :(isHotelStep
          ?'4 evin hazır! Bu ziyarette <b>Otel</b> kurabilirsin; otel en yüksek kiradır ve rakipler tarafından devralınamaz.'
          :(curLv===0
            ?'Arsa hazır! Hemen <b>1–4 ev</b> dikebilir veya <b>Dikme</b> ile boş bırakabilirsin. Otel, 4 ev tamamlandıktan sonraki gelişte açılır.'
            :'Bu ziyarette paran yettiğince en fazla <b>4 eve</b> çıkabilirsin. Otel, 4 ev tamamlandıktan sonraki gelişte açılır.'));
      const v=await onlineModal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
        <div class="note">${note}</div></div>
        <div class="deed-foot"><button class="btn ghost" data-v="${curLv}">${isHotelStep?'Geç':'Dikme'}</button>${opts.map(([l,c])=>`<button class="btn" data-v="${l}">${LEVEL_NAMES[l]} · ${money(c)}</button>`).join('')}</div></div>`,modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'upgrade',{level:+v});
      return;
    }
    if(msg.kind==='use_card_prompt'){
      const tile=msg.tileIndex!==null&&msg.tileIndex!==undefined?E.board.tile(msg.tileIndex):null;
      const v=await onlineModal(buildUseCardPromptHtml(p,msg.card||{title:'Kart'},{
        kind:msg.cardKind,tile,rent:msg.rent,tax:msg.tax,cash:msg.cash,propVal:msg.propVal,wealth:msg.wealth,ownerId:msg.ownerId,
      }),modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'use_card_prompt',{use:v==='yes'});
      return;
    }
    if(msg.kind==='buyout'){
      const t=E.board.tile(msg.tileIndex),owner=E.byId(t.owner),cost=msg.cost??buyoutCost(t);
      const v=await onlineModal(`<div class="deed">${deedHead(t)}<div class="deed-scroll"><div class="deed-body">${rentRows(t)}</div>
        <div class="note"><b>Zorla satın alma!</b> ${escHtml(trIyelik(shortName(owner)))} bu mülkünü yatırımının 1,5 katına (${money(cost)}) devralabilirsin.</div></div>
        <div class="deed-foot"><button class="btn ghost" data-v="no">Vazgeç</button><button class="btn" data-v="yes">Devral · ${money(cost)}</button></div></div>`,modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'buyout',{yes:v==='yes'});
      return;
    }
    if(msg.kind==='flight'){
      const opts=(msg.options||[]).map(i=>E.board.tile(i)).filter(Boolean);
      online.decisionAbort?.();
      const abort=()=>cancelFlightPick(null);
      online.decisionAbort=abort;
      if(!msg.retry)online.net?.sendDecisionShown(msg.decisionId);
      if(msg.errorReason)showCenterNotice(`⚠️ ${msg.errorReason}`,'err',4200);
      const chosen=await pickFlightTileOnBoard(p,opts,{timeoutMs:msg.timeoutMs||60000,fallbackVal:null,fromPos:msg.fromPos??p.pos});
      if(online.decisionAbort===abort)online.decisionAbort=null;
      if(chosen===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'flight',{tileIndex:chosen});
      return;
    }
    if(msg.kind==='festival'){
      const owned=(msg.options||[]).map(i=>E.board.tile(i)).filter(Boolean);
      const v=await onlineModal(buildFestivalModalHtml(p,E.board,owned),modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'festival',{tileIndex:+v});
      return;
    }
    if(msg.kind==='island'){
      const hasCard=!!msg.hasEscapeCard;
      const canBail=msg.canBail!==undefined?!!msg.canBail:p.cash>=BAIL_COST;
      const v=await onlineModal(`<div class="deed"><div class="deed-band" style="background:#1f7a6d"><div class="deed-band-l"><div class="eyebrow">Kayıp Ada · ${escHtml(shortName(p))}</div><h2>Adadan Nasıl Çıkalım?</h2></div></div>
        <div class="deed-scroll"><div class="note" style="padding-top:12px">Kalan bekleme süresi: <b>${msg.islandTurns??p.islandTurns} tur</b>. ${hasCard?'<b>Ada Çıkış Kartını</b> ücretsiz kullanabilir, ':''}${canBail?`${money(BAIL_COST)} feribot kefaleti ödeyebilir `:''}ya da çift zar deneyebilirsin.</div></div>
        <div class="deed-foot"><button class="btn ghost" data-v="roll">Çift Zar Dene</button>${canBail?`<button class="btn" data-v="bail">Kefalet · ${money(BAIL_COST)}</button>`:''}${hasCard?'<button class="btn" style="background:#6d28d9" data-v="card">⛵ Çıkış Kartı</button>':''}</div></div>`,modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'island',{choice:v,payBail:v==='bail'});
      return;
    }
    if(msg.kind==='sell'){
      const mine=(msg.options||[]).map(i=>E.board.tile(i)).sort((a,b)=>sellValue(a)-sellValue(b));
      const creditor=msg.creditorId?E.byId(msg.creditorId):null;
      const who=creditor?`${escHtml(trYonelme(shortName(creditor)))} kira`:'borç';
      const v=await onlineModal(`<div class="deed"><div class="deed-band" style="background:#b53720"><div class="deed-band-l"><div class="eyebrow">Borç Ödeme · ${escHtml(shortName(p))}</div><h2>Mülk Satışı Gerekli</h2></div></div>
        <div class="deed-scroll"><div class="debt-banner"><span>Kapanacak ${who} açığı</span><b>${money(msg.needed||0)}</b></div>
        <div class="note" style="padding-top:6px">Borcunu kapatmak için satacağın mülkü seç (yatırım değerinin yarısı nakit döner):</div>
        <div class="pick-list">${mine.map(t=>`<button class="pick-item" data-v="${t.index}"><span class="pi-l"><i class="pi-sw" style="background:${GROUPS[t.group].c}"></i><span>${t.name}<span class="pi-sub">${GROUPS[t.group].n} · ${t.type==='SpecialCity'?'Tatil Yeri':LEVEL_NAMES[t.level]}</span></span></span><span class="pi-v">+${money(sellValue(t))}</span></button>`).join('')}</div></div>
        <div class="deed-foot"><button class="btn ghost" data-v="bankrupt">İflas Et</button></div></div>`,modalOpts);
      if(v===null||isStale())return;
      online.pendingDecisionId=null;
      online.net?.sendIntent(msg.decisionId,'sell',{tileIndex:v==='bankrupt'?null:+v});
    }
  });
}

function handleOnlineMessage(msg){
  if(!msg||typeof msg!=='object')return;
  switch(msg.type){
    case 'error':
      if(!$('#onlLobby').classList.contains('hidden'))showOnlineMsg('#onlLobbyMsg',msg.message||'Hata','err');
      else if(!$('#onlEntry').classList.contains('hidden'))showOnlineMsg('#onlMsg',msg.message||'Hata','err');
      else{
        log(`⚠️ ${msg.message||'Sunucu uyarısı'}`);
        if(online.active&&!msg.retrySent)showCenterNotice(`⚠️ ${msg.message||'Sunucu uyarısı'}`,'err',4000);
      }
      return;
    case 'joined':
      online.code=msg.code;online.seatIndex=msg.seatIndex;online.lobby=msg.lobby;
      showOnlineMsg('#onlMsg','');showOnlineMsg('#onlLobbyMsg','');
      showOnlineView('lobby');renderOnlineLobby();
      return;
    case 'reconnected':
      online.code=msg.code;online.seatIndex=msg.seatIndex;online.lobby=msg.lobby;
      setOnlineBar(null);
      if(msg.lobby.status==='lobby'){
        showOnlineView('lobby');renderOnlineLobby();
        $('#online').classList.add('show');syncControlsLock();
      }else{
        online.active=true;
        online.animQueue=startOnlineMatch(msg).then(()=>{
          if(msg.activePrompt)handleOnlineDecisionPrompt(msg.activePrompt);
        }).catch(e=>console.error('Online reconn error:',e));
      }
      return;
    case 'lobby_state':
      online.lobby=msg.lobby;
      if(!$('#onlLobby').classList.contains('hidden'))renderOnlineLobby();
      return;
    case 'returned_lobby':
      online.decisionAbort?.();online.decisionAbort=null;online.pendingDecisionId=null;online.activeWaitDecisionId=null;
      online.active=false;online.lobby=msg.lobby;online.seatsMeta=[];
      setOnlineBar(null);
      enterMenu().then(()=>{
        showOnlineView('lobby');renderOnlineLobby();
        $('#online').classList.add('show');syncControlsLock();
      });
      return;
    case 'seat_status':
      online.lobby=msg.lobby||online.lobby;
      if(msg.lobby?.seats)online.seatsMeta=msg.lobby.seats;
      if(online.active){
        renderPlayers();
        const nm=msg.lobby?.seats?.[msg.seatIndex]?.name||P[msg.seatIndex]?.name||'Oyuncu';
        if(msg.seatIndex!==online.seatIndex){
          showCenterNotice(msg.connected?`🔌 ${nm} yeniden bağlandı`:`🤖 ${nm} bağlantısı koptu — geçici bot devraldı`,'',3400);
        }
      }
      else if(!$('#onlLobby').classList.contains('hidden'))renderOnlineLobby();
      return;
    case 'game_started':
      online.active=true;
      online.animQueue=startOnlineMatch(msg).then(()=>{
        if(online.active&&E?.player)showTurnBanner(E.player);
      }).catch(e=>console.error('Online start error:',e));
      return;
    case 'ev_log':
      if(online.active)log(msg.text);
      return;
    case 'ev_investor':
      if(online.active)investors?.applyRemoteCommand(msg);
      return;
    case 'ev_raid_start':
      if(online.active&&settings.investorsOn){
        investors?.startRaidVisual({
          raidId:msg.raidId,
          attackerIdx:msg.attackerIdx??msg.attackerSeat,
          targetIdx:msg.targetIdx??msg.targetSeat,
          attackerCount:msg.attackerCount,
        });
      }
      return;
    case 'ev_raid_tomato':
      if(online.active&&settings.investorsOn){
        investors?.triggerDefenseTomato(msg.raidId,msg.raiderIdx,msg.clicks);
      }
      return;
    case 'ev_raid_result':
      if(online.active){
        const aIdx=msg.attackerIdx??msg.attackerSeat;
        const tIdx=msg.targetIdx??msg.targetSeat;
        if(msg.state?.engine?.players){
          msg.state.engine.players.forEach((sp,i)=>{
            if(P[i]){
              P[i].cash=sp.cash;
              P[i].lastRaidTurn=sp.lastRaidTurn??P[i].lastRaidTurn;
            }
          });
          cashDirty=true;
          renderPlayers();
          updateTray(aIdx,{immediate:true});
          updateTray(tIdx,{immediate:true});
        }
        if(settings.investorsOn)investors?.applyRaidResult({...msg,attackerIdx:aIdx,targetIdx:tIdx});
        if(msg.stolen>0){
          const attP=P[aIdx],tgtP=P[tIdx];
          if(attP?.mesh)floatText(attP,'+'+money(msg.stolen),'pos');
          if(tgtP?.mesh)floatText(tgtP,'-'+money(msg.stolen),'neg');
        }
      }
      return;
    case 'decision_wait':
      if(!online.active)return;
      online.activeWaitDecisionId=msg.decisionId;
      enqueueOnlineAnim(async()=>{
        if(online.activeWaitDecisionId!==msg.decisionId)return;
        const actor=msg.playerId?E.byId(msg.playerId):(Number.isInteger(msg.seatIndex)?P[msg.seatIndex]:null);
        if(msg.kind==='roll'&&actor)showTurnBanner(actor);
        if(msg.seatIndex!==online.seatIndex){
          const verb=ONLINE_WAIT_VERBS[msg.kind]||'karar veriyor…';
          setOnlineBar(`⏳ ${msg.playerName||actor?.name||'Oyuncu'} ${verb}`,false,{color:actor?.color||null});
        }else{
          setOnlineBar(null);
        }
      });
      return;
    case 'decision_closed':
      if(!online.active)return;
      if(online.activeWaitDecisionId===msg.decisionId){
        online.activeWaitDecisionId=null;
        setOnlineBar(null);
      }
      if(online.pendingDecisionId===msg.decisionId){
        online.pendingDecisionId=null;
        online.decisionAbort?.();online.decisionAbort=null;
      }
      if(msg.reason==='timeout'){
        const isMe=msg.seatIndex===online.seatIndex;
        const desc=isMe
          ?(msg.selfMessage||'Süren doldu, varsayılan karar uygulandı.')
          :(msg.otherMessage||`${msg.playerName||'Oyuncu'} süre doldu — varsayılan karar uygulandı.`);
        enqueueOnlineAnim(async()=>{
          const p=msg.playerId?E.byId(msg.playerId):(Number.isInteger(msg.seatIndex)?P[msg.seatIndex]:null);
          await showEventCard({
            type:'DecisionTimeout',
            player:p,
            title:isMe?'SÜREN DOLDU!':'SÜRE DOLDU!',
            description:desc,
            extra:msg.timeoutLabel||'KARAR SÜRESİ DOLDU',
          },3200);
        });
      }
      return;
    case 'decision_prompt':
      if(online.active)handleOnlineDecisionPrompt(msg);
      return;
    case 'state_sync':
      if(online.active)enqueueOnlineAnim(async()=>{await applyServerSnapshot(msg.state,{animate:false})});
      return;
    case 'ev_dice':
      if(!online.active)return;
      enqueueOnlineAnim(async sid=>{
        try{
          if(msg.state)await applyServerSnapshot(msg.state,{animate:false});
          const p=E.byId(msg.playerId);if(!p?.mesh)return;
          renderPlayers();
          showTurnBanner(p);
          director.cut('hero',p.mesh);
          $('#dicetxt').textContent='';play(p,'Roll_Dice',{once:true});await sleep(650);
          if(sid!==sessionId)return;
          director.cut('dice',null);await throwDice(msg.d1,msg.d2);
          if(sid!==sessionId)return;
          if(msg.isDouble){await director.fx('ÇİFT!',{tone:'mustard',sub:p.name,ms:800});investors?.onEvent({player:p,type:'DoubleDice'})}
          $('#dicetxt').textContent=`${msg.d1} + ${msg.d2}`+(msg.isDouble?' ✦':'');
          await sleep(350);
          director.cut('follow',p.mesh);
        }finally{online.net?.sendAnimDone(msg.seq)}
      });
      return;
    case 'ev_move':
      if(!online.active)return;
      enqueueOnlineAnim(async sid=>{
        const p=E.byId(msg.playerId);
        online.movingPlayerId=msg.playerId;
        let creditedStart=false;
        const applyPassStart=()=>{
          if(creditedStart||!(msg.passStartBonus>0)||!p||sid!==sessionId)return;
          creditedStart=true;
          p.cash+=msg.passStartBonus;
          renderPlayers();updateTray(p.id-1);
          if(p.mesh){
            floatText(p,'+'+money(msg.passStartBonus),'pos');
            sfx('coinGain');sfx('fanfare');emote(p,'happy');
            investors?.onEvent({player:p,type:'PassedStart',amount:msg.passStartBonus});
          }
        };
        try{
          if(!p?.mesh)return;
          if(document.hidden){
            applyPassStart();
            p.mesh.position.copy(pawnSlot(p,msg.to));p.pos=msg.to;p.vis=msg.to;
            return;
          }
          const walk=msg.steps<=3;
          const rivalAt=i=>P.find(o=>o!==p&&!o.bankrupt&&!sameSide(E.board,p.id,o.id)&&o.mesh?.visible&&o.vis===i);
          for(let s=1;s<=msg.steps;s++){
            if(sid!==sessionId||!p.mesh)return;
            const idx=(msg.from+s)%TILE_DEFS.length,other=s<msg.steps&&rivalAt(idx);
            if(other)await swagger(p,idx,other);else await hopTo(p,idx,walk?0:.4,walk?420:260);
            if(idx===0)applyPassStart();
          }
          if(sid!==sessionId||!p.mesh)return;
          applyPassStart();
          play(p,'Idle');p.pos=msg.to;p.vis=msg.to;
          const rival=rivalAt(p.vis);if(rival)await faceOff(p,rival);
        }finally{
          online.movingPlayerId=null;
          online.net?.sendAnimDone(msg.seq);
        }
      });
      return;
    case 'ev_passed_start':
      if(!online.active)return;
      enqueueOnlineAnim(async()=>{
        if(msg.state)await applyServerSnapshot(msg.state,{animate:false});
        const p=E.byId(msg.playerId);if(!p?.mesh)return;
        floatText(p,'+'+money(msg.bonus),'pos');sfx('coinGain');sfx('fanfare');emote(p,'happy');
        investors?.onEvent({player:p,type:'PassedStart',amount:msg.bonus});
      });
      return;
    case 'ev_teleport':
      if(!online.active)return;
      enqueueOnlineAnim(async sid=>{
        online.movingPlayerId=msg.playerId;
        try{
          if(msg.state)await applyServerSnapshot(msg.state,{animate:false});
          const p=E.byId(msg.playerId);if(!p?.mesh)return;
          let creditedStart=false;
          const applyPassStart=()=>{
            if(creditedStart||!(msg.passStartBonus>0)||sid!==sessionId)return;
            creditedStart=true;
            p.cash+=msg.passStartBonus;
            renderPlayers();updateTray(p.id-1);
            if(p.mesh){
              floatText(p,'+'+money(msg.passStartBonus),'pos');
              sfx('coinGain');sfx('fanfare');emote(p,'happy');
              investors?.onEvent({player:p,type:'PassedStart',amount:msg.passStartBonus});
            }
          };
          if(msg.inIsland)investors?.onEvent({player:p,type:'Island'});
          if(document.hidden){
            applyPassStart();
            p.mesh.position.copy(pawnSlot(p,msg.to));p.pos=msg.to;p.vis=msg.to;
            return;
          }
          if(p.vis===AIRPORT&&msg.to!==AIRPORT)await flyPlane(p,msg.to,msg.passStartBonus>0?applyPassStart:null);
          else{
            if(msg.passStartBonus>0)applyPassStart();
            await hopTo(p,msg.to,2.6,900,false);
          }
          if(sid===sessionId&&p.mesh){applyPassStart();p.pos=msg.to;p.vis=msg.to;burst(p.mesh.position,'#ffd54a',10)}
        }finally{
          online.movingPlayerId=null;
          online.net?.sendAnimDone(msg.seq);
        }
      });
      return;
    case 'ev_game':
      if(!online.active)return;
      enqueueOnlineAnim(async()=>{
        try{
          if(msg.state)await applyServerSnapshot(msg.state,{animate:true});
          const ev=msg.ev,p=E.byId(ev.playerId);if(!p?.mesh)return;
          const tile=ev.tileIndex!==null?E.board.tile(ev.tileIndex):null;
          await showEvent({player:p,tile,type:ev.type,title:ev.title,description:ev.description,amount:ev.amount,extra:ev.extra});
        }finally{online.net?.sendAnimDone(msg.seq)}
      });
      return;
    case 'ev_bankrupt':
      if(!online.active)return;
      enqueueOnlineAnim(async sid=>{
        try{
          if(msg.state)await applyServerSnapshot(msg.state,{animate:true});
          const p=E.byId(msg.playerId);if(!p?.mesh)return;
          dismissEventCard();
          investors?.onBankrupt(p);sfx('bankrupt');emote(p,'sad',2600);
          const imp=director.impact(p.mesh,'İFLAS!',{tone:'violet',menace:true,shake:.4,sub:p.name,ms:1400});
          const [hadImp]=await Promise.all([imp,collapse(p)]);
          if(sid===sessionId&&p.mesh){
            p.mesh.visible=false;
            if(hadImp){await sleep(IMPACT_GAP_MS);if(sid!==sessionId)return}
            await showEventCard({type:'Bankrupt',player:p,title:'İFLAS!',description:`${p.name} tüm borçlarını ödeyemedi ve elendi. Mülkleri boşa çıktı.`},4500);
          }
        }finally{online.net?.sendAnimDone(msg.seq)}
      });
      return;
    case 'ev_victory':
      if(!online.active)return;
      enqueueOnlineAnim(async()=>{
        setOnlineBar(null);
        online.lobby=msg.lobby||online.lobby;
        if(msg.state)await applyServerSnapshot(msg.state,{animate:false});
        const w=E.byId(msg.victory?.winner);
        if(w)showVictory(w);
      });
      return;
  }
}

/* ====================================================================== calistir */
await Promise.all([...specialJobs,preloadPlotTextures(()=>refreshAllTileTextures(true))]);
refreshAllTileTextures(true);
// Ilk sehir alimindaki ~400ms shader derleme takilmasini yukleme ekraninda onceden isit (clippingPlanes + colormap + InstancedMesh)
{
  const warmPlane=new THREE.Plane(new THREE.Vector3(0,-1,0),99);
  const sampleMon=await objCache.get('monument_xian');
  let warmMap=null;
  sampleMon?.traverse(o=>{if(!warmMap&&o.isMesh&&o.material?.map)warmMap=o.material.map});
  const warmGeo=new THREE.BoxGeometry(.01,.01,.01);
  const warmMat=new THREE.MeshStandardMaterial({map:warmMap,clippingPlanes:[warmPlane],clipShadows:true});
  const warmMesh=new THREE.Mesh(warmGeo,warmMat);
  warmMesh.position.set(0,-50,0);warmMesh.castShadow=true;
  scene.add(warmMesh);
  renderer.compile(scene,camera);
  renderer.render(scene,camera);
  scene.remove(warmMesh);
  warmGeo.dispose();warmMat.dispose();
}
let last=performance.now(),lastDprCheck=0;
renderer.setAnimationLoop(()=>{
  const n=performance.now(),rawDt=(n-last)/1000;last=n;
  const dt=paused?0:Math.min(rawDt,.1);
  // Tarayici zoom'u veya ekran degisiminde DPR'i aninda tazele (480p bulanikligini onler)
  if(n-lastDprCheck>500){
    lastDprCheck=n;
    const wantDpr=getTargetDpr();
    if(Math.abs(wantDpr-lastDpr)>.01)resize();
  }
  // Otomatik goruntu kalitesi izleme: yalniz gercekten yavaslayinca once golgeyi kisar, netligi korur
  if(settings.quality==='auto'&&!paused&&!document.hidden&&rawDt>0&&rawDt<.25){
    const ms=rawDt*1000;
    fpsEma=fpsEma*.92+ms*.08;
    const thr=autoTier<2?34:40;
    if(fpsEma>thr&&autoTier<3){
      slowAccum+=rawDt;
      if(slowAccum>3.8){
        slowAccum=0;autoTier++;applyRendererTier();
      }
    }else{
      slowAccum=Math.max(0,slowAccum-rawDt*.5);
    }
  }
  if(!paused){
    stepCashAnim();
    if(plane.o&&!plane.busy&&n>plane.next)sightseeing();
    for(const sp of spinners)sp.o.rotation[sp.axis]+=dt*sp.speed;
    const spd=getSpeed();
    P.forEach(p=>p.anim?.mixer.update(dt*spd));
    const cp=E.player?.mesh;if(cp&&!inMenu&&!controls.autoRotate&&!pose&&!chase&&!winCamTarget){
      const isPort=innerWidth/innerHeight<0.85;
      const baseZ=camIdx===0?(isPort?0.25:1.45):0;
      const fx=isPort?0:cp.position.x*.10;
      const fz=isPort?0:cp.position.z*.10;
      controls.target.lerp(new THREE.Vector3(fx,0,baseZ+fz),.02);
    }
    stepFx(dt);stepFestivalFx(n);lands.update(n);buildingPool.update(n);moneySys.update(dt);hl.material.opacity=.22+.05*Math.sin(n/520);
    if(flightPick?.active){
      const pulse=.30+.22*(.5+.5*Math.sin(n/220));
      for(const o of flightPick.glowOverlays)o.mt.opacity=o.t.i===flightPick.hoverIdx?.68:pulse;
    }
    if(winCamTarget&&!director.on){
      winCamAng+=dt*.65;
      const wp=winCamTarget.position;
      const want=new THREE.Vector3(wp.x+Math.cos(winCamAng)*4.6,TOPY+2.4,wp.z+Math.sin(winCamAng)*4.6);
      camera.position.lerp(want,1-Math.exp(-dt*3.5));
      camera.lookAt(wp.x,TOPY+1.0,wp.z);
    }else if(director.update(dt)){chase=null;if(pose)cancelPose()}else if(!poseCam()&&!chaseCam(dt))controls.update();
    investors?.update(dt,{pose:!!pose,chase:!!chase,action:director.on,look:pose?pose.look:chase?chase.look:null});
  }
  renderer.render(scene,camera);
});
$('#loading').style.opacity=0;setTimeout(()=>$('#loading').remove(),600);
syncSettingsUI();

if(SKIP_MENU){
  const cfg=DEFAULT_CONFIG();
  await startMatch(cfg);
  if(URL_AUTO){
    spectate=true;
    P.forEach(p=>{p.isBot=true});
    $('#bSpec').classList.add('on',true);
    if($('#rollbtn').onclick)$('#rollbtn').click();
    renderPlayers();
  }
}else{
  await enterMenu();
}
