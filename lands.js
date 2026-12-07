// Oyuncu topraklari: orta alan deniz, her sehir alindikca oyuncunun adasi o sehrin cografyasiyla buyur.
import * as THREE from 'three';

// water: strait|river|bay|lagoon   relief: hills|dunes|fuji|volcano   tree: round|pine|cypress|palm|sakura|rock
const BIOME={
  "Xi'an":{relief:'dunes',tree:'pine',ground:'#b99a5e'},
  'Şanghay':{water:'river',tree:'round',ground:'#709a5c'},
  'Pekin':{relief:'hills',tree:'pine',ground:'#80995a'},
  'Himeji':{relief:'hills',tree:'sakura',ground:'#6c9a55'},
  'Kyoto':{water:'river',tree:'sakura',ground:'#5e9457'},
  'Tokyo':{relief:'hills',tree:'sakura',ground:'#6c9a55'},
  'İskenderiye':{water:'bay',relief:'dunes',tree:'palm',ground:'#dcbf7d'},
  'Luksor':{water:'river',relief:'dunes',tree:'palm',ground:'#d9b873'},
  'Gize':{relief:'dunes',tree:'palm',ground:'#e2c27e'},
  'Pisa':{relief:'hills',tree:'cypress',ground:'#8aa152'},
  'Venedik':{water:'lagoon',tree:'cypress',ground:'#b7a77a'},
  'Roma':{relief:'hills',tree:'cypress',ground:'#93a252'},
  'Marsilya':{water:'bay',relief:'hills',tree:'cypress',ground:'#a4a666'},
  'Mont Saint-Michel':{water:'lagoon',relief:'hills',tree:'round',ground:'#8f9a70'},
  'Paris':{water:'river',tree:'round',ground:'#7aa458'},
  'Liverpool':{water:'bay',tree:'round',ground:'#5f8c52'},
  'Salisbury':{tree:'round',ground:'#6fa04f'},
  'Londra':{water:'river',tree:'round',ground:'#5f9150'},
  'San Francisco':{water:'strait',relief:'hills',tree:'pine',ground:'#8d9a5a'},
  'New York':{water:'bay',tree:'round',ground:'#789463'},
  'Efes':{water:'bay',relief:'hills',tree:'cypress',ground:'#a9a468'},
  'Kapadokya':{relief:'hills',tree:'rock',ground:'#cda072'},
  'İstanbul':{water:'strait',relief:'hills',tree:'cypress',ground:'#6f9a52'},
};
// ulkenin tum sehirleri ayni oyuncuda olunca gelen buyuk yapi
// wall: sehirleri baglayan parcali yapi, river: nehir+tekne, road: yol+otobusler, field: tarlalar, site: tek buyuk yapi
const WONDER={
  China:{name:'Çin Seddi',kind:'wall',piece:'monument_cin_sur',tower:'monument_cin_kule',s:1.55,overlap:1.06},
  Italy:{name:'Roma Su Kemeri',kind:'wall',piece:'monument_sukemeri',s:1.1,overlap:1,level:true},
  Egypt:{name:'Nil ve Firavun Teknesi',kind:'river',model:'monument_nil_tekne'},
  England:{name:'Londra Otobüsleri',kind:'road',model:'monument_otobus'},
  France:{name:'Lavanta Tarlaları',kind:'field',model:'monument_lavanta'},
  Japan:{name:'Fuji Dağı',kind:'site',model:'monument_fuji',size:1.8},
  USA:{name:'Rushmore Dağı',kind:'site',model:'monument_rushmore',size:1.75},
  Turkey:{name:'Anıtkabir',kind:'site',model:'monument_anitkabir',size:1.7},
};
const PATHS=['wall','road','river','field'];
const CLEAR={wall:.2,road:.22,river:.3,field:.5}; // yapinin yaninda agac/ev kalmayacak mesafe
const DEF={tree:'round',ground:'#74a05a'};
const ON_WATER=new Set(['İstanbul','San Francisco']); // simgesi bogazin ustune kurulan kopru
const ISK=.85; // Istanbul sahnesinin (kopru+Ortakoy) olcegi
const BUILD=[.16,.34,.54,.72,.86,1]; // gelisim seviyesine (0-5) gore simgenin tamamlanan orani (0: temel+vinc, 1-4: yukselen insaat, 5: tam)

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const hash=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
function noise(x,y){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  return (hash(xi,yi)*(1-u)+hash(xi+1,yi)*u)*(1-v)+(hash(xi,yi+1)*(1-u)+hash(xi+1,yi+1)*u)*v}
const rng=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;
function segDist(px,pz,ax,az,bx,bz){const dx=bx-ax,dz=bz-az,t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1));return Math.hypot(px-ax-dx*t,pz-az-dz*t)}
function smin(a,b,k){const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25}

// sicak hava balonu: yukselip alcalir ve vadinin ustunde dolasir (model olculerinde)
export function floatBalloon(b,i,t){
  b.position.set(Math.sin(t/2300+i*2.2)*.28,.22+Math.sin(t/1300+i*2.1)*.22,Math.cos(t/2900+i*1.7)*.24);
}

