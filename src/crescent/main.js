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
import { makeTerrain, heightAt, shoreZ, PanoramaClouds, buildWorld, makeSurfer, makeFirstPersonRig, makeGates } from './World.js';
import { Race, COURSE, START, formatTime } from './Race.js';
import { hydrateIcons, setIcon } from './icons.js';
import { MarineLife } from './Fish.js';
import { Player, BEACH_START, EYE_HEIGHT } from './Player.js';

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
    this.world=buildWorld(this.scene,this.terrain,this.sim);
    this.player=new Player(this.position,this.world.walkHeightAt,this.world.colliders);
    this.surfer=makeSurfer(this.scene);this.gates=makeGates(this.scene);
    this.firstPerson=makeFirstPersonRig(this.scene);
    this.surfer.person.visible=false;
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
    this.marineLife=new MarineLife(this.scene,heightAt,this.query);
    this.water.cameraWaterHeightNode=this.query.cameraState().x;
    this.spray=new Spray(this.engine,{query:this.query,terrain:this.terrain,sceneCopy:this.sr.opaqueCopy,clouds:this.clouds,gpuCapacity:16384,cpuCapacity:2048});
    this.scene.add(this.spray.mesh);
    this.breakers=new Breakers(this.engine,{surface:this.surface,shore:this.shore,terrainData:{heightAt},sky:this.sky,spray:this.spray,clouds:this.clouds});
    this.scene.add(this.breakers.mesh);
    this.underwater=new Underwater({depthTexture:this.sr.sceneRT.depthTexture,maskTexture:this.sr.waterMaskTexture,query:this.query,caustics:this.caustics,fft:this.fft});
    this.post=new PostFX(this.engine,{sceneRenderer:this.sr,camera:this.camera,underwater:this.underwater,clouds:this.clouds,sunDir:this.atmosphere.sunDir});
    this.post.autoExposure.enabled.value=0;
    this.post.motionBlur.shutter.value=0;
    this.post.flare.strength.value=.16;
    this.post.params.grain.value=.006;this.post.params.vignette.value=.18;
    this.post.setScale(.75);G.exposure.value=.55;G.time.value=this.simTime;
    this.applySettings();
    this.bind();
    await this.progress(56,'正在编译海水与阳光');
    this.post._build();this.post._outW=0;
    await GPU.pipelinesReady();
    await this.progress(76,'正在计算折射与水下焦散');
    this.frame(1/60,false);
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
    this.clouds.uniforms.fields.coverage.value=WEATHER[s.weather].coverage;
    this.atmosphere.mieScale.value=WEATHER[s.weather].haze;
    this.post.setScale(s.quality);
    $('wind-label').textContent=s.wind.toFixed(1);$('wave-label').textContent=s.swell.toFixed(2);
    $('wind-value').value=s.wind.toFixed(1);$('chop-value').textContent=s.chop.toFixed(2);$('swell-value').value=s.swell.toFixed(2);
    $('time-value').textContent=this.clockLabel(s.time);
    $('weather-name').textContent=WEATHER[s.weather].name;
    setIcon($('weather-icon'),WEATHER[s.weather].icon);
    document.querySelectorAll('[data-weather]').forEach(b=>{b.classList.toggle('active',Number(b.dataset.weather)===s.weather);b.setAttribute('aria-pressed',Number(b.dataset.weather)===s.weather);});
  }
  clockLabel(time){return `${String(Math.floor(time)).padStart(2,'0')}:${String(Math.round(time%1*60)).padStart(2,'0')}`;}
  bind(){
    const canvas=this.engine.canvas;
    window.addEventListener('keydown',e=>{
      if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Escape','ControlLeft','ControlRight'].includes(e.code))e.preventDefault();
      if(e.repeat)return;
      if(this.paused&&e.code!=='Escape')return;
      this.keys.add(e.code);
      if(e.code==='KeyR')this.race.state==='racing'?this.startRace():this.resetPosition();
      if(e.code==='KeyF'||e.code==='Digit1')this.toggleBoard();
      if(e.code==='Escape'){
        if($('result').open){this.freeMode();return;}
        if(!$('settings').hidden){$('settings').hidden=true;$('settings-open').setAttribute('aria-expanded','false');return;}
        if(this.paused)this.resume();else this.pause();
      }
      if(e.code==='KeyM')this.toggleSound();
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>{this.keys.clear();this.touch.clear();if(this.race.state==='racing')this.pause();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.race.state==='racing')this.pause();});
    document.querySelectorAll('[data-control]').forEach(b=>{
      b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);this.touch.add(b.dataset.control);});
      const release=()=>this.touch.delete(b.dataset.control);
      b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);
    });
    let pointer=null;
    canvas.addEventListener('pointerdown',e=>{
      if(this.paused||!$('settings').hidden||$('result').open)return;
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
    canvas.addEventListener('pointerup',()=>{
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
    $('start-race').onclick=()=>this.startRace();$('mode-race').onclick=()=>this.startRace();
    $('mode-free').onclick=()=>this.freeMode();$('restart').onclick=()=>this.startRace();
    $('pause').onclick=()=>this.pause();$('resume').onclick=()=>this.resume();
    $('pause-dialog').addEventListener('cancel',e=>{e.preventDefault();this.resume();});
    $('quit-race').onclick=()=>this.freeMode();
    $('result').addEventListener('cancel',e=>{e.preventDefault();this.freeMode();});
    $('result-close').onclick=()=>this.freeMode();$('again').onclick=()=>this.startRace();
    $('reset-position').onclick=()=>{if(this.race.state==='racing')this.startRace();else this.resetPosition();};
    $('board-toggle').onclick=()=>this.toggleBoard();
    $('level-view').onclick=()=>{this.pitch=0;};
    $('settings-open').onclick=()=>{this.unlockPointer();this.keys.clear();$('settings').hidden=!$('settings').hidden;$('settings-open').setAttribute('aria-expanded',!$('settings').hidden);};
    $('settings-close').onclick=()=>{$('settings').hidden=true;$('settings-open').setAttribute('aria-expanded','false');};
    $('sound').onclick=()=>this.toggleSound();
    $('fullscreen').onclick=async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{this.toast('当前窗口暂不支持全屏');}
    };
    for(const id of ['time','wind','chop','swell','quality'])$(id).addEventListener('input',()=>{
      this.settings[id]=Number($(id).value);
      // Reinitialize only the spectrum when a spectral input changes.
      if(id==='wind'){this.fft.local.windSpeed=this.settings.wind;this.fft.updateSpectrumUniforms();G.windSpeed.value=this.settings.wind;$('wind-label').textContent=this.settings.wind.toFixed(1);$('wind-value').value=this.settings.wind.toFixed(1);}
      if(id==='chop'){this.fft.choppiness.value=this.settings.chop;$('chop-value').textContent=this.settings.chop.toFixed(2);}
      if(id==='swell'){this.shore.amplitude.value=this.settings.swell/2;$('wave-label').textContent=this.settings.swell.toFixed(2);$('swell-value').value=this.settings.swell.toFixed(2);}
      if(id==='time')$('time-value').textContent=this.clockLabel(this.settings.time);
      if(id==='quality')this.post.setScale(this.settings.quality);
    });
    $('foam').onchange=()=>{this.settings.foam=$('foam').checked;this.surface.foamCoverage.value=this.settings.foam?1:0;};
    $('debug').onchange=()=>{this.water.debugMode.value=Number($('debug').value);};
    document.querySelectorAll('[data-weather]').forEach(b=>b.onclick=()=>{
      this.settings.weather=Number(b.dataset.weather);
      this.clouds.uniforms.fields.coverage.value=WEATHER[this.settings.weather].coverage;
      this.atmosphere.mieScale.value=WEATHER[this.settings.weather].haze;
      $('weather-name').textContent=WEATHER[this.settings.weather].name;setIcon($('weather-icon'),WEATHER[this.settings.weather].icon);
      document.querySelectorAll('[data-weather]').forEach(el=>{el.classList.toggle('active',el===b);el.setAttribute('aria-pressed',el===b);});
    });
    $('reset-settings').onclick=()=>{
      this.settings={...defaults};for(const k of ['time','wind','chop','swell','quality'])$(k).value=this.settings[k];
      $('foam').checked=true;$('debug').value='0';this.water.debugMode.value=0;this.applySettings();this.toast('海况已恢复');
    };
  }
  updateFov(){
    this.camera.fov=this.camera.aspect<1?90:76;
    this.camera.updateProjectionMatrix();
  }
  look(dx,dy,sensitivity){
    if(this.paused||$('result').open||!$('settings').hidden)return;
    this.yaw-=dx*sensitivity;
    this.pitch=clamp(this.pitch-dy*sensitivity,-1.38,1.38);
  }
  unlockPointer(){if(document.pointerLockElement)document.exitPointerLock();}
  toggleBoard(){
    if(this.paused||this.race.state==='finished')return;
    this.player.toggleBoard();this.syncEquipment();
  }
  syncEquipment(){
    const active=this.player.boardEquipped;
    const key=`${active}:${this.player.mode}`;
    if(key===this.equipmentKey)return;
    this.equipmentKey=key;
    const button=$('board-toggle');
    button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',active?'收起冲浪板':'使用冲浪板');
    button.title=active?'收起冲浪板 (F / 1)':'使用冲浪板 (F / 1)';
    $('board-state').textContent=active?(this.player.mode==='surf'?'使用中':'已准备'):'未使用';
    $('descend').disabled=this.player.mode!=='swim';
    $('ascend').disabled=this.player.mode==='surf';
    $('ascend').title=this.player.mode==='walk'?'跳跃 (空格)':'上浮 (空格)';
    $('interface').dataset.grounded=String(this.player.mode==='walk');
  }
  resetPosition(forRace=false){
    clearTimeout(this.toastTimer);$('toast').classList.remove('show');
    this.player.reset(forRace?START:BEACH_START,forRace);
    this.pitch=forRace?-.08:-.04;this.keys.clear();this.touch.clear();
    this.height=0;this.lastHeight=undefined;this.lastHeightTime=undefined;
    this.lastHeightVersion=-1;this.verticalSpeed=0;this.syncEquipment();
  }
  startRace(){
    for(const d of [$('result'),$('pause-dialog')])if(d.open)d.close();
    this.paused=false;this.resetPosition(true);this.race.start();this.syncMode();this.updateGateColors();
    this.toast('出发，追上第一道海风');this.chime(520);
  }
  freeMode(){
    this.race.reset();this.paused=false;
    clearTimeout(this.toastTimer);$('toast').classList.remove('show');
    for(const d of [$('result'),$('pause-dialog')])if(d.open)d.close();
    this.syncMode();this.updateGateColors();
  }
  syncMode(){
    const race=this.race.state!=='free';
    $('mode-free').classList.toggle('active',!race);$('mode-race').classList.toggle('active',race);
    $('mode-free').setAttribute('aria-pressed',!race);$('mode-race').setAttribute('aria-pressed',race);
    $('race-hud').hidden=!race;$('free-actions').hidden=race;$('race-actions').hidden=!race;
    $('map-status').textContent=race?'逐浪计时':'自由探索';
  }
  pause(){
    if(this.paused||$('result').open)return;
    this.paused=true;this.race.pause();this.keys.clear();this.touch.clear();this.unlockPointer();$('pause-dialog').showModal();
  }
  resume(){this.paused=false;this.race.resume();if($('pause-dialog').open)$('pause-dialog').close();this.keys.clear();}
  updateGateColors(){
    this.gates.forEach((gate,i)=>{
      const active=this.race.state!=='free'&&i===this.race.index,done=this.race.state!=='free'&&i<this.race.index;
      gate.accent.uniforms.color.value.setHex(active?0xf2c26a:done?0x45645e:0x90b6af);
      gate.accent.uniforms.emissive.value.setHex(active?0x58441b:0x031310);
      gate.arch.visible=!done&&this.race.state!=='free';
    });
  }
  physics(dt){
    if(this.paused||this.race.state==='finished')return;
    const f=this.keys.has('KeyW')||this.keys.has('ArrowUp')||this.touch.has('forward');
    const brake=this.keys.has('KeyS')||this.keys.has('ArrowDown')||this.touch.has('brake');
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft')||this.touch.has('left');
    const right=this.keys.has('KeyD')||this.keys.has('ArrowRight')||this.touch.has('right');
    const shift=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||this.touch.has('fast');
    const space=this.keys.has('Space')||this.touch.has('up');
    const prev={x:this.position.x,z:this.position.z};
    const surf=this.player.mode==='surf';
    const arrowTurn=Number(this.keys.has('ArrowLeft'))-Number(this.keys.has('ArrowRight'));
    const side=Number(this.keys.has('KeyD')||this.touch.has('right'))-Number(this.keys.has('KeyA')||this.touch.has('left'));
    const q=this.waterSample();
    this.player.update(dt,{
      forward:Number(f)-Number(brake),strafe:surf?0:side,
      turn:surf?Number(left)-Number(right):arrowTurn,
      fast:shift||(surf&&space),up:space,
      down:this.keys.has('ControlLeft')||this.keys.has('ControlRight')||this.keys.has('KeyC')||this.touch.has('down'),
      pitch:this.pitch,
    },q);
    this.totalDistance+=Math.hypot(this.position.x-prev.x,this.position.z-prev.z);
    const event=this.race.update(dt,prev,this.position,this.speed,this.player.mode==='surf');
    if(event==='checkpoint'){this.updateGateColors();this.toast(`浮标 ${String(this.race.index).padStart(2,'0')} 已通过`);this.chime(600+this.race.index*60);}
    if(event==='finished')this.finish();
    this.syncEquipment();
  }
  finish(){
    this.updateGateColors();this.player.stop();this.unlockPointer();this.chime(1050);
    $('result-time').textContent=formatTime(this.race.elapsed);
    $('result-record').textContent=this.race.record?'个人新纪录，海风为你记下。':'已完成全部 8 个浮标';
    $('result-distance').textContent=Math.round(this.race.distance)+' m';
    $('result-speed').textContent=(this.race.topSpeed*3.6).toFixed(1)+' km/h';
    $('race-progress').style.width='100%';$('checkpoint-label').textContent='全部浮标已通过';$('gate-distance').textContent='';
    try{localStorage.setItem('crescent-tide-best-v1',String(this.race.best));}catch{}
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
    const {height:h,nx,nz}=this.waterSample();
    this.height=damp(this.height??h,h,12,dt);
    this.surfer.root.position.set(this.position.x,this.height+.09,this.position.z);
    const sin=Math.sin(this.yaw),cos=Math.cos(this.yaw);
    this.surfer.root.rotation.set(clamp(nx*sin+nz*cos,-.35,.35),this.yaw,clamp(-nx*cos+nz*sin,-.25,.25),'YXZ');
    this.surfer.root.visible=this.player.mode==='surf';
    const walking=this.player.mode==='walk',swimming=this.player.mode==='swim';
    const bob=walking&&this.player.grounded?Math.sin(this.player.steps*7)*Math.min(.025,this.speed*.008):0;
    this.target.set(this.position.x,this.position.y+EYE_HEIGHT+bob,this.position.z);
    this.camera.position.copy(this.target);
    const cp=Math.cos(this.pitch);
    this.cameraTarget.set(this.camera.position.x+sin*cp,this.camera.position.y+Math.sin(this.pitch),this.camera.position.z+cos*cp);
    this.camera.lookAt(this.cameraTarget);this.camera.updateMatrixWorld();
    const rig=this.firstPerson;
    rig.root.position.copy(this.camera.position);rig.root.quaternion.copy(this.camera.quaternion);
    rig.heldBoard.visible=walking;
    rig.arms.forEach((arm,i)=>{
      const side=i?1:-1,phase=this.player.steps*4+i*Math.PI;
      arm.visible=swimming||(walking&&i===1);
      arm.position.set(side*(swimming?.32:.5),-.45+(swimming?Math.sin(phase)*.08:0),-.15);
      arm.rotation.set(swimming?Math.sin(phase)*.3:0,swimming?side*(.3+Math.cos(phase)*.18):0,side*.1);
    });
    this.gates.forEach((gate,i)=>{
      const wave=this.query.cpuValid?this.query.get(this.gateSlot+i).height:0;
      gate.group.position.y=damp(gate.group.position.y,Number.isFinite(wave)?wave:0,4,dt);
    });
    if(this.player.mode==='surf'&&this.speed>3&&!this.paused){
      const sprayP=new E.Vector3(this.position.x-sin*.9,this.height+.1,this.position.z-cos*.9);
      this.spray.emit(sprayP,new E.Vector3(-sin*1.2,.8,-cos*1.2),Math.max(1,Math.floor(this.speed*.3)),.025,0);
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
    if(interactive)this.physics(simDt);
    this.updatePose(dt);
    GPU.beginFrame();FrameUniforms.fields.frameIndex.value=GPU.frame;
    G.dt.value=simDt;G.time.value+=simDt;G.exposure.value=.55;
    this.sun(simDt);
    this.fft.update(simDt);this.detail.update(simDt);
    this.wakeBody.position.set(this.position.x,this.player.mode==='surf'?this.position.y:(this.height??0),this.position.z);
    this.wakeBody.velocity.set(this.player.mode==='surf'?this.player.vx:0,0,this.player.mode==='surf'?this.player.vz:0);
    this.wake.sourceGain=this.player.mode==='surf'?.22:0;
    if(simDt>0)this.wake.update(simDt);
    this.query.setCamera(this.camera.position.x,this.camera.position.z);
    this.query.setPoint(this.boardSlot,this.position.x,this.position.z);
    COURSE.forEach((p,i)=>this.query.setPoint(this.gateSlot+i,p.x,p.z));
    this.marineLife.update(simDt,{x:this.position.x,z:this.position.z,speed:this.speed});
    this.query.update();
    if(this.query.cpuValid){
      const h=this.query.cpu[0];if(Number.isFinite(h)){G.cameraWaterHeight.value=h;G.cameraUnderwater.value=this.camera.position.y<h-.05?1:0;}
    }
    this.caustics.update();this.sim.update();this.uwLighting.update(this.camera);
    this.breakers.update(this.camera);this.spray.update();this.environment.update(simDt);
    this.lod.update(this.camera);updateCameraVelocity(this.camera);
    this.post.lens.update(simDt,this.camera.position.y<G.cameraWaterHeight.value);
    this.post.flare.setDepthHeight(this.sr.sceneRT.height);
    this.post.flare.update(this.camera,dt,{aboveWater:this.camera.position.y>G.cameraWaterHeight.value});
    this.post.beginFrame();this.underwater.updateCamera(this.camera);
    this.shadows.render(this.scene,this.engine.meshRenderer,this.shadows.update(this.camera,G.sunDir.value));
    this.sr.render();this.post.flare.kernel.dispatch(1);
    this.post.render();this.post.endFrame();GPU.submit();
    if(interactive)this.hud(dt);
    if(this.audio)this.audio.gain.gain.setTargetAtTime(this.soundOn?(this.camera.position.y<G.cameraWaterHeight.value?.07:.13):0,this.audio.ctx.currentTime,.4);
  }
  hud(dt){
    this.uiAcc=(this.uiAcc||0)+dt;
    if(this.uiAcc<.09)return;
    const fps=1/dt;this.fps=damp(this.fps||fps,fps,2,this.uiAcc);this.uiAcc=0;
    $('speed').textContent=Math.round(this.speed*3.6);$('speed-bar').style.width=clamp(this.speed/14*100,0,100)+'%';
    $('distance-travelled').textContent=this.totalDistance>=1000?(this.totalDistance/1000).toFixed(2)+' km':Math.round(this.totalDistance)+' m';
    $('location-label').textContent=this.player.mode==='walk'?'月牙海岸':this.camera.position.y<this.height-.05?'月牙水下':'月牙浅湾';
    $('movement-state').textContent=this.player.mode==='surf'?'冲浪':this.player.mode==='walk'?(this.player.depth>.1?'涉水':'步行'):this.camera.position.y<this.height-.05?'潜泳':'游泳';
    $('fps').textContent=Math.round(this.fps)+' FPS';
    $('best-time').textContent='最佳 '+(this.race.best?formatTime(this.race.best).slice(0,-3):'--:--');
    $('timer').textContent=formatTime(this.race.elapsed);
    const racing=this.race.state==='racing'||this.race.state==='paused';
    $('gate-marker').hidden=!racing;
    if(racing){
      const p=COURSE[this.race.index],dist=Math.hypot(p.x-this.position.x,p.z-this.position.z),num=String(this.race.index+1).padStart(2,'0');
      $('checkpoint-label').textContent=`浮标 ${num} / 08`;$('gate-distance').textContent=Math.round(dist)+' m';
      $('race-progress').style.width=this.race.index/COURSE.length*100+'%';
      $('gate-number').textContent=num;$('gate-metres').textContent=Math.round(dist)+' m';
      const v=new E.Vector3(p.x,5+this.gates[this.race.index].group.position.y,p.z).project(this.camera);
      const marker=$('gate-marker');marker.style.left=clamp((v.x*.5+.5)*100,8,92)+'%';marker.style.top=clamp((-.5*v.y+.5)*100,32,72)+'%';
      if(v.z<0||v.z>1)marker.hidden=true;
    }
    this.drawMap();
  }
  drawMap(){
    const canvas=$('map'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    const land=this.player.mode==='walk';
    const focusX=this.position.x-clamp(this.position.x,-150,150),focusZ=Math.max(0,this.position.z-160);
    ctx.clearRect(0,0,W,H);const mx=x=>W*.5+(x-focusX)*.95,mz=z=>H*.25+(z-focusZ)*.87;
    ctx.fillStyle=land?'#365f4d25':'#edf1d91b';ctx.strokeStyle=land?'#315e4d99':'#edf1d999';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(W,0);
    for(let x=600;x>=-600;x-=3)ctx.lineTo(mx(x),mz(shoreZ(x)));
    ctx.closePath();ctx.fill();ctx.stroke();
    for(let j=0;j<3;j++){
      ctx.strokeStyle=land?`rgba(40,90,70,${.22-j*.04})`:`rgba(230,242,230,${.12-j*.025})`;ctx.beginPath();
      for(let x=-600;x<=600;x+=3){const z=shoreZ(x)+17+j*16;x===-600?ctx.moveTo(mx(x),mz(z)):ctx.lineTo(mx(x),mz(z));}
      ctx.stroke();
    }
    ctx.strokeStyle=land?'#365d5570':'#e4eee35c';ctx.lineWidth=1;ctx.setLineDash([4,6]);ctx.beginPath();ctx.moveTo(mx(START.x),mz(START.z));
    COURSE.forEach(p=>ctx.lineTo(mx(p.x),mz(p.z)));ctx.stroke();ctx.setLineDash([]);
    COURSE.forEach((p,i)=>{
      const active=this.race.state!=='free'&&i===this.race.index;
      ctx.fillStyle=active?'#f5c579':i<this.race.index?'#92a89b':land?'#315e4d':'#daeae5';
      ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),active?5:2.5,0,Math.PI*2);ctx.fill();
    });
    ctx.save();ctx.translate(mx(this.position.x),mz(this.position.z));ctx.rotate(-this.yaw);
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
        this.audio={ctx,gain,filter};
      }catch{this.toast('当前窗口无法开启声音');return;}
    }
    await this.audio.ctx.resume();this.soundOn=!this.soundOn;
    setIcon($('sound'),this.soundOn?'volume-2':'volume-x');$('sound').setAttribute('aria-label',this.soundOn?'关闭海浪声音':'开启海浪声音');
    $('sound').setAttribute('aria-pressed',this.soundOn);
  }
  chime(frequency){
    if(!this.soundOn||!this.audio)return;
    const c=this.audio.ctx,o=c.createOscillator(),g=c.createGain();
    o.type='sine';o.frequency.setValueAtTime(frequency,c.currentTime);o.frequency.exponentialRampToValueAtTime(frequency*1.5,c.currentTime+.12);
    g.gain.setValueAtTime(.07,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.5);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.5);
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
