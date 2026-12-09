// Terravia cekirdek oyun kurallari — DOM/Three'den tamamen bagimsiz (tarayici + Node/Cloudflare hakem sunucu).
// 32 kare (4 kose + kenar basina 7); 1.500K TL baslangic; 0 arsa, 1-4 ev, 5 otel (ilk turda en fazla 1 ev).
export const GROUPS = {
  China:{c:'#c8372d',n:'Çin',line:0, model:'house_asian_classic'},
  Japan:{c:'#e879a8',n:'Japonya',line:0, model:'house_modern_asia'},
  Egypt:{c:'#dd9a2b',n:'Mısır',line:1, model:'house_middle_east'},
  Italy:{c:'#3f9a55',n:'İtalya',line:1, model:'house_european_classic'},
  France:{c:'#35509e',n:'Fransa',line:2, model:'house_european_neo'},
  Turkey:{c:'#17a398',n:'Türkiye',line:2, model:'house_elite'},
  England:{c:'#7a4fb5',n:'İngiltere',line:3, model:'house_american_east'},
  USA:{c:'#4a9fd8',n:'ABD',line:3, model:'house_american_west'},
  Tourism:{c:'#f2772e',n:'Tatil Yeri'},
};
export const MAX_HOUSES=4, HOTEL_LEVEL=5, MAX_HAND_CARDS=3;
export const LEVEL_NAMES=['Boş arsa','1 Ev','2 Ev','3 Ev','4 Ev','Otel / Simge Yapı'];
export const RESORT_RENTS=[60,120,240,480];
export const RENT_MULT=1;
export const TOTAL_TILES=32, LINE=8, ISLAND=8, FESTIVAL=16, AIRPORT=24, TOURISM_WIN=4, START_BONUS=200, START_CASH=1500, TAX_RATE=0.10, BAIL_COST=100, BUYOUT_MULT=1.5;
export const RAID_STEAL_PER_UNIT=1, RAID_MAX_SQUAD=6, RAID_COOLDOWN_TURNS=1, RAID_MAX_DEFENSE_CLICKS=3, RAID_DEFENSE_STEP=0.08, RAID_MAX_DEFENSE_BONUS=0.24;
export const formatK=n=>Math.round(n).toLocaleString('tr-TR')+'K ₺';

const C=(name,group,land,house,baseRent,rentStep)=>{
  const rents=[0,1,2,3,4,5].map(l=>baseRent+l*rentStep);
  return {name,type:'City',group,land,house,lm:house,baseRent,rentStep,rent:rents[0],rents};
};
const S=(name)=>({name,type:'SpecialCity',group:'Tourism',land:200,house:0,lm:0,baseRent:RESORT_RENTS[0],rentStep:0,rent:RESORT_RENTS[0],rents:RESORT_RENTS});
const T=(name,type)=>({name,type,group:null,land:0,house:0,lm:0,baseRent:0,rentStep:0,rent:0,rents:null});
export const TILE_DEFS=[
  // Kenar 0 (0..7 — sol kenar, alttan yukari; ev/otel = 100K)
  T('Başlangıç','Start'),
  C("Xi'an",'China',60,100,15,35),
  C('Şanghay','China',60,100,15,40),
  C('Pekin','China',80,100,20,45),
  S('Bali'),
  C('Kyoto','Japan',100,100,25,50),
  T('Şans Kartı','Chance'),
  C('Tokyo','Japan',120,100,30,55),
  // Kenar 1 (8..15 — ust kenar, soldan saga; ev/otel = 150K)
  T('Kayıp Ada','IslandPrison'),
  C('Luksor','Egypt',140,150,35,65),
  T('Şans Kartı','Chance'),
  C('Gize','Egypt',160,150,40,70),
  S('Santorini'),
  C('Pisa','Italy',180,150,45,75),
  C('Venedik','Italy',180,150,45,75),
  C('Roma','Italy',200,150,50,85),
  // Kenar 2 (16..23 — sag kenar, ustten asagi; ev/otel = 200K)
  T('Dünya Festivali','WorldChampionship'),
  C('Mont Saint-Michel','France',220,200,55,95),
  C('Paris','France',240,200,60,105),
  S('Antalya'),
  C('Efes','Turkey',260,200,65,115),
  T('Şans Kartı','Chance'),
  C('Kapadokya','Turkey',260,200,65,115),
  C('İstanbul','Turkey',280,200,70,125),
  // Kenar 3 (24..31 — alt kenar, sagdan sola; ev/otel = 250K)
  T('Havalimanı','Airport'),
  C('Salisbury','England',300,250,80,140),
  T('Şans Kartı','Chance'),
  C('Londra','England',320,250,85,150),
  S('Maldivler'),
  C('San Francisco','USA',350,250,95,165),
  T('Vergi Dairesi','TaxOffice'),
  C('New York','USA',400,250,110,185),
];

export const CHANCE_CARDS=[
  // ANLIK KARTLAR (zorunlu, aninda uygulanir)
  {id:1,holdable:false,title:'Piyango İkramiyesi',desc:'Şans oyunundan 100K ₺ kazandın!',act:'reward',value:100},
  {id:2,holdable:false,title:'Borsa Rallisi',desc:'Hisselerin değer kazandı, 150K ₺ kâr payı aldın!',act:'reward',value:150},
  {id:3,holdable:false,title:'Trafik Cezası',desc:'Hız sınırını aştın, 50K ₺ ceza öde.',act:'penalty',value:50},
  {id:4,holdable:false,title:'Lüks Restoran Faturası',desc:'Arkadaşlarına ziyafet çektin, 75K ₺ öde.',act:'penalty',value:75},
  {id:5,holdable:false,title:'Emlak Bakım Masrafı',desc:'Her ev için 25K ₺, her otel için 60K ₺ bakım masrafı öde.',act:'maintenance',perHouse:25,perHotel:60},
  {id:6,holdable:false,title:'Tura Baştan Başla',desc:'Başlangıç noktasına git ve 200K ₺ tur maaşı al!',act:'start'},
  {id:7,holdable:false,title:'Zorunlu Tatil',desc:'Yoruldun! Kayıp Adaya 3 tur dinlenmeye gidiyorsun.',act:'island'},
  {id:8,holdable:false,title:'VIP Uçuş Bileti',desc:'Doğrudan Havalimanına (Kare 24) gidiyorsun!',act:'airport'},
  // SAKLANABİLİR KARTLAR (elde tutulur, en fazla 3 kart)
  {id:9,holdable:true,key:'rent_shield',trigger:'reactive',icon:'🛡️',title:'Kira Muafiyeti',shortTitle:'Kira Kalkanı',desc:'Rakip mülküne bastığında kirayı ödemeden geç (tek kullanımlık).'},
  {id:10,holdable:true,key:'island_escape',trigger:'reactive',icon:'⛵',title:'Ada Çıkış Kartı',shortTitle:'Ada Çıkışı',desc:'Kayıp Adadan kefalet ödemeden hemen çık (tek kullanımlık).'},
  {id:11,holdable:true,key:'tax_waiver',trigger:'reactive',icon:'🧾',title:'Vergi Muafiyeti',shortTitle:'Vergi Muaf',desc:'Vergi Dairesinde %10 servet vergisinden tamamen muaf ol (tek kullanımlık).'},
  {id:12,holdable:true,key:'rent_double',trigger:'proactive',icon:'⚡',title:'Kira 2× Kartı',shortTitle:'Kira 2×',desc:'Kendi turunda seçtiğin mülkünün bir sonraki rakip kirasını 2 katına çıkar!'},
  {id:13,holdable:true,key:'free_house',trigger:'proactive',icon:'🏠',title:'Bedava 1 Ev',shortTitle:'Bedava Ev',desc:'Kendi turunda uygun bir şehrine ücretsiz +1 ev (veya otel) dik!'},
  {id:14,holdable:true,key:'free_flight',trigger:'proactive',icon:'✈️',title:'Serbest Uçuş Kartı',shortTitle:'Serbest Uçuş',desc:'Zar atmak yerine dilediğin uygun kareye doğrudan uç!'},
];
export const HOLDABLE_CARD_MAP=Object.fromEntries(CHANCE_CARDS.filter(c=>c.holdable).map(c=>[c.key,c]));

export const TEAMS={
  A:{id:'A',name:'A Takımı',short:'A',color:'#d6452a'},
  B:{id:'B',name:'B Takımı',short:'B',color:'#2463a8'},
};
export function ownerKey(board,ownerId){
  if(ownerId===null||ownerId===undefined)return null;
  if(board&&board.teamMode&&board.teams&&board.teams[ownerId])return board.teams[ownerId];
  return ownerId;
}
export function sameSide(board,idA,idB){
  if(idA===null||idA===undefined||idB===null||idB===undefined)return false;
  if(idA===idB)return true;
  if(board&&board.teamMode&&board.teams&&board.teams[idA]&&board.teams[idB])return board.teams[idA]===board.teams[idB];
  return false;
}
export function orderTeamPlayers(players){
  if(!Array.isArray(players)||players.length!==4)throw new Error('Takımlı 2v2 modunda tam 4 oyuncu olmalıdır.');
  const hasAny=players.some(p=>p.team==='A'||p.team==='B');
  const norm=players.map((p,i)=>({...p,team:hasAny?p.team:(i%2===0?'A':'B')}));
  const a=norm.filter(p=>p.team==='A'),b=norm.filter(p=>p.team==='B');
  if(a.length!==2||b.length!==2)throw new Error('Takımlı 2v2 modunda 2 A ve 2 B oyuncusu zorunludur.');
  return [a[0],b[0],a[1],b[1]];
}

