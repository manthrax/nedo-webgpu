import {Matrix3,Vector3} from 'three'

// A positively oriented six-tetrahedron split of each lattice cell.
function lattice(nx,ny,nz,point){
  const rest=[],elements=[],surface=new Map()
  const index=(i,j,k)=>(i*(ny+1)+j)*(nz+1)+k
  for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++)for(let k=0;k<=nz;k++)
    rest.push(point(i,j,k))
  const incident=rest.map(()=>[]),graph=rest.map((_,i)=>new Set([i]))
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
    for(const order of ['012','021','102','120','201','210']){
      const c=[i,j,k],ids=[index(...c)]
      for(const a of order){c[a]++;ids.push(index(...c))}
      const vectors=ids.slice(1).map(v=>new Vector3(...rest[v]).sub(new Vector3(...rest[ids[0]])))
      const matrix=new Matrix3().fromArray(vectors.flatMap(v=>v.toArray()))
      if(matrix.determinant()<0){
        ;[ids[1],ids[2]]=[ids[2],ids[1]]
        matrix.fromArray([...vectors[1].toArray(),...vectors[0].toArray(),...vectors[2].toArray()])
      }
      const vol=matrix.determinant()/6
      if(vol<1e-12)throw Error('Degenerate cell')
      ids.forEach((v,l)=>{
        incident[v].push(4*elements.length+l)
        ids.forEach(u=>graph[v].add(u))
      })
      elements.push([...ids,vol,Math.floor(i/2)%2,...matrix.invert().elements])
      for(const [a,b,d] of [[0,2,1],[0,3,2],[0,1,3],[1,2,3]]){
        const tri=[ids[a],ids[b],ids[d]],key=[...tri].sort((x,y)=>x-y).join(',')
        if(!surface.delete(key))surface.set(key,tri)
      }
    }
  }
  return {rest,elements,incident,graph:graph.map(row=>[...row]),faces:[...surface.values()],index}
}

export function fabric(){
  const rest=[],faces=[],elements=[],incident=[],graph=[],edges=new Map(),uv=[],second=[]
  function node(x,y,z,u,v){
    const i=rest.length
    rest.push([x,y,z]);uv.push(u,v);graph.push(new Set([i]));incident.push([])
    return i
  }
  function record(ids,h,h2=h){
    ids.forEach((v,j)=>incident[v].push(elements.length*4+j))
    elements.push([ids[0],ids[1],ids[2],ids[3]??-1,h])
    second.push(h2)
  }
  function tri(a,b,c,h,h2=h){
    const ids=[a,b,c]
    faces.push(ids)
    record(ids,h,h2)
    for(let t=0;t<3;t++){
      const i=ids[t],j=ids[(t+1)%3],k=ids[(t+2)%3]
      graph[i].add(j);graph[j].add(i)
      const key=Math.min(i,j)*65536+Math.max(i,j)
      if(edges.has(key))record([edges.get(key),k,i,j],Math.hypot(...rest[i].map((x,l)=>x-rest[j][l])))
      else edges.set(key,k)
    }
  }
  function model(){
    return {rest,faces,elements,incident,uv,second,graph:graph.map(s=>[...s]),
      segments:Array.from(edges.keys(),k=>[Math.floor(k/65536),k%65536])}
  }
  return {node,tri,model}
}

function panel(kind){
  const {node,tri,model}=fabric()
  const [nx,nz,h]=kind==='twist'?[32,12,.032]:kind==='robot'?[24,20,.036]:[16,21,.041]
  const ids=new Map(),pins=[]
  function vertex(i,j){
    const key=i*100+j
    if(ids.has(key))return ids.get(key)
    const x=(i-nx/2)*h,z=(j-nz/2)*h
    let position=[x,.53,z]
    if(kind==='cape')position=[x,1.41-j*h,-.182-.34*j*h]
    if(kind==='robot')position=[x,.007,z]
    const v=node(...position,i/nx,j/nz)
    ids.set(key,v)
    if(kind==='twist'&&(i===0||i===nx))pins.push(v)
    if(kind==='cape'&&j===0)pins.push(v)
    if(kind==='robot'&&((j===nz&&Math.abs(i-12)===6)||(j===0&&Math.abs(i-12)===6)))pins.push(v)
    return v
  }
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    if(kind==='robot'&&(((i<5||i>=19)&&(j>6||j<1))||(j===0&&i>=10&&i<14)))continue
    const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1)
    tri(b,a,d,h);tri(c,d,a,h)
  }
  return {...model(),pinIds:pins}
}

function skirts(){
  const {node,tri,model}=fabric(),pinIds=[],bands=[]
  const count=32
  for(const [length,base,flare,rows] of [[.56,.175,.19,13],[.39,.192,.164,10]]){
    const start=bands.length?bands[0]:0
    const id=(j,i)=>start+j*count+i%count
    const r=j=>base+flare*j/rows
    const width=j=>2*r(j)*Math.sin(Math.PI/count)
    const step=Math.hypot(length,flare)/rows
    for(let j=0;j<=rows;j++)for(let i=0;i<count;i++){
      const angle=i*2*Math.PI/count
      const v=node(r(j)*Math.cos(angle),1.035-length*j/rows,r(j)*Math.sin(angle),i/count,j/rows)
      if(j===0)pinIds.push(v)
    }
    for(let j=0;j<rows;j++)for(let i=0;i<count;i++){
      const a=id(j,i),b=id(j,i+1),c=id(j+1,i),d=id(j+1,i+1)
      tri(b,a,d,width(j),step)
      tri(c,d,a,width(j+1),step)
    }
    bands.push(start+(rows+1)*count)
  }
  return {...model(),pinIds,bands}
}

export function buildExperiment(kind){
  const mode={mass:1,ball:2,teapot:3,twist:4,cape:5,dance:6,robot:7}[kind]
  let model
  if(mode===1)model=lattice(16,2,2,(i,j,k)=>[(j-1)*.025,.51-i*.025,(k-1)*.025])
  if(mode===2)model=lattice(7,7,7,(i,j,k)=>{
    const [a,b,c]=[i,j,k].map(x=>x/3.5-1)
    const project=(x,y,z)=>.15*x*Math.sqrt(1-y*y/2-z*z/2+y*y*z*z/3)
    return [project(a,b,c),.62+project(b,c,a),project(c,a,b)]
  })
  if(mode===3)model=lattice(10,6,6,(i,j,k)=>[(i-5)*.056,.07+j*.059,(k-3)*.062])
  if(mode>=4)model=mode===6?skirts():panel(kind)
  const pins=mode===1?9:model.pinIds?.length??0
  return {kind,mode,model,pins}
}

export function distort(model,action){
  let seed=71231
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296-.5)
  return model.rest.map(([x,y,z])=>{
    if(action==='scatter')return [random()*.42,.25+random()*.32,random()*.32]
    if(action==='crush')return [x*.48,.245+(y-.245)*1.2,z*.65+x*.35]
    return [x,.245,z]
  })
}
