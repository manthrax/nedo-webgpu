// Convex pieces ordered from bottom to top. Coordinates are in the flat
// working plane, with +y pointing away from the user.
export const square=()=>[[[-1,-1],[1,-1],[1,1],[-1,1]]]
export function area(face){
  return face.reduce((s,[x,y],i)=>{
    const [a,b]=face[(i+1)%face.length]
    return s+x*b-y*a
  },0)/2
}

// The dragged point lands on the destination after a half turn.
export function crease([x,y],[u,v],sign=1){
  const length=Math.hypot(x-u,y-v)
  if(length<.02)return null
  const nx=(x-u)/length,ny=(y-v)/length
  return {nx,ny,c:(nx*(x+u)+ny*(y+v))/2,sign}
}
export const distance=([x,y],{nx,ny,c})=>x*nx+y*ny-c

function clip(face,line,side){
  const out=[]
  for(let i=0;i<face.length;i++){
    const a=face[i],b=face[(i+1)%face.length]
    const d=distance(a,line)*side,e=distance(b,line)*side
    if(d>=-1e-9)out.push(a)
    if(d>1e-9&&e< -1e-9||d< -1e-9&&e>1e-9){
      const t=d/(d-e)
      out.push(a.map((v,k)=>v+t*(b[k]-v)))
    }
  }
  return Math.abs(area(out))>1e-9?out:null
}
export function split(stack,line){
  const stay=[],move=[],seams=[]
  for(const face of stack){
    const a=clip(face,line,-1),b=clip(face,line,1)
    if(a)stay.push(a)
    if(b)move.push(b)
    if(a&&b)seams.push(a.filter(p=>Math.abs(distance(p,line))<1e-8))
  }
  return {stay,move,seams}
}
export function rotate(p,line,radians){
  const d=distance(p,line),shift=d*(Math.cos(radians)-1)
  return [p[0]+shift*line.nx,p[1]+shift*line.ny,line.sign*d*Math.sin(radians)]
}
export function fold(stack,line){
  const {stay,move}=split(stack,line)
  const reflected=move.reverse().map(face=>face.map(p=>rotate(p,line,Math.PI).slice(0,2)))
  return line.sign>0?stay.concat(reflected):reflected.concat(stay)
}

export const patterns={
  kite:[
    ['Bring the right edge to the diagonal',[1,-1],[Math.SQRT2-1,Math.SQRT2-1]],
    ['Match the left edge',[-1,1],[Math.SQRT2-1,Math.SQRT2-1]],
    ['Fold down the top point',[1,1],[.18,.18]]
  ],
  envelope:[
    ['Left corner to center',[-1,-1],[0,0]],
    ['Right corner to center',[1,1],[0,0]],
    ['Fold the lower flap',[1,-1],[-.12,.12]],
    ['Close the envelope',[-1,1],[0,0]]
  ],
  free:[]
}