export class Board{
  constructor(){this.tiles=TILE_DEFS.map((d,i)=>({...d,index:i,owner:null,level:0,festival:1,bonusMult:1}));this.teamMode=false;this.teams=null}
  setTeams(players){
    if(players&&players.some(p=>p.team==='A'||p.team==='B')){
      this.teamMode=true;
      this.teams=Object.fromEntries(players.map(p=>[p.id,p.team]));
    }else{
      this.teamMode=false;this.teams=null;
    }
  }
  tile(i){return this.tiles[((i%TOTAL_TILES)+TOTAL_TILES)%TOTAL_TILES]}
  byGroup(g){return this.tiles.filter(t=>t.group===g)}
  lineTiles(l){return this.tiles.slice(l*LINE,l*LINE+LINE)}
}
export const purchasable=t=>t.type==='City'||t.type==='SpecialCity';
export const isLandmark=t=>t.level===HOTEL_LEVEL;
// Otel (5) yalnizca bu kareye gelindiginde zaten 4 ev varsa yapilabilir; ilk tur (laps < 1) en fazla 1 ev.
export function maxBuildLevel(t,p=null){
  if(!t||t.type!=='City'||t.level>=HOTEL_LEVEL)return t?t.level:0;
  const baseMax=t.level===MAX_HOUSES?HOTEL_LEVEL:MAX_HOUSES;
  if(p&&(p.laps||0)<1)return Math.max(t.level,Math.min(baseMax,1));
  return baseMax;
}
export function invested(t){
  if(t.owner===null)return 0;
  let v=t.land+Math.min(MAX_HOUSES,t.level)*t.house;
  if(t.level>=HOTEL_LEVEL)v+=t.lm;
  return v;
}
export const sellValue=t=>Math.round(invested(t)*0.5);
export const netWorth=(board,p)=>p.cash+board.tiles.filter(t=>t.owner===p.id).reduce((s,t)=>s+invested(t),0);
export const teamNetWorth=(board,players,team)=>players.filter(p=>p.team===team).reduce((s,p)=>s+netWorth(board,p),0);
export function calcTax(board,p){
  const cash=Math.max(0,Math.round(p?.cash||0));
  const propVal=board.tiles.filter(t=>t.owner===p?.id).reduce((s,t)=>s+invested(t),0);
  const wealth=cash+propVal;
  const tax=Math.round(wealth*TAX_RATE);
  return {tax,cash,propVal,wealth};
}

/* ---- Turkce ek uyumu ---- */
const trSonUnlu=ad=>(String(ad||'').toLocaleLowerCase('tr').match(/[aeıioöuü]/g)||['e']).pop();
const trUnluBit=ad=>'aeıioöuü'.includes(String(ad||'').slice(-1).toLocaleLowerCase('tr'));
const trSertBit=ad=>'fstkçşhp'.includes(String(ad||'').slice(-1).toLocaleLowerCase('tr'));
export function trBelirtme(ad){const v=trSonUnlu(ad),ek='aı'.includes(v)?'ı':'ei'.includes(v)?'i':'ou'.includes(v)?'u':'ü';return `${ad}'${trUnluBit(ad)?'y':''}${ek}`}
export function trIyelik(ad){const v=trSonUnlu(ad),ek='aı'.includes(v)?'ın':'ei'.includes(v)?'in':'ou'.includes(v)?'un':'ün';return `${ad}'${trUnluBit(ad)?'n':''}${ek}`}
export function trAyrilma(ad){const v=trSonUnlu(ad),c=trSertBit(ad)?'t':'d',ek='aıou'.includes(v)?'a':'e';return `${ad}'${c}${ek}n`}
export function trYonelme(ad){const v=trSonUnlu(ad),ek='aıou'.includes(v)?'a':'e';return `${ad}'${trUnluBit(ad)?'y':''}${ek}`}
export function trBulunma(ad){const v=trSonUnlu(ad),c=trSertBit(ad)?'t':'d',ek='aıou'.includes(v)?'a':'e';return `${ad}'${c}${ek}`}
export function isMonopoly(board,g){
  if(!g)return false;const ts=board.byGroup(g);
  if(!ts.length||!ts.every(t=>t.owner!==null))return false;
  const k0=ownerKey(board,ts[0].owner);
  return ts.every(t=>ownerKey(board,t.owner)===k0);
}
export function rentAtLevel(t,lv,mono=false,festival=1){
  if(!t)return 0;
  if(t.group==='Tourism'){
    const idx=Math.max(0,Math.min(RESORT_RENTS.length-1,(lv|0)-1));
    return Math.round(RESORT_RENTS[idx]*festival*RENT_MULT);
  }
  const idx=Math.max(0,Math.min(HOTEL_LEVEL,lv|0));
  const base=Array.isArray(t.rents)?t.rents[idx]:t.rent;
  const mult=(idx===0&&mono)?2:1; // Monopoly kurali: tekel yalniz bos arsa kirasini 2x yapar
  return Math.round(base*mult*festival*RENT_MULT);
}
export function calcRent(board,t){
  if(t.owner===null)return 0;
  const bonus=(t.bonusMult&&t.bonusMult>1)?t.bonusMult:1;
  if(t.group==='Tourism'){
    const k=ownerKey(board,t.owner);
    const n=board.byGroup('Tourism').filter(x=>x.owner!==null&&ownerKey(board,x.owner)===k).length;
    return rentAtLevel(t,n,false,t.festival*bonus);
  }
  return rentAtLevel(t,t.level,isMonopoly(board,t.group),t.festival*bonus);
}
export const flightPassesStart=idx=>idx>=0&&idx<AIRPORT;
export const flightPassesStartFrom=(fromPos,toIdx)=>fromPos>0&&(toIdx===0||(toIdx>0&&toIdx<fromPos));
export function flightOptions(board,p,fromPos=AIRPORT){
  return board.tiles.filter(t=>
    (t.type==='Start'&&fromPos>0)
    ||(purchasable(t)&&t.owner===null)
    ||(t.type==='City'&&t.owner===p.id&&t.level<maxBuildLevel(t,p))
  );
}
export function activeFestivalTile(board){
  if(!board||!Array.isArray(board.tiles))return null;
  return board.tiles.find(t=>t.owner!==null&&(t.festival||1)>1)||null;
}
export function eligibleFreeHouseCities(board,p){
  if(!p||p.bankrupt)return [];
  return board.tiles.filter(t=>
    t.type==='City'&&t.owner===p.id&&!isLandmark(t)&&t.level<maxBuildLevel(t,p)
  );
}
export function eligibleRentDoubleCities(board,p){
  if(!p||p.bankrupt)return [];
  return board.tiles.filter(t=>
    purchasable(t)&&t.owner===p.id&&((t.bonusMult||1)<2)
  );
}
export const buyoutCost=t=>Math.round(invested(t)*BUYOUT_MULT);
// Tatil yerleri (SpecialCity) devralinamaz!
export const canBuyout=(t,buyer,cash,board=null)=>!!t&&t.type==='City'&&t.owner!==null&&t.owner!==buyer&&!(board&&sameSide(board,t.owner,buyer))&&!isLandmark(t)&&cash>=buyoutCost(t);
export function upgradeCost(t,target){let c=0;for(let l=t.level+1;l<=target;l++)c+=(l===HOTEL_LEVEL)?t.lm:t.house;return c}

/* ---- Yatirimci Para Calma Saldirisi (DOM/Three bagimsiz hakem kurallari) ---- */
export function canRaid(engine,attackerIdx,targetIdx,{skipCooldownCheck=false}={}){
  if(!engine||engine.over||engine.aborted)return {ok:false,code:'NOT_PLAYING',message:'Oyun aktif değil.'};
  if(engine.raidsEnabled===false)return {ok:false,code:'RAIDS_DISABLED',message:'Yatırımcılar kapalı.'};
  if(!Number.isInteger(attackerIdx)||!Number.isInteger(targetIdx))return {ok:false,code:'INVALID_TARGET',message:'Geçersiz oyuncu.'};
  const a=engine.players[attackerIdx],b=engine.players[targetIdx];
  if(!a||!b||attackerIdx===targetIdx)return {ok:false,code:'INVALID_TARGET',message:'Geçersiz hedef.'};
  if(a.bankrupt||b.bankrupt)return {ok:false,code:'BANKRUPT',message:'İflas eden oyuncuya saldırılamaz.'};
  if(sameSide(engine.board,a.id,b.id))return {ok:false,code:'ALLY_TARGET',message:'Takım arkadaşına saldırılamaz.'};
  if((b.cash||0)<RAID_STEAL_PER_UNIT)return {ok:false,code:'NO_CASH',message:'Hedefin kasasında çalınacak nakit yok.'};
  if(!skipCooldownCheck&&((a.lastRaidTurn||0)>engine.turn-RAID_COOLDOWN_TURNS)){
    return {ok:false,code:'COOLDOWN',message:'Her turda en fazla 1 kez saldırı düzenlenebilir.'};
  }
  return {ok:true};
}
export function resolveRaid(engine,attackerIdx,targetIdx,{attackerCount=5,defenderCount=5,defenseBonus=0,rngFn=Math.random,skipCooldownCheck=false}={}){
  const chk=canRaid(engine,attackerIdx,targetIdx,{skipCooldownCheck});
  if(!chk.ok)return chk;
  const a=engine.players[attackerIdx],b=engine.players[targetIdx];
  const nAtk=Math.max(1,Math.min(RAID_MAX_SQUAD,Math.floor(Number(attackerCount)||1)));
  const nDef=Math.max(0,Math.floor(Number(defenderCount)||0));
  const defB=Math.max(0,Math.min(RAID_MAX_DEFENSE_BONUS,Number(defenseBonus)||0));
  // Dengeli gecis olasiligi: esit ekipte ~%50, ekip farki +/-%6, aktif domates savunmasi en fazla -%24
  const passProb=Math.max(0.12,Math.min(0.85,0.50+0.06*(nAtk-nDef)-defB));
  const maxUnits=Math.min(nAtk,Math.floor((b.cash||0)/RAID_STEAL_PER_UNIT));
  const outcomes=[];
  let passed=0;
  for(let i=0;i<nAtk;i++){
    const win=passed<maxUnits&&(rngFn()<passProb);
    outcomes.push(win);
    if(win)passed++;
  }
  const stolen=Math.min(b.cash||0,passed*RAID_STEAL_PER_UNIT);
  b.cash=Math.max(0,(b.cash||0)-stolen);
  a.cash=(a.cash||0)+stolen;
  a.lastRaidTurn=engine.turn;
  return {ok:true,attackerIdx,targetIdx,attackerCount:nAtk,defenderCount:nDef,outcomes,stolen,passProb,turn:engine.turn};
}

