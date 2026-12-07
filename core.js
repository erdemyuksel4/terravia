// Terravia cekirdek oyun kurallari — DOM/Three'den tamamen bagimsiz (tarayici + Node/Cloudflare hakem sunucu).
// 32 kare (4 kose + kenar basina 7); 1500 TL baslangic; 0 arsa, 1-4 ev, 5 otel (otel yalniz sonraki geliste).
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
export const MAX_HOUSES=4, HOTEL_LEVEL=5;
export const LEVEL_NAMES=['Boş arsa','1 Ev','2 Ev','3 Ev','4 Ev','Otel / Simge Yapı'];
export const RESORT_RENTS=[25,50,100,200];
export const RENT_MULT=0.55;
export const TOTAL_TILES=32, LINE=8, ISLAND=8, FESTIVAL=16, AIRPORT=24, TOURISM_WIN=4, START_BONUS=200, START_CASH=1500, TAX_FIXED=150, BUYOUT_MULT=2;

const C=(name,group,land,house,rents)=>({name,type:'City',group,land,house,lm:house,rent:rents[0],rents});
const S=(name)=>({name,type:'SpecialCity',group:'Tourism',land:200,house:0,lm:0,rent:RESORT_RENTS[0],rents:RESORT_RENTS});
const T=(name,type)=>({name,type,group:null,land:0,house:0,lm:0,rent:0,rents:null});
export const TILE_DEFS=[
  // Kenar 0 (0..7): Baslangic -> Kayip Ada (ev/otel = 50)
  T('Başlangıç','Start'),
  C("Xi'an",'China',60,50,[2,10,30,90,160,250]),
  C('Şanghay','China',60,50,[4,20,60,180,320,450]),
  C('Pekin','China',80,50,[5,25,75,220,360,500]),
  S('Bali'),T('Şans Kartı','Chance'),
  C('Kyoto','Japan',100,50,[6,30,90,270,400,550]),
  C('Tokyo','Japan',120,50,[8,40,100,300,450,600]),
  // Kenar 1 (8..15): Kayip Ada -> Dunya Festivali (ev/otel = 100)
  T('Kayıp Ada','IslandPrison'),
  C('Luksor','Egypt',140,100,[10,50,150,450,625,750]),
  C('Gize','Egypt',160,100,[12,60,180,500,700,900]),
  S('Santorini'),T('Şans Kartı','Chance'),
  C('Pisa','Italy',180,100,[14,70,200,550,750,950]),
  C('Venedik','Italy',180,100,[14,70,200,550,750,950]),
  C('Roma','Italy',200,100,[16,80,220,600,800,1000]),
  // Kenar 2 (16..23): Dunya Festivali -> Havalimani (ev/otel = 150)
  T('Dünya Festivali','WorldChampionship'),
  C('Mont Saint-Michel','France',220,150,[18,90,250,700,875,1050]),
  C('Paris','France',240,150,[20,100,300,750,925,1100]),
  S('Antalya'),T('Şans Kartı','Chance'),
  C('Efes','Turkey',260,150,[22,110,330,800,975,1150]),
  C('Kapadokya','Turkey',260,150,[22,110,330,800,975,1150]),
  C('İstanbul','Turkey',280,150,[24,120,360,850,1025,1200]),
  // Kenar 3 (24..31): Havalimani -> Baslangic (ev/otel = 200)
  T('Havalimanı','Airport'),
  C('Salisbury','England',300,200,[26,130,390,900,1100,1275]),
  C('Londra','England',320,200,[28,150,450,1000,1200,1400]),
  S('Maldivler'),T('Şans Kartı','Chance'),
  C('San Francisco','USA',350,200,[35,175,500,1100,1300,1500]),
  C('New York','USA',400,200,[50,200,600,1400,1700,2000]),
  T('Vergi Dairesi','TaxOffice'),
];

