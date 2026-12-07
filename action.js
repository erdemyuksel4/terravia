// Aksiyon kamerasi: manga/anime tarzi yonetmen. Kapaliyken hicbir seye dokunmaz.
import * as THREE from 'three';

const UP=new THREE.Vector3(0,1,0);
// shot: dist = piyondan disari uzaklik, h = kamera yuksekligi, look = bakis yuksekligi, side = yana kaydirma
const SHOTS={
  hero:  {dist:5.6,h:2.4,look:.95,side:1.8, fov:34,roll:-.07,speed:3.5},
  dice:  {dist:4.6,h:4.4,look:.3, side:2.2, fov:36,roll:.09, speed:5},
  follow:{dist:6.4,h:4.2,look:.6, side:-1.6,fov:40,roll:.04, speed:4.5},
  impact:{dist:3.7,h:.85,look:1.15,side:1.3,fov:38,roll:.2,  speed:11},
  fly:   {dist:7,  h:3.5,look:0,  side:3,   fov:46,roll:-.18,speed:5},
  win:   {dist:5,  h:1.6,look:1,  side:0,   fov:36,roll:.1,  speed:3},
};

export function createDirector({camera,layer,speed=1,onOff,crowd}){
  let on=false,shot=SHOTS.hero,name='hero',target=null,back=null,backT=0,shake=0,orbit=0,roll=0,sign=1,fxT=0,spd=speed;
  let fxResolve=null,fxPromise=Promise.resolve();
  const look=new THREE.Vector3(),wantPos=new THREE.Vector3(),wantLook=new THREE.Vector3(),pos=new THREE.Vector3();
  const baseFov=camera.fov;

  function cut(n,obj){ // obj: takip edilecek 3D nesne (null = tahta merkezi)
    name=n;shot=SHOTS[n];target=obj;backT=0;orbit=0;
  }
  function compute(dt){
    const p=target?target.position:new THREE.Vector3(0,.4,0);
    const out=new THREE.Vector3(p.x,0,p.z);
    if(out.lengthSq()<1)out.set(0,0,1);
    out.normalize();
    if(name==='win'){orbit+=dt*.7;out.applyAxisAngle(UP,orbit)}
    const right=new THREE.Vector3().crossVectors(UP,out);
    // dar ekranda geri cekil
    const k=Math.max(1,Math.min(1.5,1.2/camera.aspect));
    wantPos.copy(p).addScaledVector(out,shot.dist*k).addScaledVector(right,shot.side*sign);
    wantPos.y=p.y+shot.h*k;
    wantLook.set(p.x,p.y+shot.look,p.z);
  }

  // yakin planda ayni karedeki diger piyonlar kadraji kapatmasin (visible'a dokunmadan, katmanla)
  function declutter(){
    const close=on&&(name==='hero'||name==='impact')&&target;
    for(const m of crowd?.()||[]){
      const hide=!!(close&&m!==target&&m.position.distanceTo(target.position)<2.2);
      if(m.userData.hidden!==hide){m.userData.hidden=hide;m.traverse(o=>o.layers.set(hide?1:0))}
    }
  }

  /* ---------------- ekran efektleri */
  function clearFx(){
    clearTimeout(fxT);fxT=0;
    layer.className='';
    if(fxResolve){const r=fxResolve;fxResolve=null;r()}
  }
  function fx(word,{sub='',tone='tomato',menace=false,ms=1200}={}){
    if(!on||document.hidden||spd>=15)return Promise.resolve(false);
    clearFx();
    void layer.offsetWidth; // animasyonu bastan baslat
    layer.querySelector('.word').textContent=word;
    layer.querySelector('.word').dataset.t=word;
    layer.querySelector('.sub').textContent=sub;
    layer.className=`show ${tone}${menace?' menace':''}`;
    const dur=Math.max(420,Math.round(ms/Math.max(1,spd)));
    fxPromise=new Promise(res=>{
      fxResolve=()=>res(true);
      fxT=setTimeout(()=>{
        fxT=0;layer.className='';
        if(fxResolve){const r=fxResolve;fxResolve=null;r()}
      },dur);
    });
    return fxPromise;
  }
  function impact(obj,word,opts={}){
    if(!on||document.hidden||spd>=15)return Promise.resolve(false);
    if(name!=='impact'&&name!=='win')back={name,target};
    sign*=-1;cut('impact',obj);backT=(opts.ms||1200)/1000/Math.max(1,spd);shake=opts.shake??.16;
    // kameraya don
    const out=new THREE.Vector3(obj.position.x,0,obj.position.z).normalize();
    if(opts.face)obj.rotation.y=Math.atan2(out.x,out.z);
    return fx(word,opts);
  }

  return {
    get on(){return on},
    get showing(){return !!fxResolve},
    waitClear(){return fxPromise},
    clearFx,
    set(v){
      if(v===on)return;on=v;
      if(on){pos.copy(camera.position);look.set(0,0,0);roll=0}
      else{clearFx();camera.fov=baseFov;camera.updateProjectionMatrix()}
      declutter();onOff?.(on);
    },
    cut(n,obj){if(name==='win')return;cut(n,obj)},
    reset(){name='hero';shot=SHOTS.hero;target=null;back=null;backT=0;orbit=0;shake=0;clearFx()},
    setSpeed(v){spd=Math.max(0.25,Number(v)||1)},
    impact,fx,
    update(dt){ // true donerse kamerayi yonetmen kontrol ediyor
      if(!on)return false;
      dt=Math.min(dt,.05);
      if(backT>0){backT-=dt;if(backT<=0&&back){cut(back.name,back.target);back=null}}
      compute(dt);declutter();
      const a=1-Math.exp(-dt*shot.speed*Math.min(spd,2));
      pos.lerp(wantPos,a);look.lerp(wantLook,a);roll+=(shot.roll*sign-roll)*a;
      camera.position.copy(pos);
      if(shake>.002){camera.position.x+=(Math.random()-.5)*shake;camera.position.y+=(Math.random()-.5)*shake;shake*=Math.exp(-dt*7)}
      camera.lookAt(look);camera.rotateZ(roll);
      if(Math.abs(camera.fov-shot.fov)>.05){camera.fov+=(shot.fov-camera.fov)*a;camera.updateProjectionMatrix()}
      return true;
    },
  };
}
