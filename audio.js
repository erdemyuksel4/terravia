// Prosedürel WebAudio sesleri ve müzikleri. AudioManager.cs'deki ses listesi korunur; tınılar yumuşak (tahta / marimba).
const SR=44100;
let ctx=null,sfxGain=null,bgmMaster=null,bgmMode='menu';
const bgmNodes={menu:null,game:null};
let muted=false,sfxVol=0.8,bgmVol=0.7;
const clips={};
const S=Math.sin,PI=Math.PI,X=Math.exp,BGM_BASE=.22,SFX_BASE=.75;
function applyVolumes(){
  if(sfxGain)sfxGain.gain.value=muted?0:SFX_BASE*sfxVol;
  if(bgmMaster)bgmMaster.gain.value=muted?0:BGM_BASE*bgmVol;
}
function applyBgmCrossfade(){
  if(!ctx)return;
  const now=ctx.currentTime;
  for(const k of ['menu','game']){
    const n=bgmNodes[k];if(!n)continue;
    const target=k===bgmMode?1:0;
    n.gain.gain.cancelScheduledValues(now);
    n.gain.gain.setValueAtTime(n.gain.gain.value,now);
    n.gain.gain.linearRampToValueAtTime(target,now+0.45);
  }
}
function make(sec,fn,loop=false){
  const n=Math.floor(SR*sec),b=ctx.createBuffer(1,n,SR),d=b.getChannelData(0);
  for(let i=0;i<n;i++){const t=i/SR;let v=fn(t);
    if(!loop)v*=Math.min(1,t/.008)*Math.min(1,(sec-t)/.03); // yumusak giris/cikis: tik sesi olmasin
    else{
      const edge=Math.min(1,t/.015)*Math.min(1,(sec-t)/.015);
      v*=edge;
    }
    d[i]=Math.max(-.95,Math.min(.95,v))}
  return b}