/* ---- Bot (BotStrategy.cs + zorluk seviyeleri: easy | normal | hard) ---- */
const RESERVE=140;
function groupCounts(board,g,pid){
  const ts=board.byGroup(g);
  const myKey=ownerKey(board,pid);
  const rivalMap=new Map();
  let ally=0,mine=0,rival=0,free=0;
  for(const x of ts){
    if(x.owner===null){free++;continue}
    const k=ownerKey(board,x.owner);
    if(k===myKey){ally++;if(x.owner===pid)mine++}
    else{rival++;rivalMap.set(k,(rivalMap.get(k)||0)+1)}
  }
  let maxRival=0;for(const v of rivalMap.values())if(v>maxRival)maxRival=v;
  return {total:ts.length,mine,ally,partner:ally-mine,rival,maxRival,free};
}
export const Bot={
  shouldBuy(t,p,board=null,diff='normal'){
    if(diff==='easy'){
      if(p.cash-t.land<300)return false;
      return Math.random()<0.72;
    }
    if(diff==='hard'&&board){
      const gc=groupCounts(board,t.group,p.id);
      const completes=gc.ally===gc.total-1||(t.group==='Tourism'&&gc.ally>=TOURISM_WIN-1);
      const blocks=gc.maxRival>=gc.total-1||(t.group==='Tourism'&&gc.maxRival>=TOURISM_WIN-1);
      if((completes||blocks)&&p.cash-t.land>=40)return true;
      return p.cash-t.land>=80;
    }
    if(board&&t.group){
      const gc=groupCounts(board,t.group,p.id);
      if((gc.ally===gc.total-1||(t.group==='Tourism'&&gc.ally>=TOURISM_WIN-1))&&p.cash-t.land>=50)return true;
    }
    return p.cash-t.land>=RESERVE;
  },
  shouldBuyout(t,p,board,diff='normal'){
    if(!canBuyout(t,p.id,p.cash,board))return false;
    const cost=buyoutCost(t);
    if(diff==='easy'){
      return p.cash-cost>=550&&Math.random()<0.3;
    }
    const g=board.byGroup(t.group);
    const allyCnt=g.filter(x=>x.owner!==null&&sameSide(board,x.owner,p.id)).length;
    const ownerCnt=g.filter(x=>x.owner!==null&&sameSide(board,x.owner,t.owner)).length;
    if(diff==='hard'){
      const completesMine=allyCnt===g.length-1;
      const breaksMono=ownerCnt===g.length;
      if((completesMine||breaksMono)&&p.cash-cost>=80)return true;
      if(p.cash-cost<180)return false;
      return ownerCnt>=2||allyCnt>0;
    }
    if(p.cash-cost<RESERVE)return false;
    if(ownerCnt>=2)return true;
    return allyCnt>0;
  },
  buildLevel(t,p,board=null,diff='normal'){
    if(isLandmark(t))return HOTEL_LEVEL;
    const maxLv=maxBuildLevel(t,p);
    if(maxLv<=t.level)return t.level;
    if(diff==='easy'){
      if(t.level>=3)return t.level;
      if(p.cash-t.house>=340&&Math.random()<0.55)return Math.min(maxLv,t.level+1);
      return t.level;
    }
    if(diff==='hard'){
      const mono=board&&isMonopoly(board,t.group);
      const res=mono?100:160;
      let target=t.level;
      for(let l=t.level+1;l<=maxLv;l++){
        if(p.cash-upgradeCost(t,l)>=res)target=l;
      }
      return target;
    }
    if(t.level===MAX_HOUSES&&maxLv===HOTEL_LEVEL&&p.cash-t.lm>=RESERVE)return HOTEL_LEVEL;
    let target=t.level;
    for(let l=t.level+1;l<=Math.min(maxLv,t.level+2);l++){
      if(p.cash-upgradeCost(t,l)>=RESERVE)target=l;
    }
    return target;
  },
  festivalTile(board,p,diff='normal'){
    const mine=board.tiles.filter(t=>t.owner===p.id&&purchasable(t));
    if(!mine.length)return null;
    if(diff==='easy')return mine[Math.floor(Math.random()*mine.length)];
    const cur=activeFestivalTile(board);
    const curIsMine=!!(cur&&cur.owner===p.id);
    const curIsRival=!!(cur&&cur.owner!==null&&!sameSide(board,cur.owner,p.id));
    const curRent=cur?calcRent(board,cur):0;
    const baseRent=t=>{
      const f=Math.max(1,t.festival||1);
      return calcRent(board,t)/f;
    };
    const score=t=>{
      const br=baseRent(t);
      if(curIsMine&&cur.index===t.index){
        // Ayni sehir ustunde katlama (2->4->8) veya 8x'i koruma
        const nextF=Math.min(8,t.festival*2);
        return br*nextF;
      }
      // Baska sehire tasima: yeni sehir 2x olur, eski festival silinir
      let val=br*2;
      if(curIsMine){
        // Kendi mevcut festivalini kaybetme bedeli (yalniz daha yuksekse tasi)
        val-=(curRent-baseRent(cur));
      }else if(curIsRival){
        // Rakibin yuksek kirali festivalini bozmak ek deger saglar
        val+=curRent*(diff==='hard'?0.65:0.40);
      }
      return val;
    };
    return [...mine].sort((a,b)=>score(b)-score(a))[0]||mine[0];
  },
  flightTile(board,p,opts,diff='normal',fromPos=AIRPORT){
    if(!opts.length)return 0;
    if(diff==='easy')return opts[Math.floor(Math.random()*opts.length)].index;
    const effCash=t=>p.cash+(flightPassesStartFrom(fromPos,t.index)?START_BONUS:0);
    if(diff==='hard'){
      const score=t=>{
        if(t.type==='Start')return p.cash<220?340:60;
        let s=t.land+(flightPassesStartFrom(fromPos,t.index)?90:0);
        const cash=effCash(t);
        const gc=groupCounts(board,t.group,p.id);
        if(t.owner===null){
          if(gc.ally===gc.total-1)s+=1000;
          else if(gc.ally>0)s+=320;
          if(gc.maxRival>=gc.total-1)s+=550;
          if(t.group==='Tourism'&&gc.ally>=TOURISM_WIN-2)s+=600;
          if(cash<t.land)s-=900;
        }else if(t.owner===p.id&&!isLandmark(t)&&t.group!=='Tourism'){
          const nextCost=upgradeCost(t,t.level+1);
          s+=(t.level===MAX_HOUSES?520:(isMonopoly(board,t.group)?360:220));
          if(cash<nextCost)s-=600;
        }
        return s;
      };
      return [...opts].sort((a,b)=>score(b)-score(a))[0].index;
    }
    const normalScore=t=>{
      if(t.type==='Start')return p.cash<180?260:40;
      const cash=effCash(t);
      const passBonus=flightPassesStartFrom(fromPos,t.index)?60:0;
      if(t.owner===null){
        const gc=groupCounts(board,t.group,p.id);
        return t.land+passBonus+(gc.ally===gc.total-1?600:gc.ally>0?180:0)-(cash<t.land?700:0);
      }
      if(t.owner===p.id&&!isLandmark(t)&&t.group!=='Tourism'){
        return 200+t.land+passBonus+(t.level===MAX_HOUSES?220:0)-(cash<upgradeCost(t,t.level+1)?400:0);
      }
      return passBonus;
    };
    return [...opts].sort((a,b)=>normalScore(b)-normalScore(a))[0].index;
  },
  shouldPayBail(board,p,diff='normal'){
    if(p.cash<BAIL_COST)return false;
    if(diff==='easy')return false;
    const freeLeft=board.tiles.filter(t=>purchasable(t)&&t.owner===null).length;
    if(diff==='hard')return freeLeft>=6&&p.cash>=260;
    return p.cash>320&&freeLeft>=4;
  },
  shouldUseIslandEscape(board,p,diff='normal'){
    const freeLeft=board.tiles.filter(t=>purchasable(t)&&t.owner===null).length;
    if(diff==='easy')return Math.random()<0.75;
    return freeLeft>=2||p.cash<300||(p.cards&&p.cards.length>=MAX_HAND_CARDS);
  },
  shouldUseRentShield(board,p,t,rent,diff='normal'){
    if(rent<=0)return false;
    if(p.cash<rent)return true;
    if(diff==='easy')return rent>=100||rent>=p.cash*0.35;
    if(diff==='hard')return rent>=160||rent>=p.cash*0.28||p.cash-rent<160;
    return rent>=130||rent>=p.cash*0.32;
  },
  shouldUseTaxWaiver(board,p,tax,diff='normal'){
    if(tax<=0)return false;
    if(p.cash<tax)return true;
    if(diff==='easy')return tax>=120;
    if(diff==='hard')return tax>=170||p.cash-tax<180;
    return tax>=150||tax>=p.cash*0.3;
  },
  pickProactiveCard(board,p,diff='normal'){
    if(!p.cards||!p.cards.length)return null;
    const fh=p.cards.find(c=>c.key==='free_house');
    if(fh){
      const elig=eligibleFreeHouseCities(board,p);
      if(elig.length){
        const best=[...elig].sort((a,b)=>((b.level===MAX_HOUSES?400:0)+(b.rentStep||0)*3+b.land)-((a.level===MAX_HOUSES?400:0)+(a.rentStep||0)*3+a.land))[0];
        return {cardUid:fh.uid,tileIndex:best.index};
      }
    }
    const rd=p.cards.find(c=>c.key==='rent_double');
    if(rd){
      const elig=eligibleRentDoubleCities(board,p);
      if(elig.length){
        const best=[...elig].sort((a,b)=>calcRent(board,b)-calcRent(board,a))[0];
        const r=calcRent(board,best);
        if(r>=120||p.cards.length>=MAX_HAND_CARDS||(diff==='easy'&&r>=60)){
          return {cardUid:rd.uid,tileIndex:best.index};
        }
      }
    }
    const ff=p.cards.find(c=>c.key==='free_flight');
    if(ff){
      const opts=flightOptions(board,p,p.pos);
      if(opts.length){
        const hasGreat=opts.some(t=>{
          if(t.owner===null&&t.group){
            const gc=groupCounts(board,t.group,p.id);
            const eff=p.cash+(flightPassesStartFrom(p.pos,t.index)?START_BONUS:0);
            return eff>=t.land&&(gc.ally===gc.total-1||gc.maxRival>=gc.total-1||(t.group==='Tourism'&&gc.ally>=TOURISM_WIN-2));
          }
          return t.owner===p.id&&t.level===MAX_HOUSES&&p.cash>=t.lm;
        });
        if(hasGreat||p.cards.length>=MAX_HAND_CARDS||(diff==='easy'&&Math.random()<0.4)){
          return {cardUid:ff.uid,tileIndex:null};
        }
      }
    }
    return null;
  },
  pickSellTile(board,p,diff='normal'){
    const mine=board.tiles.filter(t=>t.owner===p.id&&purchasable(t));
    if(!mine.length)return null;
    if(diff==='easy')return mine[Math.floor(Math.random()*mine.length)];
    // Once tekel olmayan ve dusuk getirili mulkleri sat
    return [...mine].sort((a,b)=>{
      const ma=isMonopoly(board,a.group)?1:0,mb=isMonopoly(board,b.group)?1:0;
      if(ma!==mb)return ma-mb;
      if(diff==='hard')return calcRent(board,a)-calcRent(board,b);
      return invested(a)-invested(b);
    })[0];
  },
  pickRaidTarget(engine,attackerIdx,diff='normal'){
    if(!engine||engine.raidsEnabled===false||engine.over)return -1;
    const prob=diff==='easy'?0.14:(diff==='hard'?0.32:0.22);
    if(Math.random()>=prob)return -1;
    const cands=[];
    for(let i=0;i<engine.players.length;i++){
      if(canRaid(engine,attackerIdx,i).ok&&(engine.players[i].cash||0)>=10){
        cands.push({i,cash:engine.players[i].cash||0});
      }
    }
    if(!cands.length)return -1;
    cands.sort((a,b)=>b.cash-a.cash);
    return cands[0].i;
  },
};