export function createLands({world,renderer,topY,size,quad,tween,getModel,monumentFor,groups,colors,onWonder,onHotelComplete,groupSize,addIslandHouse,removeIslandHouse,drawPlaza}){
  const SEA=topY-.035,LAND=topY+.055,BED=topY-.19,PLAZA=1.4,HALF=size/2,SLOT_MAX=HALF-1.32; // tum yapilar kare halkasinin icinde kalir
  renderer.localClippingEnabled=true;

  /* ------------------------------------------------ yuva konumlari (oyuncu basina sabit, guvenli ic sinirda) */
  const grid=[];
  const uStep=(SLOT_MAX-.95)/4,vStep=(SLOT_MAX-1.05)/3;
  for(let r=0;r<4;r++)for(let c=0;c<5;c++){const u=.95+c*uStep,v=1.05+r*vStep;if(Math.hypot(u,v)>2.02)grid.push([u,v])}
  const midIdx=Math.max(0,grid.findIndex(([u,v])=>Math.abs(u-(.95+2*uStep))<.15&&Math.abs(v-(1.05+vStep))<.15));
  const order=[grid.splice(midIdx,1)[0]];
  while(grid.length){let best=0,bd=-1;grid.forEach(([u,v],i)=>{const d=Math.min(...order.map(([a,b])=>Math.hypot(a-u,b-v)));if(d>bd){bd=d;best=i}});order.push(grid.splice(best,1)[0])}
  const slotPos=(pi,k)=>{
    const [u,v]=order[k%order.length],o=k>=order.length?.22:0;
    return {x:quad[pi][0]*clamp(u-o,.88,SLOT_MAX),z:quad[pi][1]*clamp(v-o,.95,SLOT_MAX)};
  };

  const slots=quad.map(()=>[]); // slots[pi][k] = sehir ya da null
  const isIst=c=>c.def.name==='İstanbul';
  // bogazin orta cizgisi; Istanbul'da kopru ve cami otursun diye ortada duzdur
  const straitX=(c,z)=>isIst(c)?c.x+Math.sin(z*2.3+c.i)*.17*smooth(.6,1.5,Math.abs(z-c.z)):c.x+.55+Math.sin(z*2.3+c.i)*.17;
  // suyun ustune kurulan sahnenin kiyilarda kapladigi duz alan (0: ustunde, 1: uzak)
  const deckMask=(c,x,z)=>{
    if(!ON_WATER.has(c.def.name))return 1;
    const z0=isIst(c)?c.z+.08:c.z+.2*Math.sign(c.z),x0=isIst(c)?c.x:straitX(c,z0),hx=isIst(c)?.92:.7,hz=isIst(c)?.45:.2;
    return smooth(0,.35,Math.hypot(Math.max(0,Math.abs(x-x0)-hx),Math.max(0,Math.abs(z-z0)-hz)));
  };
  const inScene=(pi,x,z)=>{for(const c of cities.values())if(c.pi===pi&&isIst(c)&&Math.abs(x-c.x)<1.02&&z-c.z>-.42&&z-c.z<.58)return true;return false};
  const cities=new Map();       // kare indisi -> sehir
  const qLists=quad.map(()=>[]); // her compute() oncesi guncellenen onbellekli liste (14k kopyalama yok)
  const qLinks=quad.map(()=>[]); // yakin veya ayni ulke sehirleri arasindaki kara/kumsal kopruleri
  function refreshQLists(){
    for(let pi=0;pi<quad.length;pi++){
      const dst=qLists[pi];dst.length=0;
      for(const c of slots[pi])if(c)dst.push(c);
      const lks=qLinks[pi];lks.length=0;
      for(let a=0;a<dst.length;a++){
        const ca=dst[a];
        for(let b=a+1;b<dst.length;b++){
          const cb=dst[b];
          const d=Math.hypot(ca.x-cb.x,ca.z-cb.z);
          const sameCountry=!!(ca.def?.group&&ca.def.group===cb.def?.group);
          if((sameCountry&&d<=4.35)||d<=2.95){
            lks.push({ax:ca.x,az:ca.z,bx:cb.x,bz:cb.z,w:sameCountry?.86:.64,k:sameCountry?.68:.50});
          }
        }
      }
    }
  }
  const all=pi=>slots[pi].filter(Boolean);
  const quadIdxAt=(x,z)=>{
    const sx=x>=0?1:-1,sz=z>=0?1:-1;
    for(let i=0;i<quad.length;i++)if(quad[i][0]===sx&&quad[i][1]===sz)return i;
    return 0;
  };
  const wonders=new Map(); // "oyuncu:ulke" -> {pi,group,kind,line,slot,mesh}
  const lineDist=(pi,x,z,kinds)=>{let d=9;for(const w of wonders.values())if(w.pi===pi&&w.line&&kinds.includes(w.kind))for(let i=1;i<w.line.length;i++)d=Math.min(d,segDist(x,z,w.line[i-1].x,w.line[i-1].z,w.line[i].x,w.line[i].z));return d};
  const blocked=(pi,x,z)=>{for(const w of wonders.values()){if(w.pi!==pi)continue;
    if(w.kind==='site'){if(w.slot&&Math.hypot(x-w.slot.x,z-w.slot.z)<.95)return true}
    else for(let i=1;i<w.line.length;i++)if(segDist(x,z,w.line[i-1].x,w.line[i-1].z,w.line[i].x,w.line[i].z)<CLEAR[w.kind])return true}return false};

  /* --------------------------------------------------------------- yukseklik ve renk */
  const cBed=new THREE.Color('#2f7f93'),cSand=new THREE.Color('#e6d19a'),cGrass=new THREE.Color('#7fa65c'),cRock=new THREE.Color('#8d8478'),cSnow=new THREE.Color('#f4f6f8'),cLava=new THREE.Color('#4a3a36');
  const tmp=new THREE.Color();
  function sample(x,z,out){
    const pi=quadIdxAt(x,z),[sx,sz]=quad[pi];
    const u=x*sx,v=z*sz;
    // kiyi cizgisini dogal gostermek icin koordinatlari gurultuyle kaydir
    const wx=x+(noise(x*1.7+11,z*1.7)-.5)*.75+(noise(x*5,z*5+3)-.5)*.2;
    const wz=z+(noise(x*1.7,z*1.7+29)-.5)*.75+(noise(x*5+7,z*5)-.5)*.2;
    // baslangicta toprak yok: her sehir yalniz secilen konumda kendi adasi olarak yukselir; yakin/ayni ulke adalari kara koprusuyle tek adaya kaynasir
    let sd=9;
    const list=qLists[pi];
    for(const c of list){
      const dC=Math.hypot(wx-c.x,wz-c.z)-(c.bio.water==='strait'?1.74:1.38);
      sd=sd>8?dC:smin(sd,dC,.72);
    }
    const lks=qLinks[pi];
    for(let li=0;li<lks.length;li++){
      const lk=lks[li];
      const dL=segDist(wx,wz,lk.ax,lk.az,lk.bx,lk.bz)-lk.w;
      sd=smin(sd,dL,lk.k);
    }
    const wall=wonders.size?lineDist(pi,x,z,['wall','road','field']):9;
    const nile=wonders.size?lineDist(pi,x,z,['river']):9;
    sd=Math.min(sd,wall-.46,nile-.58); // odul yapisinin altinda ve nehrin iki yakasinda toprak olsun
    sd=Math.max(sd,PLAZA+.42-Math.hypot(wx,wz),.16-Math.min(wx*sx,wz*sz),Math.max(Math.abs(x),Math.abs(z))-(HALF-.26)); // meydan hendegi, oyuncular arasi deniz ve dis halka siniri
    const land=smooth(.16,-.16,sd);
    let h=BED+(LAND-BED)*land;
    const treasury=0;
    // en yakin sehirlerin zemin rengi
    let wsum=.12,r=cGrass.r*.12,g=cGrass.g*.12,b=cGrass.b*.12,rock=0,snow=0,lava=0,free=1;
    for(const c of list){
      const d=Math.hypot(wx-c.x,wz-c.z),w=Math.pow(smooth(1.8,.3,d),2)*2;
      if(w>0){tmp.set(c.bio.ground);r+=tmp.r*w;g+=tmp.g*w;b+=tmp.b*w;wsum+=w}
      const strait=c.bio.water==='strait';if(!isIst(c))free=Math.min(free,smooth(strait?.4:.45,strait?.62:.75,Math.hypot(x-c.mx,z-c.mz))); // simgenin altı duz kalsin
    }
    let deck=1;for(const c of list)deck=Math.min(deck,deckMask(c,x,z));
    const flat=free*deck*(1-treasury)*land;
    for(const c of list){
      const dx=x-c.x,dz=z-c.z,near=smooth(1.35,.5,Math.hypot(dx,dz));
      const rel=c.bio.relief;
      if(rel==='hills')h+=Math.pow(noise(x*2.6+c.i,z*2.6),2)*.42*near*flat;
      if(rel==='dunes')h+=(Math.sin(x*6.5+z*3+noise(x*2,z*2)*4)*.5+.5)*.09*near*flat;
      if(rel==='fuji'||rel==='volcano'){
        const d=Math.hypot(x-(c.x-.45),z-(c.z-.55)),k=clamp(1-d/.82);
        if(k>0){let a=Math.pow(k,1.35)*1.05*flat;if(k>.8)a-=(k-.8)*(rel==='volcano'?1.6:.7)*flat;h+=a;
          rock=Math.max(rock,smooth(.2,.45,k));if(rel==='fuji')snow=Math.max(snow,smooth(.52,.62,k+(noise(x*14,z*14)-.5)*.12));else lava=Math.max(lava,smooth(.55,.75,k))}
      }
    }
    // su: bogaz, nehir, koy, lagun
    let cut=0;
    for(const c of list){
      const w=c.bio.water;if(!w)continue;
      let d=9;
      if(w==='strait'){if(v>.2&&v<c.z*sz+2.3)d=Math.abs(x-straitX(c,z))-(isIst(c)?.28+Math.max(0,Math.abs(z-c.z)-.7)*.06:.31+Math.max(0,(c.z*sz-v))*.05);
        if(c.tz!==undefined)d=Math.min(d,Math.hypot(x-straitX(c,c.tz),z-c.tz)-.4)} // Kiz Kulesi'nin cevresi acik su
      else if(w==='river'){const line=c.z+.72+Math.sin(x*3.1+c.i)*.15;const ex=Math.abs(x-c.x);if(ex<1.7)d=Math.abs(z-line)-.18+Math.max(0,ex-1.2)*.3}
      else if(w==='bay'){d=Math.hypot((x-c.x)*.8,z-(c.z+1.05))-.55}
      else if(w==='lagoon'){const rr=Math.hypot(x-c.x,z-c.z);d=Math.abs(rr-1.02)-.16+(noise(x*3+c.i,z*3)-.45)*.35}
      cut=Math.max(cut,smooth(.09,-.04,d));
    }
    cut*=free*(1-treasury)*smooth(.16,.42,wall);
    cut=Math.max(cut,smooth(.27,.15,nile)*free*(1-treasury));
    h+=(BED+.05-h)*cut;
    h+=(noise(x*7,z*7)-.5)*.02;
    // renk
    const col=out.setRGB(r/wsum,g/wsum,b/wsum);
    col.multiplyScalar(.9+noise(x*4.3,z*4.3)*.2);
    if(rock)col.lerp(cRock,rock);if(snow)col.lerp(cSnow,snow);if(lava)col.lerp(cLava,lava);
    col.lerp(cSand,smooth(LAND-.012,SEA+.012,h));
    col.lerp(cBed,smooth(SEA,BED+.03,h));
    return h;
  }
  const heightAt=(x,z)=>sample(x,z,tmp.clone());

  /* ------------------------------------------------------------------- arazi ve deniz */
  const N=120,geo=new THREE.PlaneGeometry(size,size,N,N).rotateX(-Math.PI/2);
  const pos=geo.attributes.position,count=pos.count;
  const colArr=new Float32Array(count*3);geo.setAttribute('color',new THREE.BufferAttribute(colArr,3));
  const terrain=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95}));
  terrain.receiveShadow=true;terrain.castShadow=false;world.add(terrain);
  function compute(){
    refreshQLists();
    const hs=new Float32Array(count),cs=new Float32Array(count*3),col=new THREE.Color();
    for(let i=0;i<count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      hs[i]=sample(x||.001,z||.001,col);
      if(Math.abs(x)>HALF-.02||Math.abs(z)>HALF-.02)hs[i]=BED;
      cs[i*3]=col.r;cs[i*3+1]=col.g;cs[i*3+2]=col.b;
    }
    return {hs,cs};
  }
  function apply(h0,c0,t,k,recomputeNormals=true){
    for(let i=0;i<count;i++)pos.setY(i,h0[i]+(t.hs[i]-h0[i])*k);
    for(let i=0;i<count*3;i++)colArr[i]=c0[i]+(t.cs[i]-c0[i])*k;
    pos.needsUpdate=true;geo.attributes.color.needsUpdate=true;
    if(recomputeNormals)geo.computeVertexNormals();
  }
  let morphId=0,morphQueued=false,morphInstant=true;
  function runMorph(instant=false){
    const id=++morphId,t=compute();
    if(instant){apply(t.hs,t.cs,t,1,true);settle();return}
    const h0=new Float32Array(count),c0=colArr.slice();
    for(let i=0;i<count;i++)h0[i]=pos.getY(i);
    let lastUpd=0,step=0;
    tween(900,k=>{
      if(id!==morphId)return;
      const now=performance.now();
      if(k<1&&now-lastUpd<32)return;
      lastUpd=now;step++;
      apply(h0,c0,t,k*k*(3-2*k),k>=1||step%2===0);
      if(k>=1)settle();
    });
  }
  function morph(instant=false){
    if(!instant)morphInstant=false;
    if(morphQueued)return;
    morphQueued=true;
    queueMicrotask(()=>{
      if(!morphQueued)return;
      const inst=morphInstant;
      morphQueued=false;morphInstant=true;
      runMorph(inst);
    });
  }
  {const t=compute();apply(t.hs,t.cs,t,1,true)}

  // su yuzeyi: kayan dalga dokusu
  const wc=document.createElement('canvas');wc.width=wc.height=256;{const x=wc.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,256,256);
    const r=rng(7);x.strokeStyle='rgba(120,185,215,.55)';x.lineWidth=2;
    for(let i=0;i<90;i++){const a=r()*256,b=r()*256,l=8+r()*22;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+l/2,b-4,a+l,b);x.stroke()}}
  const waves=new THREE.CanvasTexture(wc);waves.wrapS=waves.wrapT=THREE.RepeatWrapping;waves.repeat.set(3,3);waves.colorSpace=THREE.SRGBColorSpace;
  const water=new THREE.Mesh(new THREE.PlaneGeometry(size-.04,size-.04).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:'#4fb6cf',map:waves,transparent:true,opacity:.78,roughness:.18,metalness:.1}));
  water.position.y=SEA;water.receiveShadow=true;world.add(water);

  // ortadaki zar meydani: tas adacik (secilen Terravia Pusula Adasi logosu)
  {
    const c=document.createElement('canvas');c.width=c.height=1024;
    if(drawPlaza){
      drawPlaza(c);
    }else{
      const x=c.getContext('2d');
      x.fillStyle='#d8ccb0';x.fillRect(0,0,1024,1024);
      x.fillStyle='#5a4630';x.textAlign='center';x.font='700 140px TourFont';x.fillText('TERRAVIA',512,540);
    }
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy?.()||8);
    const stone=new THREE.MeshStandardMaterial({color:'#a89878',roughness:.9});
    const isle=new THREE.Mesh(new THREE.CylinderGeometry(PLAZA,PLAZA+.12,.24,48),[stone,new THREE.MeshStandardMaterial({map:tex,roughness:.85}),stone]);
    isle.position.y=topY+.03-.12;isle.rotation.y=Math.PI/2;isle.receiveShadow=true;world.add(isle);
  }
  let activeColors=[...colors];
  let activeTeams=null;
  function setColors(newColors){
    activeColors=[...newColors];
  }
  function setTeams(newTeams){
    activeTeams=Array.isArray(newTeams)&&newTeams.some(t=>t==='A'||t==='B')?[...newTeams]:null;
  }

  /* ------------------------------------------------------------- agaclar ve yapilar */
  const M=(c,r=.8)=>new THREE.MeshStandardMaterial({color:c,roughness:r,flatShading:true});
  const trunkM=M('#7a5334'),leafM={round:M('#4d8a3d'),pine:M('#2f6b45'),cypress:M('#33603a'),palm:M('#3f9a46'),sakura:M('#f1a7c0'),rock:M('#d7b089')},capM=M('#9a7254');
  const G={trunk:new THREE.CylinderGeometry(.018,.026,.14,6).translate(0,.07,0),
    ball:new THREE.IcosahedronGeometry(.11,0).translate(0,.2,0),cone:new THREE.ConeGeometry(.1,.3,7).translate(0,.24,0),
    thin:new THREE.ConeGeometry(.06,.4,7).translate(0,.24,0),ptrunk:new THREE.CylinderGeometry(.016,.028,.3,6).translate(0,.15,0),
    leaf:new THREE.ConeGeometry(.045,.22,4).rotateZ(-Math.PI/2).scale(1,.35,1).translate(.11,0,0),
    chimney:new THREE.ConeGeometry(.11,.36,8).translate(0,.18,0),cap:new THREE.ConeGeometry(.07,.12,8).translate(0,.38,0)};
  function tree(type){
    const g=new THREE.Group(),add=(geom,mt)=>{const m=new THREE.Mesh(geom,mt);m.castShadow=false;g.add(m);return m};
    if(type==='rock'){add(G.chimney,leafM.rock);add(G.cap,capM)}
    else if(type==='palm'){add(G.ptrunk,trunkM);for(let i=0;i<6;i++){const l=add(G.leaf,leafM.palm);l.position.y=.3;l.rotation.set(0,i*Math.PI/3,-.28)}}
    else{add(G.trunk,trunkM);add(type==='pine'?G.cone:type==='cypress'?G.thin:G.ball,leafM[type])}
    return g;
  }
  const popIn=(o,sc,delay)=>{o.scale.setScalar(.001);setTimeout(()=>tween(420,k=>o.scale.setScalar(Math.max(.001,sc*(1+Math.sin(k*Math.PI)*.25)*k))),delay)};
  function bridge(c){
    const g=new THREE.Group(),strait=c.bio.water==='strait',steel=M(strait?'#c9c4bb':'#a98f6c',.6),red=M('#b5483a',.6);
    const box=(w,h,d,x,y,z,mt)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mt);m.position.set(x,y,z);m.castShadow=true;g.add(m)};
    box(.8,.035,.15,0,0,0,steel);
    if(strait)for(const s of [-.27,.27]){box(.035,.34,.035,s,.12,-.07,red);box(.035,.34,.035,s,.12,.07,red);box(.035,.035,.17,s,.29,0,red)}
    else for(const s of [-.18,.18])box(.06,.14,.16,s,-.07,0,steel);
    if(strait){const z=c.z+.2;g.position.set(c.x+.55+Math.sin(z*2.3+c.i)*.17,SEA+.14,z)}
    else{const x=c.x-.1;g.position.set(x,SEA+.13,c.z+.72+Math.sin(x*3.1+c.i)*.15);g.rotation.y=Math.PI/2}
    return g;
  }
  function constructionSite(w,d,h,fullH,isLv0,inwardSign=1){
    const g=new THREE.Group();
    const concrete=M('#ccc2ae',.92),rim=M('#9c917d',.88);
    const scafM=new THREE.MeshStandardMaterial({color:'#c8bea3',roughness:.78,flatShading:true,transparent:true,opacity:.54});
    const craneM=new THREE.MeshStandardMaterial({color:'#cabd94',roughness:.72,flatShading:true,transparent:true,opacity:.72});
    const darkM=new THREE.MeshStandardMaterial({color:'#665d52',roughness:.75,flatShading:true,transparent:true,opacity:.75});
    const hookM=new THREE.MeshStandardMaterial({color:'#8f7456',roughness:.7,flatShading:true,transparent:true,opacity:.78});
    const box=(a,b,c,x,y,z,mt,shadow=false)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),mt);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m};
    const bw=Math.min(1.16,Math.max(.44,w+.08)),bd=Math.min(1.16,Math.max(.44,d+.08));
    // sade ince beton temel plakasi
    box(bw,.03,bd,0,.015,0,concrete,false);
    box(bw+.04,.016,bd+.04,0,.008,0,rim,false);
    // ince, soluk iskele (seviye 1-4)
    if(!isLv0){
      const sh=Math.min(1.10,Math.max(.24,h+.04));
      for(const sx of [-1,1])for(const sz of [-1,1])box(.014,sh,.014,sx*bw*.47,sh/2+.025,sz*bd*.47,scafM,false);
      const step=Math.max(.38,sh/2);
      for(let y=step;y<=sh+.02;y+=step){
        for(const sz of [-1,1])box(bw*.94,.010,.010,0,y,sz*bd*.47,scafM,false);
        for(const sx of [-1,1])box(.010,.010,bd*.94,sx*bw*.47,y,0,scafM,false);
      }
    }
    // ince, soluk, kucuk kule vinc (merkeze bakan ic kenarda, kare halkasina asla tasmaz)
    const dir=inwardSign||1;
    const ch=Math.min(1.22,Math.max(.46,h+.22));
    const cx=dir*(bw*.46+.09),cz=-bd*.20;
    box(.085,.032,.085,cx,.016,cz,darkM,false);
    box(.025,ch,.025,cx,ch/2+.025,cz,craneM,false);
    const jib=Math.min(.68,Math.max(.42,bw*.56));
    box(jib+.12,.024,.024,cx-dir*jib*.36,ch+.025,cz,craneM,false);
    box(.078,.052,.05,cx+dir*.10,ch+.03,cz,darkM,false);
    const cableH=Math.max(.09,Math.min(.36,ch-Math.max(.14,h)));
    box(.008,cableH,.008,cx-dir*jib*.48,ch+.01-cableH/2,cz,darkM,false);
    box(.036,.036,.036,cx-dir*jib*.48,ch+.01-cableH,cz,hookM,false);
    return g;
  }

  // arazi degisince agac, ev ve koprulerin yerini/gorunurlugunu tazele
  function settle(){
    refreshQLists();
    for(const c of cities.values())for(const o of c.props){
      const h=heightAt(o.position.x,o.position.z);
      o.position.y=h-.01;
      o.visible=h>LAND-.025&&!blocked(c.pi,o.position.x,o.position.z)&&!inScene(c.pi,o.position.x,o.position.z);
      if(o.userData?.instHandle)o.userData.instSync?.(o.position,o.visible);
    }
  }

  async function ensureMonument(c){
    if(c.mon)return c.mon;
    if(!c.monPromise){
      c.monPromise=(async()=>{
        const m=await monumentFor(c.def);
        if(c.dead||!m)return null;
        if(c.mon)return c.mon;
        const rawSz=new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).divideScalar(Math.max(.001,m.scale.x));
        const fit=isIst(c)?.72:Math.min(
          1.24/Math.max(rawSz.x,rawSz.z,.25),
          Math.max(.84/Math.max(rawSz.y,.25),Math.min(1.16/Math.max(rawSz.x,rawSz.z,.25),1.92/Math.max(rawSz.y,.25)))
        );
        m.scale.setScalar(fit);m.position.set(clamp(c.mx,-(HALF-1.15),HALF-1.15),LAND-.01,clamp(c.mz,-(HALF-1.15),HALF-1.15));
        if(isIst(c))m.position.set(clamp(c.x,-(HALF-1.25),HALF-1.25),SEA,clamp(c.z,-(HALF-1.25),HALF-1.25));
        else if(ON_WATER.has(c.def.name)){const z=clamp(c.z+.2*Math.sign(c.z),-(HALF-1.15),HALF-1.15);m.position.set(clamp(straitX(c,z),-(HALF-1.15),HALF-1.15),SEA,z)}
        if(isIst(c)&&!c.kiz){const k=await getModel('monument_kiz_kulesi');if(!c.dead&&k){k.scale.setScalar(.82);k.position.set(clamp(straitX(c,c.tz),-(HALF-.95),HALF-.95),SEA,clamp(c.tz,-(HALF-.95),HALF-.95));world.add(k);c.kiz=k}}
        c.size=rawSz.multiplyScalar(fit);
        c.plane=new THREE.Plane(new THREE.Vector3(0,-1,0),LAND);
        m.traverse(o=>{if(o.isMesh){const cl=mt=>{const n=mt.clone();n.clippingPlanes=[c.plane];n.clipShadows=true;return n};o.material=Array.isArray(o.material)?o.material.map(cl):cl(o.material)}});
        world.add(m);c.mon=m;
        c.balloons=[];m.traverse(o=>{if(/balloon/i.test(o.name))c.balloons.push(o)});
        for(const b of c.balloons)b.traverse(o=>{if(o.isMesh)for(const mt of [].concat(o.material))mt.clippingPlanes=null});
        return m;
      })().finally(()=>{c.monPromise=null});
    }
    return c.monPromise;
  }

  async function setLevel(c,level,animate){
    const prevLevel=c.appliedLevel??-1;
    c.level=level;
    const seq=(c.lvSeq=(c.lvSeq||0)+1);
    await ensureMonument(c);
    if(c.dead||seq!==c.lvSeq)return;
    const curLv=c.level;
    const done=c.def.type!=='City'?1:BUILD[Math.min(5,curLv)];
    if(c.scaffold){world.remove(c.scaffold);disposeSub(c.scaffold,true);c.scaffold=null}
    if(c.kiz)c.kiz.visible=done>0;
    if(c.mon){
      c.mon.visible=done>0;
      const baseY=c.mon.position.y;
      const to=done>=1?baseY+c.size.y+1.2:baseY+Math.max(.14,c.size.y*done);
      const from=c.plane.constant;
      if(!animate){
        c.plane.constant=to;
      }else{
        tween(1200,k=>{if(!c.dead&&c.lvSeq===seq)c.plane.constant=from+(to-from)*k});
      }
      if(done>0&&done<1){
        c.scaffold=constructionSite(c.size.x,c.size.z,c.size.y*done,c.size.y,curLv===0,-quad[c.pi][0]);
        c.scaffold.position.set(c.mon.position.x,LAND,c.mon.position.z);
        world.add(c.scaffold);
      }
      if(done>=1&&prevLevel>=0&&prevLevel<5&&animate){
        onHotelComplete?.(c.mon.position.clone());
      }
    }
    c.appliedLevel=curLv;
    // gelistikce cevreye ev eklenir (yeni InstancedMesh kasaba evi varsa sifir ek draw call!)
    const want=c.def.type==='City'?[0,1,2,3,4,5][Math.min(5,curLv)]:2;
    while(c.houses.length>want){
      const h=c.houses.pop();
      if(h.userData?.instHandle)removeIslandHouse?.(h.userData.instHandle);
      world.remove(h);
      const idx=c.props.indexOf(h);if(idx>=0)c.props.splice(idx,1);
    }
    while(c.houses.length<want){
      const k=c.houses.length,spot=c.houseSpots[k];if(!spot)break;
      const holder=new THREE.Group();holder.position.set(spot.x,LAND,spot.z);
      const rotY=(hash(spot.x,spot.z)-.5)*2.4;
      holder.rotation.y=rotY;
      world.add(holder);c.houses.push(holder);c.props.push(holder);
      const col=activeColors[c.pi]||'#d6452a';
      const inst=addIslandHouse?addIslandHouse(holder.position,rotY,col,animate):null;
      if(inst){
        holder.userData.instHandle=inst.id;
        holder.userData.instSync=inst.sync;
      }else{
        getModel(`${groups[c.def.group].model}_l${k%3===2?2:1}`).then(m=>{if(!m||c.dead)return;
          const s=new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());m.scale.setScalar(.22/Math.max(s.x,s.z));holder.add(m)});
        if(animate)popIn(holder,1,450+k*80);
      }
    }
    if(!c.bridge&&!ON_WATER.has(c.def.name)&&(curLv>=2)&&(c.bio.water==='strait'||c.bio.water==='river')){c.bridge=bridge(c);world.add(c.bridge);if(animate)popIn(c.bridge,1,700)}
    if(c.bridge&&curLv<2){world.remove(c.bridge);disposeSub(c.bridge,true);c.bridge=null}
    settle();
  }

  const reserved=new Map(); // kare indisi -> oyuncunun sectigi yuva
  const open=(pi,k)=>{if(slots[pi][k])return false;const {x,z}=slotPos(pi,k);return lineDist(pi,x,z,PATHS)>.65};
  const firstFree=(pi,group=null)=>{
    // Ayni ulkeden mevcut sehir varsa ona yakin komsu yuvayi sec ki ulke adasi dogalca kaynassin
    if(group){
      const kin=all(pi).filter(c=>c.def?.group===group);
      if(kin.length){
        let best=-1,bestD=1e9;
        for(let k=0;k<order.length;k++){
          if(!open(pi,k))continue;
          const p=slotPos(pi,k);
          const d=Math.min(...kin.map(c=>Math.hypot(p.x-c.x,p.z-c.z)));
          if(d<bestD){bestD=d;best=k}
        }
        if(best>=0)return best;
      }
    }
    for(let k=0;k<order.length;k++)if(open(pi,k))return k;
    let k=0;while(slots[pi][k])k++;return k;
  };
  let activePickCancel=null;
  // bos yuvalara renkli konum isareti koyar, oyuncu birine tiklayinca yuva numarasini dondurur
  function pick(pi,camera,dom,timeout=30000){
    if(activePickCancel)activePickCancel();
    const marks=new THREE.Group(),hits=[],ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
    const discGeo=new THREE.CircleGeometry(.34,28).rotateX(-Math.PI/2);
    const discMat=new THREE.MeshBasicMaterial({color:'#fff6d0',transparent:true,opacity:.68,depthWrite:false});
    const stemGeo=new THREE.CylinderGeometry(.04,.04,.45,10);
    const orbGeo=new THREE.SphereGeometry(.16,14,12);
    const pinMat=new THREE.MeshStandardMaterial({color:activeColors[pi]||'#eab43a',roughness:.35,emissive:activeColors[pi]||'#eab43a',emissiveIntensity:.25});
    const hitGeo=new THREE.CylinderGeometry(.48,.48,.7,12);
    const hitMat=new THREE.MeshBasicMaterial({visible:false});
    for(let k=0;k<order.length;k++){
      if(!open(pi,k))continue;
      const {x,z}=slotPos(pi,k),y=Math.max(heightAt(x,z),SEA)+.015,g=new THREE.Group();g.position.set(x,y,z);
      const disc=new THREE.Mesh(discGeo,discMat);g.add(disc);
      const stem=new THREE.Mesh(stemGeo,pinMat);stem.position.y=.24;g.add(stem);
      const orb=new THREE.Mesh(orbGeo,pinMat);orb.position.y=.52;g.add(orb);
      const hit=new THREE.Mesh(hitGeo,hitMat);hit.position.y=.35;hit.userData={k,g};g.add(hit);hits.push(hit);
      marks.add(g);
    }
    world.add(marks);
    return new Promise(res=>{
      let down=null,hover=null,settled=false;
      const cast=e=>{const r=dom.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,camera);return ray.intersectObjects(hits)[0]?.object};
      const move=e=>{const h=cast(e);if(h===hover)return;hover?.userData.g.scale.setScalar(1);hover=h;h?.userData.g.scale.setScalar(1.38);dom.style.cursor=h?'pointer':''};
      const press=e=>down=[e.clientX,e.clientY];
      const release=e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;const h=cast(e);if(h)done(h.userData.k)};
      const done=k=>{
        if(settled)return;settled=true;
        if(activePickCancel===cancel)activePickCancel=null;
        clearTimeout(timer);dom.removeEventListener('pointermove',move);dom.removeEventListener('pointerdown',press);dom.removeEventListener('pointerup',release);dom.style.cursor='';
        world.remove(marks);
        discGeo.dispose();discMat.dispose();stemGeo.dispose();orbGeo.dispose();pinMat.dispose();hitGeo.dispose();hitMat.dispose();
        res(k);
      };
      const cancel=()=>done(firstFree(pi));
      activePickCancel=cancel;
      dom.addEventListener('pointermove',move);dom.addEventListener('pointerdown',press);dom.addEventListener('pointerup',release);
      const timer=setTimeout(()=>done(firstFree(pi)),timeout);
    });
  }
  function cancelPick(){if(activePickCancel)activePickCancel()}

  function found(i,def,pi){
    let k=reserved.get(i);reserved.delete(i);if(k===undefined||slots[pi][k])k=firstFree(pi,def?.group||null);
    const {x,z}=slotPos(pi,k),bio=BIOME[def.name]||DEF;
    const c={i,def,pi,k,x,z,bio,mx:clamp(x+(bio.water==='strait'&&def.name!=='İstanbul'?-.38:0),-(HALF-1.18),HALF-1.18),mz:clamp(z,-(HALF-1.18),HALF-1.18),props:[],houses:[],houseSpots:[],level:0};
    if(def.name==='İstanbul')c.tz=clamp(z+(z+1.05<HALF-1.05?.98:-.98),-(HALF-1.0),HALF-1.0);
    slots[pi][k]=c;cities.set(i,c);
    refreshQLists();
    // agac ve ev yerleri: yalniz yeni yukselen ada uzerinde, kare halkasina asla tasmaz
    const r=rng(i*977+13),free=(px,pz,min,lim=HALF-.82)=>Math.abs(px)<=lim&&Math.abs(pz)<=lim&&!(isIst(c)&&Math.abs(px-c.x)<1.06&&pz-c.z>-.45&&pz-c.z<.58)&&Math.hypot(px-c.mx,pz-c.mz)>min&&heightAt(px,pz)>LAND-.02&&heightAt(px,pz)<LAND+.3
      &&c.props.every(o=>Math.hypot(px-o.position.x,pz-o.position.z)>.22)&&c.houseSpots.every(s=>Math.hypot(px-s.x,pz-s.z)>.28);
    for(let n=0;n<100&&c.houseSpots.length<6;n++){const a=r()*Math.PI*2,d=.74+r()*.42,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;if(free(px,pz,.72,HALF-.88))c.houseSpots.push({x:px,z:pz})}
    let planted=0;
    for(let n=0;n<90&&planted<(bio.tree==='rock'?9:7);n++){
      const a=r()*Math.PI*2,d=.72+r()*.46,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
      if(!free(px,pz,.70,HALF-.76))continue;
      if(isIst(c)&&pz>z-.25&&Math.abs(px-x)<1.6)continue; // caminin ve koprunun onu acik kalsin
      const t=tree(bio.tree),sc=isIst(c)?.55+r()*.22:.68+r()*.32;t.position.set(px,LAND,pz);t.rotation.y=r()*6;world.add(t);c.props.push(t);popIn(t,sc,600+planted*55);planted++;
    }
    return c;
  }
  function disposeSub(obj,disposeGeo=true){
    if(!obj)return;
    obj.traverse(o=>{
      if(!o.isMesh)return;
      if(disposeGeo&&o.geometry)o.geometry.dispose();
      for(const mt of [].concat(o.material))if(mt&&mt!==trunkM&&mt!==capM&&!Object.values(leafM).includes(mt))mt.dispose();
    });
  }
  function destroy(c){
    c.dead=true;slots[c.pi][c.k]=null;cities.delete(c.i);
    for(const o of c.props){if(o?.userData?.instHandle)removeIslandHouse?.(o.userData.instHandle);if(o)world.remove(o)}
    if(c.mon){world.remove(c.mon);disposeSub(c.mon,false)}
    if(c.scaffold){world.remove(c.scaffold);disposeSub(c.scaffold,true)}
    if(c.bridge){world.remove(c.bridge);disposeSub(c.bridge,true)}
    if(c.flow){world.remove(c.flow);disposeSub(c.flow,true)}
    if(c.kiz)world.remove(c.kiz);
    refreshQLists();
  }

  /* ------------------------------------------- kucuk insanlar: evler ve simge arasi */
  const MAXP=220;let folkCap=MAXP;
  const bodyI=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.042,.095,3,8).translate(0,.09,0),new THREE.MeshStandardMaterial({roughness:.7}),MAXP);
  const headI=new THREE.InstancedMesh(new THREE.SphereGeometry(.04,8,6).translate(0,.23,0),new THREE.MeshStandardMaterial({color:'#f0c39c',roughness:.8}),MAXP);
  const SHIRT=['#e5484d','#3b82f6','#f5b83d','#8e4ec6','#ffffff','#1f2937','#12a594','#f76b15'].map(h=>new THREE.Color(h));
  for(let i=0;i<MAXP;i++)bodyI.setColorAt(i,SHIRT[i%SHIRT.length]);
  for(const m of [bodyI,headI]){m.count=0;m.castShadow=false;m.frustumCulled=false;world.add(m)}
  const folk=[],dummy=new THREE.Object3D();
  const population=c=>c.def.type!=='City'?10:3+Math.min(5,c.level)*3;
  const dry=(x,z)=>heightAt(x,z);
  // duz cizgi boyunca karada kalan bir hedef bul
  function route(c,a){
    for(let n=0;n<6;n++){
      const roll=Math.random();let b,kind='walk';
      if(roll<.4&&c.mon&&c.mon.visible&&!ON_WATER.has(c.def.name)){const an=Math.random()*6.28;b={x:c.mx+Math.cos(an)*.12,z:c.mz+Math.sin(an)*.12};kind='enter'}
      else if(roll<.75&&c.houses.length){const h=c.houses[Math.random()*c.houses.length|0];b={x:h.position.x,z:h.position.z+.1};kind='home'}
      else{const an=Math.random()*6.28,d=.45+Math.random()*.65;b={x:c.x+Math.cos(an)*d,z:c.z+Math.sin(an)*d}}
      const ys=[];let ok=true;
      for(let s=0;s<=8;s++){const h=dry(a.x+(b.x-a.x)*s/8,a.z+(b.z-a.z)*s/8);if(h<SEA+.012){ok=false;break}ys.push(Math.min(h,LAND+.2))}
      if(ok)return {b,ys,kind};
    }
    return null;
  }
  function stepFolk(dt){
    for(const c of cities.values()){
      let have=0;for(const f of folk)if(f.c===c)have++;
      if(have<population(c)&&folk.length<folkCap&&Math.random()<dt*6){
        const h=c.houses[Math.random()*c.houses.length|0],a=h?{x:h.position.x,z:h.position.z+.1}:{x:c.x+(Math.random()-.5),z:c.z+.6+Math.random()*.2};
        if(dry(a.x,a.z)>SEA+.012)folk.push({c,x:a.x,z:a.z,y:dry(a.x,a.z),path:null,t:0,wait:Math.random(),hidden:false,speed:.16+Math.random()*.12});
      }
    }
    let n=0;
    for(let i=folk.length-1;i>=0;i--){
      const f=folk[i];if(f.c.dead){folk.splice(i,1);continue}
      if(f.wait>0){f.wait-=dt;if(f.wait<=0)f.hidden=false}
      else{
        if(!f.path){f.path=route(f.c,f);f.t=0;if(!f.path){f.wait=1;continue}f.from={x:f.x,z:f.z};f.len=Math.max(.05,Math.hypot(f.path.b.x-f.x,f.path.b.z-f.z))}
        const P=f.path;f.t=Math.min(1,f.t+dt*f.speed/f.len);
        f.x=f.from.x+(P.b.x-f.from.x)*f.t;f.z=f.from.z+(P.b.z-f.from.z)*f.t;
        const s=f.t*8,j=Math.min(7,s|0);f.y=P.ys[j]+(P.ys[j+1]-P.ys[j])*(s-j);
        f.yaw=Math.atan2(P.b.x-f.from.x,P.b.z-f.from.z);
        if(f.t>=1){f.path=null;if(P.kind==='walk')f.wait=.3+Math.random()*1.2;else{f.wait=1.5+Math.random()*3.5;f.hidden=true}} // iceri girer
      }
      if(f.hidden||n>=folkCap)continue;
      const bob=f.path?Math.abs(Math.sin(performance.now()/90+i))*.014:0;
      dummy.position.set(f.x,f.y+bob-.005,f.z);dummy.rotation.y=f.yaw||0;dummy.updateMatrix();
      bodyI.setMatrixAt(n,dummy.matrix);headI.setMatrixAt(n,dummy.matrix);bodyI.setColorAt(n,SHIRT[i%SHIRT.length]);n++;
    }
    bodyI.count=headI.count=n;bodyI.instanceMatrix.needsUpdate=headI.instanceMatrix.needsUpdate=true;
    if(bodyI.instanceColor)bodyI.instanceColor.needsUpdate=true;
  }
  // bogaz: akintiyi gosteren kopukler ve gidip gelen vapur
  const foamGeo=new THREE.PlaneGeometry(.025,.16).rotateX(-Math.PI/2),foamMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.75,depthWrite:false});
  // Istanbul Bogazi: kanal boyunca turkuaz su; kenar ve uclar denize yumusakca karisir
  function turquoise(c){
    const sz=quad[c.pi][1],v0=1.4,v1=Math.min(HALF-.15,Math.abs(c.z)+2.4),N=60,across=[[-.62,0],[-.36,.95],[0,1],[.36,.95],[.62,0]],W=across.length;
    const pos=[],col=[],idx=[],base=new THREE.Color('#16d3c0'),mid=new THREE.Color('#0fb9c9');
    for(let i=0;i<=N;i++){
      const u=i/N,z=sz*(v0+(v1-v0)*u),fade=smooth(0,.14,u)*smooth(1,.86,u);
      across.forEach(([off,a],j)=>{const k=j===2?mid:base;pos.push(straitX(c,z)+off,SEA+.0065,z);col.push(k.r,k.g,k.b,a*fade*.92)});
      if(i<N)for(let j=0;j<W-1;j++){const a=i*W+j,b=a+W;if(sz>0)idx.push(a,b,a+1,a+1,b,b+1);else idx.push(a,a+1,b,a+1,b+1,b)}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));g.setIndex(idx);g.computeVertexNormals();
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,roughness:.2,metalness:.05,depthWrite:false,side:THREE.DoubleSide}));
    m.receiveShadow=true;m.renderOrder=1;return m;
  }
  function stepStrait(c,t){
    const sz=quad[c.pi][1],v0=1.55,v1=Math.min(5.1,Math.abs(c.z)+2.15);
    if(!c.flow){
      c.flow=new THREE.Group();world.add(c.flow);
      for(let i=0;i<22;i++){const m=new THREE.Mesh(foamGeo,foamMat);m.userData={o:i/22,side:(hash(i,c.i)-.5)*.3};c.flow.add(m)}
      const boat=new THREE.Group(),part=(w,h,d,y,col)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(col,.6));m.position.y=y;m.castShadow=true;boat.add(m)};
      part(.11,.05,.28,.025,'#f4f4f0');part(.085,.045,.16,.072,'#f4f4f0');part(.115,.014,.285,.004,'#b5483a');part(.035,.07,.035,.125,'#e0a33c');
      c.boat=boat;c.flow.add(boat);
      if(c.def.name==='İstanbul'){c.tint=turquoise(c);c.flow.add(c.tint)}
    }
    for(const m of c.flow.children){
      if(m===c.boat||m===c.tint)continue;
      const v=v0+((m.userData.o+t*.00011)%1)*(v1-v0),z=sz*v;
      m.position.set(straitX(c,z)+m.userData.side,SEA+.009,z);m.rotation.y=Math.atan2(straitX(c,z+.05)-straitX(c,z-.05),.1);
    }
    const k=(t*.00005)%2,fwd=k<1,v=v0+.1+(fwd?k:2-k)*(v1-v0-.2),z=sz*v;
    c.boat.position.set(straitX(c,z)+(c.tz===undefined?0:.3*Math.exp(-(z-c.tz)*(z-c.tz)*5)),SEA+.004,z);c.boat.rotation.y=Math.atan2(straitX(c,z+.05)-straitX(c,z-.05),.1)+((fwd?1:-1)*sz<0?Math.PI:0);
  }
  let lastT=0;
  function animateLife(t){
    const dt=Math.min(.1,lastT?(t-lastT)/1000:0);lastT=t;
    stepFolk(dt);
    for(const c of cities.values()){
      if(c.bio.water==='strait')stepStrait(c,t);
      c.balloons?.forEach((b,i)=>floatBalloon(b,i,t));
    }
    for(const w of wonders.values())w.movers?.forEach(m=>stepMover(w,m,t));
  }

  /* ---------------------------------------------------------------- ulke odulleri */
  function wonderPath(pi,list){
    const [sx,sz]=quad[pi],left=[...list].sort((a,b)=>a.x-b.x),route=[left.shift()];
    while(left.length){const p=route[route.length-1];left.sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));route.push(left.shift())}
    const keep=(x,z)=>new THREE.Vector3(sx*clamp(x*sx,.42,HALF-.96),0,sz*clamp(z*sz,.48,HALF-.98));
    if(route.length===1){
      const c=route[0],mid=keep(c.x,c.z+sz*.85);
      const a=keep(mid.x-.9,mid.z),b=keep(mid.x+.9,mid.z);
      if(a.distanceTo(b)<.5)return [keep(mid.x,mid.z-.9),mid,keep(mid.x,mid.z+.9)];
      return [a,mid,b];
    }
    const pts=route.map(c=>keep(c.x,c.z+sz*.85)); // simgelerin arkasindan/onunden gecsin
    const ext=(a,b)=>{const d=a.clone().sub(b);if(d.lengthSq()<1e-6)d.set(sx,0,0);d.setLength(.8);return keep(a.x+d.x,a.z+d.z)};
    return [ext(pts[0],pts[1]),...pts,ext(pts[pts.length-1],pts[pts.length-2])];
  }
  // yolu simgelerin icinden gecirmeyip cevresinden dolastir
  function detour(pi,pts){
    const [sx,sz]=quad[pi],P=new THREE.CatmullRomCurve3(pts,false,'centripetal').getSpacedPoints(18),marks=all(pi);
    // her simge icin tek bir gecis tarafi sec: yol zaten yanindan geciyorsa o taraf, ustunden geciyorsa tahtanin ici
    const normal=i=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1;return {x:-(b.z-a.z)/l,z:(b.x-a.x)/l}};
    const side=new Map(marks.map(c=>{
      let bi=0,bd=1e9;P.forEach((p,i)=>{const d=Math.hypot(p.x-c.mx,p.z-c.mz);if(d<bd){bd=d;bi=i}});
      const n=normal(bi),perp=(P[bi].x-c.mx)*n.x+(P[bi].z-c.mz)*n.z;
      return [c,Math.abs(perp)>.4?Math.sign(perp):Math.sign(-sx*n.x-sz*n.z)||1];
    }));
    const push=()=>{P.forEach((p,i)=>{for(const c of marks){
      const dx=p.x-c.mx,dz=p.z-c.mz,min=c.def.group?.86:1.1;
      if(Math.hypot(dx,dz)>=min)continue;
      const n=normal(i),perp=dx*n.x+dz*n.z,along=dx*-n.z+dz*n.x,move=side.get(c)*Math.sqrt(Math.max(0,min*min-along*along))-perp;
      p.x=sx*clamp((p.x+n.x*move)*sx,.38,HALF-.92);p.z=sz*clamp((p.z+n.z*move)*sz,.45,HALF-.92);
    }})};
    for(let n=0;n<4;n++){push();for(let i=1;i<P.length-1;i++){P[i].x=(P[i-1].x+P[i].x*2+P[i+1].x)/4;P[i].z=(P[i-1].z+P[i].z*2+P[i+1].z)/4}}
    push();
    return P;
  }
  // buyuk tek yapi icin bos yuva: komsulardan uzak, ulkenin sehirlerine yakin
  function siteSlot(pi,list){
    const cx=list.reduce((a,c)=>a+c.x,0)/list.length,cz=list.reduce((a,c)=>a+c.z,0)/list.length,used=all(pi);
    let best=null,score=-1e9;
    for(let k=0;k<order.length;k++){
      if(slots[pi][k])continue;
      const {x,z}=slotPos(pi,k),gap=Math.min(2.1,...used.map(c=>Math.hypot(c.x-x,c.z-z))),sc=gap*2-Math.hypot(x-cx,z-cz)*.5-(lineDist(pi,x,z,PATHS)<1?4:0);
      if(sc>score){score=sc;best={k,x,z}}
    }
    return best;
  }
  function removeWonder(key,w){
    if(w.mesh){world.remove(w.mesh);if(w.kind==='road')w.mesh.children.forEach(ch=>{if(ch.isMesh){ch.geometry?.dispose?.();ch.material?.dispose?.()}})}
    if(w.slot)slots[w.pi][w.slot.k]=null;
    wonders.delete(key);
  }
  // sahiplige gore odul kayitlarini guncelle; degisen olduysa true
  function planWonders(){
    let changed=false;
    if(activeTeams){
      const teamNames=[...new Set(activeTeams.filter(Boolean))];
      for(const tm of teamNames){
        const members=[];activeTeams.forEach((t,i)=>{if(t===tm)members.push(i)});
        for(const group in WONDER){
          const key='team:'+tm+':'+group;
          const perMember=members.map(pi=>({pi,list:all(pi).filter(c=>c.def.group===group)}));
          const total=perMember.reduce((s,m)=>s+m.list.length,0);
          const w=wonders.get(key),full=total===groupSize[group];
          if(full&&!w){
            const host=perMember.filter(m=>m.list.length>0).sort((a,b)=>b.list.length-a.list.length||a.pi-b.pi)[0];
            if(!host)continue;
            const pi=host.pi,list=host.list,kind=WONDER[group].kind,nw={pi,team:tm,group,kind,mesh:null};
            if(kind==='site'){
              const sl=siteSlot(pi,list);if(!sl)continue;
              nw.slot=sl;slots[pi][sl.k]={i:90+sl.k,def:{group:null,name:''},bio:{ground:'#74a05a'},x:sl.x,z:sl.z,mx:sl.x,mz:sl.z};
            }else{nw.towers=wonderPath(pi,list);nw.curve=new THREE.CatmullRomCurve3(detour(pi,nw.towers),false,'centripetal');nw.line=nw.curve.getSpacedPoints(36)}
            wonders.set(key,nw);changed=true;
          }else if(full&&w&&all(w.pi).filter(c=>c.def.group===group).length===0){
            removeWonder(key,w);changed=true;
            const host=perMember.filter(m=>m.list.length>0).sort((a,b)=>b.list.length-a.list.length||a.pi-b.pi)[0];
            if(host){
              const pi=host.pi,list=host.list,kind=WONDER[group].kind,nw={pi,team:tm,group,kind,mesh:null};
              if(kind==='site'){
                const sl=siteSlot(pi,list);
                if(sl){nw.slot=sl;slots[pi][sl.k]={i:90+sl.k,def:{group:null,name:''},bio:{ground:'#74a05a'},x:sl.x,z:sl.z,mx:sl.x,mz:sl.z};wonders.set(key,nw)}
              }else{nw.towers=wonderPath(pi,list);nw.curve=new THREE.CatmullRomCurve3(detour(pi,nw.towers),false,'centripetal');nw.line=nw.curve.getSpacedPoints(36);wonders.set(key,nw)}
            }
          }else if(!full&&w){
            removeWonder(key,w);changed=true;
          }
        }
      }
      return changed;
    }
    quad.forEach((_,pi)=>{for(const group in WONDER){
      const key=pi+':'+group,list=all(pi).filter(c=>c.def.group===group),w=wonders.get(key),full=list.length===groupSize[group];
      if(full&&!w){
        const kind=WONDER[group].kind,nw={pi,group,kind,mesh:null};
        if(kind==='site'){
          const sl=siteSlot(pi,list);if(!sl)continue;
          nw.slot=sl;slots[pi][sl.k]={i:90+sl.k,def:{group:null,name:''},bio:{ground:'#74a05a'},x:sl.x,z:sl.z,mx:sl.x,mz:sl.z};
        }else{nw.towers=wonderPath(pi,list);nw.curve=new THREE.CatmullRomCurve3(detour(pi,nw.towers),false,'centripetal');nw.line=nw.curve.getSpacedPoints(36)}
        wonders.set(key,nw);changed=true;
      }
      if(!full&&w){removeWonder(key,w);changed=true}
    }});
    return changed;
  }
  const yawAlong=(a,b)=>-Math.atan2(b.z-a.z,b.x-a.x); // modellerin uzun ekseni +X
  function stepMover(w,m,t){
    const k=(t*m.speed+m.offset)%2,fwd=k<1,u=clamp(fwd?k:2-k,.02,.98);
    const p=w.curve.getPointAt(u),a=w.curve.getPointAt(Math.max(0,u-.01)),b=w.curve.getPointAt(Math.min(1,u+.01));
    // otobusler soldan akar, tekne nehrin ortasindan gider
    const yaw=yawAlong(a,b)+(fwd?0:Math.PI);
    const side=m.lane*(fwd?1:-1),dir=new THREE.Vector3(b.x-a.x,0,b.z-a.z).normalize();
    m.o.position.set(p.x+dir.z*side,m.road?Math.max(heightAt(p.x,p.z),LAND)+.014:SEA+.006,p.z-dir.x*side);
    m.o.rotation.y=yaw;
  }
  function ribbon(curve,half,lift,color){
    const N=90,pos=[],idx=[];
    for(let i=0;i<=N;i++){
      const u=i/N,p=curve.getPointAt(u),tg=curve.getTangentAt(u),y=Math.max(heightAt(p.x,p.z),LAND)+lift;
      pos.push(p.x-tg.z*half,y,p.z+tg.x*half, p.x+tg.z*half,y,p.z-tg.x*half);
      if(i<N){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.9,side:THREE.DoubleSide}));m.receiveShadow=true;return m;
  }
  async function buildWonders(animate){
    for(const w of wonders.values()){
      if(w.mesh)continue;
      const def=WONDER[w.group],g=w.mesh=new THREE.Group();world.add(g);
      const [model,tower]=await Promise.all([getModel(def.model||def.piece),def.tower?getModel(def.tower):null]);
      if(!model||w.mesh!==g)continue;
      const grow=(o,sx,sy,sz,delay)=>{o.scale.set(sx,sy,sz);g.add(o);
        if(animate){o.scale.y=.001;setTimeout(()=>tween(420,k=>o.scale.y=Math.max(.001,sy*k*(1+Math.sin(k*Math.PI)*.2))),delay)}};
      const ground=p=>Math.max(heightAt(p.x,p.z),LAND)-.01;
      if(def.kind==='wall'){
        const n=Math.max(4,Math.ceil(w.curve.getLength()/(.36*def.s/1.4))),S=def.s;
        for(let i=0;i<n;i++){
          const a=w.curve.getPointAt(i/n),b=w.curve.getPointAt((i+1)/n),m=model.clone(),p=a.clone().lerp(b,.5);
          m.rotation.y=yawAlong(a,b);m.position.set(p.x,def.level?LAND:ground(p),p.z);
          grow(m,a.distanceTo(b)/.5*def.overlap,S,S,900+i*70);
        }
        if(tower){const m=w.towers.length;for(let i=0;i<m;i++){const p=w.curve.getPointAt(i/(m-1)),o=tower.clone();o.position.set(p.x,ground(p),p.z);grow(o,S,S,S,900+i*n/m*70)}}
      }else if(def.kind==='river'){
        w.movers=[0,1].map(i=>{const o=model.clone();grow(o,1.05,1.05,1.05,1200+i*200);return {o,speed:.00004,offset:i*.9+.2,lane:0}});
      }else if(def.kind==='road'){
        // arazi sekil degistirdikten sonra serilsin
        await new Promise(r=>setTimeout(r,animate?1200:50));if(w.mesh!==g)continue;
        g.add(ribbon(w.curve,.15,.008,'#4d5159'),ribbon(w.curve,.008,.012,'#f1e9c9'));
        w.movers=[0,1,2].map(i=>{const o=model.clone();grow(o,1.15,1.15,1.15,200+i*200);return {o,speed:.000055,offset:i*.66,lane:.065,road:true}});
      }else if(def.kind==='field'){
        const n=Math.max(3,Math.floor(w.curve.getLength()/.62));let k=0;
        for(let i=0;i<=n;i++)for(const side of [-.24,.24]){
          const u=i/n,p=w.curve.getPointAt(u),tg=w.curve.getTangentAt(u),x=p.x-tg.z*side,z=p.z+tg.x*side;
          if(all(w.pi).some(c=>Math.hypot(x-c.mx,z-c.mz)<.72)||Math.abs(x)>HALF-.82||Math.abs(z)>HALF-.82)continue;
          const o=model.clone();o.rotation.y=-Math.atan2(tg.z,tg.x);o.position.set(x,Math.max(heightAt(x,z),LAND)-.005,z);
          grow(o,.8,1.5,.8,900+(k++)*60);
        }
      }else{
        const o=model.clone(),sz=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()),fit=Math.min(1.36,def.size*.78)/Math.max(sz.x,sz.z)*model.scale.x;
        o.position.set(clamp(w.slot.x,-(HALF-1.15),HALF-1.15),LAND-.015,clamp(w.slot.z,-(HALF-1.15),HALF-1.15));grow(o,fit,fit,fit,1100);
      }
      settle();
      if(animate)onWonder?.(w.pi,def.name,w.team||null);
    }
  }

  function reset(newColors,newTeams=null){
    cancelPick();
    for(const c of [...cities.values()])destroy(c);
    for(const w of [...wonders.values()]){if(w.mesh){world.remove(w.mesh);if(w.kind==='road')w.mesh.children.forEach(ch=>{if(ch.isMesh){ch.geometry?.dispose?.();ch.material?.dispose?.()}})}if(w.slot)slots[w.pi][w.slot.k]=null}
    wonders.clear();reserved.clear();
    slots.forEach(a=>a.length=0);
    refreshQLists();
    folk.length=0;bodyI.count=headI.count=0;
    if(newColors)setColors(newColors);
    setTeams(newTeams);
    morph(true);
  }
  function setQuality(q){
    folkCap=q==='low'?64:MAXP;
    if(folk.length>folkCap)folk.length=folkCap;
  }
  function getSlots(){
    const out={};for(const [idx,c] of cities.entries())out[idx]=c.k;return out;
  }

  return {
    wonders,
    pick,
    cancelPick,
    reserve:(i,k)=>reserved.set(i,k),
    reset,
    setColors,
    setTeams,
    setQuality,
    getSlots,
    cityPos:i=>{const c=cities.get(i);return c?new THREE.Vector3(c.mx,LAND,c.mz):null},
    // kare durumu degistiginde cagrilir
    async sync(i,def,owner,level,animate=true){
      let c=cities.get(i),changed=false;
      if(c&&c.pi!==owner-1){destroy(c);c=null;changed=true}
      if(owner&&!c){c=found(i,def,owner-1);changed=true}
      if(changed){planWonders();morph(!animate)}
      if(changed)buildWonders(animate).catch(e=>console.error(e));
      if(c)await setLevel(c,level,animate);
    },
    update(t){animateLife(t);waves.offset.set((t*.000012)%1,(t*.000019)%1);water.position.y=SEA+Math.sin(t/900)*.004},
    landY:LAND,
    cities,
  };
}
