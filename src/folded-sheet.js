import {fabric} from './models.js'
import {distance} from '../origami/paper.js'

// Try the selected number of cells first, then neighboring grids when
// an edge lands on a crease. Auto preserves the original sampling order.
export function meshCandidates(requested,defaults){
  if(!requested)return defaults
  const sizes=new Set([requested])
  for(let d=1;d<=4;d++){
    if(requested+d<=25)sizes.add(requested+d)
    if(requested-d>=8)sizes.add(requested-d)
  }
  return [...new Set([...sizes,...defaults])]
}

// Keep one material grid throughout. Every node follows its original point
// through the fold sequence, including points inside previously folded flaps.
export function foldedSheet(steps,cells=16,positionsOnly=false,bothDiagonals=false){
  const h=.3/cells,width=cells+1
  const {node,tri,model}=fabric()
  const points=[]
  for(let i=0;i<width;i++)for(let j=0;j<width;j++){
    if(!positionsOnly)node(i*h,0,-j*h)
    points.push([2*i/cells-1,2*j/cells-1,0])
  }
  const flat=points.map(p=>p.slice(0,2))
  const diagonal=new Map()
  for(const {line,degrees} of steps){
    if(!degrees)continue
    const {nx,ny,sign}=line
    const angle=degrees*Math.PI/180
    const sin=Math.sin(angle),cos=Math.cos(angle)
    const distances=flat.map(p=>distance(p,line))
    if(Math.max(...distances)<1e-6||Math.min(...distances)>-1e-6){
      throw Error('This crease misses the sampled sheet. Try moving it farther inside the paper.')
    }
    // Choose the grid diagonal closest to each crease in material space.
    if(!positionsOnly)for(let i=0;i<cells;i++)for(let j=0;j<cells;j++){
      const a=i*width+j,b=a+width,c=a+1,d=b+1
      const values=[a,b,c,d].map(k=>distances[k])
      if(Math.min(...values)>0||Math.max(...values)<0)continue
      const score=Math.abs(values[0]-values[3])-Math.abs(values[1]-values[2])
      if(Math.abs(score)>1e-7)diagonal.set(a,score<0)
    }
    // Rotate about the outer surface. The finite gap keeps opposed faces
    // distinguishable at a closed fold. Only the last step can be partial.
    const heights=points.map(p=>sign*p[2])
    const outer=Math.max(...heights)
    const flap=Math.max(...heights.filter((_,i)=>distances[i]>1e-8))
    const pivot=sign*((outer+flap)/2+.012)
    points.forEach((p,k)=>{
      if(distances[k]< -1e-8)return
      const d=distance(p,line)
      flat[k][0]-=2*nx*distances[k]
      flat[k][1]-=2*ny*distances[k]
      const offset=p[2]-pivot
      const seam=Math.abs(distances[k])<1e-8
      // Half-turn the shared seam. Allow up to 1.8 mm of material for
      // the bend so adjacent closed flaps do not end on the same edge.
      const shift=seam?d*(Math.cos(angle/2)-1)-sign*offset*Math.sin(angle/2):d*(cos-1)-sign*offset*sin + Math.max(0,Math.min(.006,d*.08))*(1-cos)
      p[0]+=nx*shift
      p[1]+=ny*shift
      p[2]=seam?pivot+offset*Math.cos(angle/2)+sign*d*Math.sin(angle/2):pivot+offset*cos+sign*d*sin
    })
  }
  const low=Math.min(...points.map(p=>p[2]))
  const rest=points.map(([x,y,z])=>[.15*x,.026+.15*(z-low),-.15*y])
  if(positionsOnly)return rest
  for(let i=0;i<cells;i++)for(let j=0;j<cells;j++){
    const a=i*width+j,b=a+width,c=a+1,d=b+1
    if(bothDiagonals?(i<cells/2)===(j<cells/2):diagonal.get(a)??true){tri(b,d,a,h);tri(c,a,d,h)}
    else{tri(a,b,c,h);tri(d,c,b,h)}
  }
  return {...model(),rest}
}
