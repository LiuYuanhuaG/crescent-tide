import * as E from '../engine/index.js';
import { Material, StorageBuffer, skinnedMaterial } from '../engine/webgpu.js';

const up = new E.Vector3(0,1,0), back = new E.Vector3(0,0,1);
const skinSurface = /* wgsl */`
s.roughness = mix(0.7, 0.34, frame.cameraUnderwater);
s.clearcoat = frame.cameraUnderwater * 0.25;`;

// Each part has its own coordinate frame: the body follows the ground/board,
// while the hands follow the camera. Drive the GLB joints from gameplay poses.
function attachSkin(root, model, name) {
  const node = model.nodes.find(n => n.name === name);
  const skin = model.skins[node.skin];
  const count = skin.joints.length;
  const matrices = new Float32Array(count * 32);
  const buffer = new StorageBuffer({label:name, type:'mat4x4f', count:count*2, data:matrices});
  const pose = new E.Group(), bones = {};
  const joints = skin.joints.map((index, i) => {
    const {name, t} = model.nodes[index];
    const joint = new E.Group();
    joint.name = name;
    joint.position.fromArray(t);
    joint.bind = joint.position.clone();
    joint.inverseBind = new E.Matrix4().fromArray(skin.inverseBindMatrices, i*16);
    pose.add(joint);
    bones[name] = joint;
    return joint;
  });
  for (const {attributes:a, indices, material} of model.meshes[node.mesh]) {
    const geometry = new E.BufferGeometry();
    geometry.setAttribute('position', new E.BufferAttribute(a.POSITION.array, 3));
    geometry.setAttribute('normal', new E.BufferAttribute(a.NORMAL.array, 3));
    geometry.setAttribute('skinIndex', new E.BufferAttribute(Uint32Array.from(a.JOINTS_0.array), 4));
    geometry.setAttribute('skinWeight', new E.BufferAttribute(a.WEIGHTS_0.array, 4));
    geometry.setIndex(new E.BufferAttribute(indices, 1));
    const {name:label, pbrMetallicRoughness:pbr} = model.materials[material];
    const mat = skinnedMaterial({name:`surfer ${label}`, joints:count, jointBuffer:buffer,
      color:new E.Color(...pbr.baseColorFactor), metalness:0, roughness:.82,
      surface:label === 'skin' ? skinSurface : ''});
    const mesh = new E.Mesh(geometry, mat);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = false;
    root.add(mesh);
  }
  const transform = new E.Matrix4();
  function update() {
    pose.updateMatrixWorld(true);
    matrices.copyWithin(count*16, 0, count*16);
    joints.forEach((j,i) => transform.multiplyMatrices(j.matrixWorld,j.inverseBind).toArray(matrices,i*16));
    // The first draw allocates the GPU buffer from the current pose.
    if (buffer.gpu) buffer.write(matrices);
    else matrices.copyWithin(count*16, 0, count*16);
  }
  update();
  return {bones, update};
}

export function makeArms(root, model) {
  const suit = new Material({name:'sea green wetsuit sleeve',color:0x375e59,roughness:.85});
  const seam = new Material({name:'stitched cuff',color:0x203d3a,roughness:.83});
  return ['left','right'].map(name => {
    const arm = new E.Group(); arm.name = `${name} arm`; root.add(arm);
    const {bones,update} = attachSkin(arm,model,name);
    const hand = bones.wrist;
    const digits = ['thumb','index','middle','ring','little'].map(label => {
      let parent = hand;
      return [0,1,2].map(i => {
        const joint = bones[label+i];
        joint.position.sub(parent.bind);
        parent.add(joint);
        parent = joint;
        return joint;
      });
    });
    const upper = new E.Mesh(new E.CylinderGeometry(.054,.074,1,16),suit);
    const cuff = new E.Mesh(new E.CylinderGeometry(.05,.054,.07,16),seam);
    arm.add(upper,cuff);
    arm.userData = {upper,cuff,forearm:bones.elbow,hand,thumb:digits[0],fingers:digits.slice(1),update};
    return arm;
  });
}

export function makeBody(scene, model) {
  const root = new E.Group(); root.name = 'first person body'; scene.add(root);
  const {bones,update} = attachSkin(root,model,'body');
  const legs = [-1,1].map((side,i) => ({side, thigh:bones['hip'+i], calf:bones['knee'+i], foot:bones['ankle'+i]}));
  return {root,legs,update};
}