export const CHANCE_CARDS=[
  {id:1,title:'Piyango İkramiyesi',desc:'Şans oyunundan 100 ₺ kazandın!',act:'reward',value:100},
  {id:2,title:'Borsa Rallisi',desc:'Hisselerin değer kazandı, 150 ₺ kâr payı aldın!',act:'reward',value:150},
  {id:3,title:'Trafik Cezası',desc:'Hız sınırını aştın, 50 ₺ ceza öde.',act:'penalty',value:50},
  {id:4,title:'Lüks Restoran Faturası',desc:'Arkadaşlarına ziyafet çektin, 75 ₺ öde.',act:'penalty',value:75},
  {id:5,title:'VIP Uçuş Bileti',desc:'Doğrudan Havalimanına (Kare 24) gidiyorsun!',act:'airport'},
  {id:6,title:'Tura Baştan Başla',desc:'Başlangıç noktasına git ve 200 ₺ tur maaşını al!',act:'start'},
  {id:7,title:'Zorunlu Tatil',desc:'Yoruldun! Kayıp Adaya 3 tur dinlenmeye gidiyorsun.',act:'island'},
  {id:8,title:'Belediye İmar Hibesi',desc:'Sahip olduğun en ucuz şehre 1 ücretsiz ev dikildi (en fazla 4 ev)!',act:'upgrade'},
];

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
  constructor(){this.tiles=TILE_DEFS.map((d,i)=>({...d,index:i,owner:null,level:0,festival:1}));this.teamMode=false;this.teams=null}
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
// Otel (5) yalnizca bu kareye gelindiginde zaten 4 ev varsa yapilabilir; ayni ziyarette 4 ev + otel yok
export const maxBuildLevel=t=>(t.group==='Tourism'||t.level>=HOTEL_LEVEL)?t.level:(t.level===MAX_HOUSES?HOTEL_LEVEL:MAX_HOUSES);
export function invested(t){
  if(t.owner===null)return 0;
  let v=t.land+Math.min(MAX_HOUSES,t.level)*t.house;
  if(t.level>=HOTEL_LEVEL)v+=t.lm;
  return v;
}
export const sellValue=t=>Math.round(invested(t)*0.5);
export const netWorth=(board,p)=>p.cash+board.tiles.filter(t=>t.owner===p.id).reduce((s,t)=>s+invested(t),0);
export const teamNetWorth=(board,players,team)=>players.filter(p=>p.team===team).reduce((s,p)=>s+netWorth(board,p),0);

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
  if(t.group==='Tourism'){
    const k=ownerKey(board,t.owner);
    const n=board.byGroup('Tourism').filter(x=>x.owner!==null&&ownerKey(board,x.owner)===k).length;
    return rentAtLevel(t,n,false,t.festival);
  }
  return rentAtLevel(t,t.level,isMonopoly(board,t.group),t.festival);
}
export const flightPassesStart=idx=>idx>=0&&idx<AIRPORT;
export function flightOptions(board,p){
  return board.tiles.filter(t=>
    t.type==='Start'
    ||(purchasable(t)&&t.owner===null)
    ||(t.type==='City'&&t.owner===p.id&&t.level<HOTEL_LEVEL)
  );
}
export const buyoutCost=t=>Math.round(invested(t)*BUYOUT_MULT);
export const canBuyout=(t,buyer,cash,board=null)=>t.owner!==null&&t.owner!==buyer&&!(board&&sameSide(board,t.owner,buyer))&&!isLandmark(t)&&cash>=buyoutCost(t);
export function upgradeCost(t,target){let c=0;for(let l=t.level+1;l<=target;l++)c+=(l===HOTEL_LEVEL)?t.lm:t.house;return c}

