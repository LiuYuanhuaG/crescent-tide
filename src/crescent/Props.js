import * as E from '../engine/index.js';

const V=(x,y,z)=>new E.Vector3(x,y,z);
function put(parent,obj,x=0,y=0,z=0){
  obj.position.set(x,y,z);parent.add(obj);return obj;
}
const group=(parent,...at)=>put(parent,new E.Group(),...at);
const mesh=(parent,geometry,mat,...at)=>put(parent,new E.Mesh(geometry,mat),...at);
const box=(parent,m,x,y,z,w,h,d)=>mesh(parent,new E.BoxGeometry(w,h,d),m,x,y,z);
const taper=(parent,m,x,y,z,a,b,h)=>mesh(parent,new E.CylinderGeometry(a,b,h,16),m,x,y,z);
const loop=(parent,m,x,y,z,r,w)=>mesh(parent,new E.TorusGeometry(r,w,6,24),m,x,y,z);
function beam(parent,m,a,b,w,d=w){
  const dir=b.clone().sub(a),mid=a.clone().add(b).multiplyScalar(.5);
  const obj=box(parent,m,mid.x,mid.y,mid.z,w,dir.length(),d);
  obj.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());
}

export {V,group,mesh,box,taper,loop,beam};
