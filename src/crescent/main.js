import * as E from '../engine/index.js';
import { Engine } from '../engine/Engine.js';
import { GPU, FrameUniforms, G, SceneRenderer, SunShadows, LAYERS } from '../engine/webgpu.js';
import { CDLOD } from '../core/CDLOD.js';
import { Atmosphere, SUN_ILLUMINANCE } from '../sky/Atmosphere.js';
import { Sky, sunDirectionFromTime } from '../sky/Sky.js';
import { Environment } from '../sky/Environment.js';
import { OceanFFT } from '../ocean/OceanFFT.js';
import { WaterSurface } from '../ocean/WaterSurface.js';
import { WaterMaterial } from '../ocean/WaterMaterial.js';
import { createFoamTexture } from '../ocean/FoamTexture.js';
import { ShoreWaves } from '../ocean/ShoreWaves.js';
import { ShoreSim } from '../ocean/ShoreSim.js';
import { SurfFoam } from '../ocean/SurfFoam.js';
import { SeaDetail } from '../ocean/SeaDetail.js';
import { Caustics } from '../ocean/Caustics.js';
import { installUnderwaterLighting } from '../ocean/UnderwaterLighting.js';
import { RefractionPass } from '../ocean/RefractionPass.js';
import { WaterQuery } from '../ocean/WaterQuery.js';
import { WakeSim } from '../ocean/WakeSim.js';
import { Breakers } from '../ocean/Breakers.js';
import { Spray } from '../fx/Spray.js';
import { Underwater } from '../post/Underwater.js';
import { PostFX } from '../post/PostFX.js';
import { updateCameraVelocity } from '../post/CameraVelocity.js';
import { makeTerrain, heightAt, shoreZ, PanoramaClouds, buildWorld, makeSurfer, makeFirstPersonRig, makeGates, setBoardSkin } from './World.js';
import { Race, COURSE, START, RETURN_START, formatTime } from './Race.js';
import { hydrateIcons, setIcon } from './icons.js';
import { MarineLife } from './Fish.js';
import { Player, BEACH_START, EYE_HEIGHT } from './Player.js';
import { Observations, BOARD_SKINS, STATION, evaluatePhoto } from './Observations.js';
import { MARINE_SPECIES as SPECIES } from './FishSimulation.js';
import { SeaCycle } from './SeaCycle.js';
import { Tricks } from './Tricks.js';
import { Journal } from './Journal.js';
import { Inventory, QUICK_SLOTS } from './Inventory.js';
import { InventoryUI } from './InventoryUI.js';
import { poseArms, poseBody } from './Character.js';
import { Viewfinder, encodePhoto, lensFov } from './Viewfinder.js';
import { Harbor, MID_SCHOOL, PORT, ROUTES, BEACON } from './Harbor.js';
import { HarborUI } from './HarborUI.js';
import { trailPoint } from './Trail.js';

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const WEATHER=[{name:'晴朗',icon:'sun',coverage:.30,haze:1.15},{name:'少云',icon:'cloud-sun',coverage:.46,haze:1.45},{name:'多云',icon:'cloud',coverage:.62,haze:1.9},{name:'阴天',icon:'cloud-rain',coverage:.84,haze:3.1}];
const defaults={time:15.5,wind:7,chop:.9,swell:.68,weather:0,quality:.75,foam:true};
hydrateIcons();
$('reload').onclick=()=>location.reload();

