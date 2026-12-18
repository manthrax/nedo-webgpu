import {models,modelPose} from '../origami/models.js'
import {boxPose,boxStages} from './box.js'
import {cranePose,stages} from './crane.js'
import {Vector3} from 'three'
import {foldedSheet,meshCandidates} from './folded-sheet.js'
import {crossingTest} from './paper-contact.js'
import {createSolver} from './gpu.js'
import {dihedral} from './paper-test.js'

const duration=120
const ease=t=>.5-.5*Math.cos(Math.PI*t)
// The two outer quadrants are squares. The other two hinge inward along
// the diagonals. Keep their corner rays at 45 degrees to both adjacent
// midpoint rays, stopping short of the zero-thickness singularity.
function basePose(cells,stage,t){
  const points=[]
  const r=Math.SQRT1_2
  const axes=[[r,r],[r,-r],[1,0],[0,1]]
  const tilt=stage>=4?ease(stage===4?t:1)*1.445:0
  const lay=stage===5?ease(t)*Math.PI/2:0
  const s=Math.sin(tilt),c=Math.cos(tilt)
  const bend=stage<4?1.33*(stage<2?1:-1)*ease(2*t):0
  const [a,b]=axes[stage]??[1,0]
  for(let i=0;i<=cells;i++)for(let j=0;j<=cells;j++){
    const u=2*i/cells-1,v=2*j/cells-1
    const d=u*a+v*b
    const x=u+a*d*(Math.cos(bend)-1),z=v+b*d*(Math.cos(bend)-1)
    let X=r*(x-z),Z=-r*(x+z)*c,Y=Math.abs(d)*Math.sin(bend)-r*(Math.abs(x)+Math.abs(z))*s
    if(stage>=4&&u*v<0){
      const m=Math.min(Math.abs(u),Math.abs(v))
      X-=Math.sign(u)*2*r*m*2*s*s/(1+s*s)
      Y+=2*r*m*(s-2*s/(1+s*s))
    }
    // Rotate about the middle of the base so it lands centered.
    const mid=r*ease(stage===5?t:0)
    points.push([X*.15,(Y*Math.cos(lay)-Z*Math.sin(lay))*.15,
      ((Y+mid)*Math.sin(lay)+Z*Math.cos(lay))*.15])
  }
  const low=Math.min(...points.map(p=>p[1]))
  for(const p of points)p[1]+=.026-low
  return points
}

function target(steps,cells,stage,t){
  if(typeof steps==='string'&&models[steps].pose)return modelPose(models[steps],cells,stage,t)
  if(steps==='box')return boxPose(cells,stage,t)
  if(steps==='crane'&&stage>=6)return cranePose(cells,stage,t)
  if(steps==='crane')return basePose(cells,stage,t)
  const current={...steps[stage],degrees:steps[stage].degrees*ease(t)}
  return foldedSheet([...steps.slice(0,stage),current],cells,true)
}

export async function sequence(steps,signal,progress,requested=0){
  const crane=steps==='crane'
  const preset=typeof steps==='string'
  const labels=crane?stages:steps==='box'?boxStages:preset?models[steps].stages:steps.map((step,i)=>step.label||'Fold '+(i+1))
  let sheet,cells
  for(const size of preset?[requested||(crane?12:steps==='kresling'?24:16)]:meshCandidates(requested,[16,17,15,14,18,13,20])){
    sheet=foldedSheet(preset?[]:steps,size,false,preset)
    if(preset||!crossingTest(sheet)(new Float32Array(sheet.rest.flatMap(p=>[...p,0])))){
      cells=size
      break
    }
    sheet=null
  }
  if(!sheet)throw Error('The folded mesh overlaps. Try an earlier step or a more open angle.')
  sheet.rest=target(steps,cells,0,0)
  const stop=labels.length*duration,total=stop+180
  const frames=[new Float32Array(sheet.rest.flatMap(p=>[...p,0]))]
  const check=crossingTest(sheet)
  const hinges=new Float32Array(sheet.second)
  const targets=new Float32Array(sheet.rest.length*4)
  const density=Math.max(1,cells/24)
  const solver=await createSolver('cloth',{density,model:sheet,pins:0,mode:8,thin:true,checkpoint:'../nedo.bin'})
  let warning
  try{
    for(let i=1;i<=total;i++){
      signal.throwIfAborted()
      const guided=i<=stop
      if(guided){
        const stage=Math.floor((i-1)/duration)
        const t=Math.min(1,(i-stage*duration)/(duration-12))
        const pose=target(steps,cells,stage,t)
        const vectors=pose.map((p,k)=>{
          targets.set(p,4*k)
          return new Vector3(...p)
        })
        sheet.elements.forEach(([a,b,c,d],k)=>{
          if(d>=0)hinges[k]=dihedral([vectors[a],vectors[b],vectors[c],vectors[d]])
        })
      }
      // Compliant guides act as an external force. No node is pinned or
      // reset between folds. Retain the last rest angles on release.
      const guide=preset&&models[steps].pose ? models[steps].guide??240000 :
        crane&&i>duration*8 ? 125000 : 30000
      // Dissipate the initial recoil from highly strained shape guides.
      const recoil=preset&&models[steps].pose&&!guided&&i<=stop+12
      const frame=await solver.step({targets,hinges:guided?hinges:null,
        motion:[guided?guide*density*density:0,0,0],damping:guided?14:recoil?125:5,ratio:45,friction:.8,selfCollision:true})
      if(check(frame)){
        warning='Stopped before a detected crossing at step '+i+'.'
        break
      }
      frames.push(frame)
      if(i%12===0)progress(i/total,labels[Math.floor((i-1)/duration)]??'Release',{frames,faces:sheet.faces})
    }
    return {frames,faces:sheet.faces,segments:sheet.segments,custom:true,warning,labels,duration,stop}
  }finally{solver.dispose()}
}
