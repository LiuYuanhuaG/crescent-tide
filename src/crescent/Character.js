import * as E from '../engine/index.js';
import { Material } from '../engine/webgpu.js';

const jointGeometry=new E.SphereGeometry(1,16,12);
function mesh(parent,geometry,material,name) {
  const part=new E.Mesh(geometry,material);part.name=name;parent.add(part);return part;
}
function ellipsoid(parent,material,name,position,scale) {
  const part=mesh(parent,jointGeometry,material,name);
  part.position.set(...position);part.scale.set(...scale);return part;
}
function segment(part,a,b,r1,r2=r1) {
  const start=new E.Vector3(...a),end=new E.Vector3(...b),delta=end.clone().sub(start);
  part.position.copy(start.add(end).multiplyScalar(.5));
  part.quaternion.setFromUnitVectors(new E.Vector3(0,1,0),delta.clone().normalize());
  part.scale.set(r1,delta.length(),r2);
}
export function makeArms(root) {
  const skin=new Material({name:'anatomical hands',color:0xc28d6b,roughness:.65,
    surface: /* wgsl */`
let pores = hash21( in.uv * 220.0 );
s.roughness = mix( 0.62 + pores * 0.12, 0.3, frame.cameraUnderwater );
s.clearcoat = frame.cameraUnderwater * 0.3;
s.albedo *= 0.97 + pores * 0.03;`});
  const nails=new Material({name:'natural fingernails',color:0xd5ad94,roughness:.4});
  const suit=new Material({name:'woven sea green wetsuit',color:0x375e59,roughness:.85,
    surface:'s.roughness = 0.78 + hash21( in.uv * 180.0 ) * 0.15;'});
  const cuffMaterial=new Material({name:'wetsuit cuff and seams',color:0x203d3a,roughness:.83});
  return [-1,1].map(side=>{
    const arm=new E.Group();arm.name=side<0?'left arm':'right arm';root.add(arm);
    const upper=mesh(arm,new E.CylinderGeometry(.056,.075,1,16),suit,'sleeve');
    const forearm=mesh(arm,new E.CylinderGeometry(.034,.052,1,16),skin,'tapered forearm');
    const elbow=ellipsoid(arm,suit,'elbow',[0,0,0],[.056,.056,.056]);
    const cuff=mesh(arm,new E.CylinderGeometry(.051,.052,.025,16),cuffMaterial,'stitched cuff');
    const hand=new E.Group();hand.name='articulated hand';arm.add(hand);
    ellipsoid(hand,skin,'wrist',[0,0,.009],[.032,.025,.037]);
    ellipsoid(hand,skin,'palm',[0,0,-.036],[.043,.025,.057]);
    const fingers=[];
    for(let i=0;i<4;i++){
      const finger=new E.Group();finger.name=`finger ${i+1}`;
      finger.position.set((i-1.5)*.020,0,-.074+(i===3?.012:0));hand.add(finger);
      const length=[.040,.047,.044,.034][i];
      const base=mesh(finger,new E.CylinderGeometry(.008,.010,length,10).rotateX(Math.PI/2),skin,'proximal finger');
      base.position.z=-length/2;
      ellipsoid(finger,skin,'knuckle',[0,0,0],[.011,.012,.012]);
      const tip=new E.Group();tip.position.z=-length;finger.add(tip);
      const phalanx=mesh(tip,new E.CylinderGeometry(.0065,.008,length*.65,10).rotateX(Math.PI/2),skin,'distal finger');
      phalanx.position.z=-length*.325;
      ellipsoid(tip,skin,'fingertip',[0,0,-length*.65],[.007,.008,.009]);
      ellipsoid(tip,nails,'nail',[0,.006,-length*.48],[.005,.002,.008]);
      fingers.push({root:finger,tip});
    }
    const thumb=new E.Group();thumb.name='thumb';thumb.position.set(-side*.038,-.003,-.018);
    thumb.rotation.y=side*.65;hand.add(thumb);
    ellipsoid(thumb,skin,'thumb base',[0,0,-.015],[.017,.019,.028]);
    ellipsoid(thumb,skin,'thumb tip',[0,0,-.045],[.011,.012,.025]);
    ellipsoid(thumb,nails,'thumbnail',[0,.01,-.056],[.007,.002,.011]);
    arm.userData={upper,forearm,elbow,cuff,hand,fingers,thumb};
    return arm;
  });
}

