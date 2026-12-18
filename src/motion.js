import {Vector3,Quaternion} from 'three'

const {sin,cos,PI}=Math
export function drive(exp,t,params={}){
  const {mode,model}=exp
  const targets=new Float32Array(4*model.rest.length),bodies=[],parts=[]
  const pin=(id,point)=>targets.set([...point,1],4*id)
  const capsule=(a,b,r,style='shell',contact=true)=>{
    if(contact)bodies.push(...a,r,...b,0)
    parts.push({a,b,r,style})
  }
  if(mode===3)model.rest.forEach((x,i)=>targets.set(x,i*4))
  if(mode===4){
    const angle=params.angle??t
    const stretch=params.stretch??1
    for(const i of model.pinIds){
      const [x,y,z]=model.rest[i]
      pin(i,[x*stretch,y-z*sin(angle*Math.sign(x)),z*cos(angle)])
    }
  }
  if(mode===5||mode===6){
    const dance=mode===6
    const phase=t*(dance?3.3:2.15)
    const sway=(dance ? .108:.055)*sin(phase)
    const lift=(dance ? .045:.015)*(1-cos(2*phase))
    const yaw=(dance ? .87:.52)*sin(phase*.74)
    const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw)
    const local=(x,y,z)=>new Vector3(x,y,z).applyQuaternion(q).add(new Vector3(sway,lift,0)).toArray()
    const hip=local(0,.98,0),chest=local(0,1.32,0),head=local(0,1.642,0)
    capsule(hip,chest,.14)
    if(dance) capsule(local(0,1,0),local(0,1.01,0),.181,'joint',false)
    capsule(local(-.148,1.382,0),local(.148,1.382,0),.107)
    capsule(chest,local(0,1.57,0),.071,'joint')
    capsule(head,local(0,1.683,0),.124,'helmet')
    capsule(local(-.064,1.674,.096),local(.064,1.674,.096),.043,'visor',false)
    capsule(local(-.042,1.678,.138),local(.042,1.678,.138),.006,'light',false)
    for(const s of [-1,1]){
      const knee=local(s*(.095+.035*cos(phase)),.53,.09+s*.096*sin(phase))
      const foot=[s*(.205+.055*cos(phase)),.078+Math.max(0,s*sin(phase))*(dance ? .14:.04),.02+s*.11*cos(phase)]
      const shoulder=local(s*.223,1.386,0)
      const reach=1.12+s*(dance?1:.58)*sin(phase)
      const elbow=local(s*(.225+.293*sin(reach)),1.383-.293*cos(reach),.07)
      const wrist=local(s*(.22+.293*sin(reach)+.26*sin(reach+.42)),1.38-.293*cos(reach)-.26*cos(reach+.42),.176)
      capsule(local(s*.077,.963,0),knee,.073)
      capsule(knee,foot,.056)
      capsule(foot,[foot[0],foot[1]-.013,foot[2]+.115],.058,'joint',false)
      capsule(shoulder,elbow,.057)
      capsule(elbow,wrist,.044)
      for(const [a,r] of [[knee,.078],[shoulder,.073],[elbow,.058],[wrist,.058]])capsule(a,a,r,'joint',false)
    }
    for(const i of model.pinIds)pin(i,local(...model.rest[i]))
    if(!dance){
      for(const i of model.pinIds){
        const [x,y,z]=model.rest[i]
        pin(i,local(x*.75,y,z+.052))
      }
    }
  }
  if(mode===7){
    const a=PI*Math.min(1,Math.max(0,(t-.28)/2.4))
    const f=(1-cos(a))*.5
    for(const i of model.pinIds){
      const [x,y,z]=model.rest[i]
      if(z<0){pin(i,[x,y,z]);continue}
      const hand=[x,.008+.265*sin(a)+.01*f,z-.645*f]
      pin(i,hand)
      const s=Math.sign(x)
      const base=[s*.622,.146,0],end=[x,hand[1]+.11,hand[2]]
      const d=new Vector3(...end).sub(new Vector3(...base))
      const up=new Vector3(0,1,0).projectOnPlane(d).normalize()
      const elbow=new Vector3(...base).addScaledVector(d,.5)
        .addScaledVector(up,Math.sqrt(.39**2-d.lengthSq()/4)).toArray()
      capsule(base,elbow,.047,'shell',false)
      capsule(elbow,end,.038,'shell',false)
      for(const j of [base,elbow,end])capsule(j,j,.06,'joint',false)
      capsule(end,[x,hand[1]+.045,hand[2]],.019,'light',false)
      for(const side of [-1,1])capsule([x+side*.018,hand[1]+.046,hand[2]],[x+side*.018,hand[1]+.004,hand[2]],.008,'jaw',false)
    }
  }
  return {targets,bodies,parts}
}
