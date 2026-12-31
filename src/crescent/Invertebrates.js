import * as E from '../engine/index.js';

// Merge all limbs into one instanced mesh per species. The first UV component
// controls flex at the tips, leaving shells, eyes and joints rigid.
export function makeInvertebrate(id){
  const pos=[],rgb=[],uv=[],indices=[];
  const coral=[1,.23,.09],amber=[1,.51,.13],cream=[1,.9,.61],ink=[.01,.015,.035],
    violet=[.36,.14,.64],lilac=[.9,.39,.85],wine=[.57,.08,.12];
  function ringSurface(rows,n,point,color){
    const start=pos.length/3;
    for(let i=0;i<=rows;i++)for(let j=0;j<n;j++){
      const [x,y,z,flex=0]=point(i/rows,j*2*Math.PI/n);
      pos.push(x,y,z);rgb.push(...color);uv.push(flex,1);
      if(i){
        const a=start+i*n+j,b=start+i*n+(j+1)%n;
        indices.push(a-n,b-n,a,a,b-n,b);
      }
    }
  }
  function oval(x,y,z,w,h,l,color,flex=0){
    ringSurface(8,12,(t,a)=>{
      const r=Math.sin(t*Math.PI);
      return [x+w*r*Math.cos(a),y+h*Math.cos(t*Math.PI),z+l*r*Math.sin(a),flex];
    },color);
  }
  function rod(from,to,r,end,color,flex=0,tip=flex){
    const v=new E.Vector3(...to).sub(new E.Vector3(...from)).normalize();
    const u=new E.Vector3(Math.abs(v.y)>.9?1:0,Math.abs(v.y)>.9?0:1,0).cross(v).normalize();
    const w=v.clone().cross(u);
    ringSurface(1,7,(t,a)=>{
      const p=new E.Vector3(...(t?to:from)),radius=t?end:r;
      p.addScaledVector(u,Math.cos(a)*radius).addScaledVector(w,Math.sin(a)*radius);
      return [p.x,p.y,p.z,t?tip:flex];
    },color);
  }
  const eye=(x,y,z,r)=>{
    oval(x,y,z,r,r,r,cream);
    oval(x*1.08,y,z+r*.55,r*.72,r*.68,r*.7,ink);
  };
  if(id==='shrimp'){
    oval(0,0,.18,.115,.145,.24,coral);
    for(let i=0;i<6;i++){
      const r=.122-.009*i;
      oval(0,.05-i*i*.008,-i*.073,r*.78,r,.09,i%2?cream:coral,i*.14);
    }
    for(const s of [-1,1]){
      eye(s*.09,.08,.31,.041);
      rod([0,.045,.34],[s*.24,.22,.81],.012,.003,cream,0,.44);
      oval(s*.057,-.2,-.44,.073,.044,.11,coral,.8);
      for(let i=0;i<5;i++)rod([s*.06,-.03,.24-i*.07],[s*.14,-.23,.16-i*.07],.018,.005,amber,0,.35);
    }
  }else if(id==='crab'){
    oval(0,-.08,0,.42,.185,.31,wine);
    oval(0,-.028,0,.395,.158,.29,coral);
    for(const s of [-1,1]){
      eye(s*.175,.085,.225,.062);
      for(let i=0;i<4;i++){
        const z=i*.125-.23,knee=[s*(.54+.06*Math.sin(i)),.005,z*1.55];
        rod([s*.26,-.12,z],knee,.068,.045,amber);
        rod(knee,[s*.73,-.49,z*2],.047,.009,coral,0,.54);
      }
      rod([s*.27,-.09,.19],[s*.5,.1,.39],.08,.095,wine);
      oval(s*.51,.12,.43,.155,.125,.158,coral);
      for(const dx of [-1,1])rod([s*.51+dx*.083,.14,.49],[s*.51+dx*.05,.22,.69],.075,.008,amber);
    }
  }else if(id==='octopus'){
    oval(0,.195,-.045,.277,.355,.284,violet);
    oval(0,.015,.025,.255,.205,.25,lilac);
    for(const s of [-1,1])eye(s*.17,.102,.193,.078);
    for(let i=0;i<8;i++){
      let last=[0,0,0];
      for(let j=1;j<=7;j++){
        const a=i*Math.PI/4+j*.075,r=.11*j-.005*j*j;
        const next=[r*Math.cos(a),-.047*j-.133*Math.sin(j*.56),r*Math.sin(a)];
        rod(last,next,.112-.014*(j-1),.112-.014*j,j<5?violet:lilac,(j-1)/7,j/7);
        if(j<6)oval(next[0],next[1]-.078,next[2],.032,.026,.032,cream,j/7);
        last=next;
      }
    }
  }else if(id==='urchin'){
    oval(0,0,0,.31,.27,.31,violet);
    for(let i=0;i<132;i++){
      const y=(i+.5)/66-1,r=Math.sqrt(1-y*y),a=i*2.399963;
      const ray=k=>[r*Math.cos(a)*k,y*k,r*Math.sin(a)*k];
      rod(ray(.24),ray(.49+.09*Math.sin(i*1.7)),.034,.002,i%4?violet:lilac);
    }
  }
  const mesh=new E.BufferGeometry();
  mesh.setAttribute('position',new E.Float32BufferAttribute(pos,3));
  mesh.setAttribute('color',new E.Float32BufferAttribute(rgb,3));
  mesh.setAttribute('uv',new E.Float32BufferAttribute(uv,2));
  mesh.setIndex(indices);mesh.computeVertexNormals();return mesh;
}