/* ---- Zafer (VictoryChecker.cs) ---- */
export const teamMonopolyCount=(board,team)=>Object.keys(GROUPS).filter(g=>g!=='Tourism').filter(g=>{
  const ts=board.byGroup(g);
  return ts.length&&ts.every(t=>t.owner!==null&&ownerKey(board,t.owner)===team);
}).length;
export const MONOPOLY_COUNT=(board,id)=>{
  const k=ownerKey(board,id);
  return Object.keys(GROUPS).filter(g=>g!=='Tourism').filter(g=>{
    const ts=board.byGroup(g);
    return ts.length&&ts.every(t=>t.owner!==null&&ownerKey(board,t.owner)===k);
  }).length;
};
export function checkVictory(board,activeIds){
  if(!activeIds.length)return{over:false};
  if(board&&board.teamMode&&board.teams){
    const activeTeams=[...new Set(activeIds.map(id=>board.teams[id]).filter(Boolean))];
    const repOf=tm=>activeIds.find(id=>board.teams[id]===tm)??activeIds[0];
    if(activeTeams.length===1){
      const tm=activeTeams[0],tName=TEAMS[tm]?.name||tm;
      return {over:true,winner:repOf(tm),winnerTeam:tm,type:'BankruptVictory',reason:`${tName} kazandı! Rakip takımın iki oyuncusu da iflas etti!`};
    }
    for(const tm of activeTeams){
      const tName=TEAMS[tm]?.name||tm;
      for(let l=0;l<4;l++){
        const cs=board.lineTiles(l).filter(purchasable);
        if(cs.length&&cs.every(t=>t.owner!==null&&board.teams[t.owner]===tm))
          return {over:true,winner:repOf(tm),winnerTeam:tm,type:'LineVictory',reason:`${tName}, ${l+1}. Hattaki tüm şehirleri birlikte ele geçirdi (Hat Zaferi)!`};
      }
      const tr=board.byGroup('Tourism');
      if(tr.filter(t=>t.owner!==null&&board.teams[t.owner]===tm).length>=TOURISM_WIN)
        return {over:true,winner:repOf(tm),winnerTeam:tm,type:'TourismVictory',reason:`${tName}, ${TOURISM_WIN} tatil yerini birlikte ele geçirdi (Turizm Zaferi)!`};
      if(teamMonopolyCount(board,tm)>=3)
        return {over:true,winner:repOf(tm),winnerTeam:tm,type:'TripleMonopolyVictory',reason:`${tName}, 3 farklı renk grubunda birlikte tekel kurdu (Üçlü Tekel Zaferi)!`};
    }
    return {over:false};
  }
  if(activeIds.length===1)return{over:true,winner:activeIds[0],type:'BankruptVictory',reason:'Tüm rakipler iflas etti!'};
  for(const id of activeIds){
    for(let l=0;l<4;l++){
      const cs=board.lineTiles(l).filter(purchasable);
      if(cs.length&&cs.every(t=>t.owner===id))return{over:true,winner:id,type:'LineVictory',reason:`${l+1}. Hattaki tüm şehirleri ele geçirdi (Hat Zaferi)!`};
    }
    const tr=board.byGroup('Tourism');
    if(tr.filter(t=>t.owner===id).length>=TOURISM_WIN)return{over:true,winner:id,type:'TourismVictory',reason:`${TOURISM_WIN} tatil yerini ele geçirdi (Turizm Zaferi)!`};
    const mono=Object.keys(GROUPS).filter(g=>g!=='Tourism').filter(g=>{const ts=board.byGroup(g);return ts.length&&ts.every(t=>t.owner===id)}).length;
    if(mono>=3)return{over:true,winner:id,type:'TripleMonopolyVictory',reason:'3 farklı renk grubunda tekel kurdu (Üçlü Tekel Zaferi)!'};
  }
  return{over:false};
}

const rnd=n=>1+Math.floor(Math.random()*n);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

export const PROFESSIONS=[
  {name:'Yazılım Mühendisi',salary:3500,expenses:2200,savings:1000},
  {name:'Doktor',salary:6000,expenses:4200,savings:1500},
  {name:'Öğretmen',salary:2000,expenses:1300,savings:500},
  {name:'Tır Şoförü',salary:2400,expenses:1500,savings:600},
  {name:'Avukat',salary:4500,expenses:3000,savings:1200},
];
export const net=c=>c.salary+c.passive-c.expenses;
export class Engine{
  constructor(players,hooks={},mode='classic',opts={}){
    this.mode=mode; // classic | cashflow | hybrid (GameMode.cs)
    this.difficulty=opts.difficulty||'normal'; // easy | normal | hard
    this.maxTurns=opts.maxTurns?Number(opts.maxTurns):null;
    this.teamMode=!!opts.teamMode;
    this.raidsEnabled=opts.raidsEnabled!==false;
    this.board=new Board();
    const list=this.teamMode?orderTeamPlayers(players):players;
    this.players=list.map((p,i)=>({
      id:i+1,cash:START_CASH,pos:0,inIsland:false,islandTurns:0,ticket:false,bankrupt:false,isBot:false,
      laps:0,cards:[],lastRaidTurn:0,
      ...p,team:this.teamMode?p.team:null
    }));
    if(this.teamMode)this.board.setTeams(this.players);
    if(mode!=='classic')this.players.forEach(p=>{const pr=PROFESSIONS[p.id%PROFESSIONS.length];
      p.cashflow={profession:pr.name,salary:pr.salary,expenses:pr.expenses,passive:0};p.cash=pr.savings+Math.floor(START_CASH/2)});
    this.cur=0;this.turn=1;this.over=false;this.aborted=false;this.victory=null;this.consec=0;
    this.cardUidSeq=1;
    this.deck=shuffle([...CHANCE_CARDS]);this.deckIdx=0;
    const d=()=>{};const a=async()=>{};
    this.h={log:d,changed:d,event:a,move:a,teleport:a,bankrupt:a,passedStart:a,
      rollDice:async()=>[rnd(6),rnd(6)],buy:async()=>true,upgrade:async(p,t)=>t.level,buyout:async()=>false,
      flight:async(p,opts)=>opts[0].index,
      festivalPick:async(p,owned)=>owned[0]||null,
      islandChoice:async()=>'roll',
      sellToCover:async()=>null,
      useCardPrompt:async()=>false,
      botRaid:null,
      ...hooks};
  }
  get player(){return this.players[this.cur]}
  get active(){return this.players.filter(p=>!p.bankrupt)}
  get activeTeams(){return this.teamMode?[...new Set(this.active.map(p=>p.team).filter(Boolean))]:[]}
  byId(id){return this.players.find(p=>p.id===id)}
  teammateOf(p){return this.teamMode&&p?.team?this.players.find(o=>o.id!==p.id&&o.team===p.team)||null:null}
  isTeammate(a,b){return !!(this.teamMode&&a&&b&&a.id!==b.id&&a.team&&a.team===b.team)}
  owned(p){return this.board.tiles.filter(t=>t.owner===p.id)}
  teamOwned(tm){return this.board.tiles.filter(t=>t.owner!==null&&ownerKey(this.board,t.owner)===tm)}
  log(m){this.h.log(m)}
  modify(p,amt){p.cash+=amt;if(p.cash<0){p.cash=0;p.bankrupt=true}}
  draw(){if(this.deckIdx>=this.deck.length){shuffle(this.deck);this.deckIdx=0}return this.deck[this.deckIdx++]}