/* ---- Bot (BotStrategy.cs + zorluk seviyeleri: easy | normal | hard) ---- */
const RESERVE=120;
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
      const completesMine=allyCnt===g.length-1||(t.group==='Tourism'&&allyCnt>=TOURISM_WIN-1);
      const breaksMono=ownerCnt===g.length||(t.group==='Tourism'&&ownerCnt>=TOURISM_WIN-1);
      if((completesMine||breaksMono)&&p.cash-cost>=60)return true;
      if(p.cash-cost<160)return false;
      return ownerCnt>=2||allyCnt>0;
    }
    if(p.cash-cost<RESERVE)return false;
    if(ownerCnt>=2)return true;
    return allyCnt>0;
  },
  buildLevel(t,p,board=null,diff='normal'){
    if(isLandmark(t))return HOTEL_LEVEL;
    const maxLv=maxBuildLevel(t);
    if(diff==='easy'){
      if(t.level>=3)return t.level;
      if(p.cash-t.house>=360&&Math.random()<0.55)return Math.min(maxLv,t.level+1);
      return t.level;
    }
    if(diff==='hard'){
      const mono=board&&isMonopoly(board,t.group);
      const res=mono?80:140;
      let target=t.level;
      for(let l=t.level+1;l<=maxLv;l++){
        if(p.cash-upgradeCost(t,l)>=res)target=l;
      }
      return target;
    }
    if(t.level===MAX_HOUSES&&p.cash-t.lm>=RESERVE)return HOTEL_LEVEL;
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
    if(diff==='hard')return [...mine].sort((a,b)=>calcRent(board,b)-calcRent(board,a))[0];
    return [...mine].sort((a,b)=>b.rent*(b.level+1)-a.rent*(a.level+1))[0]||null;
  },
  flightTile(board,p,opts,diff='normal'){
    if(!opts.length)return 0;
    if(diff==='easy')return opts[Math.floor(Math.random()*opts.length)].index;
    const effCash=t=>p.cash+(flightPassesStart(t.index)?START_BONUS:0);
    if(diff==='hard'){
      const score=t=>{
        if(t.type==='Start')return p.cash<220?340:60;
        let s=t.land+(flightPassesStart(t.index)?90:0);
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
      const passBonus=flightPassesStart(t.index)?60:0;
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
    if(p.cash<100)return false;
    if(diff==='easy')return false;
    const freeLeft=board.tiles.filter(t=>purchasable(t)&&t.owner===null).length;
    if(diff==='hard')return freeLeft>=6&&p.cash>=260;
    return p.cash>320&&freeLeft>=4;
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
    this.board=new Board();
    const list=this.teamMode?orderTeamPlayers(players):players;
    this.players=list.map((p,i)=>({id:i+1,cash:START_CASH,pos:0,inIsland:false,islandTurns:0,ticket:false,bankrupt:false,isBot:false,...p,team:this.teamMode?p.team:null}));
    if(this.teamMode)this.board.setTeams(this.players);
    if(mode!=='classic')this.players.forEach(p=>{const pr=PROFESSIONS[p.id%PROFESSIONS.length];
      p.cashflow={profession:pr.name,salary:pr.salary,expenses:pr.expenses,passive:0};p.cash=pr.savings+Math.floor(START_CASH/2)});
    this.cur=0;this.turn=1;this.over=false;this.aborted=false;this.victory=null;this.consec=0;
    this.deck=shuffle([...CHANCE_CARDS]);this.deckIdx=0;
    const d=()=>{};const a=async()=>{};
    this.h={log:d,changed:d,event:a,move:a,teleport:a,bankrupt:a,passedStart:a,
      rollDice:async()=>[rnd(6),rnd(6)],buy:async()=>true,upgrade:async(p,t)=>t.level,buyout:async()=>false,
      flight:async(p,opts)=>opts[0].index,
      festivalPick:async(p,owned)=>owned[0]||null,
      islandChoice:async()=>false,
      sellToCover:async()=>null,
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

  exportState(){
    return {
      mode:this.mode,
      teamMode:this.teamMode,
      difficulty:this.difficulty,
      maxTurns:this.maxTurns,
      cur:this.cur,
      turn:this.turn,
      consec:this.consec,
      deck:this.deck.map(c=>c.id),
      deckIdx:this.deckIdx,
      players:this.players.map(p=>({
        id:p.id,name:p.name,color:p.color,tex:p.tex,isBot:p.isBot,origIsBot:p.origIsBot,team:p.team||null,
        cash:p.cash,pos:p.pos,inIsland:p.inIsland,islandTurns:p.islandTurns,
        ticket:p.ticket,bankrupt:p.bankrupt,cashflow:p.cashflow||null,
      })),
      tiles:this.board.tiles.map(t=>({owner:t.owner,level:t.level,festival:t.festival})),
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
    this.over=false;this.victory=null;
    if(Array.isArray(s.deck)&&s.deck.length===CHANCE_CARDS.length){
      const byId=Object.fromEntries(CHANCE_CARDS.map(c=>[c.id,c]));
      const rebuilt=s.deck.map(id=>byId[id]).filter(Boolean);
      if(rebuilt.length===CHANCE_CARDS.length){this.deck=rebuilt;this.deckIdx=s.deckIdx||0}
    }
    if(Array.isArray(s.players)){
      s.players.forEach((sp,i)=>{
        const p=this.players[i];if(!p)return;
        Object.assign(p,{cash:Math.max(0,sp.cash??0),pos:sp.pos,inIsland:!!sp.inIsland,islandTurns:sp.islandTurns||0,
          ticket:!!sp.ticket,bankrupt:!!sp.bankrupt,team:this.teamMode?(sp.team||p.team||null):null,cashflow:sp.cashflow||undefined});
      });
    }
    this.board.setTeams(this.teamMode?this.players:null);
    if(Array.isArray(s.tiles)&&s.tiles.length===this.board.tiles.length){
      s.tiles.forEach((st,i)=>{
        const t=this.board.tiles[i];if(!t)return;
        t.owner=st.owner??null;t.level=Math.max(0,Math.min(HOTEL_LEVEL,st.level||0));t.festival=st.festival||1;
      });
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
      tile.owner=null;tile.level=0;tile.festival=1;
      p.cash+=val;
      this.log(`🏚️ ${p.name}, borcunu ödemek için ${trBelirtme(tile.name)} ${val} ₺'ye sattı.`);
      this.h.changed();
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
          this.victory={over:true,winner:f.id,winnerTeam:f.team,type:'FinancialFreedomVictory',reason:`${f.name} pasif gelirini (${f.cashflow.passive} ₺) giderlerinin (${f.cashflow.expenses} ₺) üzerine çıkardı ve ${tName} FİNANSAL ÖZGÜRLÜK ZAFERİ kazandı!`};
        }else{
          this.victory={over:true,winner:f.id,type:'FinancialFreedomVictory',reason:`${f.name} pasif gelirini (${f.cashflow.passive} ₺) toplam giderlerinin (${f.cashflow.expenses} ₺) üzerine çıkardı ve FİNANSAL ÖZGÜRLÜĞÜNE ULAŞTI!`};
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
        this.victory={over:true,winner:rep.id,winnerTeam:wt,type:'TurnLimitVictory',reason:`${this.maxTurns} tur tamamlandı! ${tName} en yüksek toplam takım servetiyle (${nw.toLocaleString('tr-TR')} ₺) kazandı!`};
        this.log(`🏆 OYUN BİTTİ! Kazanan: ${tName} — ${this.victory.reason}`);
      }else{
        const ranked=[...this.active].sort((a,b)=>netWorth(this.board,b)-netWorth(this.board,a)||b.cash-a.cash||this.owned(b).length-this.owned(a).length);
        const w=ranked[0],nw=netWorth(this.board,w);
        this.over=true;
        this.victory={over:true,winner:w.id,type:'TurnLimitVictory',reason:`${this.maxTurns} tur tamamlandı! En yüksek toplam servetle (${nw.toLocaleString('tr-TR')} ₺) kazandı!`};
        this.log(`🏆 OYUN BİTTİ! Kazanan: ${w.name} — ${this.victory.reason}`);
      }
    }
  }

  /** Bir oyuncunun siradaki hamlesi. Cift atarsa cur degismez, UI tekrar cagirir. */
  async takeTurn(){
    if(this.over||this.aborted)return;
    const p=this.player;
    if(p.bankrupt){this.checkVictory();if(!this.over)this.advance();return}
    this.log(`— Tur #${this.turn}: ${p.name}${p.team?` (${p.team})`:''} (${p.cash} ₺)`);
    if(p.inIsland){await this.islandTurn(p);if(this.aborted)return;this.checkVictory();if(!this.over)this.advance();this.checkVictory();this.h.changed();return}
    if(p.ticket){await this.flightTurn(p);if(this.aborted)return;this.checkVictory();if(!this.over)this.advance();this.checkVictory();this.h.changed();return}

    const [d1,d2]=await this.h.rollDice(p,{island:false});
    if(this.aborted)return;
    const dbl=d1===d2;this.consec=dbl?this.consec+1:0;
    this.log(`🎲 ${p.name} zar attı: [${d1}] + [${d2}] = ${d1+d2}${dbl?' (ÇİFT ZAR!)':''}`);
    if(this.consec>=3){
      this.log(`🚨 3 kez ardışık çift! ${p.name} Kayıp Adaya sürgün edildi!`);
      await this.sendToIsland(p);if(this.aborted)return;this.consec=0;this.advance();this.checkVictory();this.h.changed();return;
    }
    await this.movePlayer(p,d1+d2);
    if(this.aborted)return;
    await this.resolve(p);
    if(this.aborted)return;
    this.checkVictory();
    if(this.over){this.h.changed();return}
    if(!dbl||p.inIsland||p.bankrupt){this.consec=0;this.advance()}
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
      const bonus=p.cashflow?Math.max(START_BONUS,net(p.cashflow)):START_BONUS;
      p.cash+=bonus;
      this.log(`🚩 ${p.name} başlangıçtan geçti: +${bonus} ₺ tur maaşı`);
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
        const tax=TAX_FIXED;
        await this.charge(p,tax,null);this.h.changed();
        this.log(`🏛️ ${p.name} ${tax} ₺ vergi ödedi.`);
        await this.ev(p,t,'TaxPaid','VERGİ DAİRESİ',`${p.name} vergi dairesine sabit ${tax} ₺ vergi ödedi.`,-tax);
        await this.checkBroke(p,null);break;}
    }
  }

  async checkBroke(p,creditor){
    if(!p.bankrupt)return;
    p.cash=0;
    this.log(`💀 ${p.name} İFLAS ETTİ!`);
    if(creditor&&!this.teamMode){
      for(const t of this.board.tiles.filter(x=>x.owner===p.id))t.owner=creditor.id;
    }else{
      for(const t of this.board.tiles.filter(x=>x.owner===p.id)){t.owner=null;t.level=0;t.festival=1}
    }
    await this.h.bankrupt(p,this.teamMode?null:creditor);this.h.changed();
  }

  async offerUpgrade(p,t,{afterBuy=false}={}){
    if(this.aborted||p.bankrupt||t.type!=='City'||t.owner!==p.id||isLandmark(t))return;
    if(afterBuy&&checkVictory(this.board,this.active.map(x=>x.id)).over)return;
    const maxLv=maxBuildLevel(t);
    if(maxLv<=t.level)return;
    if(p.cash<upgradeCost(t,t.level+1))return;
    const raw=p.isBot?Bot.buildLevel(t,p,this.board,this.difficulty):await this.h.upgrade(p,t,maxLv);
    if(this.aborted)return;
    const target=Math.min(maxLv,Math.max(t.level,Math.floor(Number(raw)||t.level)));
    if(target>t.level){
      const cost=upgradeCost(t,target);
      if(p.cash>=cost){
        this.modify(p,-cost);t.level=target;this.h.changed();
        this.log(`🔨 ${p.name}, ${t.name} üzerine ${LEVEL_NAMES[target]} inşa etti (${cost} ₺)`);
        await this.ev(p,t,'UpgradeBuilt',`${t.name.toUpperCase()} GELİŞTİRİLDİ!`,`${p.name}, ${t.name} üzerindeki tesisini geliştirdi (${LEVEL_NAMES[t.level]}).`,-cost);
      }
    }
  }

  async property(p,t){
    const b=this.board;
    if(t.owner===null){
      if(p.cash>=t.land){
        const yes=p.isBot?Bot.shouldBuy(t,p,b,this.difficulty):await this.h.buy(p,t);
        if(yes){
          this.modify(p,-t.land);t.owner=p.id;t.level=0;this.h.changed();
          this.log(`🏢 ${p.name}, ${t.name} mülkünü ${t.land} ₺'ye SATIN ALDI!`);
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
    this.log(`⚠️ ${p.name}, ${trIyelik(owner.name)} ${t.name} mülküne bastı! Kira: ${rent} ₺`);
    const paid=await this.charge(p,rent,owner);
    const paidAmt=paid?rent:Math.max(0,rent-(p._shortfall||0));
    owner.cash+=paidAmt;this.h.changed();
    await this.ev(p,t,'RentPaid','KİRA ÖDEMESİ',`${p.name}, ${trYonelme(owner.name)} ${t.name} için konaklama bedeli ödedi.`,-rent,`Ev Sahibi: ${owner.name}`);
    if(p.bankrupt){await this.checkBroke(p,owner);return}
    if(canBuyout(t,p.id,p.cash,b)){
      const cost=buyoutCost(t);
      const yes=p.isBot?Bot.shouldBuyout(t,p,b,this.difficulty):await this.h.buyout(p,t,cost);
      if(yes){
        this.modify(p,-cost);owner.cash+=cost;t.owner=p.id;this.h.changed();
        this.log(`🔥 ZORLA SATIN ALMA! ${p.name}, ${trAyrilma(owner.name)} ${t.name} mülkünü ${cost} ₺'ye aldı!`);
        await this.ev(p,t,'PropertyBought','ZORLA SATIN ALMA (BUYOUT)!',`${p.name}, ${trIyelik(owner.name)} elindeki ${t.name} mülkünü değerinin 2 katına devraldı!`,-cost);
      }
    }
  }

  async chance(p){
    const c=this.draw();this.log(`🃏 Şans: "${c.title}" — ${c.desc}`);
    let amount=0,desc=c.desc;
    switch(c.act){
      case 'reward':this.modify(p,c.value);amount=c.value;break;
      case 'penalty':await this.charge(p,c.value,null);amount=-c.value;break;
      case 'airport':p.pos=AIRPORT;p.ticket=true;await this.h.teleport(p,AIRPORT);break;
      case 'start':p.pos=0;p.cash+=START_BONUS;amount=START_BONUS;await this.h.teleport(p,0);await this.h.passedStart(p,START_BONUS);break;
      case 'island':await this.sendToIsland(p);break;
      case 'upgrade':{
        const t=this.board.tiles.filter(x=>x.owner===p.id&&x.level<MAX_HOUSES&&x.group!=='Tourism').sort((a,b)=>a.land-b.land)[0];
        if(t){t.level=Math.min(MAX_HOUSES,t.level+1);desc=`${t.name} mülküne ücretsiz 1 ev dikildi (${LEVEL_NAMES[t.level]})!`;this.log(`🎉 ${t.name} mülküne ücretsiz imar yapıldı!`)}
        else{desc=`${p.name} henüz ücretsiz ev eklenebilecek (4 ev altı) bir şehre sahip değil.`}
        break;}
    }
    this.h.changed();
    await this.ev(p,this.board.tile(p.pos),'ChanceCard',`ŞANS: ${c.title.toUpperCase()}`,desc,amount,c.title);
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
    if(pick){pick.festival=Math.min(8,pick.festival*2);this.log(`🏆 FESTİVAL! ${p.name}, ${pick.name} kirasını ${pick.festival}x yaptı!`)}
    this.h.changed();
    await this.ev(p,this.board.tile(p.pos),'FestivalOrganized','DÜNYA ŞAMPİYONASI FESTİVALİ!',
      pick?`${p.name}, ${pick.name} üzerinde festival başlattı! Kira çarpanı ${pick.festival}x.`:`${p.name} henüz bir şehre sahip değil.`,0,pick?pick.name:'');
  }

  async sendToIsland(p){
    p.pos=ISLAND;p.inIsland=true;p.islandTurns=3;this.consec=0;
    await this.h.teleport(p,ISLAND);this.h.changed();
  }

  async islandTurn(p){
    if(p.cash>=100){
      const payNow=p.isBot?Bot.shouldPayBail(this.board,p,this.difficulty):await this.h.islandChoice?.(p);
      if(payNow){
        this.modify(p,-100);p.inIsland=false;p.islandTurns=0;this.h.changed();
        this.log(`⛵ ${p.name} 100 ₺ kefalet ödeyerek adadan ayrıldı.`);
        await this.ev(p,this.board.tile(ISLAND),'TaxPaid','KEFALET',`${p.name} 100 ₺ feribot ücreti ödeyerek adadan ayrıldı.`, -100);
        const [d1,d2]=await this.h.rollDice(p,{island:false});
        this.log(`🎲 ${p.name} zar attı: [${d1}] + [${d2}] = ${d1+d2}`);
        await this.movePlayer(p,d1+d2);await this.resolve(p);return;
      }
    }
    const [d1,d2]=await this.h.rollDice(p,{island:true});
    this.log(`🏝️ ${p.name} adadan çıkmak için zar attı: [${d1}]+[${d2}]`);
    if(d1===d2){
      p.inIsland=false;p.islandTurns=0;this.log(`🎉 ÇİFT ZAR! ${p.name} adadan kaçtı!`);
      await this.movePlayer(p,d1+d2);await this.resolve(p);return;
    }
    p.islandTurns--;
    if(p.islandTurns<=0){
      await this.charge(p,100,null);p.inIsland=false;p.islandTurns=0;
      this.log(`⛵ ${p.name} süresi dolunca 100 ₺ kefalet ödeyerek adadan ayrıldı.`);
      await this.ev(p,this.board.tile(ISLAND),'TaxPaid','KEFALET','Kayıp Ada süresi doldu, 100 ₺ feribot ücreti ödendi.',-100);
      if(p.bankrupt)await this.checkBroke(p,null);
    }else this.log(`⏳ ${p.name} bu turu adada geçirdi (kalan: ${p.islandTurns}).`);
    this.h.changed();
  }

  async flightTurn(p){
    p.ticket=false;
    const opts=flightOptions(this.board,p);
    let rawIdx;
    if(p.isBot){rawIdx=Bot.flightTile(this.board,p,opts,this.difficulty)}
    else rawIdx=await this.h.flight(p,opts);
    if(this.aborted)return;
    const chosen=opts.find(t=>t.index===rawIdx)||opts[0];
    const idx=chosen.index;
    const willPass=flightPassesStart(idx);
    let paidStart=false;
    const triggerPassStart=async()=>{
      if(!willPass||paidStart||this.aborted)return;
      paidStart=true;
      const bonus=p.cashflow?Math.max(START_BONUS,net(p.cashflow)):START_BONUS;
      p.cash+=bonus;
      this.log(`🚩 ${p.name} uçuşta başlangıçtan geçti: +${bonus} ₺ tur maaşı`);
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
