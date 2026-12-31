import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseGLB } from '../src/engine/loaders/GLTF.js';
import { Group, Vector3 } from '../src/engine/index.js';
import { makeBoard, makeCamera, setBoardSkin } from '../src/crescent/Equipment.js';
import { equipmentPixels } from '../src/crescent/EquipmentPortrait.js';
import { makeArms, makeBody, poseArms, poseBody } from '../src/crescent/Character.js';

const modelBytes=await readFile(new URL('../assets/character/surfer.glb',import.meta.url));
const model=parseGLB(new Uint8Array(modelBytes).buffer);

test('shared equipment geometry has finite positions, normals and UVs',()=>{
  for(const root of [makeBoard(),makeCamera()])root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    for(const name of ['position','normal','uv']){
      const attribute=mesh.geometry.getAttribute(name);
      if(name==='uv'&&!attribute)return;
      assert.ok(attribute?.count>0);
      assert.ok(attribute.array.every(Number.isFinite),`${mesh.material.name}: ${name}`);
    }
  });
});
test('same-model portraits are nonblank, transparent and distinct; board skins update pixels',()=>{
  const board=makeBoard(),camera=equipmentPixels(makeCamera(),'camera');
  const first=equipmentPixels(board,'board');
  for(const pixels of [first,camera]){
    const opaque=pixels.filter((v,i)=>i%4===3&&v>0).length;
    assert.ok(opaque>3000&&opaque<192*192*.85);
    assert.equal(pixels[3],0);
  }
  assert.notDeepEqual(first,camera);
  setBoardSkin(board,0x3c9aac);
  assert.notDeepEqual(first,equipmentPixels(board,'board'));
  assert.equal(board.children.find(o=>o.material?.name==='surfboard stripe').material.color.getHex(),0x3c9aac);
});
test('hands have four articulated fingers and thumbs, remain attached in all equipment states',()=>{
  const root=new Group(),arms=makeArms(root,model),cameraProp=makeCamera(root);
  cameraProp.position.set(.42,-.29,-.82);
  const rig={arms,cameraProp};
  for(const mode of ['camera','swim','board','empty']){
    poseArms(rig,{walking:mode==='board'||mode==='empty',swimming:mode==='swim',
      photoMode:mode==='camera',boardEquipped:mode==='board',steps:2,time:1});
    for(const arm of arms){
      assert.equal(arm.userData.fingers.length,4);
      if(!arm.visible)continue;
      const {forearm,hand}=arm.userData;
      root.updateWorldMatrix(true,true);
      const wrist=forearm.localToWorld(new Vector3(0,0,-forearm.bind.z));
      assert.ok(wrist.distanceTo(hand.getWorldPosition(new Vector3()))<1e-6);
      assert.ok(arm.userData.thumb);
    }
  }
});
test('body follows feet and yaw, supports surf stance, and hides for swimming or capture',()=>{
  const body=makeBody(new Group(),model),position=new Vector3(80,2,-34);
  poseBody(body,{position,yaw:.5,surfing:true,steps:0,speed:5,visible:true});
  assert.equal(body.root.visible,true);
  assert.deepEqual(body.root.position,position);
  assert.equal(body.root.rotation.y,.5);
  assert.ok(Math.abs(body.legs[0].foot.position.z-body.legs[1].foot.position.z)>.8);
  poseBody(body,{visible:false});
  assert.equal(body.root.visible,false);
});