  removeCard(p,uid){
    if(!p||!Array.isArray(p.cards))return null;
    const i=p.cards.findIndex(c=>c.uid===uid);
    if(i<0)return null;
    return p.cards.splice(i,1)[0];
  }
  markPassedStart(p){
    p.laps=(p.laps||0)+1;
  }

  exportState(){
    return {
      mode:this.mode,
      teamMode:this.teamMode,
      difficulty:this.difficulty,
      maxTurns:this.maxTurns,
      cur:this.cur,
      turn:this.turn,
      consec:this.consec,
      cardUidSeq:this.cardUidSeq,
      deck:this.deck.map(c=>c.id),
      deckIdx:this.deckIdx,
      players:this.players.map(p=>({
        id:p.id,name:p.name,color:p.color,tex:p.tex,isBot:p.isBot,origIsBot:p.origIsBot,team:p.team||null,
        cash:p.cash,pos:p.pos,inIsland:p.inIsland,islandTurns:p.islandTurns,
        ticket:p.ticket,bankrupt:p.bankrupt,laps:p.laps||0,lastRaidTurn:p.lastRaidTurn||0,
        cards:(p.cards||[]).map(c=>({uid:c.uid,id:c.id,key:c.key,trigger:c.trigger,icon:c.icon,title:c.title,shortTitle:c.shortTitle,desc:c.desc})),
        cashflow:p.cashflow||null,
      })),
      tiles:this.board.tiles.map(t=>({owner:t.owner,level:t.level,festival:t.festival,bonusMult:t.bonusMult||1})),
    };
  }
  importState(s){
    if(!s)return;
    this.mode=s.mode||'classic';
    this.teamMode=!!s.teamMode;
    this.difficulty=s.difficulty||'normal';
    this.maxTurns=s.maxTurns?Number(s.maxTurns):null;
    this.cur=Math.max(0,Math.min(this.players.length-1,s.cur||0));
    this.turn=Math.max(1,s.turn||1);
    this.consec=s.consec||0;
    this.cardUidSeq=Math.max(1,Number(s.cardUidSeq)||1);
    this.over=false;this.victory=null;
    if(Array.isArray(s.deck)&&s.deck.length===CHANCE_CARDS.length){
      const byId=Object.fromEntries(CHANCE_CARDS.map(c=>[c.id,c]));
      const rebuilt=s.deck.map(id=>byId[id]).filter(Boolean);
      if(rebuilt.length===CHANCE_CARDS.length){this.deck=rebuilt;this.deckIdx=s.deckIdx||0}
    }
    if(Array.isArray(s.players)){
      s.players.forEach((sp,i)=>{
        const p=this.players[i];if(!p)return;
        const cards=Array.isArray(sp.cards)?sp.cards.slice(0,MAX_HAND_CARDS).map(c=>{
          const def=HOLDABLE_CARD_MAP[c.key];
          return def?{uid:c.uid||this.cardUidSeq++,id:def.id,key:def.key,trigger:def.trigger,icon:def.icon,title:def.title,shortTitle:def.shortTitle,desc:def.desc}:null;
        }).filter(Boolean):[];
        Object.assign(p,{cash:Math.max(0,sp.cash??0),pos:sp.pos,inIsland:!!sp.inIsland,islandTurns:sp.islandTurns||0,
          ticket:!!sp.ticket,bankrupt:!!sp.bankrupt,laps:Math.max(0,sp.laps||0),lastRaidTurn:Math.max(0,sp.lastRaidTurn||0),cards,
          team:this.teamMode?(sp.team||p.team||null):null,cashflow:sp.cashflow||undefined});
      });
    }
    this.board.setTeams(this.teamMode?this.players:null);
    if(Array.isArray(s.tiles)&&s.tiles.length===this.board.tiles.length){
      s.tiles.forEach((st,i)=>{
        const t=this.board.tiles[i];if(!t)return;
        t.owner=st.owner??null;t.level=Math.max(0,Math.min(HOTEL_LEVEL,st.level||0));
        t.festival=t.owner!==null?Math.max(1,Math.min(8,st.festival||1)):1;
        t.bonusMult=st.bonusMult&&st.bonusMult>1?st.bonusMult:1;
      });
      // Eski kayitta birden cok festival varsa yalniz en yuksek carpanli tek kare kalsin
      const fests=this.board.tiles.filter(t=>t.festival>1);
      if(fests.length>1){
        fests.sort((a,b)=>b.festival-a.festival||a.index-b.index);
        for(let k=1;k<fests.length;k++)fests[k].festival=1;
      }
    }
  }

  /** Borc odeme ve gerekirse mulk satarak borcu kapatma akisi */
  async charge(p,amount,creditor=null){
    p._shortfall=0;
    if(p.cash>=amount){p.cash-=amount;return true}
    while(p.cash<amount){
      const mine=this.owned(p);
      if(!mine.length)break;
      const maxLiq=mine.reduce((s,t)=>s+sellValue(t),0);
      if(p.cash+maxLiq<amount)break; // tum mulkler satilsa bile borc kapanmiyor
      let tile=null;
      if(p.isBot){
        tile=Bot.pickSellTile(this.board,p,this.difficulty);
      }else{
        const idx=await this.h.sellToCover(p,amount-p.cash,creditor);
        if(idx!==null&&idx!==undefined)tile=this.board.tile(idx);
      }
      if(!tile||tile.owner!==p.id)break;
      const val=sellValue(tile);
      tile.owner=null;tile.level=0;tile.festival=1;tile.bonusMult=1;
      p.cash+=val;
      this.log(`🏚️ ${p.name}, borcunu ödemek için ${trBelirtme(tile.name)} ${formatK(val)} karşılığında sattı.`);
      this.h.changed();
      await this.ev(p,tile,'PropertySold',`${tile.name.toUpperCase()} SATILDI`,`${p.name}, borcunu kapatmak için ${trBelirtme(tile.name)} sattı.`,val,'Borç Satışı');
    }
    if(p.cash<amount){p._shortfall=amount-p.cash;p.cash=0;p.bankrupt=true;return false}
    p.cash-=amount;
    return true;
  }

  advance(){
    if(this.over||this.active.length<=1)return;
    if(this.teamMode&&this.activeTeams.length<=1)return;
    let guard=0;
    do{
      this.cur=(this.cur+1)%this.players.length;
      if(this.cur===0)this.turn++;
      if(++guard>this.players.length+1)break;
    }while(this.player.bankrupt);
  }
  checkVictory(){
    if(this.over)return;
    if(this.mode!=='classic'){
      const f=this.active.find(p=>p.cashflow&&p.cashflow.passive>=p.cashflow.expenses);
      if(f){
        this.over=true;
        if(this.teamMode&&f.team){
          const tName=TEAMS[f.team]?.name||f.team;
          this.victory={over:true,winner:f.id,winnerTeam:f.team,type:'FinancialFreedomVictory',reason:`${f.name} pasif gelirini (${formatK(f.cashflow.passive)}) giderlerinin (${formatK(f.cashflow.expenses)}) üzerine çıkardı ve ${tName} FİNANSAL ÖZGÜRLÜK ZAFERİ kazandı!`};
        }else{
          this.victory={over:true,winner:f.id,type:'FinancialFreedomVictory',reason:`${f.name} pasif gelirini (${formatK(f.cashflow.passive)}) toplam giderlerinin (${formatK(f.cashflow.expenses)}) üzerine çıkardı ve FİNANSAL ÖZGÜRLÜĞÜNE ULAŞTI!`};
        }
        this.log('🏆 '+this.victory.reason);return;
      }
    }
    const r=checkVictory(this.board,this.active.map(p=>p.id));
    if(r.over){
      this.over=true;this.victory=r;
      const winLabel=r.winnerTeam?(TEAMS[r.winnerTeam]?.name||r.winnerTeam):this.byId(r.winner).name;
      this.log(`🏆 OYUN BİTTİ! Kazanan: ${winLabel} — ${r.reason}`);return;
    }
    if(this.maxTurns&&this.turn>this.maxTurns&&this.active.length>0){
      if(this.teamMode){
        const teams=['A','B'].sort((ta,tb)=>{
          const na=teamNetWorth(this.board,this.players,ta),nb=teamNetWorth(this.board,this.players,tb);
          if(nb!==na)return nb-na;
          const ca=this.players.filter(p=>p.team===ta).reduce((s,p)=>s+p.cash,0);
          const cb=this.players.filter(p=>p.team===tb).reduce((s,p)=>s+p.cash,0);
          if(cb!==ca)return cb-ca;
          return this.teamOwned(tb).length-this.teamOwned(ta).length;
        });
        const wt=teams[0],nw=teamNetWorth(this.board,this.players,wt),tName=TEAMS[wt]?.name||wt;
        const rep=this.players.filter(p=>p.team===wt).sort((a,b)=>(a.bankrupt?1:0)-(b.bankrupt?1:0)||netWorth(this.board,b)-netWorth(this.board,a))[0];
        this.over=true;
        this.victory={over:true,winner:rep.id,winnerTeam:wt,type:'TurnLimitVictory',reason:`${this.maxTurns} tur tamamlandı! ${tName} en yüksek toplam takım servetiyle (${formatK(nw)}) kazandı!`};
        this.log(`🏆 OYUN BİTTİ! Kazanan: ${tName} — ${this.victory.reason}`);
      }else{
        const ranked=[...this.active].sort((a,b)=>netWorth(this.board,b)-netWorth(this.board,a)||b.cash-a.cash||this.owned(b).length-this.owned(a).length);
        const w=ranked[0],nw=netWorth(this.board,w);
        this.over=true;
        this.victory={over:true,winner:w.id,type:'TurnLimitVictory',reason:`${this.maxTurns} tur tamamlandı! En yüksek toplam servetle (${formatK(nw)}) kazandı!`};
        this.log(`🏆 OYUN BİTTİ! Kazanan: ${w.name} — ${this.victory.reason}`);
      }
    }
  }