function alignLeg(joint, child) {
  const rest = child.bind.clone().sub(joint.bind);
  const direction = child.position.clone().sub(joint.position);
  joint.scale.y = direction.length()/rest.length();
  joint.quaternion.setFromUnitVectors(rest.normalize(),direction.normalize());
}

export function poseBody(body,{position,yaw,surfing,board,steps,speed,visible}) {
  body.root.visible=visible;if(!visible)return;
  if(surfing&&board){
    body.root.position.copy(board.position);
    body.root.quaternion.copy(board.quaternion);
    body.root.translateY(.14);
  }else{
    body.root.position.copy(position);body.root.rotation.set(0,yaw,0);
  }
  body.legs.forEach(({side,thigh,calf,foot})=>{
    const stride=surfing?0:Math.sin(steps*5+(side<0?0:Math.PI))*Math.min(.19,speed*.055);
    const z=surfing?side*.43:stride;
    calf.position.set(side*(surfing?.18:.12),.5,z*.56+.025);
    foot.position.set(side*(surfing?.16:.12),.082+Math.max(0,-stride)*.22,z);
    foot.rotation.y=surfing?-side*.65:side*.1;
    alignLeg(thigh,calf);
    alignLeg(calf,foot);
  });
  body.update();
}

export function poseArms(rig,{walking,swimming,photoMode,boardEquipped,steps,time}) {
  rig.arms.forEach((arm,i)=>{
    const side=i?1:-1,phase=steps*4+i*Math.PI;
    arm.visible=swimming||photoMode||(walking&&boardEquipped&&i===1);
    if(!arm.visible)return;
    const {upper,forearm,cuff,hand,fingers,thumb,update}=arm.userData;
    const shoulder=[side*.30,-.36,.15];
    let bend=[side*.34,-.57,-.19],wrist;
    hand.rotation.set(0,0,0);
    if(photoMode){
      const p=rig.cameraProp.position,k=rig.cameraProp.scale.x;
      wrist=i?[p.x+.185*k,p.y-.004*k,p.z+.112*k]:[p.x-.106*k,p.y-.115*k,p.z+.089*k];
      hand.scale.setScalar(k);
      hand.rotation.set(i?0:.04,i?.04:-.35,i?-Math.PI/2:Math.PI);
      bend=[p.x*.5+side*.23,-.57,-.15];
    }else if(swimming){
      const stroke=Math.sin(phase);
      wrist=[side*(.28+Math.cos(phase)*.095),-.35+stroke*.085,-.63+stroke*.19];
      bend=[side*.38,-.53,-.23+stroke*.12];
      hand.rotation.set(.12+stroke*.18,side*.18,side*.13);
    }else{
      wrist=[.47,-.57,-.35];bend=[.43,-.52,-.1];
      hand.rotation.set(.15,-.2,-.9);
    }
    if(!photoMode)hand.scale.setScalar(1);

    const elbow = new E.Vector3(...bend);
    elbow.y += Math.sin(time*1.8)*.001;
    const sleeve = elbow.clone().sub(new E.Vector3(...shoulder));
    upper.position.copy(elbow).addScaledVector(sleeve,-.5);
    upper.scale.y = sleeve.length();
    upper.quaternion.setFromUnitVectors(up,sleeve.normalize());
    hand.position.set(...wrist);
    const axis = elbow.clone().sub(hand.position);
    forearm.position.copy(elbow);
    forearm.scale.set(hand.scale.x,hand.scale.x,axis.length()/forearm.bind.z);
    // Carry the wrist's roll up the forearm so the blended seam never twists shut.
    const localBack = back.clone().applyQuaternion(hand.quaternion);
    forearm.quaternion.setFromUnitVectors(localBack,axis.normalize()).multiply(hand.quaternion);
    cuff.position.copy(elbow).addScaledVector(axis,-.01);
    cuff.quaternion.setFromUnitVectors(up,axis);
    const curl=photoMode?(i?1.05:.55):swimming?.15:.9;
    fingers.forEach(([base,mid,tip],index)=>{
      base.rotation.set(-curl*.75,swimming?0:-side*(index-1.5)*.08,0);
      mid.rotation.x=-curl;
      tip.rotation.x=-curl*.68;
    });
    thumb[0].rotation.set(swimming?-.15:photoMode?-.95:-.65,swimming?0:-side*.35,0);
    thumb[1].rotation.x=swimming?0:photoMode?-.1:-.35;
    update();
  });
}
