import { Vector3, Matrix3, LinearToSRGB } from '../engine/index.js';

// Small cached inventory portraits rasterized from the same meshes as the held props.
// This keeps model/skin identity without allocating a second WebGPU renderer.
export function equipmentPixels(model,kind,size=192) {
  const eye=new Vector3(...(kind==='board'?[2,6,3]:[3,1.8,-5])).normalize();
  const right=new Vector3().crossVectors(new Vector3(0,1,0),eye).normalize();
  const up=new Vector3().crossVectors(eye,right).normalize();
  const light=new Vector3(-.4,.8,-.6).normalize(),triangles=[];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  model.updateWorldMatrix(true,true);
  model.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.visible)return;
    const p=mesh.geometry.getAttribute('position'),n=mesh.geometry.getAttribute('normal');
    const normalMatrix=new Matrix3().getNormalMatrix(mesh.matrixWorld);
    const vertices=[];
    for(let i=0;i<p.count;i++){
      const v=new Vector3().fromArray(p.array,i*3).applyMatrix4(mesh.matrixWorld);
      const normal=new Vector3().fromArray(n.array,i*3).applyMatrix3(normalMatrix).normalize();
      let x=v.dot(right),y=v.dot(up);
      if(kind==='board'){const a=-.5,xx=x*Math.cos(a)-y*Math.sin(a);y=x*Math.sin(a)+y*Math.cos(a);x=xx;}
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      vertices.push({x,y,z:v.dot(eye),normal});
    }
    const index=mesh.geometry.index?.array,count=index?.length??p.count;
    for(let i=0;i<count;i+=3)triangles.push({
      v:[0,1,2].map(j=>vertices[index?index[i+j]:i+j]),color:mesh.material.color,
      shine:(1-mesh.material.roughness)*.25,
    });
  });
  const scale=(size-16)/Math.max(maxX-minX,maxY-minY),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  const pixels=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
  const edge=(a,b,x,y)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
  for(const triangle of triangles){
    const v=triangle.v.map(p=>({...p,x:(p.x-cx)*scale+size/2,y:-(p.y-cy)*scale+size/2}));
    const [a,b,c]=v,area=edge(a,b,c.x,c.y);
    if(Math.abs(area)<1e-6)continue;
    const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(size-1,Math.ceil(Math.max(a.x,b.x,c.x)));
    const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(size-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const wa=edge(b,c,x+.5,y+.5)/area,wb=edge(c,a,x+.5,y+.5)/area,wc=1-wa-wb;
      if(wa<0||wb<0||wc<0)continue;
      const z=a.z*wa+b.z*wb+c.z*wc,k=y*size+x;
      if(z<=depth[k])continue;
      depth[k]=z;
      const normal=a.normal.clone().multiplyScalar(wa).addScaledVector(b.normal,wb).addScaledVector(c.normal,wc).normalize();
      const shade=.48+.62*Math.max(0,normal.dot(light));
      const spec=triangle.shine*Math.pow(Math.max(0,normal.dot(light.clone().add(eye).normalize())),32);
      ['r','g','b'].forEach((channel,j)=>{pixels[k*4+j]=Math.min(255,LinearToSRGB(triangle.color[channel]*shade+spec)*255);});
      pixels[k*4+3]=255;
    }
  }
  return pixels;
}

export function equipmentPortrait(model,kind) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const context=canvas.getContext('2d');
  context.putImageData(new ImageData(equipmentPixels(model,kind),192,192),0,0);
  return canvas.toDataURL('image/png');
}