  async executeProactiveCard(p,cardUid,tileIndex){
    if(this.aborted||this.over||p.bankrupt)return false;
    const card=(p.cards||[]).find(c=>c.uid===cardUid);
    if(!card||card.trigger!=='proactive')return false;
    if(card.key==='free_house'){
      const elig=eligibleFreeHouseCities(this.board,p);
      const t=elig.find(x=>x.index===tileIndex);
      if(!t)return false;
      this.removeCard(p,cardUid);
      t.level=Math.min(maxBuildLevel(t,p),t.level+1);
      this.h.changed();
      this.log(`🏠 ${p.name}, Bedava 1 Ev kartıyla ${t.name} üzerine ${LEVEL_NAMES[t.level]} dikti!`);
      await this.ev(p,t,'UpgradeBuilt',`BEDAVA EV · ${t.name.toUpperCase()}`,`${p.name}, Bedava 1 Ev kartıyla ${t.name} üzerine ücretsiz ${LEVEL_NAMES[t.level]} inşa etti!`,0,'Bedava 1 Ev');
      return false;
    }
    if(card.key==='rent_double'){
      const elig=eligibleRentDoubleCities(this.board,p);
      const t=elig.find(x=>x.index===tileIndex);
      if(!t)return false;
      this.removeCard(p,cardUid);
      t.bonusMult=2;
      this.h.changed();
      this.log(`⚡ ${p.name}, Kira 2× kartını ${t.name} üzerine uyguladı (bir sonraki rakip kirası 2×)!`);
      await this.ev(p,t,'CardUsed',`KİRA 2× AKTİF · ${t.name.toUpperCase()}`,`${p.name}, ${t.name} mülküne Kira 2× kartı uyguladı! Bir sonraki rakip kirası 2 katına çıkar.`,0,'Kira 2× Kartı');
      return false;
    }
    if(card.key==='free_flight'){
      const opts=flightOptions(this.board,p,p.pos);
      if(!opts.length)return false;
      this.removeCard(p,cardUid);
      this.h.changed();
      this.log(`✈️ ${p.name}, Serbest Uçuş Kartını kullandı!`);
      await this.ev(p,this.board.tile(p.pos),'CardUsed','SERBEST UÇUŞ KARTI',`${p.name} Serbest Uçuş Kartını kullandı ve hedef kareyi seçiyor!`,0,'Serbest Uçuş');
      await this.flightTurn(p,{fromPos:p.pos,fromCard:true});
      return true;
    }
    return false;
  }

  /** Bir oyuncunun siradaki hamlesi. Cift atarsa cur degismez, UI tekrar cagirir. */
  async takeTurn(){
    if(this.over||this.aborted)return;
    const p=this.player;
    if(p.bankrupt){this.checkVictory();if(!this.over)this.advance();return}
    this.log(`— Tur #${this.turn}: ${p.name}${p.team?` (${p.team})`:''} (${formatK(p.cash)})`);
    if(p.inIsland){
      await this.islandTurn(p);
      if(this.aborted)return;
      this.checkVictory();if(!this.over)this.advance();this.checkVictory();this.h.changed();return;
    }
    if(p.ticket){
      await this.flightTurn(p,{fromPos:p.pos});
      if(this.aborted)return;
      this.checkVictory();if(!this.over)this.advance();this.checkVictory();this.h.changed();return;
    }

    // Botlar zar atmadan once elde tuttugu proaktif kartlari kullanabilir
    if(p.isBot&&p.cards&&p.cards.length){
      for(let k=0;k<MAX_HAND_CARDS;k++){
        if(this.aborted||this.over||p.bankrupt)return;
        const pick=Bot.pickProactiveCard(this.board,p,this.difficulty);
        if(!pick)break;
        const usedFlight=await this.executeProactiveCard(p,pick.cardUid,pick.tileIndex);
        if(this.aborted)return;
        this.checkVictory();
        if(this.over){this.h.changed();return}
        if(usedFlight){
          this.checkVictory();
          if(!this.over){this.consec=0;this.advance()}
          this.checkVictory();this.h.changed();return;
        }
      }
    }

    let rollRes=null;
    for(let guard=0;guard<8;guard++){
      rollRes=await this.h.rollDice(p,{island:false,canUseCards:!p.isBot});
      if(this.aborted)return;
      if(rollRes&&!Array.isArray(rollRes)&&rollRes.useCard){
        const usedFlight=await this.executeProactiveCard(p,rollRes.useCard.uid,rollRes.useCard.tileIndex);
        if(this.aborted)return;
        this.checkVictory();
        if(this.over){this.h.changed();return}
        if(usedFlight){
          this.checkVictory();
          if(!this.over){this.consec=0;this.advance()}
          this.checkVictory();this.h.changed();return;
        }
        continue;
      }
      break;
    }
    if(!Array.isArray(rollRes))rollRes=[rnd(6),rnd(6)];
    const [d1,d2]=rollRes;
    if(this.aborted)return;
    const dbl=d1===d2;this.consec=dbl?this.consec+1:0;
    this.log(`🎲 ${p.name} zar attı: [${d1}] + [${d2}] = ${d1+d2}${dbl?' (ÇİFT ZAR!)':''}`);
    if(this.consec>=3){
      this.log(`🚨 3 kez ardışık çift! ${p.name} Kayıp Adaya sürgün edildi!`);
      await this.sendToIsland(p);if(this.aborted)return;
      await this.ev(p,this.board.tile(ISLAND),'IslandPrison','3 KEZ ÇİFT ZAR!',`${p.name} üst üste 3 kez çift zar attı ve Kayıp Ada'ya sürgün edildi!`,0,'Kayıp Ada');
      if(this.aborted)return;
      this.consec=0;this.advance();this.checkVictory();this.h.changed();return;
    }
    await this.movePlayer(p,d1+d2);
    if(this.aborted)return;
    await this.resolve(p);
    if(this.aborted)return;
    this.checkVictory();
    if(this.over){this.h.changed();return}
    if(!dbl||p.inIsland||p.bankrupt){
      if(p.isBot&&!p.bankrupt&&this.raidsEnabled){
        const ti=Bot.pickRaidTarget(this,p.id-1,this.difficulty);
        if(ti>=0){
          if(this.h.botRaid)this.h.botRaid(p.id-1,ti);
          else{
            const rr=resolveRaid(this,p.id-1,ti);
            if(rr.ok&&rr.stolen>0)this.log(`💰 ${p.name} yatırımcıları ${trAyrilma(this.players[ti].name)} ${formatK(rr.stolen)} çaldı!`);
          }
        }
      }
      this.consec=0;this.advance();
    }
    else this.log(`✨ Çift attığı için ${p.name} tekrar zar atacak!`);
    this.checkVictory();this.h.changed();
  }

  async movePlayer(p,steps){
    if(this.aborted)return;
    const old=p.pos,np=(old+steps)%TOTAL_TILES;
    const willPass=old>0&&old+steps>=TOTAL_TILES;
    let paidStart=false;
    const triggerPassStart=async()=>{
      if(!willPass||paidStart||this.aborted)return;
      paidStart=true;
      this.markPassedStart(p);
      const bonus=p.cashflow?Math.max(START_BONUS,net(p.cashflow)):START_BONUS;
      p.cash+=bonus;
      this.log(`🚩 ${p.name} başlangıçtan geçti: +${formatK(bonus)} tur maaşı`);
      this.h.changed();
      await this.h.passedStart(p,bonus);
    };
    await this.h.move(p,old,steps,willPass?triggerPassStart:null);
    if(this.aborted)return;
    if(willPass&&!paidStart)await triggerPassStart();
    if(this.aborted)return;
    p.pos=np;this.h.changed();
    this.log(`📍 ${p.name} → [${np}] ${this.board.tile(np).name}`);
  }

  ev(p,tile,type,title,description,amount=0,extra=''){return this.h.event({player:p,tile,type,title,description,amount,extra})}

