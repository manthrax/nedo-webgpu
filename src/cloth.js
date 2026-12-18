const query=new URLSearchParams(globalThis.location?.search)
export const layered=query.get('scene')==='layers'
const requested=Number(query.get('grid'))
export const resolution=[21,31,41].includes(requested)?requested:(layered?21:31)
export const side=.94, radius=.235
export const origin=[0,.31,0]
export const height=origin[1]+radius+.11
const rest=[], faces=[], elements=[], edges=new Map()
const n=resolution, spacing=side/(n-1)
export const layers=layered?[
  {name:'Bottom',color:'#315fe3',trim:'#a6ddff',size:side,angle:0},
  {name:'Middle',color:'#f4ad27',trim:'#fff1bc',size:.78,angle:25},
  {name:'Top',color:'#ed4928',trim:'#ffcc85',size:.62,angle:-14}
]:[{name:'Fabric',color:'#ed5525',trim:'#ffbd55',size:side,angle:0}]

// Disconnected elastic meshes share one collision search and optimizer state.
// The layer index never changes, including when a layer is hidden.
for(const [k,layer] of layers.entries()){
  const h=layer.size/(n-1)
  const a=layer.angle*Math.PI/180
  const c=Math.cos(a),s=Math.sin(a)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=i*h-layer.size/2,z=j*h-layer.size/2
    rest.push([c*x+s*z,height+k*.012,c*z-s*x])
  }
}
const incident=rest.map(()=>[]), neighbors=rest.map((_,i)=>new Set([i]))
function record(ids,size){
  const offset=elements.length*4
  ids.forEach((v,k)=>incident[v].push(offset+k))
  elements.push([ids[0],ids[1],ids[2],ids[3]??-1,size])
}
// Order triangles with the right angle first, so inverse rest matrices are I / spacing.
function triangle(h,...ids){
  faces.push(ids)
  record(ids,h)
  for(let k=0;k<3;k++){
    const a=ids[k],b=ids[(k+1)%3],opposite=ids[(k+2)%3]
    neighbors[a].add(b)
    neighbors[b].add(a)
    const key=Math.min(a,b)*rest.length+Math.max(a,b)
    if(edges.has(key)){
      record([edges.get(key),opposite,a,b],Math.hypot(rest[a][0]-rest[b][0],rest[a][2]-rest[b][2]))
    }else edges.set(key,opposite)
  }
}
for(const [k,layer] of layers.entries()){
  const h=layer.size/(n-1)
  for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++){
    const a=k*n*n+i*n+j,b=a+n
    triangle(h,b,a,b+1)
    triangle(h,a+1,b+1,a)
  }
}
// Wrap the middle two strips around a crease without stretching their rest edges.
export const folded=layered?null:rest.map(([x,y,z])=>{
  const crease=Math.abs(x)<1e-6
  const halfGap=spacing*.55
  return [side/4-Math.abs(x)-(crease?spacing*(1-Math.sqrt(1-.55**2)):0),
          y+(crease?halfGap:x>0?2*halfGap:0),z]
})
const segments=Array.from(edges.keys(),key=>[Math.floor(key/rest.length),key%rest.length])
export const sheet={rest,faces,segments,elements,incident,graph:neighbors.map(s=>[...s])}