export function makeBody(scene) {
  const root=new E.Group();root.name='first person body';scene.add(root);
  const suit=new Material({name:'body sea green neoprene',color:0x375e59,roughness:.82});
  const dark=new Material({name:'body wetsuit panels',color:0x203d3a,roughness:.85});
  const skin=new Material({name:'body skin',color:0xc28d6b,roughness:.74,
    surface:'s.roughness = mix( 0.74, 0.34, frame.cameraUnderwater );'});
  const chest=mesh(root,new E.RoundedBoxGeometry(.38,.48,.2,3,.075),suit,'chest');
  chest.position.set(0,1.1,-.2);
  const waist=mesh(root,new E.RoundedBoxGeometry(.34,.24,.22,3,.07),dark,'waist');
  waist.position.set(0,.91,-.12);
  const legs=[-1,1].map(side=>{
    const thigh=mesh(root,new E.CylinderGeometry(.078,.105,1,16),dark,'wetsuit thigh');
    const knee=ellipsoid(root,skin,'knee',[0,0,0],[.072,.072,.072]);
    const calf=mesh(root,new E.CylinderGeometry(.037,.065,1,16),skin,'calf');
    const foot=new E.Group();foot.name='bare foot';root.add(foot);
    ellipsoid(foot,skin,'heel',[0,.047,-.02],[.05,.05,.075]);
    ellipsoid(foot,skin,'instep',[0,.04,.075],[.055,.032,.12]);
    for(let i=0;i<5;i++)ellipsoid(foot,skin,`toe ${i+1}`,[(i-2)*.021,.027,.16-Math.abs(i-1)*.008],
      [.014-i*.001,.019,.03-i*.002]);
    return {side,thigh,knee,calf,foot};
  });
  root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return {root,legs};
}

export function poseBody(body,{position,yaw,surfing,board,steps,speed,visible}) {
  body.root.visible=visible;if(!visible)return;
  if(surfing&&board){
    body.root.position.copy(board.position);
    body.root.quaternion.copy(board.quaternion);
    body.root.translateY(.133);
  }else{
    body.root.position.copy(position);body.root.rotation.set(0,yaw,0);
  }
  body.legs.forEach(({side,thigh,knee,calf,foot})=>{
    const stride=surfing?0:Math.sin(steps*5+(side<0?0:Math.PI))*Math.min(.19,speed*.055);
    const z=surfing?side*.43:stride,hip=[side*.12,.91,-.035];
    const bend=[side*(surfing?.18:.12),.5,z*.56+.025];
    const ankle=[side*(surfing?.16:.12),.085,z];
    segment(thigh,hip,bend,1);segment(calf,bend,ankle,1);knee.position.set(...bend);
    foot.position.set(ankle[0],0,ankle[2]);foot.rotation.y=surfing?-side*.65:side*.1;
    if(!surfing)foot.position.y=Math.max(0,-stride)*.22;
  });
}

export function poseArms(rig,{walking,swimming,photoMode,boardEquipped,steps,time}) {
  rig.arms.forEach((arm,i)=>{
    const side=i?1:-1,phase=steps*4+i*Math.PI;
    arm.visible=swimming||photoMode||(walking&&boardEquipped&&i===1);
    if(!arm.visible)return;
    const {upper,forearm,elbow,cuff,hand,fingers,thumb}=arm.userData;
    const shoulder=[side*.30,-.36,.15];
    let bend=[side*.34,-.57,-.19],wrist;
    hand.rotation.set(0,0,0);
    if(photoMode){
      const p=rig.cameraProp.position,k=rig.cameraProp.scale.x;
      wrist=i?[p.x+.174*k,p.y-.005*k,p.z+.065*k]:[p.x-.108*k,p.y-.1*k,p.z+.034*k];
      hand.scale.setScalar(k);
      hand.rotation.set(i?0:.04,i?.04:-.35,i?-Math.PI/2:Math.PI);
      bend=[p.x*.5+side*.23,-.57,-.15];
    }else if(swimming){
      const stroke=Math.sin(phase);
      wrist=[side*(.28+Math.cos(phase)*.12),-.40+stroke*.12,-.63+stroke*.22];
      bend=[side*.38,-.53,-.23+stroke*.12];
      hand.rotation.set(stroke*.28,-side*.22,side*.13);
    }else{
      wrist=[.47,-.57,-.35];bend=[.43,-.52,-.1];
      hand.rotation.set(.15,-.2,-.9);
    }
    if(!photoMode)hand.scale.setScalar(1);
    segment(upper,shoulder,bend,1);
    segment(forearm,bend,wrist,hand.scale.x);
    elbow.position.set(...bend);
    const cuffPosition=new E.Vector3(...bend).lerp(new E.Vector3(...wrist),.06);
    cuff.position.copy(cuffPosition);cuff.quaternion.copy(forearm.quaternion);
    cuff.scale.set(hand.scale.x,1,hand.scale.x);
    hand.position.set(...wrist);
    const curl=photoMode?(i?1.05:.55):swimming?.08:.9;
    fingers.forEach(({root,tip},index)=>{
      root.rotation.x=-curl;tip.rotation.x=-curl*.65;
      root.rotation.y=swimming?(index-1.5)*.065:0;
    });
    thumb.rotation.x=photoMode?(i?-1.24:-.84):swimming?0:-.6;
    // Very small breathing movement belongs to the elbows, not the lens or grip.
    elbow.position.y+=Math.sin(time*1.8)*.001;
  });
}