  async resolve(p){
    const t=this.board.tile(p.pos);
    switch(t.type){
      case 'Start':await this.ev(p,t,'PassRest','BAŞLANGIÇ ÇİZGİSİ',`${p.name} başlangıç karesinde mola verdi.`);break;
      case 'City':case 'SpecialCity':await this.property(p,t);break;
      case 'Chance':await this.chance(p);break;
      case 'IslandPrison':
        this.log(`🏝️ ${p.name} Kayıp Ada'ya uğradı.`);
        await this.ev(p,t,'IslandPrison','KAYIP ADA ZİYARETİ',`${p.name} ıssız adaya uğradı ve sahilde dinlendi.`);break;
      case 'WorldChampionship':await this.festival(p);break;
      case 'Airport':
        p.ticket=true;this.log(`✈️ ${p.name} havalimanına indi, sonraki tur istediği şehre uçacak.`);
        await this.ev(p,t,'AirportFlight','VIP HAVALİMANI BİLETİ',`${p.name} havalimanına indi! Sonraki tur dilediği şehre ücretsiz uçabilecek.`);break;
      case 'TaxOffice':{
        const {tax,cash,propVal,wealth}=calcTax(this.board,p);
        const waiver=(p.cards||[]).find(c=>c.key==='tax_waiver');
        if(tax>0&&waiver){
          const use=p.isBot?Bot.shouldUseTaxWaiver(this.board,p,tax,this.difficulty):await this.h.useCardPrompt(p,waiver,{kind:'tax_waiver',tile:t,tax,cash,propVal,wealth});
          if(this.aborted)return;
          if(use){
            this.removeCard(p,waiver.uid);this.h.changed();
            this.log(`🧾 ${p.name}, Vergi Muafiyeti kartıyla ${formatK(tax)} vergiden muaf oldu!`);
            await this.ev(p,t,'CardUsed','VERGİ MUAFİYETİ',`${p.name} Vergi Muafiyeti kartını kullandı ve ${formatK(tax)} servet vergisini ödemedi!`,0,`Tasarruf: ${formatK(tax)}`);
            break;
          }
        }
        await this.charge(p,tax,null);this.h.changed();
        this.log(`🏛️ ${p.name} toplam servetinin (%10 · ${formatK(wealth)}) vergisi olarak ${formatK(tax)} ödedi.`);
        await this.ev(p,t,'TaxPaid','SERVET VERGİSİ (%10)',`${p.name}, toplam serveti (${formatK(wealth)}) üzerinden %10 vergi ödedi (Nakit ${formatK(cash)} + Mülk ${formatK(propVal)}).`,-tax,`Toplam Servet: ${formatK(wealth)}`);
        await this.checkBroke(p,null);break;}
    }
  }

  async checkBroke(p,creditor){
    if(!p.bankrupt)return;
    p.cash=0;p.cards=[];
    this.log(`💀 ${p.name} İFLAS ETTİ!`);
    if(creditor&&!this.teamMode){
      for(const t of this.board.tiles.filter(x=>x.owner===p.id)){t.owner=creditor.id;t.bonusMult=1}
    }else{
      for(const t of this.board.tiles.filter(x=>x.owner===p.id)){t.owner=null;t.level=0;t.festival=1;t.bonusMult=1}
    }
    await this.h.bankrupt(p,this.teamMode?null:creditor);this.h.changed();
  }

  async offerUpgrade(p,t,{afterBuy=false}={}){
    if(this.aborted||p.bankrupt||t.type!=='City'||t.owner!==p.id||isLandmark(t))return;
    if(afterBuy&&checkVictory(this.board,this.active.map(x=>x.id)).over)return;
    const maxLv=maxBuildLevel(t,p);
    if(maxLv<=t.level)return;
    if(p.cash<upgradeCost(t,t.level+1))return;
    const raw=p.isBot?Bot.buildLevel(t,p,this.board,this.difficulty):await this.h.upgrade(p,t,maxLv);
    if(this.aborted)return;
    const target=Math.min(maxLv,Math.max(t.level,Math.floor(Number(raw)||t.level)));
    if(target>t.level){
      const cost=upgradeCost(t,target);
      if(p.cash>=cost){
        this.modify(p,-cost);t.level=target;this.h.changed();
        this.log(`🔨 ${p.name}, ${t.name} üzerine ${LEVEL_NAMES[target]} inşa etti (${formatK(cost)})`);
        await this.ev(p,t,'UpgradeBuilt',`${t.name.toUpperCase()} · ${LEVEL_NAMES[t.level].toUpperCase()}`,`${p.name}, ${t.name} üzerine ${LEVEL_NAMES[t.level]} dikti.`,-cost);
      }
    }
  }

  async property(p,t){
    const b=this.board;
    if(t.owner===null){
      if(p.cash>=t.land){
        const yes=p.isBot?Bot.shouldBuy(t,p,b,this.difficulty):await this.h.buy(p,t);
        if(yes){
          this.modify(p,-t.land);t.owner=p.id;t.level=0;t.bonusMult=1;this.h.changed();
          this.log(`🏢 ${p.name}, ${t.name} mülkünü ${formatK(t.land)} bedelle SATIN ALDI!`);
          await this.ev(p,t,'PropertyBought',`${t.name.toUpperCase()} SATIN ALINDI!`,`${p.name}, ${t.name} arsasını portföyüne kattı.`,-t.land);
          if(t.type==='City')await this.offerUpgrade(p,t,{afterBuy:true});
        }else this.log(`ℹ️ ${p.name}, ${t.name} mülkünü almadı.`);
      }
      return;
    }
    if(t.owner===p.id){
      await this.offerUpgrade(p,t);
      return;
    }
    const owner=this.byId(t.owner);
    if(!owner||owner.bankrupt)return;
    if(sameSide(b,owner.id,p.id)){
      this.log(`🤝 ${p.name}, takım arkadaşı ${trIyelik(owner.name)} ${t.name} mülküne uğradı (kira yok).`);
      await this.ev(p,t,'TeammateVisit','TAKIM ARKADAŞI ZİYARETİ',`${p.name}, ortağı ${trIyelik(owner.name)} ${t.name} mülkünde ücretsiz misafir oldu.`);
      return;
    }
    const rent=calcRent(b,t);
    const hadBonus=(t.bonusMult||1)>1;
    const shield=(p.cards||[]).find(c=>c.key==='rent_shield');
    let shielded=false;
    if(rent>0&&shield){
      const use=p.isBot?Bot.shouldUseRentShield(b,p,t,rent,this.difficulty):await this.h.useCardPrompt(p,shield,{kind:'rent_shield',tile:t,rent,owner});
      if(this.aborted)return;
      if(use){
        shielded=true;
        this.removeCard(p,shield.uid);this.h.changed();
        this.log(`🛡️ ${p.name}, Kira Muafiyeti kartıyla ${t.name} kirasını (${formatK(rent)}) ödemeden geçti!`);
        await this.ev(p,t,'CardUsed','KİRA MUAFİYETİ',`${p.name}, Kira Muafiyeti kartını kullandı ve ${trYonelme(owner.name)} ${formatK(rent)} kira ödemedi!`,0,`Ev Sahibi: ${owner.name}`);
      }
    }
    if(!shielded){
      this.log(`⚠️ ${p.name}, ${trIyelik(owner.name)} ${t.name} mülküne bastı! Kira: ${formatK(rent)}${hadBonus?' (⚡ Kira 2×)':''}`);
      const paid=await this.charge(p,rent,owner);
      const paidAmt=paid?rent:Math.max(0,rent-(p._shortfall||0));
      owner.cash+=paidAmt;
      if(hadBonus)t.bonusMult=1;
      this.h.changed();
      await this.ev(p,t,'RentPaid','KİRA ÖDEMESİ',`${p.name}, ${trYonelme(owner.name)} ${t.name} için konaklama bedeli ödedi.${hadBonus?' (⚡ Kira 2× kartı etkili!)':''}`,-rent,`Ev Sahibi: ${owner.name}`);
      if(p.bankrupt){await this.checkBroke(p,owner);return}
    }
    if(canBuyout(t,p.id,p.cash,b)){
      const cost=buyoutCost(t);
      const yes=p.isBot?Bot.shouldBuyout(t,p,b,this.difficulty):await this.h.buyout(p,t,cost);
      if(yes){
        this.modify(p,-cost);owner.cash+=cost;t.owner=p.id;t.bonusMult=1;this.h.changed();
        this.log(`🔥 ZORLA SATIN ALMA! ${p.name}, ${trAyrilma(owner.name)} ${t.name} mülkünü ${formatK(cost)} bedelle devraldı!`);
        await this.ev(p,t,'PropertyBought','ZORLA SATIN ALMA (BUYOUT)!',`${p.name}, ${trIyelik(owner.name)} elindeki ${t.name} mülkünü değerinin 1,5 katına devraldı!`,-cost);
      }
    }
  }

  async chance(p){
    const c=this.draw();this.log(`🃏 Şans: "${c.title}" — ${c.desc}`);
    let amount=0,desc=c.desc,extra=c.title;
    if(c.holdable){
      if(!Array.isArray(p.cards))p.cards=[];
      if(p.cards.length<MAX_HAND_CARDS){
        p.cards.push({uid:this.cardUidSeq++,id:c.id,key:c.key,trigger:c.trigger,icon:c.icon,title:c.title,shortTitle:c.shortTitle,desc:c.desc});
        desc=`Kart eline saklandı (${p.cards.length}/${MAX_HAND_CARDS}): ${c.desc}`;
        extra=`${c.icon} Saklanabilir Kart (${p.cards.length}/${MAX_HAND_CARDS})`;
        this.log(`🃏 ${p.name}, "${c.title}" kartını eline sakladı (${p.cards.length}/${MAX_HAND_CARDS}).`);
      }else{
        this.modify(p,75);amount=75;
        desc=`Kart elin dolu (${MAX_HAND_CARDS}/${MAX_HAND_CARDS})! "${c.title}" kartı bozduruldu: +${formatK(75)}.`;
        extra='El Dolu · Bozduruldu';
        this.log(`💰 ${p.name} kart eli dolu olduğu için "${c.title}" kartını +${formatK(75)} karşılığında bozdurdu.`);
      }
      this.h.changed();
      await this.ev(p,this.board.tile(p.pos),'ChanceCard',`ŞANS: ${c.title.toUpperCase()}`,desc,amount,extra);
      return;
    }
    switch(c.act){
      case 'reward':this.modify(p,c.value);amount=c.value;break;
      case 'penalty':await this.charge(p,c.value,null);amount=-c.value;break;
      case 'maintenance':{
        const mine=this.owned(p).filter(t=>t.type==='City');
        let houses=0,hotels=0;
        for(const t of mine){
          if(t.level>=HOTEL_LEVEL)hotels++;
          else houses+=t.level;
        }
        const cost=houses*(c.perHouse||25)+hotels*(c.perHotel||60);
        if(cost>0){
          await this.charge(p,cost,null);amount=-cost;
          desc=`${houses} ev ve ${hotels} otel için toplam ${formatK(cost)} bakım masrafı ödendi.`;
          this.log(`🔧 ${p.name}, ${houses} ev ve ${hotels} otel için ${formatK(cost)} bakım masrafı ödedi.`);
        }else{
          desc=`Henüz evin veya otelin olmadığı için bakım masrafı ödemedin.`;
        }
        break;}
      case 'airport':p.pos=AIRPORT;p.ticket=true;await this.h.teleport(p,AIRPORT);break;
      case 'start':
        this.markPassedStart(p);
        p.pos=0;p.cash+=START_BONUS;amount=START_BONUS;
        await this.h.teleport(p,0);await this.h.passedStart(p,START_BONUS);break;
      case 'island':await this.sendToIsland(p);break;
    }
    this.h.changed();
    await this.ev(p,this.board.tile(p.pos),'ChanceCard',`ŞANS: ${c.title.toUpperCase()}`,desc,amount,extra);
    if(p.bankrupt)await this.checkBroke(p,null);
  }