function rngf(seed){let s=seed;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function softNoise(seed,k){const r=rngf(seed);let y=0;return()=>{y+=((r()*2-1)-y)*k;return y}} // alcak geciren gurultu
const tone=(t,f,decay)=>t<0?0:(S(t*2*PI*f)+.12*S(t*2*PI*f*2))*X(-t*decay)*Math.min(1,t/.006);
const marimba=(t,f,decay=9)=>t<0?0:(S(t*2*PI*f)+.22*S(t*2*PI*f*4)*X(-t*28))*X(-t*decay)*Math.min(1,t/.004);
const pluck=(t,f,decay=6)=>t<0?0:(S(t*2*PI*f)+.35*S(t*2*PI*f*2)*X(-t*10)+.12*S(t*2*PI*f*3)*X(-t*16))*X(-t*decay)*Math.min(1,t/.005);
const midi=m=>440*Math.pow(2,(m-69)/12);

function buildBgmMenu(){
  // 16 sn (8 olcu @ 120 BPM, 1 olcu = 2 sn): sicak, neseli masa oyunu lobi melodisi (C major)
  const chords=[
    [48,60,64,67,71], // Cmaj7
    [45,57,60,64,67], // Am7
    [41,57,60,64,69], // Fmaj7
    [43,59,62,65,67], // G7
    [40,55,59,62,67], // Em7
    [45,57,60,64,72], // Am7
    [50,57,60,65,69], // Dm7
    [43,59,62,67,71], // G6
  ];
  // Her olcude 4 ceyrek notalik hafif zil/marimba motifleri (0 = sus)
  const mel=[
    76,0,79,76,  72,0,76,74,
    72,76,79,76, 74,0,71,0,
    79,0,81,79,  76,0,72,74,
    77,76,74,72, 74,0,79,0,
  ];
  return make(16,t=>{
    const bar=Math.min(7,Math.floor(t/2)),bt=t-bar*2,ch=chords[bar];
    const step=Math.min(31,Math.floor(t/.5)),st=t-step*.5;
    let v=0;
    // Yumusak akor yastigi
    const env=Math.sin(bt/2*PI);
    for(let i=1;i<ch.length;i++)v+=S(t*2*PI*midi(ch[i]))*env*.024;
    // Sicak bas (1. ve 3. vurusta)
    v+=pluck(bt,midi(ch[0]),3.2)*.07;
    if(bt>=1)v+=pluck(bt-1,midi(ch[0]+7),4.2)*.045;
    // Hafif arpej eslik
    const arpIdx=1+(step%4);
    v+=marimba(st,midi(ch[arpIdx]),8.5)*.042;
    // Neseli ust melodi
    const mNote=mel[step];
    if(mNote)v+=marimba(st,midi(mNote),6.5)*.065;
    return v;
  },true);
}

function buildBgmGame(){
  // 16 sn (8 olcu @ 120 BPM, 1 olcu = 2 sn): enerjik ama hafif, oynak masa oyunu ritmi
  const chords=[
    [48,60,64,67], // C
    [43,59,62,67], // G
    [45,60,64,69], // Am
    [41,57,60,65], // F
    [48,60,64,67], // C
    [50,57,62,65], // Dm
    [41,57,60,65], // F
    [43,59,62,67], // G7
  ];
  // 64 sekizlik (0.25 sn adim) seksekli kalimba/marimba melodisi
  const mel=[
    72,0,76,79, 84,0,79,76,  74,0,79,74, 71,0,74,0,
    72,0,76,81, 79,0,76,72,  77,0,76,74, 72,0,69,0,
    76,0,79,84, 81,0,79,76,  74,77,79,77, 74,0,72,0,
    77,0,81,77, 76,0,72,76,  79,0,76,74, 72,0,0,0,
  ];
  const nBrush=softNoise(303,.25);
  return make(16,t=>{
    const bar=Math.min(7,Math.floor(t/2)),bt=t-bar*2,ch=chords[bar];
    const e8=Math.min(63,Math.floor(t/.25)),et=t-e8*.25;
    let v=0;
    // Yuzeysel sicak akor (yalnizca hafif nefes)
    const padEnv=.55+.45*S(bt/2*PI);
    for(let i=1;i<ch.length;i++)v+=S(t*2*PI*midi(ch[i]))*padEnv*.018;
    // Ziplak yuruyen bas (4 ceyrek vurus)
    const q=Math.floor(bt/.5),qt=bt-q*.5;
    const bassNote=q===0?ch[0]:q===1?ch[0]+4:q===2?ch[0]+7:ch[0]+5;
    v+=pluck(qt,midi(bassNote),5.5)*.062;
    // Hafif akor vuruslari (2. ve 4. vuruslarda tahta ritim)
    if(q===1||q===3){
      for(let i=1;i<ch.length;i++)v+=marimba(qt,midi(ch[i]),14)*.022;
    }
    // Cok yumusak ritim fircasi / ahşap tik
    const brush=nBrush()*X(-et*36)*.022;
    if(e8%2===1)v+=brush;
    if(e8%4===2)v+=tone(et,920,75)*.018;
    // Neseli kalimba/marimba ana melodi
    const mNote=mel[e8];
    if(mNote)v+=marimba(et,midi(mNote),8)*.075;
    return v;
  },true);
}

function build(){
  const n1=softNoise(42,.12),n2=softNoise(1337,.08);
  clips.diceRoll=make(.45,t=>{let c=0;[.04,.11,.19,.28,.36].forEach((h,i)=>c+=tone(t-h,260-i*14,70)*.35);return n1()*X(-t*8)*.25+c});
  clips.diceLand=make(.18,t=>tone(t,170,30)*.45+tone(t,340,60)*.12);
  clips.pawnHop=make(.12,t=>S(t*2*PI*(240+120*t/.12))*S(t/.12*PI)*.25);
  clips.pawnLand=make(.12,t=>tone(t,200,40)*.4);
  clips.coinGain=make(.6,t=>tone(t,659.25,9)*.3+tone(t-.09,880,7)*.3);
  clips.coinPay=make(.4,t=>tone(t,440,10)*.3+tone(t-.11,329.63,9)*.3);
  clips.build=make(.5,t=>tone(t,196,18)*.4+tone(t-.09,261.63,14)*.3+tone(t-.18,392,10)*.22);
  clips.cardFlip=make(.22,t=>n2()*S(t/.22*PI)*.45);
  // Telefon/zil benzeri cift tonlar kaldirildi: yumusak tek ahsap dokunus
  clips.turnBell=make(.09,t=>marimba(t,420,30)*.18);
  clips.tick=make(.04,t=>marimba(t,310,70)*.12);
  clips.bankrupt=make(.9,t=>tone(t,220,5)*.25+tone(t-.18,174.61,5)*.25+tone(t-.36,130.81,4)*.3);
  clips.victory=make(1.6,t=>[261.63,329.63,392,523.25,659.25].reduce((v,f,n)=>v+tone(t-n*.17,f,n===4?2.5:5)*.22,0));
  clips.click=make(.05,t=>tone(t,330,90)*.25);
  // Yikim sesi: tok cokme + ahsap kirilma + toz ruzgari
  const nd=softNoise(808,.18);
  clips.demolish=make(.58,t=>{
    const thump=tone(t,105-t*55,10)*.48+tone(t-.07,82,12)*.36;
    const crack=tone(t-.03,240,42)*.22+tone(t-.12,190,38)*.18+tone(t-.21,150,34)*.15;
    const dust=nd()*X(-t*5.5)*.42;
    return thump+crack+dust;
  });
  // ucak: yalniz ilk kalkis aninda kisa (1.5 sn), yumusak fade-out'lu hafif ses; ucus/inis sesi yok
  const takeoff=(sec,f0,f1,seed)=>{const nz=softNoise(seed,.14);let ph=0;return make(sec,t=>{
    const k=t/sec,f=f0+(f1-f0)*k;ph+=2*PI*f/SR;
    const attack=Math.min(1,t/.18),fadeOut=Math.pow(Math.max(0,1-k),1.75);
    return (nz()*.55+(S(ph)+.35*S(ph*2.01))*.06)*attack*fadeOut*.45;
  })};
  clips.planeTake=takeoff(1.5,85,175,91);
  // Eski telefon/sis kornasi benzeri cift tonlu "horn" kaldirildi
  const nj=softNoise(5,.06);
  clips.jail=make(.65,t=>tone(t,180,10)*.26+tone(t-.12,140,9)*.22+nj()*S(t/.65*PI)*.42);
  clips.fanfare=make(1.3,t=>[392,392,523.25,659.25,783.99].reduce((v,f,n)=>v+tone(t-[0,.14,.28,.46,.66][n],f,n===4?3:7)*.2,0));
  clips.huff=make(.3,t=>{const f=190-t*320;return (S(t*2*PI*f)+.5*S(t*2*PI*f*2)+.3*S(t*2*PI*f*3))*.2*S(t/.3*PI)});
  clips.whistle=make(.16,t=>marimba(t,520,22)*.14+marimba(t-.06,620,24)*.12);
  clips.laugh=make(.6,t=>[0,.13,.26,.39].reduce((v,d,i)=>v+tone(t-d,520-i*40,22)*.25,0));
  const ns=softNoise(77,.32);
  clips.fruitSplat=make(.15,t=>(ns()*X(-t*28)*.42+S(t*2*PI*(250-t*1100))*X(-t*22)*.26)*S(Math.min(1,t/.15)*PI));
  clips.invGrumble=make(.22,t=>{const f=330-t*420+S(t*2*PI*28)*18;return (S(t*2*PI*f)+.4*S(t*2*PI*f*2))*.22*S(t/.22*PI)});
  clips.invCheer=make(.28,t=>tone(t,620+t*480,18)*.22+tone(t-.11,760+t*520,16)*.22);
  clips.invParty=make(.45,t=>tone(t,523.25,14)*.2+tone(t-.09,659.25,13)*.22+tone(t-.18,783.99,12)*.22+tone(t-.27,1046.5,10)*.2);
  clips.bgmMenu=buildBgmMenu();
  clips.bgmGame=buildBgmGame();
  clips.bgm=clips.bgmGame;
}
export function initAudio(){ // kullanici etkilesiminden sonra cagrilmali
  if(ctx){if(ctx.state==='suspended')ctx.resume().catch(()=>{});return}
  ctx=new (window.AudioContext||window.webkitAudioContext)();build();
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;lp.Q.value=.5;lp.connect(ctx.destination); // tiz sertligini keser
  sfxGain=ctx.createGain();sfxGain.connect(lp);
  bgmMaster=ctx.createGain();bgmMaster.connect(lp);
  applyVolumes();
  for(const [k,buf] of [['menu',clips.bgmMenu],['game',clips.bgmGame]]){
    const g=ctx.createGain();g.gain.value=k===bgmMode?1:0;g.connect(bgmMaster);
    const src=ctx.createBufferSource();src.buffer=buf;src.loop=true;src.connect(g);src.start();
    bgmNodes[k]={src,gain:g};
  }
}
export function setBgmMode(mode){
  const m=mode==='game'?'game':'menu';
  if(bgmMode===m)return;
  bgmMode=m;
  applyBgmCrossfade();
}
export const getBgmMode=()=>bgmMode;
const VOL={diceRoll:.8,diceLand:.8,pawnHop:.35,pawnLand:.5,coinGain:.8,coinPay:.7,build:.75,demolish:.72,cardFlip:.55,turnBell:.34,tick:.24,bankrupt:.8,victory:.85,click:.35,planeTake:.30,jail:.55,fanfare:.7,huff:.65,whistle:.35,laugh:.65,fruitSplat:.26,invGrumble:.22,invCheer:.24,invParty:.26};
export function sfx(name,pitch=1){
  if(!ctx||muted||sfxVol<=0.001||!clips[name])return;
  const s=ctx.createBufferSource();s.buffer=clips[name];s.playbackRate.value=pitch*(.98+Math.random()*.04);
  const g=ctx.createGain();g.gain.value=VOL[name]||1;s.connect(g);g.connect(sfxGain);s.start();
}
export function setSfxVolume(v){sfxVol=Math.max(0,Math.min(1,Number(v)||0));applyVolumes()}
export function setBgmVolume(v){bgmVol=Math.max(0,Math.min(1,Number(v)||0));applyVolumes()}
export const getSfxVolume=()=>sfxVol;
export const getBgmVolume=()=>bgmVol;
export function setMuted(v){muted=!!v;applyVolumes();return muted}
export function toggleMute(){muted=!muted;applyVolumes();return muted}
export const isMuted=()=>muted;
export function audioStats(){ // test: her klip icin sure, tepe, RMS, NaN sayisi
  initAudio();return Object.fromEntries(Object.entries(clips).map(([k,b])=>{const d=b.getChannelData(0);let pk=0,ss=0,nan=0;for(const v of d){if(v!==v)nan++;else{pk=Math.max(pk,Math.abs(v));ss+=v*v}}
    return[k,{sec:+(b.length/SR).toFixed(2),peak:+pk.toFixed(2),rms:+Math.sqrt(ss/d.length).toFixed(3),nan}]}))}
