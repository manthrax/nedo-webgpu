import {catalog,kind,param} from './catalog.js'
import {createSolver} from './gpu.js'
import {createStudio} from './studio.js'
import {buildExperiment,distort} from './models.js'
import {drive} from './motion.js'

const $=id=>document.getElementById(id)
const labels={
  mass:['MASS CONTRAST','Light and heavy bands share the same stiffness.','Tip displacement','Push beam'],
  ball:['VOLUMETRIC ELASTICITY','Drag the ball and release to throw it.','Center height','Bounce'],
  teapot:['SHAPE RECOVERY','A tetrahedral cage restores the porcelain shell.','Cage RMS error','Recover'],
  twist:['CLOTH TORSION','Two driven clamps turn in opposite directions.','Twist per end','Unwind'],
  cape:['MOVING CONTACT','A cape hangs from the moving shoulder line.','Hem height','Hold pose'],
  dance:['GARMENT CONTACT','Two skirts follow a moving waist and legs.','Hem height','Hold pose'],
  robot:['GUIDED FOLD','Two grippers lift the hem. The shoulders stay pinned.','Gripper height','Fold again']
}
function parameters(mode){
  const params={},resetters=[]
  function slider(key,label,min,max,step,initial,unit=''){
    const row=document.createElement('div')
    row.innerHTML='<label for="'+key+'">'+label+'<output></output></label><input type="range">'
    const input=row.lastChild
    Object.assign(input,{id:key,min,max,step})
    input.oninput=()=>{
      params[key]=Number(input.value)
      row.querySelector('output').textContent=input.value+unit
      input.style.setProperty('--pct',100*(input.value-min)/(max-min)+'%')
    }
    resetters.push(()=>{input.value=initial;input.oninput()})
    $('sliders').append(row)
  }
  if(mode===1)slider('ratio','Density ratio',1,100,1,100,'×')
  if(mode===2){
    slider('ratio','Young’s modulus',12000,98000,2000,42000,' Pa')
    slider('rebound','Restitution',0,.85,.05,.62)
  }
  if(mode===3){
    slider('ratio','Young’s modulus',5000,35000,1000,14000,' Pa')
    slider('friction','Restoring force',40,350,10,170)
    slider('speed','Playback speed',.1,1,.1,.3,'×')
  }
  if(mode===4){
    slider('turns','Turns per end',.25,3,.25,1)
    slider('stretch','Clamp spacing',.78,1.06,.01,.93,'×')
  }
  if(mode>=4){
    slider('speed',mode===4?'Twist speed':'Motion speed',.2,1.6,.1,1,'×')
    slider('ratio','Bending stiffness',.25,3,.05,1,'×')
  }
  if(mode!==3&&mode!==4)slider('gravity','Gravity',0,15,.01,9.81,' m/s²')
  else params.gravity=0
  slider('damping','Damping',0,mode===3?36:10,.1,[0,2,.7,18,2,2,2,4][mode],' s⁻¹')
  slider('iterations','Solver iterations',8,25,1,mode===3?8:15)
  $('defaults').onclick=()=>resetters.forEach(reset=>reset())
  $('defaults').click()
  return params
}
function graph(){
  const chart=$('chart'),ctx=chart.getContext('2d'),history=[]
  return (v,reset)=>{
    if(reset)history.length=0
    history.push(v)
    if(history.length>240)history.shift()
    const range=Math.max(10,...history.map(Math.abs))
    ctx.clearRect(0,0,600,158)
    ctx.fillStyle='#293547'
    for(let x=0;x<600;x+=75)ctx.fillRect(x,0,1,158)
    for(let y=0;y<158;y+=39)ctx.fillRect(0,y,600,1)
    ctx.beginPath()
    history.forEach((y,i)=>ctx.lineTo(599-(history.length-1-i)*2.5,150-Math.abs(y)*140/range))
    ctx.strokeStyle='#69ebce'
    ctx.lineWidth=3
    ctx.stroke()
  }
}
export async function start(fail){
  const exp=buildExperiment(kind),{mode,model}=exp
  const title=catalog.find(row=>row[0]===kind)[1]
  const [group,desc,measure,action]=labels[kind]
  document.body.classList.add('extra')
  document.title='NeDO | '+title
  document.querySelector('h1').textContent=title
  document.querySelector('.title small').textContent=group
  document.querySelector('.legend').textContent=desc
  document.querySelector('.hint').textContent=mode===2?'Drag ball to throw  ·  Drag outside to orbit':'Drag to orbit  ·  Scroll to zoom'
  $('tip').hidden=true
  $('measure').textContent=measure
  $('wire').checked=$('rest').checked=false
  $('wire').parentNode.firstChild.textContent=mode===3?'Deformation cage':'Surface mesh'
  $('rest').parentNode.firstChild.textContent=mode>=4?'Contact points':'Rest mesh'
  $('kick').textContent=action
  document.querySelector('.metrics').innerHTML='<div>Vertices<b>'+model.rest.length+'</b></div><div>'+(mode>=4?'Triangles':'Tetrahedra')+'<b>'+(mode>=4?model.faces.length:model.elements.length)+'</b></div><div>Step size<b>8.33 ms</b></div>'
  const params=parameters(mode),plot=graph()
  const timing=document.createElement('output')
  timing.id='latency'
  $('status').after(timing)
  if(!navigator.gpu||!document.createElement('canvas').getContext('webgl2'))throw Error('WebGPU and WebGL2 required. Use hardware-accelerated Chrome or Edge over HTTPS or localhost.')
  let ticks=0,phase=0,angle=0,stretch=1,impulse=0,pressed=false,held=false,reverse=false
  let data,handle=null,epoch=0,playing=false,single=false,busy=false,last=0,elapsed=0
  let shape=param.get('start')==='scatter'||param.get('scene')==='scatter'?'scatter':'flatten'
  const render=createStudio(exp,(point,begin)=>{
    if(!point){handle=null;return}
    if(begin){
      const center=centroid(data)
      handle={offset:center.map((v,k)=>v-point[k])}
      play(true)
    }
    if(handle)handle.goal=point.map((x,k)=>x+handle.offset[k])
  })
  const solver=await createSolver(mode>=4?'cloth':'beam',exp)
  function centroid(x){
    const sum=[0,0,0]
    for(let i=0;i<x.length;i+=4)for(let k=0;k<3;k++)sum[k]+=x[i+k]
    return sum.map(v=>v/model.rest.length)
  }
  function paint(motion,reset=false){
    render(data,motion.parts,angle,stretch)
    $('clock').textContent=(ticks/120).toFixed(3)+' s'
    let v=0
    if(mode===1)v=Math.abs(data[148*4])
    if(mode===2)v=centroid(data)[1]
    if(mode===3){
      model.rest.forEach((p,i)=>p.forEach((x,k)=>v+=(x-data[4*i+k])**2))
      v=Math.sqrt(v/model.rest.length)
    }
    if(mode===4)v=angle*180/Math.PI
    if(mode===5||mode===6){
      v=Infinity
      for(let i=1;i<data.length;i+=4)v=Math.min(v,data[i])
    }
    if(mode===7)v=data[4*model.pinIds.find(i=>model.rest[i][2]>0)+1]
    if(mode!==4)v*=1000
    $('deflection').textContent=v.toFixed(1)+(mode===4?'°':' mm')
    plot(v,reset)
  }
  function play(flag){
    playing=flag
    last=performance.now()
    $('play').title=flag?'Pause':'Play'
    $('play').setAttribute('aria-label',$('play').title)
    $('play').textContent=flag?'Ⅱ':'▶'
    $('status').textContent=flag?'WebGPU live':'Paused'
  }
  let previousY=0,incoming=0,cooldown=0
  function reset(run=true){
    epoch++
    angle=phase=ticks=elapsed=previousY=incoming=cooldown=0
    stretch=1
    held=reverse=single=pressed=false
    handle=null
    impulse=mode===1?1.7:0
    const positions=mode===3?distort(model,shape):model.rest
    data=Float32Array.from(positions.flatMap(x=>[...x,0]))
    solver.reset(positions)
    $('error').hidden=true
    $('kick').textContent=action
    $('kick').disabled=false
    paint(drive(exp,0),true)
    play(run)
  }
  function button(text,callback){
    $('choices').hidden=false
    const b=document.createElement('button')
    b.textContent=text
    b.onclick=callback
    $('choices').append(b)
  }
  if(mode===3)for(const [key,label] of [['flatten','Flatten'],['scatter','Scramble'],['crush','Crush']])
    button(label,()=>{shape=key;reset(false)})
  if(mode===6){
    for(const [key,label] of [['upper','Outer skirt'],['lower','Inner skirt']]){
      button(label,()=>{exp[key]=!exp[key];render(data,drive(exp,phase).parts,angle,stretch);$(key).setAttribute('aria-pressed',String(!exp[key]))})
      $('choices').lastChild.id=key
      $(key).setAttribute('aria-pressed','true')
    }
  }
  if(mode===2)button('Squash',()=>{reset();pressed=true})
  $('play').onclick=()=>play(!playing)
  $('step').onclick=()=>{play(false);single=true}
  $('restart').onclick=()=>reset()
  $('kick').onclick=()=>{
    if(mode===1)impulse=1.9
    if(mode===2){pressed=false;impulse=2.6;cooldown=25;incoming=0}
    if(mode===3&&ticks>0)reset()
    if(mode===4){reverse=!reverse;$('kick').textContent=reverse?'Wind up':action}
    if(mode===5||mode===6){held=!held;$('kick').textContent=held?'Resume motion':action}
    if(mode===7)reset()
    play(true)
  }
  reset()
  async function frame(now){
    requestAnimationFrame(frame)
    if(busy||document.hidden||(!playing&&!single))return
    const interval=1000/120/(mode===3?params.speed:1)
    if(!single&&now-last<interval)return
    last=Math.max(now-interval,last+interval)
    single=false
    busy=true
    const token=epoch
    try{
      if(!held)phase+=(params.speed??1)/120
      if(mode===4){
        angle+=limitChange((reverse?0:params.turns*Math.PI*2)-angle,.018*params.speed)
        stretch+=limitChange(params.stretch-stretch,.001)
      }
      const motion=drive(exp,phase,{angle,stretch})
      if(mode===2){
        const center=centroid(data)
        const speed=(center[1]-previousY)*120
        previousY=center[1]
        cooldown--
        if(!handle&&!pressed&&cooldown<0){
          incoming=Math.min(incoming,speed)
          // A single restitution impulse complements the compliant ground.
          if(center[1]<.142&&incoming<-.55){
            impulse+=Math.max(0,-params.rebound*incoming-speed)
            cooldown=23;incoming=0
          }
        }
        if(handle||pressed){
          const goal=handle?handle.goal:[0,.058,0]
          model.rest.forEach(([x,y,z],i)=>{
            const offset=[x,(y-.62)*(pressed ? .38 : 1),z]
            const target=offset.map((a,k)=>center[k]+limitChange(goal[k]-center[k],.052)+a)
            motion.targets.set([...target,1],i*4)
          })
          if(pressed&&ticks>=55)pressed=false
        }
      }
      const kick=impulse
      impulse=0
      const start=performance.now()
      const out=await solver.step({...params,...motion,kick})
      if(epoch!==token)return
      elapsed+=performance.now()-start
      data=out
      ticks++
      if(ticks%30===0){timing.textContent=(elapsed/30).toFixed(1)+' ms/step';elapsed=0}
      paint(motion)
      if((mode===3&&ticks===144)||(mode===7&&phase>3.4&&phase-params.speed/120<=3.4))play(false)
    }catch(e){play(false);fail(e)}
    finally{busy=false}
  }
  requestAnimationFrame(frame)
}
function limitChange(x,limit){return Math.max(-limit,Math.min(limit,x))}