  async festival(p){
    const owned=this.owned(p).filter(purchasable);
    let pick=null;
    if(owned.length){
      if(p.isBot)pick=Bot.festivalTile(this.board,p,this.difficulty);
      else{
        const chosen=await this.h.festivalPick?.(p,owned);
        pick=(chosen&&chosen.owner===p.id)?chosen:owned[0];
      }
    }
    let desc=`${p.name} henüz bir şehre sahip değil; mevcut festival yerinde kaldı.`;
    if(pick){
      const prev=activeFestivalTile(this.board);
      const sameTile=!!(prev&&prev.index===pick.index);
      // Tahtada ayni anda yalniz 1 festival: pick disindaki tum festivalleri temizle
      for(const t of this.board.tiles){if(t!==pick&&t.festival>1)t.festival=1}
      if(sameTile){
        const oldF=pick.festival;
        pick.festival=Math.min(8,oldF*2);
        this.log(`🏆 FESTİVAL! ${p.name}, ${pick.name} festivalini ${oldF}× → ${pick.festival}× yaptı!`);
        desc=`${p.name}, ${pick.name} üzerindeki festivali güçlendirdi! Kira çarpanı ${pick.festival}×.`;
      }else if(prev){
        pick.festival=2;
        this.log(`🏆 FESTİVAL! Festival ${trAyrilma(prev.name)} ${trYonelme(pick.name)} taşındı (2×)!`);
        desc=`Festival ${trAyrilma(prev.name)} ${trYonelme(pick.name)} taşındı! Yeni kira çarpanı 2×.`;
      }else{
        pick.festival=2;
        this.log(`🏆 FESTİVAL! ${p.name}, ${pick.name} üzerinde festival başlattı (2×)!`);
        desc=`${p.name}, ${pick.name} üzerinde festival başlattı! Kira çarpanı 2×.`;
      }
    }
    this.h.changed();
    await this.ev(p,this.board.tile(p.pos),'FestivalOrganized','DÜNYA ŞAMPİYONASI FESTİVALİ!',desc,0,pick?pick.name:'');
  }

  async sendToIsland(p){
    p.pos=ISLAND;p.inIsland=true;p.islandTurns=3;this.consec=0;
    await this.h.teleport(p,ISLAND);this.h.changed();
  }

  async islandTurn(p){
    const escapeCard=(p.cards||[]).find(c=>c.key==='island_escape')||null;
    if(escapeCard||p.cash>=BAIL_COST){
      let choice='roll';
      if(p.isBot){
        if(escapeCard&&Bot.shouldUseIslandEscape(this.board,p,this.difficulty))choice='card';
        else if(p.cash>=BAIL_COST&&Bot.shouldPayBail(this.board,p,this.difficulty))choice='bail';
      }else{
        const raw=await this.h.islandChoice?.(p,{canBail:p.cash>=BAIL_COST,escapeCard});
        if(raw==='card'&&escapeCard)choice='card';
        else if((raw==='bail'||raw===true)&&p.cash>=BAIL_COST)choice='bail';
      }
      if(choice==='card'&&escapeCard){
        this.removeCard(p,escapeCard.uid);p.inIsland=false;p.islandTurns=0;this.h.changed();
        this.log(`⛵ ${p.name}, Ada Çıkış Kartı ile ücretsiz olarak adadan ayrıldı!`);
        await this.ev(p,this.board.tile(ISLAND),'CardUsed','ADA ÇIKIŞ KARTI',`${p.name}, Ada Çıkış Kartını kullanarak kefalet ödemeden adadan ayrıldı!`,0,'Ada Çıkış Kartı');
        const rollOut=await this.h.rollDice(p,{island:false,canUseCards:false});
        if(this.aborted)return;
        const [d1,d2]=Array.isArray(rollOut)?rollOut:[rnd(6),rnd(6)];
        this.log(`🎲 ${p.name} zar attı: [${d1}] + [${d2}] = ${d1+d2}`);
        await this.movePlayer(p,d1+d2);await this.resolve(p);return;
      }
      if(choice==='bail'&&p.cash>=BAIL_COST){
        this.modify(p,-BAIL_COST);p.inIsland=false;p.islandTurns=0;this.h.changed();
        this.log(`⛵ ${p.name} ${formatK(BAIL_COST)} kefalet ödeyerek adadan ayrıldı.`);
        await this.ev(p,this.board.tile(ISLAND),'TaxPaid','KEFALET',`${p.name} ${formatK(BAIL_COST)} feribot ücreti ödeyerek adadan ayrıldı.`,-BAIL_COST);
        const rollOut=await this.h.rollDice(p,{island:false,canUseCards:false});
        if(this.aborted)return;
        const [d1,d2]=Array.isArray(rollOut)?rollOut:[rnd(6),rnd(6)];
        this.log(`🎲 ${p.name} zar attı: [${d1}] + [${d2}] = ${d1+d2}`);
        await this.movePlayer(p,d1+d2);await this.resolve(p);return;
      }
    }
    const rollTry=await this.h.rollDice(p,{island:true,canUseCards:false});
    if(this.aborted)return;
    const [d1,d2]=Array.isArray(rollTry)?rollTry:[rnd(6),rnd(6)];
    this.log(`🏝️ ${p.name} adadan çıkmak için zar attı: [${d1}]+[${d2}]`);
    if(d1===d2){
      p.inIsland=false;p.islandTurns=0;this.log(`🎉 ÇİFT ZAR! ${p.name} adadan kaçtı!`);
      this.h.changed();
      await this.ev(p,this.board.tile(ISLAND),'IslandPrison','ADADAN KAÇTI!',`${p.name} çift zar (${d1}+${d2}) atarak Kayıp Ada'dan kurtuldu!`,0,'Çift Zar');
      if(this.aborted)return;
      await this.movePlayer(p,d1+d2);await this.resolve(p);return;
    }
    p.islandTurns--;
    if(p.islandTurns<=0){
      await this.charge(p,BAIL_COST,null);p.inIsland=false;p.islandTurns=0;
      this.log(`⛵ ${p.name} süresi dolunca ${formatK(BAIL_COST)} kefalet ödeyerek adadan ayrıldı.`);
      await this.ev(p,this.board.tile(ISLAND),'TaxPaid','KEFALET',`${p.name} Kayıp Ada süresini tamamladı ve ${formatK(BAIL_COST)} feribot ücreti ödeyerek çıktı.`,-BAIL_COST);
      if(p.bankrupt)await this.checkBroke(p,null);
    }else{
      this.log(`⏳ ${p.name} bu turu adada geçirdi (kalan: ${p.islandTurns}).`);
      this.h.changed();
      await this.ev(p,this.board.tile(ISLAND),'IslandPrison','ADADA KALDI',`${p.name} çift zar atamadı (${d1}+${d2}) ve bu turu Kayıp Ada'da geçirdi (kalan: ${p.islandTurns} tur).`,0,'Kayıp Ada');
    }
    this.h.changed();
  }

  async flightTurn(p,{fromPos=AIRPORT,fromCard=false}={}){
    if(!fromCard)p.ticket=false;
    const opts=flightOptions(this.board,p,fromPos);
    if(!opts.length)return;
    let rawIdx;
    if(p.isBot){rawIdx=Bot.flightTile(this.board,p,opts,this.difficulty,fromPos)}
    else rawIdx=await this.h.flight(p,opts);
    if(this.aborted)return;
    const chosen=opts.find(t=>t.index===rawIdx)||opts[0];
    const idx=chosen.index;
    const willPass=flightPassesStartFrom(fromPos,idx);
    let paidStart=false;
    const triggerPassStart=async()=>{
      if(!willPass||paidStart||this.aborted)return;
      paidStart=true;
      this.markPassedStart(p);
      const bonus=p.cashflow?Math.max(START_BONUS,net(p.cashflow)):START_BONUS;
      p.cash+=bonus;
      this.log(`🚩 ${p.name} uçuşta başlangıçtan geçti: +${formatK(bonus)} tur maaşı`);
      this.h.changed();
      await this.h.passedStart(p,bonus);
    };
    this.log(`✈️ ${p.name} doğrudan [${idx}] ${this.board.tile(idx).name} karesine uçtu!`);
    await this.h.teleport(p,idx,willPass?triggerPassStart:null);
    if(this.aborted)return;
    if(willPass&&!paidStart)await triggerPassStart();
    if(this.aborted)return;
    p.pos=idx;this.h.changed();
    await this.resolve(p);
  }
}
