import {crossingTest} from './paper-contact.js'
import {foldedSheet,meshCandidates} from './folded-sheet.js'
import {Vector3} from 'three'
import {fabric} from './models.js'
import {createSolver} from './gpu.js'

// Use the same signed dihedral convention as cloth.wgsl.
export function dihedral([a,b,c,d]){
  const diff=(p,q)=>new Vector3().subVectors(p,q)
  const n=diff(c,a).cross(diff(d,a)).normalize()
  const m=diff(d,b).cross(diff(c,b)).normalize()
  return Math.atan2(diff(d,c).normalize().dot(n.clone().cross(m)),n.dot(m))
}

function tent(degrees,cells){
  const {node,tri,model}=fabric()
  const half=cells/2,h=.3/cells,width=cells+1
  const tilt=degrees*Math.PI/360
  for(let i=-half;i<=half;i++)for(let j=-half;j<=half;j++){
    node(i*h*Math.cos(tilt),.026+(half-Math.abs(i))*h*Math.sin(tilt),j*h)
  }
  for(let i=0;i<width-1;i++)for(let j=0;j<width-1;j++){
    const a=i*width+j,b=a+width,c=a+1,d=b+1
    tri(b,a,d,h)
    tri(c,d,a,h)
  }
  return model()
}

export async function simulate(input,signal,progress,requested=0){
  const custom=Array.isArray(input)
  if(!custom)return record(tent(input,requested||12),signal,progress)
  // A crease can fall between grid rows. Retry a different discretization
  // if it produces a piercing at release or during the initial impact.
  let attempts=0
  for(const cells of meshCandidates(requested,[16,17,13,15,14,18,19,20])){
    signal.throwIfAborted()
    const sheet=foldedSheet(input,cells)
    const check=crossingTest(sheet)
    if(check(new Float32Array(sheet.rest.flatMap(p=>[...p,0]))))continue
    const result=await record(sheet,signal,progress,check)
    if(!result.warning||result.frames.length>16)return result
    if(++attempts===3)break
  }
  throw Error('Layers intersect near release. Try an earlier step or a more open angle.')
}

async function record(sheet,signal,progress,check){
  const custom=!!check
  let warning
  const n=sheet.rest.length
  sheet.elements.forEach(([a,b,c,d],k)=>{
    if(d>=0)sheet.second[k]=dihedral([a,b,c,d].map(i=>new Vector3(...sheet.rest[i])))
  })
  const solver=await createSolver('cloth',{model:sheet,pins:0,mode:8,thin:custom,checkpoint:'../nedo.bin'})
  const frames=[new Float32Array(sheet.rest.flatMap(p=>[...p,0]))]
  try{
    const targets=new Float32Array(n*4)
    for(let i=1;i<=180;i++){
      signal.throwIfAborted()
      const frame=await solver.step({targets,selfCollision:true,damping:5,ratio:45,friction:.8})
      if(check?.(frame)){
        warning='Stopped before a detected intersection at step '+i+'.'
        break
      }
      frames.push(frame)
      if(i%12===0)progress(i/180)
    }
    return {frames,faces:sheet.faces,segments:sheet.segments,center:Math.floor(n/2),custom,warning}
  }finally{solver.dispose()}
}