class CrescentTide {
  constructor(){
    this.settings={...defaults};
    let best=null;
    try { best=Number(localStorage.getItem('crescent-tide-best-v1')); } catch {}
    this.race=new Race(best);
    let storage=null;try{storage=window.localStorage;}catch{}
    this.observations=new Observations(storage);
    this.cycle=new SeaCycle();
    this.tricks=new Tricks();
    this.tracked=null;
    this.harbor=new Harbor(storage);
    this.voyage=new HarborUI(this);
    this.inventory=new Inventory(storage,this.observations.data.started);
    this.photoMode=false;this.photoPending=false;this.lastShutter=-Infinity;
    this.position=new E.Vector3(BEACH_START.x,0,BEACH_START.z);
    this.totalDistance=0;this.pitch=-.04;
    this.keys=new Set();this.touch=new Set();this.paused=false;
    this.soundOn=false;
    this.target=new E.Vector3();this.cameraTarget=new E.Vector3();
    this.gpuErrors=[];this.ready=false;this.elapsedReal=0;this.simTime=38;
  }
  get yaw(){return this.player?.yaw??BEACH_START.yaw;}
  set yaw(value){if(this.player)this.player.yaw=value;}
  get speed(){return this.player?.speed??0;}
  async progress(percent,text){
    $('load-progress').style.width=percent+'%';$('load-text').textContent=text;
    await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  }
  async init(){
    await this.progress(4,'正在连接 WebGPU');
    this.engine=new Engine($('app'));await this.engine.init();
    GPU.device.addEventListener('uncapturederror',e=>this.gpuErrors.push(e.error.message));
    GPU.device.lost.then(()=>this.fail(new Error('图形设备连接中断，请重新加载。')));
    this.engine.meshRenderer.syncPipelines=false;
    this.scene=this.engine.scene;this.camera=this.engine.camera;
    this.camera.near=.1;this.camera.far=30000;this.camera.fov=58;this.camera.updateProjectionMatrix();
    this.camera.position.set(-118,5.5,118);this.camera.lookAt(-85,0,80);
    await this.progress(12,'正在铺开月牙海岸');
    this.terrain=makeTerrain();
    this.atmosphere=new Atmosphere(this.engine);
    this.clouds=new PanoramaClouds();
    this.sky=new Sky(this.atmosphere);this.sky.clouds=this.clouds;
    this.environment=new Environment(this.engine,this.scene,this.sky);
    this.shadows=new SunShadows({size:1024,splits:[15,70,300],lightMargin:100,normalBias:[.015,.06,.3],bias:.00002});
    await this.progress(25,'正在生成四级 FFT 海浪');
    this.fft=new OceanFFT(this.engine);
    this.foam=createFoamTexture(this.engine);
    this.lod=new CDLOD({gridSize:32,leafSize:8,levels:12,minY:-25,maxY:25});
    this.surface=new WaterSurface({fft:this.fft,cdlod:this.lod,foamTexture:this.foam});
    this.surface.terrain=this.terrain;
    this.detail=new SeaDetail();this.surface.detail=this.detail;
    this.shore=new ShoreWaves(this.terrain);this.surface.shore=this.shore;
    this.sim=new ShoreSim(this.engine,{terrainGPU:this.terrain,shore:this.shore,center:new E.Vector2(0,30),size:380,res:512});
    this.surface.shoreSim=this.sim;
    this.surfFoam=new SurfFoam({shoreSim:this.sim});this.surface.foamShading=args=>this.surfFoam.shading(args);
    this.caustics=new Caustics(this.engine,this.fft);this.caustics.detail=this.detail;
    this.uwLighting=installUnderwaterLighting({fft:this.fft,caustics:this.caustics,clouds:this.clouds,terrain:this.terrain,shore:this.shore,surface:this.surface,shoreSim:this.sim});
    await this.progress(40,'正在架起灯塔与浮标');
    this.world=await buildWorld(this.scene,this.terrain,this.sim);
    this.refreshExhibit();
    this.player=new Player(this.position,this.world.walkHeightAt,this.world.colliders);
    this.surfer=makeSurfer(this.scene);this.gates=makeGates(this.scene);
    this.engine.onResize.push(()=>this.updateFov());
    this.updateFov();
    this.wakeBody={
      position:new E.Vector3(),velocity:new E.Vector3(),driven:false,throttle:0,rpm:0,
      forward:out=>out.set(Math.sin(this.yaw),0,Math.cos(this.yaw)),
      model:{lines:{zAft:-1.45,wlEnd:1.55,bottomAt:(x,z)=>{
        const q=(x/.43)**2+(z/1.55)**2;
        return q<1?-.085*Math.sqrt(1-q):NaN;
      }}}
    };
    this.wake=new WakeSim(this.engine,{terrainGPU:this.terrain,boat:this.wakeBody});
    this.wake.dynamicPressure=.018;this.wake.sourceGain=.22;this.wake.amplitude.value=.6;
    this.surface.wake=this.wake;
    this.sr=new SceneRenderer(this.engine.meshRenderer,this.scene,this.camera);this.sr.background=this.sky.background;
    this.refraction=new RefractionPass({meshRenderer:this.engine.meshRenderer,scene:this.scene,camera:this.camera,sceneRenderer:this.sr,scale:.5});
    this.sr.onBeforeWater=()=>this.refraction.render(G.seaLevel.value);
    this.water=new WaterMaterial({surface:this.surface,sky:this.sky,sceneCopy:this.sr.opaqueCopy,sceneDepthHalf:this.sr.opaqueDepthHalf.texture,refraction:this.refraction});
    this.water.clouds=this.clouds;
    this.ocean=new E.Mesh(this.lod.geometry,this.water);this.ocean.frustumCulled=false;this.ocean.layers.set(LAYERS.WATER);this.scene.add(this.ocean);
    this.query=new WaterQuery(this.engine,this.surface);
    this.boardSlot=this.query.allocate('surfboard',1);
    this.gateSlot=this.query.allocate('buoys',COURSE.length);
    this.portSlot=this.query.allocate('port',1);
    this.floatSlot=this.query.allocate('fishing float',1);
    this.launchSlot=this.query.allocate('survey buoys, raft and dive boat',6);
    this.ghostSlot=this.query.allocate('personal trail',this.world.harbor.ghost.length);
    this.marineLife=new MarineLife(this.scene,heightAt,this.query);
    this.water.cameraWaterHeightNode=this.query.cameraState().x;
    this.spray=new Spray(this.engine,{query:this.query,terrain:this.terrain,sceneCopy:this.sr.opaqueCopy,clouds:this.clouds,gpuCapacity:16384,cpuCapacity:2048});
    this.scene.add(this.spray.mesh);
    this.breakers=new Breakers(this.engine,{surface:this.surface,shore:this.shore,terrainData:{heightAt},sky:this.sky,spray:this.spray,clouds:this.clouds});
    this.scene.add(this.breakers.mesh);
    this.underwater=new Underwater({depthTexture:this.sr.sceneRT.depthTexture,maskTexture:this.sr.waterMaskTexture,query:this.query,caustics:this.caustics,fft:this.fft});
    this.post=new PostFX(this.engine,{sceneRenderer:this.sr,camera:this.camera,underwater:this.underwater,clouds:this.clouds,sunDir:this.atmosphere.sunDir});
    this.firstPerson=await makeFirstPersonRig(this.scene,this.post.beauty.texture);
    this.post.autoExposure.enabled.value=0;
    this.post.motionBlur.shutter.value=0;
    this.post.flare.strength.value=.16;
    this.post.params.grain.value=.006;this.post.params.vignette.value=.18;
    this.post.setScale(.75);G.exposure.value=.55;G.time.value=this.simTime;
    this.applySettings();
    this.journal=new Journal(this.observations,{
      close:()=>this.closeJournal(),
      skin:id=>{if(this.observations.setSkin(id))this.applyBoardSkin();},
      race:options=>{this.closeJournal();this.startRace(options);},
      harbor:parent=>this.voyage.renderLog(parent),
      treasure:parent=>this.voyage.hunt.render(parent),
      island:parent=>this.voyage.island.render(parent),
      home:parent=>this.voyage.island.home.render(parent),
      fishing:parent=>this.voyage.fishing.render(parent),
      launch:parent=>this.voyage.launch.render(parent),
      refreshExhibit:()=>this.refreshExhibit(),
      tracked:()=>this.tracked,
      track:species=>{
        this.closeJournal();this.freeMode();this.tracked=species;
        if(this.photoMode)this.toggleCamera();
        this.toast(species===null?'已取消追踪':this.observations.data.started?
          `正在追踪${SPECIES[species].name} · 沿地图标记前进`:'先到观察站领取相机，再追踪访客');
      },
    });
    this.backpack=new InventoryUI(this.inventory,{
      close:()=>this.closeBackpack(),
      slot:index=>this.selectSlot(index),
      use:id=>{this.closeBackpack();this.useItem(id,this.inventory.activeItem===id);},
      sync:()=>{this.equipmentKey=null;this.syncEquipment();},
      canUseCamera:()=>this.canUseCamera,
    });
    this.applyBoardSkin();
    this.viewfinder=new Viewfinder(this);
    this.bind();
    await this.progress(56,'正在编译海水与阳光');
    this.post._build();this.post._outW=0;
    await GPU.pipelinesReady();
    await this.progress(76,'正在计算折射与水下焦散');
    // Include stowed equipment and out-of-view body meshes in the loading-screen warmup.
    this.engine.meshRenderer.precompiling=true;
    try{this.frame(1/60,false);}finally{this.engine.meshRenderer.precompiling=false;}
    await GPU.pipelinesReady();
    await GPU.queue.onSubmittedWorkDone();
    await this.progress(92,'海风就绪');
    for(let i=0;i<3;i++){this.frame(1/60,false);await GPU.queue.onSubmittedWorkDone();}
    if(this.gpuErrors.length)throw new Error('海域着色器初始化失败：'+this.gpuErrors[0].slice(0,180));
    $('interface').hidden=false;$('loading').hidden=true;
    this.ready=true;this.syncMode();this.syncEquipment();this.updateGateColors();
    this.engine.start(dt=>{try{this.frame(dt);}catch(e){this.fail(e);}});
  }
  applySettings(){
    const s=this.settings;
    this.fft.local.windSpeed=s.wind;this.fft.updateSpectrumUniforms();this.fft.choppiness.value=s.chop;
    G.windSpeed.value=s.wind;this.shore.amplitude.value=s.swell/2;
    this.surface.foamCoverage.value=s.foam?1:0;
    this.applySky();
    this.post.setScale(s.quality);
    $('comfort').checked=this.observations.data.comfort;
    $('droplets').checked=this.observations.data.droplets;
    $('dynamic-sea').checked=this.observations.data.dynamic;
    $('wind-label').textContent=s.wind.toFixed(1);$('wave-label').textContent=s.swell.toFixed(2);
    $('wind-value').value=s.wind.toFixed(1);$('chop-value').textContent=s.chop.toFixed(2);$('swell-value').value=s.swell.toFixed(2);
    $('time-value').textContent=this.clockLabel(s.time);
    $('weather-name').textContent=WEATHER[s.weather].name;
    setIcon($('weather-icon'),WEATHER[s.weather].icon);
    document.querySelectorAll('[data-weather]').forEach(b=>{b.classList.toggle('active',Number(b.dataset.weather)===s.weather);b.setAttribute('aria-pressed',Number(b.dataset.weather)===s.weather);});
  }
  clockLabel(time){
    const minutes=Math.round(time*60);
    return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
  }
  get freeSea(){return !this.harbor.run&&this.race.state==='free';}
  get canTrick(){return this.freeSea||this.race.route==='freestyle';}
  get visitor(){
    return this.freeSea&&this.observations.data.started&&this.tracked!==null?
      this.marineLife.visitors.animals.find(a=>a.species===this.tracked):null;
  }
  setDynamicSea(on){
    this.observations.setPreference('dynamic',on);
    $('dynamic-sea').checked=on;
    if(!on)this.applySettings();
  }
  applySky(){
    const preset=WEATHER[this.settings.weather];
    const mixed=!this.beforeVoyage&&this.cycle.from;
    const a=mixed?WEATHER[this.cycle.from.weather]:preset,b=mixed?WEATHER[this.cycle.next.weather]:preset;
    this.clouds.uniforms.fields.coverage.value=a.coverage+(b.coverage-a.coverage)*this.cycle.blend;
    this.atmosphere.mieScale.value=a.haze+(b.haze-a.haze)*this.cycle.blend;
  }
  manualSea(){
    this.cycle=new SeaCycle();
    if(this.observations.data.dynamic)this.setDynamicSea(false);
    else this.applySky();
  }
  updateSea(dt){
    if(!this.freeSea||!this.observations.data.dynamic||!dt)return;
    const result=this.cycle.update(dt,this.settings);
    if(!result)return;
    const {blend}=result,s=this.settings;
    this.applySky();
    this.shore.amplitude.value=s.swell/2;this.fft.choppiness.value=s.chop;
    G.windSpeed.value=s.wind;
    if(Math.abs(this.fft.local.windSpeed-s.wind)>.08||blend===1){
      this.fft.local.windSpeed=s.wind;this.fft.updateSpectrumUniforms();
    }
    if(blend===1){
      this.applySettings();
      if(!this.photoMode)this.toast(`海况 · ${this.cycle.title}`);
    }
  }
  bind(){
    const canvas=this.engine.canvas;
    window.addEventListener('keydown',e=>{
      if(this.voyage.dialog.open)return;
      if(this.journal.preview.open)return;
      if(!$('settings').hidden&&!['KeyB','KeyL'].includes(e.code)){
        if(e.code==='Escape'){
          e.preventDefault();
          if(!e.repeat)this.closeMenu();
        }
        return;
      }
      if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
      if(e.target.closest?.('button')&&['Enter','Space'].includes(e.code)){
        if(e.repeat)e.preventDefault();
        return;
      }
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Escape','ControlLeft','ControlRight'].includes(e.code))e.preventDefault();
      if(e.repeat)return;
      const slotMatch=/^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if($('backpack').open){
        if(e.code==='Escape'||e.code==='KeyB'){e.preventDefault();this.closeBackpack();}
        else if(slotMatch){e.preventDefault();this.closeBackpack();this.selectSlot(Number(slotMatch[1])-1);}
        return;
      }
      if($('journal').open){if(e.code==='Escape'||e.code==='KeyL'){e.preventDefault();this.closeJournal();}return;}
      if(e.code==='KeyB'&&!this.paused&&!$('result').open){this.openBackpack();return;}
      if(e.code==='KeyL'&&!this.paused&&!$('result').open){this.openJournal(this.logTab);return;}
      if(this.paused&&e.code!=='Escape')return;
      if(slotMatch){e.preventDefault();this.selectSlot(Number(slotMatch[1])-1);return;}
      this.keys.add(e.code);
      if(e.code==='KeyR')this.restartCurrent();
      if(e.code==='KeyH')this.voyage.launch.toggle();
      if(e.code==='KeyT')this.voyage.launch.dive.toggle();
      if(e.code==='KeyJ')this.jumpQueued=true;
      if(e.code==='KeyF')this.toggleBoard();
      if(e.code==='KeyQ')this.toggleCamera();
      if(e.code==='KeyE'&&!this.photoMode)this.interactStation();
      if(e.code==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();this.requestPhoto();}
      if(e.code==='Escape'){
        if($('result').open){this.freeMode();return;}
        if(this.photoMode&&!this.paused){this.toggleCamera();return;}
        if(this.paused)this.resume();else this.pause();
      }
      if(e.code==='KeyM')this.toggleSound();
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>{this.keys.clear();this.touch.clear();if(this.ready&&!this.paused)this.pause();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.ready&&!this.paused)this.pause();});
    document.querySelectorAll('[data-control]').forEach(b=>{
      b.addEventListener('pointerdown',e=>{
        if(!$('settings').hidden)return;
        e.preventDefault();b.setPointerCapture(e.pointerId);this.touch.add(b.dataset.control);
        if(b.dataset.control==='up'&&this.player.mode==='surf')this.jumpQueued=true;
      });
      const release=()=>this.touch.delete(b.dataset.control);
      b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);
    });
    let pointer=null;
    canvas.addEventListener('pointerdown',e=>{
      if(this.paused||!$('settings').hidden||$('result').open)return;
      if(document.pointerLockElement===canvas&&this.photoMode&&e.button===0){this.requestPhoto();return;}
      canvas.focus();pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:0,type:e.pointerType};
      if(document.pointerLockElement!==canvas)canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(document.pointerLockElement===canvas)return;
      if(!pointer||pointer.id!==e.pointerId)return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      this.look(dx,dy,e.pointerType==='touch'?.004:.003);
      pointer.moved+=Math.abs(dx)+Math.abs(dy);
      pointer.x=e.clientX;pointer.y=e.clientY;
    });
    canvas.addEventListener('pointerup',e=>{
      if(this.photoMode&&pointer?.type==='mouse'&&pointer.moved<5&&e.button===0){
        pointer=null;this.requestPhoto();return;
      }
      if(pointer?.type==='mouse'&&pointer.moved<5&&!this.paused&&canvas.requestPointerLock){
        if(canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id);
        try{const pending=canvas.requestPointerLock();pending?.catch(()=>{});}catch{}
      }
      pointer=null;
    });
    canvas.addEventListener('pointercancel',()=>pointer=null);
    document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)this.look(e.movementX,e.movementY,.0024);});
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement!==canvas){this.keys.clear();pointer=null;}
    });
    $('start-race').onclick=()=>this.openJournal('equipment');$('mode-race').onclick=()=>this.openJournal('equipment');
    $('mode-harbor').onclick=()=>this.openJournal('harbor');
    $('mode-free').onclick=()=>this.freeMode();$('restart').onclick=()=>this.restartRace();
    $('pause').onclick=$('menu-pause').onclick=()=>this.pause();$('resume').onclick=()=>this.resume();
    $('pause-dialog').addEventListener('cancel',e=>{e.preventDefault();this.resume();});
    $('quit-race').onclick=()=>this.freeMode();
    $('result').addEventListener('cancel',e=>{e.preventDefault();this.freeMode();});
    $('result-close').onclick=()=>this.freeMode();$('again').onclick=()=>this.restartRace();
    $('reset-position').onclick=()=>{this.closeMenu();this.restartCurrent();};
    $('backpack-open').onclick=()=>this.openBackpack();
    $('station-interact').onclick=()=>this.interactStation();
    $('journal-open').onclick=()=>this.openJournal(this.logTab);
    $('level-view').onclick=()=>{this.closeMenu();this.pitch=0;};
    $('settings-open').onclick=()=>$('settings').hidden?this.openMenu():this.closeMenu();
    $('settings-close').onclick=()=>this.closeMenu();
    const tabs=Array.from($('settings').querySelectorAll('[role=tab]'));
    for(const tab of tabs){
      tab.onclick=()=>this.setMenuTab(tab);
      tab.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();
        const step=e.key==='ArrowLeft'?-1:1;
        const next=tabs[(tabs.indexOf(tab)+step+tabs.length)%tabs.length];
        this.setMenuTab(e.key==='Home'?tabs[0]:e.key==='End'?tabs.at(-1):next);
      };
    }
    document.addEventListener('click',e=>{
      if(!e.target.closest('#settings,#settings-open'))this.closeMenu();
    });
    $('sound').onclick=()=>this.toggleSound();
    $('fullscreen').hidden=!document.fullscreenEnabled;
    document.addEventListener('fullscreenchange',()=>{
      $('fullscreen').setAttribute('aria-pressed',!!document.fullscreenElement);
      $('fullscreen-label').textContent=document.fullscreenElement?'退出全屏':'全屏';
    });
    $('fullscreen').onclick=async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{this.toast('当前窗口暂不支持全屏');}
    };
    $('dynamic-sea').onchange=()=>this.setDynamicSea($('dynamic-sea').checked);
    $('next-sea').onclick=()=>{
      if(!this.freeSea)return;
      if(!this.observations.data.dynamic)this.setDynamicSea(true);
      this.cycle.advance(this.settings);
    };
    for(const id of ['time','wind','chop','swell','quality'])$(id).addEventListener('input',()=>{
      if(id!=='quality'&&this.freeSea)this.manualSea();
      this.settings[id]=Number($(id).value);
      // Reinitialize only the spectrum when a spectral input changes.
      if(id==='wind'){this.fft.local.windSpeed=this.settings.wind;this.fft.updateSpectrumUniforms();G.windSpeed.value=this.settings.wind;$('wind-label').textContent=this.settings.wind.toFixed(1);$('wind-value').value=this.settings.wind.toFixed(1);}
      if(id==='chop'){this.fft.choppiness.value=this.settings.chop;$('chop-value').textContent=this.settings.chop.toFixed(2);}
      if(id==='swell'){this.shore.amplitude.value=this.settings.swell/2;$('wave-label').textContent=this.settings.swell.toFixed(2);$('swell-value').value=this.settings.swell.toFixed(2);}
      if(id==='time')$('time-value').textContent=this.clockLabel(this.settings.time);
      if(id==='quality')this.post.setScale(this.settings.quality);
    });
    $('foam').onchange=()=>{this.settings.foam=$('foam').checked;this.surface.foamCoverage.value=this.settings.foam?1:0;};
    for(const key of ['comfort','droplets'])$(key).onchange=()=>{
      this.observations.setPreference(key,$(key).checked);
      if(key==='comfort')this.updateFov();
    };
    $('debug').onchange=()=>{this.water.debugMode.value=Number($('debug').value);};
    document.querySelectorAll('[data-weather]').forEach(b=>b.onclick=()=>{
      if(this.freeSea)this.manualSea();
      this.settings.weather=Number(b.dataset.weather);
      this.clouds.uniforms.fields.coverage.value=WEATHER[this.settings.weather].coverage;
      this.atmosphere.mieScale.value=WEATHER[this.settings.weather].haze;
      $('weather-name').textContent=WEATHER[this.settings.weather].name;setIcon($('weather-icon'),WEATHER[this.settings.weather].icon);
      document.querySelectorAll('[data-weather]').forEach(el=>{el.classList.toggle('active',el===b);el.setAttribute('aria-pressed',el===b);});
    });
    $('reset-settings').onclick=()=>{
      this.cycle=new SeaCycle();
      this.settings={...defaults};for(const k of ['time','wind','chop','swell','quality'])$(k).value=this.settings[k];
      $('foam').checked=true;$('debug').value='0';this.water.debugMode.value=0;this.applySettings();this.toast('海况已恢复');
    };
  }
  updateFov(){
    this.camera.fov=this.photoMode?lensFov(this.camera.aspect,this.viewfinder.zoom):(this.camera.aspect<1?90:76);
    this.camera.updateProjectionMatrix();
  }
  look(dx,dy,sensitivity){
    if(this.paused||this.voyage.fishing.active||$('result').open||!$('settings').hidden)return;
    if(this.voyage.launch.dive.active){
      if(dx)this.harbor.run.steer=false;
    }else if(this.voyage.launch.active){
      this.pitch=clamp(this.pitch-dy*sensitivity,-.58,.25);
      return;
    }
    if(this.photoMode)sensitivity/=this.viewfinder.zoom;
    this.yaw-=dx*sensitivity;
    this.pitch=clamp(this.pitch-dy*sensitivity,-1.38,1.38);
  }
  unlockPointer(){if(document.pointerLockElement)document.exitPointerLock();}
  setMenuTab(active){
    for(const tab of $('settings').querySelectorAll('[role=tab]')){
      tab.setAttribute('aria-selected',tab===active);
      tab.tabIndex=tab===active?0:-1;
      const panel=$(tab.getAttribute('aria-controls'));
      panel.hidden=tab!==active;
      if(tab===active)panel.scrollTop=0;
    }
    active.focus({preventScroll:true});
  }
  openMenu(){
    this.unlockPointer();this.keys.clear();this.touch.clear();this.jumpQueued=false;
    $('reset-label').textContent=this.freeSea?'返回起点':'重新开始';
    $('settings').hidden=false;
    $('settings-open').setAttribute('aria-expanded','true');
    this.setMenuTab($('menu-settings-tab'));
  }
  closeMenu(){
    if($('settings').hidden)return;
    const focused=$('settings').contains(document.activeElement)||document.activeElement===$('settings-open');
    $('settings').hidden=true;
    $('settings-open').setAttribute('aria-expanded','false');
    if(focused)this.engine.canvas.focus({preventScroll:true});
  }
  toggleBoard(){
    this.useItem('board',this.inventory.activeItem==='board');
  }
  canEquip(id){
    if(this.voyage.fishing.diveActive){this.toast('先收网回港，再切换装备');return false;}
    if(this.voyage.launch.active){this.toast('回港后可切换装备');return false;}
    if(this.voyage.fishing.active){this.toast('先收竿离开，再切换装备');return false;}
    if(id==='camera'&&!this.observations.data.started){this.toast('防水相机在栈桥观察站');return false;}
    if(id==='camera'&&!this.canUseCamera){this.toast('冲浪挑战中不可使用相机');return false;}
    return true;
  }
  selectSlot(index){
    if(this.paused||this.race.state==='finished'||this.photoPending)return;
    if(!Number.isInteger(index)||index<0||index>=QUICK_SLOTS)return;
    this.inventory.cameraOwned=this.observations.data.started;
    if(!this.canEquip(this.inventory.slots[index]))return;
    if(this.inventory.select(index))this.applyEquipment();
  }
  useItem(id,stow=false){
    if(this.paused||this.race.state==='finished'||this.photoPending)return;
    this.inventory.cameraOwned=this.observations.data.started;
    if(!stow&&!this.canEquip(id))return;
    if(stow)this.inventory.stow();
    else if(!this.inventory.equip(id))return;
    this.applyEquipment();
  }
  applyEquipment(){
    const board=this.inventory.activeItem==='board';
    if(this.player.boardEquipped!==board)this.player.toggleBoard();
    this.photoMode=this.inventory.activeItem==='camera';
    this.updateFov();this.syncEquipment();
  }
  syncEquipment(){
    const active=this.player.boardEquipped;
    this.inventory.cameraOwned=this.observations.data.started;
    const key=`${active}:${this.player.mode}:${this.photoMode}:${this.observations.data.started}:${this.race.state}:${this.canUseCamera}:${this.canTrick}:${this.inventory.slots.join(',')}:${this.inventory.selectedSlot}:${this.inventory.activeItem}`;
    if(key===this.equipmentKey)return;
    this.equipmentKey=key;
    this.backpack.sync(this.canUseCamera,this.player.mode);
    $('descend').disabled=this.player.mode!=='swim';
    $('ascend').disabled=this.player.mode==='surf'&&!this.canTrick;
    $('ascend').title=this.player.mode==='surf'?'腾空 (J)':this.player.mode==='walk'?'跳跃 (空格)':'上浮 (空格)';
    $('ascend').setAttribute('aria-label',$('ascend').title);
    $('interface').dataset.grounded=String(this.player.mode==='walk');
    this.viewfinder.sync(this.photoMode);
  }
  toggleCamera(){
    this.useItem('camera',this.inventory.activeItem==='camera');
  }
  openBackpack(){
    if($('result').open||$('pause-dialog').open||$('journal').open)return;
    this.unlockPointer();this.keys.clear();this.touch.clear();
    this.closeMenu();
    this.paused=true;this.race.pause();
    this.inventory.cameraOwned=this.observations.data.started;
    this.backpack.render();
    if(!$('backpack').open)$('backpack').showModal();
  }
  closeBackpack(){
    if($('backpack').open)$('backpack').close();
    this.paused=false;this.race.resume();this.keys.clear();this.touch.clear();
    this.syncEquipment();
    this.engine.canvas.focus({preventScroll:true});
  }
  get logTab(){return this.voyage.launch.active?'launch':this.voyage.fishing.active||this.voyage.fishing.diveActive?'fishing':'records';}
  openJournal(tab='records'){
    if($('result').open||$('pause-dialog').open||$('backpack').open)return;
    this.unlockPointer();this.keys.clear();this.touch.clear();
    this.closeMenu();
    this.paused=true;this.race.pause();
    this.journal.tab=tab;this.journal.render();$('journal').scrollTop=0;
    if(!$('journal').open)$('journal').showModal();
  }
  closeJournal(){
    if($('journal').open)$('journal').close();
    this.paused=false;this.race.resume();this.keys.clear();this.touch.clear();
    if(this.photoMode){this.viewfinder.updateAlbum();this.engine.canvas.focus({preventScroll:true});}
  }
  applyBoardSkin(){
    const skin=BOARD_SKINS.find(s=>s.id===this.observations.data.skin)||BOARD_SKINS[0];
    setBoardSkin(this.surfer.board,skin.color);setBoardSkin(this.firstPerson.heldBoard,skin.color);
    this.backpack?.setBoardColor(skin.color);
  }
  interactStation(){
    if(this.paused||this.race.state!=='free')return;
    if(this.harbor.run){this.voyage.interact();return;}
    if(this.voyage.fishing.shop){this.openJournal('fishing');return;}
    if(this.voyage.fishing.nearby!==-1){this.voyage.fishing.start(this.voyage.fishing.nearby);return;}
    if(this.voyage.island.nearCamp){this.openJournal('island');return;}
    if(this.voyage.island.home.action){this.voyage.island.home.open();return;}
    if(this.voyage.hunt.bottleNearby){
      this.voyage.hunt.resume();this.voyage.hunt.interact();return;
    }
    const event=this.observations.interact(this.position,this.player.mode);
    if(event==='started'){
      this.toast('已领取防水相机 · 打开日志可接取海湾值守');this.chime(750);
      this.syncEquipment();
    }else if(event==='completed'){
      this.applyBoardSkin();this.chime(1100);this.toast('海湾观察完成 · 银潮板面与暮色返航已开放');
      this.openJournal('equipment');
    }else if(event)this.openJournal();
  }
  requestPhoto(){
    if(!this.photoMode||this.paused||this.photoPending||performance.now()-this.lastShutter<350)return;
    this.lastShutter=performance.now();this.photoPending=true;$('shutter').disabled=true;
  }
  photoView(){
    return {x:this.camera.position.x,y:this.camera.position.y,z:this.camera.position.z,
      yaw:this.yaw,pitch:this.pitch,fov:this.camera.fov,aspect:this.camera.aspect,
      underwater:this.camera.position.y<G.cameraWaterHeight.value-.12};
  }
  evaluatePhoto(schoolIndex=null){
    return evaluatePhoto(this.marineLife.subjects,this.photoView(),
      {heightAt,colliders:this.world.colliders,pier:true},schoolIndex);
  }
  subjectInView(){
    const animal=this.visitor;
    if(animal){
      const shot=this.evaluatePhoto(animal.school.index);
      if(shot.species!==null)return shot;
    }
    return this.evaluatePhoto();
  }
  refreshExhibit(){
    const photo=this.observations.exhibit;
    if(this.exhibitId===photo?.id)return;
    this.exhibitId=photo?.id;
    this.world.displayPhoto(photo);
  }
  capturePhoto(){
    try{
      const result=this.subjectInView(),image=encodePhoto(this.engine.canvas);
      const collected=this.observations.hasSkin('lagoon');
      const event=this.observations.record(result,image);
      this.refreshExhibit();
      this.viewfinder.updateAlbum();
      this.lastPhoto=result;this.eventSound('shutter');
      $('photo-flash').classList.remove('expose');void $('photo-flash').offsetWidth;$('photo-flash').classList.add('expose');
      const title=result.vortex?'银色旋涡':SPECIES[result.species]?.name;
      this.toast(title?`${title} · 清晰度 ${result.score}${event==='progress'?' · 新观察已记录':''}`:'已存入相册');
      if(event==='progress')this.chime(870);
      if(this.visitor&&result.species===this.tracked&&result.score>=50){
        this.toast(`${title} · ${result.score} 分 · 远洋访客已收录`);
        this.chime(960);this.tracked=null;
      }
      if(!collected&&this.observations.hasSkin('lagoon'))this.toast('访客收集完成 · 已解锁「深湾来客」板面');
      if(this.harbor.run?.phase==='photo'){
        const shot=this.evaluatePhoto(MID_SCHOOL);
        if(this.harbor.photograph(shot,this.observations.data.photos[0]?.id)){
          this.toast(`银潮已记录 · ${shot.score} 分 · 收起相机，上板前往 6 号门`);
          this.chime(950);this.updateGateColors();
        }else this.toast(shot.vortex?'清晰度不足 50 · 靠近鱼群再拍':this.voyage.photoHint());
      }
      if(this.observations.storageWarning)this.toast('照片已拍摄，本地空间不足或存储不可用；关闭后可能无法保留');
    }catch(error){console.warn('Photo capture failed',error);this.toast('照片未能保存，请稍后重试');}
    finally{this.photoPending=false;$('shutter').disabled=false;}
  }
  resetPosition(forRace=false,start=null){
    this.tricks.reset();this.jumpQueued=false;
    clearTimeout(this.toastTimer);$('toast').classList.remove('show');
    this.player.reset(start||(forRace?START:BEACH_START),forRace);
    this.inventory.stow();this.photoMode=false;
    if(forRace)this.inventory.equip('board');
    this.updateFov();
    this.pitch=forRace?-.08:-.04;this.keys.clear();this.touch.clear();
    this.height=0;this.lastHeight=undefined;this.lastHeightTime=undefined;
    this.lastHeightVersion=-1;this.verticalSpeed=0;this.syncEquipment();
  }
  restartRace(){this.startRace({practice:this.race.practice,route:this.race.route});}
  get canUseCamera(){return this.race.state==='free'&&!['sprint','carve','fishing','divecatch','launch'].includes(this.harbor.run?.mode);}
  restartCurrent(){
    const r=this.harbor.run;
    if(r?.mode==='treasure')this.voyage.hunt.resume(true);
    else if(this.voyage.launch.active)this.voyage.launch.start(r.call,r.firstSite);
    else if(r?.mode==='fishing')this.voyage.fishing.start(r.spot);
    else if(r?.mode==='divecatch')this.voyage.fishing.startDive(r.site);
    else if(r?.mode==='island')this.voyage.island.start();
    else if(r)this.voyage.start(r.mode,r.route||'near',r.practice);
    else if(this.race.state==='racing')this.restartRace();
    else this.resetPosition();
  }
  setVoyageWeather(silver,overrides={}){
    const keys=['time','wind','chop','swell','weather'];
    if(silver!==null){
      this.beforeVoyage=Object.fromEntries(keys.map(k=>[k,this.settings[k]]));
      Object.assign(this.settings,{time:silver?17.3:16,wind:7,chop:.9,swell:.68,weather:silver?1:0},overrides);
    }else if(this.beforeVoyage){
      Object.assign(this.settings,this.beforeVoyage);this.beforeVoyage=null;
    }else return;
    for(const k of keys)if($(k))$(k).value=this.settings[k];
    document.querySelectorAll('#time,#wind,#chop,#swell,[data-weather],#reset-settings').forEach(el=>el.disabled=silver!==null);
    this.applySettings();
  }
  startRace(options={}){
    if(options.route==='return'&&!this.observations.data.completed){this.toast('完成海湾观察后开放返航路线');return;}
    if($('journal').open)this.closeJournal();
    if(!this.freeSea)this.freeMode();
    for(const d of [$('result'),$('pause-dialog')])if(d.open)d.close();
    this.photoMode=false;this.updateFov();this.paused=false;
    this.race.start(options);this.resetPosition(true,options.route==='return'?RETURN_START:START);
    this.setVoyageWeather(false,options.route==='return'?{time:17.2,wind:9,swell:.9,weather:1}:
      options.route==='freestyle'?{wind:9,swell:1.2,weather:1}:{time:defaults.time});
    this.syncMode();this.syncEquipment();this.updateGateColors();
    if(options.route!=='freestyle')this.toast(options.practice?'自由练习 · 沿浮标熟悉海湾':options.route==='return'?'暮色返航 · 新的浮标顺序':'出发，追上第一道海风');
    this.chime(520);
  }
  freeMode(){
    this.tricks.reset();this.jumpQueued=false;
    const leaveBoat=this.voyage.launch.active||this.voyage.fishing.diveActive;
    if(this.voyage.fishing.diveActive){
      this.marineLife.simulation.caught=null;
      this.voyage.fishing.dive.leave();
    }
    this.harbor.run=null;this.setVoyageWeather(null);
    if(leaveBoat)this.resetPosition(false,{x:96,z:12,yaw:0});
    this.race.reset();this.paused=false;
    clearTimeout(this.toastTimer);$('toast').classList.remove('show');
    for(const d of [$('result'),$('pause-dialog')])if(d.open)d.close();
    this.syncMode();this.syncEquipment();this.updateGateColors();
  }
  syncMode(){
    const race=this.race.state!=='free';
    $('interface').dataset.voyage=String(!!this.harbor.run);
    $('interface').dataset.launch=String(this.voyage.launch.active);
    $('launch-tools').hidden=!this.voyage.launch.active;
    const diving=this.voyage.launch.dive.active;
    $('interface').dataset.diving=String(diving);
    $('dive-gauge').hidden=!diving;
    $('dive-home').hidden=!diving;
    $('interface').dataset.fishing=String(this.voyage.fishing.active);
    $('fishing-panel').hidden=!this.voyage.fishing.active;
    const net=this.voyage.fishing.diveActive;
    $('interface').dataset.divecatch=String(net);
    $('dive-panel').hidden=!net;
    $('net-target').hidden=true;
    $('interface').dataset.freestyle=String(this.race.route==='freestyle');
    const current=race?'mode-race':this.harbor.run?'mode-harbor':'mode-free';
    for(const id of ['mode-free','mode-harbor','mode-race']){
      $(id).classList.toggle('active',current===id);
      $(id).setAttribute('aria-pressed',String(current===id));
    }
    $('race-hud').hidden=!race;$('free-actions').hidden=race;$('race-actions').hidden=!race;
    $('map-status').textContent=race?'逐浪计时':'自由探索';
    $('observation-hud').hidden=race;
    $('observation-hud').querySelector('.objective-progress').hidden=false;
    $('start-race').hidden=!!this.harbor.run;
    $('station-interact').hidden=true;
    this.world.harbor.port.visible=!!this.harbor.run?.route||this.voyage.launch.active;
  }
  pause(){
    if(this.paused||$('result').open)return;
    this.closeMenu();
    this.paused=true;this.race.pause();this.keys.clear();this.touch.clear();this.unlockPointer();$('pause-dialog').showModal();
  }
  resume(){this.paused=false;this.race.resume();if($('pause-dialog').open)$('pause-dialog').close();this.keys.clear();}
  updateGateColors(){
    const r=this.harbor.run;
    const {port,turns,pennants}=this.world.harbor;
    port.visible=this.voyage.launch.active||!!r?.route&&r.practice===null;
    pennants.visible=!!(this.harbor.data.records.near&&this.harbor.data.records.outer);
    turns.forEach((root,i)=>root.visible=r?.mode==='carve'&&i===r.index&&r.phase==='sail');
    this.gates.forEach((gate,i)=>{
      if(r){
        const order=ROUTES[r.route]?.gates.indexOf(i+1)??-1;
        const on=order>=0&&order<r.index;
        const active=order===r.index&&r.phase!=='photo'&&r.phase!=='finished';
        gate.arch.visible=active;
        gate.accent.uniforms.color.value.setHex(active?0xf4b555:on?0x88ffde:0x90b6af);
        gate.accent.uniforms.emissive.value.setHex(active?0xb46a22:on?0x43bc99:0x031310);
        if(order>=0){
          const prev=order===0?BEACON:COURSE[ROUTES[r.route].gates[0]-1];
          gate.group.rotation.y=Math.atan2(COURSE[i].x-prev.x,COURSE[i].z-prev.z);
        }
        return;
      }
      gate.group.rotation.y=gate.yaw;
      const active=this.race.state!=='free'&&this.race.course[this.race.index]===COURSE[i],
        done=this.race.state!=='free'&&this.race.course.slice(0,this.race.index).includes(COURSE[i]);
      gate.accent.uniforms.color.value.setHex(active?0xf2c26a:done?0x45645e:0x90b6af);
      gate.accent.uniforms.emissive.value.setHex(active?0x58441b:0x031310);
      gate.arch.visible=!done&&this.race.state!=='free'&&this.race.route!=='freestyle';
    });
  }
  physics(dt){
    if(this.paused||this.race.state==='finished')return;
    if(this.voyage.fishing.active){this.voyage.fishing.update(dt);return;}
    if(this.harbor.run?.phase==='countdown'){
      this.voyage.update(dt,this.position);return;
    }
    const f=this.keys.has('KeyW')||this.keys.has('ArrowUp')||this.touch.has('forward');
    const brake=this.keys.has('KeyS')||this.keys.has('ArrowDown')||this.touch.has('brake');
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||this.touch.has('left');
    const right=this.keys.has('KeyD')||this.keys.has('ArrowRight')||this.touch.has('right');
    if(this.voyage.launch.active){
      if(this.voyage.launch.dive.active){
        this.voyage.launch.dive.swim(dt,{
          forward:Number(f)-Number(brake),turn:Number(left)-Number(right),
          fast:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||this.touch.has('fast'),
          up:this.keys.has('Space')||this.touch.has('up'),
          down:this.keys.has('ControlLeft')||this.keys.has('ControlRight')||this.keys.has('KeyC')||this.touch.has('down'),
        },this.waterSample());
        return;
      }
      this.voyage.launch.drive(dt,{forward:f,brake,turn:Number(left)-Number(right)});return;
    }
    const shift=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||this.touch.has('fast');
    const space=this.keys.has('Space')||this.touch.has('up');
    const prev={x:this.position.x,z:this.position.z};
    const surf=this.player.mode==='surf';
    const arrowTurn=Number(this.keys.has('ArrowLeft'))-Number(this.keys.has('ArrowRight'));
    const side=Number(this.keys.has('KeyD')||this.touch.has('right'))-Number(this.keys.has('KeyA')||this.touch.has('left'));
    const q=this.waterSample();
    const oldMode=this.player.mode,oldSteps=this.player.steps,oldYaw=this.yaw;
    this.player.update(dt,{
      forward:Number(f)-Number(brake),strafe:surf?0:side,
      turn:surf?(this.tricks.airborne?0:Number(left)-Number(right)):arrowTurn,
      fast:shift||(surf&&this.keys.has('Space')),up:space,
      down:this.keys.has('ControlLeft')||this.keys.has('ControlRight')||this.keys.has('KeyC')||this.touch.has('down'),
      pitch:this.pitch,swimScale:this.voyage.fishing.dive.run?.swimScale,
    },q);
    if(this.canTrick){
      const trick=this.tricks.update(dt,this.player,Number(left)-Number(right),
        this.jumpQueued||this.keys.has('KeyJ')||this.touch.has('up'));
      if(trick?.landed)this.eventSound('splash');
      if(trick?.points)this.chime(460+this.tricks.combo*95);
      if(this.race.route==='freestyle'){
        this.race.score=this.tricks.score;this.race.combo=this.tricks.combo;
      }
    }
    this.jumpQueued=false;
    if(this.ready&&oldMode!==this.player.mode&&this.player.mode!=='walk'){
      this.eventSound('splash');
      this.spray.emit(new E.Vector3(this.position.x,q.height+.08,this.position.z),new E.Vector3(0,1.4,0),12,.035,0);
    }
    if(this.player.mode==='walk'&&Math.floor(oldSteps/.9)!==Math.floor(this.player.steps/.9))
      this.eventSound(this.player.depth>.1?'wade':'step');
    this.totalDistance+=Math.hypot(this.position.x-prev.x,this.position.z-prev.z);
    if(this.harbor.run)this.voyage.update(dt,prev,this.yaw-oldYaw);
    const event=this.race.update(dt,prev,this.position,this.speed,this.player.mode==='surf');
    if(event==='checkpoint'){this.updateGateColors();this.toast(`浮标 ${String(this.race.index).padStart(2,'0')} · +${this.race.lastGateScore} · 连续 ×${this.race.combo}`);this.chime(600+this.race.index*60);}
    if(event==='finished')this.finish();
    this.syncEquipment();
  }
  finish(){
    this.updateGateColors();this.player.stop();this.unlockPointer();this.chime(1050);
    $('result-time').textContent=this.race.practice?`${this.race.score} 分`:formatTime(this.race.elapsed);
    $('result-record').textContent=this.race.practice?'自由练习完成，不计入计时纪录':this.race.record?'个人新纪录，海风为你记下。':this.race.route==='return'?'暮色返航完成':'已完成全部 8 个浮标';
    $('result-distance').textContent=Math.round(this.race.distance)+' m';
    $('result-speed').textContent=(this.race.topSpeed*3.6).toFixed(1)+' km/h';
    $('result-score').textContent=this.race.score;
    const freestyle=this.race.route==='freestyle';
    $('result').querySelector('h2').textContent=freestyle?'自由式 · 90 秒':'这一浪，漂亮。';
    if(freestyle){
      const d=this.observations.data,record=this.tricks.score>d.freestyle;
      const unlocked=!this.observations.hasSkin('spin')&&this.tricks.score>=1000;
      if(record){d.freestyle=this.tricks.score;this.observations.save();}
      $('result-time').textContent=`${this.tricks.score} 分`;
      $('result-record').textContent=`${record?'个人新纪录':'最佳 '+d.freestyle+' 分'} · ${this.tricks.count} 次动作 · 最高 ×${this.tricks.peak}`;
      if(unlocked)$('result-record').textContent+=' · 已解锁「暮紫旋风」';
    }
    $('race-progress').style.width='100%';$('checkpoint-label').textContent=freestyle?'自由式结束':'全部浮标已通过';$('gate-distance').textContent='';
    if(this.race.record)try{localStorage.setItem('crescent-tide-best-v1',String(this.race.best));}catch{}
    this.closeMenu();
    $('result').showModal();
  }
  waterSample(){
    let h=G.seaLevel.value,nx=0,nz=0;
    const ri=this.query.resultInputs,idx=this.boardSlot*4;
    // Ignore old samples after a restart teleports the board to a different place.
    if(this.query.cpuValid&&Math.hypot(this.position.x-ri[idx],this.position.z-ri[idx+1])<4){
      const q=this.query.get(this.boardSlot);nx=Number.isFinite(q.nx)?q.nx:0;nz=Number.isFinite(q.nz)?q.nz:0;
      if(this.query.version!==this.lastHeightVersion){
        const age=Math.max(.016,this.query.resultTime-(this.lastHeightTime||this.query.resultTime-.016));
        this.verticalSpeed=clamp((q.height-(this.lastHeight??q.height))/age,-3,3);
        this.lastHeight=q.height;this.lastHeightTime=this.query.resultTime;this.lastHeightVersion=this.query.version;
      }
      const ny=Math.sqrt(Math.max(.1,1-nx*nx-nz*nz));
      h=q.height-nx/ny*(this.position.x-ri[idx])-nz/ny*(this.position.z-ri[idx+1]);
      h+=this.verticalSpeed*Math.min(.06,this.query.latency);
    }
    if(!Number.isFinite(h))h=G.seaLevel.value;
    return {height:h,nx,nz};
  }
  updatePose(dt){
    this.world.wreck.update(this.voyage.hunt.book.data,this.position,G.time.value);
    this.world.island.update(this.voyage.island.book,this.harbor.run,G.time.value);
    const {height:h,nx,nz}=this.waterSample();
    this.height=damp(this.height??h,h,12,dt);
    const boating=this.player.mode==='boat';
    if(boating)this.position.y=this.height;
    this.surfer.root.position.set(this.position.x,this.height+.09+this.tricks.lift,this.position.z);
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    this.surfer.root.rotation.set(clamp(nx*sin+nz*cos,-.35,.35),this.yaw,clamp(-nx*cos+nz*sin,-.25,.25),'YXZ');
    this.surfer.root.rotateY((this.tricks.stance+this.tricks.rotation)*Math.PI/180);
    this.surfer.root.visible=this.player.mode==='surf';
    const walking=this.player.mode==='walk',swimming=this.player.mode==='swim';
    const stable=this.observations.data.comfort||this.photoMode;
    const bob=!stable&&walking&&this.player.grounded?Math.sin(this.player.steps*7)*Math.min(.025,this.speed*.008):0;
    this.target.set(this.position.x,this.position.y+(boating?1.89:EYE_HEIGHT)+bob+this.tricks.lift,this.position.z);
    this.camera.position.copy(this.target);
    const cp=Math.cos(this.pitch);
    this.cameraTarget.set(this.camera.position.x+sin*cp,this.camera.position.y+Math.sin(this.pitch),this.camera.position.z+cos*cp);
    this.camera.lookAt(this.cameraTarget);
    if(!stable&&this.player.mode==='surf')this.camera.rotateZ(-this.player.turnAmount*.035);
    this.camera.updateMatrixWorld();
    this.world.fishing.update(this,this.floatSlot,G.time.value);
    this.world.launch.update(this,this.launchSlot,G.time.value);
    const rig=this.firstPerson;
    rig.root.position.copy(this.camera.position);rig.root.quaternion.copy(this.camera.quaternion);
    const lifting=this.photoMode&&this.viewfinder.lift(rig);
    rig.root.visible=!boating&&!this.voyage.fishing.active&&!this.photoPending&&(!this.photoMode||lifting);
    rig.heldBoard.visible=walking&&this.player.boardEquipped&&!this.photoMode;
    rig.cameraProp.visible=lifting;
    if(rig.root.visible)poseArms(rig,{walking,swimming,photoMode:lifting,boardEquipped:this.player.boardEquipped,
      steps:this.player.steps,time:G.time.value});
    poseBody(rig.body,{position:this.position,yaw:this.yaw,surfing:this.player.mode==='surf',board:this.surfer.root,
      steps:this.player.steps,speed:this.speed,visible:!boating&&!this.photoPending&&!this.photoMode&&!swimming});
    this.gates.forEach((gate,i)=>{
      const wave=this.query.cpuValid?this.query.get(this.gateSlot+i).height:0;
      gate.group.position.y=damp(gate.group.position.y,Number.isFinite(wave)?wave:0,4,dt);
    });
    const port=this.world.harbor.port;
    if(port.visible&&this.query.cpuValid){
      const wave=this.query.get(this.portSlot).height;
      port.position.y=damp(port.position.y,Number.isFinite(wave)?wave:0,4,dt);
    }
    const r=this.harbor.run,trail=this.voyage.activeTrail;
    this.world.harbor.ghost.forEach((root,i)=>{
      const p=trail&&trailPoint(trail,r.elapsed-i*.24);
      root.visible=!!p;
      if(!p)return;
      const slot=this.ghostSlot+i;
      this.query.setPoint(slot,p.x,p.z);
      const h=this.query.cpuValid?this.query.get(slot).height:0;
      root.position.set(p.x,(Number.isFinite(h)?h:0)+.32,p.z);root.rotation.y=p.yaw;
    });
    const t=G.time.value%4;
    const lit=this.harbor.data.repaired||r?.mode==='sprint'||r?.mode==='silver'||r?.mode==='carve';
    const pulse=t<1||t>1.4&&t<1.7||t>2.1&&t<2.4;
    this.world.harbor.signal.uniforms.emissive.value.setHex(lit?(pulse?0xffda77:0xab6420):pulse?0x944323:0x1d1008);
    if(boating&&this.speed>3&&!this.paused){
      for(const side of [-1,1]){
        const at=new E.Vector3(this.position.x+side*cos*1.38,this.height+.2,this.position.z-side*sin*1.38);
        this.spray.emit(at,new E.Vector3(side*cos*2-sin,1.65,-side*sin*2-cos),Math.ceil(this.speed*.23),.044,0);
      }
    }
    if(this.player.mode==='surf'&&this.speed>3&&!this.paused&&!this.tricks.airborne){
      const sprayP=new E.Vector3(this.position.x-sin*.9,this.height+.1,this.position.z-cos*.9);
      const side=this.player.turnAmount;
      this.spray.emit(sprayP,new E.Vector3(-sin*1.2+cos*side*2,.8,-cos*1.2-sin*side*2),
        Math.max(1,Math.floor(this.speed*(.2+this.player.carve*.35)*(this.settings.quality<.6?.6:1))),.025,0);
      if(r?.turns?.every(turn=>turn.passed)||(this.freeSea&&this.harbor.data.carve===2&&this.harbor.data.twinWake)){
        for(const s of [-1,1]){
          const point=sprayP.clone().add(new E.Vector3(cos*.42*s,0,-sin*.42*s));
          this.spray.emit(point,new E.Vector3(cos*2*s,1.25,-sin*2*s),3,.045,0);
        }
      }
    }
  }
  sun(dt){
    const dir=sunDirectionFromTime(this.settings.time);
    // Put the afternoon sun over open water, rather than behind the dune.
    dir.applyAxisAngle(new E.Vector3(0,1,0),-.9);
    this.atmosphere.sunDir.value.copy(dir);G.sunDir.value.copy(dir);
    this.atmosphere.update(dt,this.camera.position.y);
    const at=this.atmosphere;
    if(at.sunTransmittance){
      const t=at.sunTransmittance;
      G.sunColor.value.setRGB(t[0]*SUN_ILLUMINANCE,t[1]*SUN_ILLUMINANCE,t[2]*SUN_ILLUMINANCE);
      if(at.skyIrradiance){const a=at.skyIrradiance;G.skyIrradiance.value.setRGB(...a);}
      if(at.horizon)G.horizonColor.value.setRGB(...at.horizon);
    }else{
      G.sunColor.value.setRGB(5,4.5,3.8);G.skyIrradiance.value.setRGB(.4,.55,.65);
    }
  }
  frame(rawDt,interactive=true){
    const dt=clamp(rawDt||1/60,.001,.1);
    this.elapsedReal+=dt;
    const simDt=this.paused?0:dt;
    if(interactive)this.updateSea(simDt);
    if(interactive)this.physics(simDt);
    this.updatePose(dt);
    GPU.beginFrame();FrameUniforms.fields.frameIndex.value=GPU.frame;
    G.dt.value=simDt;G.time.value+=simDt;G.exposure.value=.55;
    this.sun(simDt);
    this.fft.update(simDt);this.detail.update(simDt);
    this.wakeBody.position.set(this.position.x,this.player.mode==='surf'?this.position.y:(this.height??0),this.position.z);
    const movingHull=this.player.mode==='surf'||this.player.mode==='boat';
    this.wakeBody.velocity.set(movingHull?this.player.vx:0,0,movingHull?this.player.vz:0);
    this.wake.sourceGain=this.player.mode==='boat' ? .65 : this.player.mode==='surf'&&!this.tricks.airborne ? .22 : 0;
    if(simDt>0)this.wake.update(simDt);
    this.query.setCamera(this.camera.position.x,this.camera.position.z);
    this.query.setPoint(this.boardSlot,this.position.x,this.position.z);
    COURSE.forEach((p,i)=>this.query.setPoint(this.gateSlot+i,p.x,p.z));
    this.query.setPoint(this.portSlot,PORT.x,PORT.z);
    this.marineLife.update(simDt,{x:this.position.x,y:this.camera.position.y,z:this.position.z,speed:this.speed,mode:this.player.mode},this.freeSea?this.tracked:null);
    this.query.update();
    if(this.query.cpuValid){
      const h=this.query.cpu[0];if(Number.isFinite(h)){G.cameraWaterHeight.value=h;G.cameraUnderwater.value=this.camera.position.y<h-.05?1:0;}
    }
    this.caustics.update();this.sim.update();this.uwLighting.update(this.camera);
    this.breakers.update(this.camera);this.spray.update();this.environment.update(simDt);
    this.lod.update(this.camera);updateCameraVelocity(this.camera);
    this.post.lens.update(simDt,this.camera.position.y<G.cameraWaterHeight.value);
    this.post.lens.duration=3.5;
    if(!this.observations.data.droplets||this.photoMode)this.post.lens.wet.value=0;
    this.post.flare.setDepthHeight(this.sr.sceneRT.height);
    this.post.flare.update(this.camera,dt,{aboveWater:this.camera.position.y>G.cameraWaterHeight.value});
    this.post.beginFrame();this.underwater.updateCamera(this.camera);
    this.shadows.render(this.scene,this.engine.meshRenderer,this.shadows.update(this.camera,G.sunDir.value));
    this.sr.render();this.post.flare.kernel.dispatch(1);
    this.post.render();this.post.endFrame();GPU.submit();
    if(this.photoPending)this.capturePhoto();
    if(interactive)this.hud(dt);
    if(this.audio){
      const under=this.camera.position.y<G.cameraWaterHeight.value,c=this.audio.ctx.currentTime;
      this.audio.gain.gain.setTargetAtTime(this.soundOn&&!this.paused?(under?.07:.13):0,c,.2);
      this.audio.filter.frequency.setTargetAtTime(under?360:1800+this.speed*65,c,.2);
      this.audio.windGain.gain.setTargetAtTime(this.soundOn&&!this.paused&&this.player.mode==='surf'?this.speed*.005+this.player.carve*.03:0,c,.2);
    }
  }
  hud(dt){
    this.uiAcc=(this.uiAcc||0)+dt;
    if(this.uiAcc<.09)return;
    this.voyage.island.home.tick();
    const fps=1/dt;this.fps=damp(this.fps||fps,fps,2,this.uiAcc);this.uiAcc=0;
    $('speed').textContent=Math.round(this.speed*3.6);$('speed-bar').style.width=clamp(this.speed/14*100,0,100)+'%';
    $('distance-travelled').textContent=this.totalDistance>=1000?(this.totalDistance/1000).toFixed(2)+' km':Math.round(this.totalDistance)+' m';
    $('location-label').textContent=this.player.mode==='walk'?'月牙海岸':this.camera.position.y<this.height-.05?'月牙水下':'月牙浅湾';
    $('movement-state').textContent=this.player.mode==='surf'?'冲浪':this.player.mode==='walk'?(this.player.depth>.1?'涉水':'步行'):this.camera.position.y<this.height-.05?'潜泳':'游泳';
    $('fps').textContent=Math.round(this.fps)+' FPS';
    const dynamic=this.freeSea&&this.observations.data.dynamic;
    $('dynamic-sea').disabled=!this.freeSea;
    $('next-sea').disabled=!this.freeSea||(dynamic&&!!this.cycle.from);
    $('next-sea').textContent=!this.freeSea?'返回自由探索后可切换':this.cycle.from?(dynamic?'':'继续')+this.cycle.title:`下一海况 · ${this.cycle.next.name}`;
    if(dynamic){
      const s=this.settings;
      $('weather-name').textContent=this.cycle.title;
      $('wind-label').textContent=$('wind-value').value=s.wind.toFixed(1);
      $('wave-label').textContent=$('swell-value').value=s.swell.toFixed(2);
      $('time-value').textContent=this.clockLabel(s.time);$('chop-value').textContent=s.chop.toFixed(2);
      for(const k of ['time','wind','swell','chop'])$(k).value=s[k];
    }
    if(this.photoMode){
      const mission=this.harbor.run?.phase==='photo';
      this.viewfinder.update(mission?this.evaluatePhoto(MID_SCHOOL):this.subjectInView());
      $('camera-mission').hidden=!mission&&!this.visitor;
      if(mission)$('camera-mission').textContent=this.voyage.photoHint();
      if(this.visitor)$('camera-mission').textContent=`${SPECIES[this.tracked].name} · 清晰度 50+ · ${this.visitorDirection()}`;
      return;
    }
    if(this.harbor.run){this.voyage.hud();this.drawMap();return;}
    $('best-time').textContent='最佳 '+(this.race.best?formatTime(this.race.best).slice(0,-3):'--:--');
    $('timer').textContent=this.race.practice?`${this.race.score} 分`:formatTime(this.race.elapsed);
    const racing=this.race.state==='racing'||this.race.state==='paused';
    const freestyle=this.race.route==='freestyle';
    $('gate-marker').hidden=!racing||freestyle;
    if(freestyle&&racing){
      $('timer').textContent=formatTime(90-this.race.elapsed);
      $('checkpoint-label').textContent=`自由式 · ${this.tricks.count} 次动作`;
      $('gate-distance').textContent=`${this.tricks.score} 分`;
      $('race-progress').style.width=`${this.race.elapsed/90*100}%`;
      $('map-status').textContent='自由式';
      $('best-time').textContent=`最佳 ${this.observations.data.freestyle} 分`;
    }else if(racing){
      const p=this.race.course[this.race.index],dist=Math.hypot(p.x-this.position.x,p.z-this.position.z),num=String(this.race.index+1).padStart(2,'0');
      $('checkpoint-label').textContent=`浮标 ${num} / 08`;$('gate-distance').textContent=Math.round(dist)+' m';
      $('race-progress').style.width=this.race.index/COURSE.length*100+'%';
      $('gate-number').textContent=num;$('gate-metres').textContent=Math.round(dist)+' m';
      const v=new E.Vector3(p.x,5+this.gates[COURSE.indexOf(p)].group.position.y,p.z).project(this.camera);
      const marker=$('gate-marker');marker.style.left=clamp((v.x*.5+.5)*100,8,92)+'%';marker.style.top=clamp((-.5*v.y+.5)*100,32,72)+'%';
      if(v.z<0||v.z>1)marker.hidden=true;
    }
    this.observationHud(racing);
    this.drawMap();
  }
  visitorDirection(){
    const a=this.visitor,dx=a.x-this.position.x,dz=a.z-this.position.z;
    const angle=Math.atan2(dx,dz)-this.yaw;
    const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
    return `${Math.abs(turn)<.22?'前方':turn>0?'向左':'向右'} ${Math.round(Math.hypot(dx,dz))} m`;
  }
  observationHud(racing){
    const o=this.observations,animal=this.visitor,obj=animal||o.objective,distance=Math.hypot(obj.x-this.position.x,obj.z-this.position.z);
    $('objective-title').textContent=obj.title;$('objective-detail').textContent=obj.detail;
    $('objective-distance').textContent=Math.round(distance)+' m';
    const stage={station:'准备',bream:'01',mackerel:'02',vortex:'03',return:'归航',complete:'已收录'}[o.stage];
    $('objective-stage').textContent='海湾观察 / '+stage;
    const records=[o.data.best.bream?.score>=50,o.data.best.mackerel?.score>=50,!!o.data.vortex];
    $('observation-hud').querySelectorAll('.objective-progress span').forEach((span,i)=>span.classList.toggle('done',records[i]));
    const near=o.nearStation(this.position,this.player.mode);
    $('station-interact').hidden=!near||racing;
    $('start-race').hidden=near;
    $('station-action').textContent=!o.data.started?'领取防水相机':o.hasAllRecords&&!o.data.completed?'提交观察记录':'查看观察日志';
    if(!racing&&this.voyage.hunt.bottleNearby){
      $('station-interact').hidden=false;$('start-race').hidden=true;
      $('station-action').textContent='拾起漂流瓶 · E';
    }
    if(!racing&&this.voyage.island.nearCamp){
      $('station-interact').hidden=false;$('start-race').hidden=true;
      $('station-action').textContent='查看营地 · E';
    }
    if(!racing&&this.voyage.island.home.action){
      $('station-interact').hidden=false;$('start-race').hidden=true;
      $('station-action').textContent=this.voyage.island.home.action+' · E';
    }
    if(!racing&&this.voyage.fishing.nearby!==-1){
      $('station-interact').hidden=false;$('start-race').hidden=true;
      $('station-action').textContent='开始海钓 · E';
    }
    if(!racing&&this.voyage.fishing.shop){
      $('station-interact').hidden=false;$('start-race').hidden=true;
      $('station-action').textContent='打开渔市 · E';
    }
    const marker=$('objective-marker');marker.hidden=racing||(!animal&&o.data.completed)||this.photoMode;
    if(!marker.hidden){
      const land=!animal&&(o.stage==='station'||o.stage==='return');
      const v=new E.Vector3(obj.x,animal?animal.y:land?heightAt(obj.x,obj.z)+2.7:.9,obj.z).project(this.camera);
      marker.style.left=clamp((v.x*.5+.5)*100,9,91)+'%';marker.style.top=clamp((-.5*v.y+.5)*100,36,65)+'%';
      marker.hidden=v.z<0||v.z>1;
      $('objective-marker-label').textContent=animal?SPECIES[this.tracked].name:land?'栈桥观察站':'观察海域';$('objective-marker-distance').textContent=Math.round(distance)+' m';
    }
    const surfing=this.player.mode==='surf';
    $('surf-feedback').hidden=!surfing;
    $('surf-state').textContent=this.player.carve>.25?'压弯':this.player.flow>.16?`顺浪 +${Math.round(this.player.flow*20)}%`:'逐浪';
    $('surf-score').textContent=racing?`${this.race.score} 分${this.race.combo?' / ×'+this.race.combo:''}`:'';
    if(surfing&&this.canTrick){
      const t=this.tricks;
      $('surf-state').textContent=t.airborne?`腾空 ${Math.round(Math.abs(t.rotation))}°`:
        t.hint||(this.speed<5?'加速到 18 km/h':this.player.depth<=1.6?'水浅 · 驶向深水区':'按 J 或点 ↑ 腾空 · 左右转板');
      $('surf-score').textContent=t.combo?`×${t.combo} · ${t.streakTime.toFixed(1)} 秒`:'';
      $('surf-feedback').style.setProperty('--remaining',`${t.combo?t.streakTime*20:0}%`);
    }else{
      $('surf-feedback').style.removeProperty('--remaining');
    }
    const school=this.marineLife.simulation.schools[6];
    if(o.stage==='vortex'&&!racing&&Math.hypot(this.position.x-school.cx,this.position.z-school.cz)<22){
      $('objective-detail').textContent=school.alert>.25?'鱼群受到惊动，正在散开':school.vortex>.7?'银色旋涡正在形成':school.calmTime>0?'鱼群正在靠拢，保持安静':'潜入水下，缓慢靠近鱼群';
    }
    $('observation-hud').querySelector('.objective-progress').hidden=!!animal;
    if(animal){
      const sp=SPECIES[this.tracked];
      $('objective-stage').textContent=`远洋访客 / ${sp.area}`;
      $('objective-distance').textContent=this.visitorDirection();
      $('objective-title').textContent=`追踪${sp.name}`;
      $('objective-detail').textContent=distance>18?'沿标记靠近，提前收板':`潜入约 ${Math.round(-animal.y)} 米 · 拍摄清晰度 50+`;
    }
  }
  drawMap(){
    const canvas=$('map'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    const land=this.player.mode==='walk';
    const focusX=this.position.x-clamp(this.position.x,-150,150),focusZ=Math.max(0,this.position.z-160);
    const sea=this.voyage.launch.active;
    ctx.clearRect(0,0,W,H);
    const diving=this.voyage.launch.dive.active;
    const mx=x=>W*.5+(diving?(x-this.position.x)*5:sea?x*.55:(x-focusX)*.95);
    const mz=z=>diving?H*.5-(z-this.position.z)*5:sea?H-26-z*.52:H*.25+(z-focusZ)*.87;
    ctx.fillStyle=land?'#365f4d25':'#edf1d91b';ctx.strokeStyle=land?'#315e4d99':'#edf1d999';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(0,sea?H:0);ctx.lineTo(W,sea?H:0);
    for(let x=600;x>=-600;x-=3)ctx.lineTo(mx(x),mz(shoreZ(x)));
    ctx.closePath();ctx.fill();ctx.stroke();
    this.voyage.island.drawLand(ctx,mx,mz);
    for(let j=0;j<3;j++){
      ctx.strokeStyle=land?`rgba(40,90,70,${.22-j*.04})`:`rgba(230,242,230,${.12-j*.025})`;ctx.beginPath();
      for(let x=-600;x<=600;x+=3){const z=shoreZ(x)+17+j*16;x===-600?ctx.moveTo(mx(x),mz(z)):ctx.lineTo(mx(x),mz(z));}
      ctx.stroke();
    }
    if(!this.harbor.run){
      ctx.strokeStyle=land?'#365d5570':'#e4eee35c';ctx.lineWidth=1;ctx.setLineDash([4,6]);ctx.beginPath();ctx.moveTo(mx(START.x),mz(START.z));
      this.race.course.forEach(p=>ctx.lineTo(mx(p.x),mz(p.z)));ctx.stroke();ctx.setLineDash([]);
    }
    if(!sea)COURSE.forEach((p,i)=>{
      const active=this.race.state!=='free'&&this.race.course[this.race.index]===p;
      ctx.fillStyle=active?'#f5c579':this.race.course.slice(0,this.race.index).includes(p)?'#92a89b':land?'#315e4d':'#daeae5';
      ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),active?5:2.5,0,Math.PI*2);ctx.fill();
    });
    if(this.harbor.run)this.voyage.draw(ctx,mx,mz);
    else if(this.race.state==='free'&&(this.visitor||!this.observations.data.completed)){
      const obj=this.visitor||this.observations.objective;
      ctx.fillStyle='#d86c43';ctx.beginPath();ctx.arc(mx(obj.x),mz(obj.z),5,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=land?'#fff':'#fff9';ctx.stroke();
    }
    ctx.save();ctx.translate(mx(this.position.x),mz(this.position.z));ctx.rotate(sea?Math.PI+this.yaw:-this.yaw);
    ctx.shadowColor='#203f40';ctx.shadowBlur=5;ctx.fillStyle=land?'#214e40':'#fff';ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(-5,-6);ctx.lineTo(0,-3);ctx.lineTo(5,-6);ctx.closePath();ctx.fill();ctx.restore();
  }
  toast(text){
    $('toast').textContent=text;$('toast').classList.add('show');clearTimeout(this.toastTimer);
    this.toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2400);
  }
  async toggleSound(){
    if(!this.audio){
      try{
        const ctx=new AudioContext(),buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),a=buffer.getChannelData(0);
        let seed=733,low=0;
        for(let i=0;i<a.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;low=(low+(seed/4294967296*2-1)*.025)/1.025;a[i]=low*5;}
        const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;
        const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1800;
        const gain=ctx.createGain();gain.gain.value=0;src.connect(filter).connect(gain).connect(ctx.destination);src.start();
        const wind=ctx.createBufferSource();wind.buffer=buffer;wind.loop=true;
        const highpass=ctx.createBiquadFilter();highpass.type='highpass';highpass.frequency.value=700;
        const windGain=ctx.createGain();windGain.gain.value=0;wind.connect(highpass).connect(windGain).connect(ctx.destination);wind.start();
        this.audio={ctx,gain,filter,windGain,buffer};
      }catch{this.toast('当前窗口无法开启声音');return;}
    }
    await this.audio.ctx.resume();this.soundOn=!this.soundOn;
    setIcon($('sound-icon'),this.soundOn?'volume-2':'volume-x');
    $('sound-state').textContent=this.soundOn?'开':'关';
    $('sound').setAttribute('aria-pressed',this.soundOn);
  }
  chime(frequency){
    if(!this.soundOn||!this.audio)return;
    const c=this.audio.ctx,o=c.createOscillator(),g=c.createGain();
    o.type='sine';o.frequency.setValueAtTime(frequency,c.currentTime);o.frequency.exponentialRampToValueAtTime(frequency*1.5,c.currentTime+.12);
    g.gain.setValueAtTime(.07,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.5);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.5);
  }
  eventSound(kind){
    if(!this.soundOn||!this.audio||this.paused)return;
    const c=this.audio.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
    const preset={shutter:[2400,.09,.10],splash:[900,.36,.17],wade:[600,.16,.045],step:[360,.09,.028]}[kind];
    if(!preset)return;
    source.buffer=this.audio.buffer;filter.type='bandpass';filter.frequency.value=preset[0];filter.Q.value=.7;
    gain.gain.setValueAtTime(preset[2],c.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,c.currentTime+preset[1]);
    source.connect(filter).connect(gain).connect(c.destination);source.start(0,(this.elapsedReal*.71)%2);source.stop(c.currentTime+preset[1]);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
  }
  fail(error){
    console.error(error);this.engine?.stop();this.ready=false;
    queueMicrotask(()=>this.engine?.stop());
    $('loading').hidden=false;$('load-text').textContent='暂时无法抵达这片海';
    $('load-error').hidden=false;$('reload').hidden=false;
    $('load-error').textContent=/WebGPU|adapter/i.test(error.message)?'需要支持 WebGPU 的 Chrome 或 Edge，并开启浏览器硬件加速。请用电脑浏览器访问本地游戏地址。':error.message;
  }
}
const app=new CrescentTide();window.game=app;
app.init().catch(e=>app.fail(e));
