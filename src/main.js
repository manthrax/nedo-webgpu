import {createSolver} from './gpu.js'
import {createDrape} from './drape.js'
import {origin,height,sheet,resolution,folded,layered} from './cloth.js'
import {createScene} from './scene.js'

const $=id=>document.getElementById(id)
$('about').onclick=()=>$('credits').showModal()
const cloth=new URLSearchParams(location.search).get('scene')!=='beam'
$(layered?'layers':cloth?'cloth':'beam').setAttribute('aria-current','page')
const query=new URLSearchParams(location.search)
let isFolded=!layered&&query.get('drop')==='fold'
const positions=()=>cloth?(isFolded?folded:sheet.rest):undefined
if(cloth){
  for(const id of ['drops','meshOptions','contactLabel'])$(id).hidden=false
  $('self').checked=query.get('self')!=='off'
  $('grid').value=String(resolution)
  $('grid').onchange=()=>{
    query.set('grid',$('grid').value)
    query.set('drop',isFolded?'fold':'flat')
    query.set('self',$('self').checked?'on':'off')
    location.search=query.toString()
  }
  document.title='NeDO | Cloth over sphere'
  document.querySelector('.title small').textContent='CLOTH DYNAMICS'
  document.querySelector('h1').textContent='Cloth over sphere'
  document.querySelector('.legend').innerHTML='<i></i>Fabric <i></i>Sphere'
  document.querySelector('.hint').textContent='Drag sphere to move  \u00b7  Drag outside to orbit'
  if(layered){
    $('drops').hidden=true
    $('visibility').hidden=false
    document.title='NeDO | Layered cloth'
    document.querySelector('.title small').textContent='MULTILAYER CLOTH'
    document.querySelector('h1').textContent='Three-sheet drape'
    document.querySelector('.legend').hidden=true
    $('self').parentNode.firstChild.textContent='Cloth collisions'
    $('grid').parentNode.firstChild.textContent='Grid per sheet'
    $('contactLabel').title='Visible vertices touching another sheet or a fold'
  }
  $('tip').hidden=true
  $('wire').checked=false
  $('rest').checked=false
  $('rest').parentNode.firstChild.textContent='See through fabric'
  $('kick').textContent='\u2194  Sweep sphere'
  $('measure').textContent='Lowest point'
  $('deflection').textContent=(height*1000).toFixed(1)+' mm'
  document.querySelector('.metrics').innerHTML='<div>Vertices<b>'+sheet.rest.length+'</b></div><div>Triangles<b>'+sheet.faces.length+'</b></div><div>Step size<b>8.33 ms</b></div>'
}
const params={}
const defaults=[]
for(const [key,title,min,max,step,value,unit] of [
  ['gravity','Gravity',0,15,.01,9.81,' m/s²'],
  ...(cloth?[
    ['ratio','Bending stiffness',.2,4,.1,1,'\u00d7'],
    ['friction','Friction',0,1,.01,.6,''],
    ['damping','Damping',0,8,.1,1.6,' s\u207b\u00b9']
  ]:[
  ['ratio','Stiffness ratio',1,100,1,100,'×'],
  ['damping','Damping',0,20,.1,8,' s⁻¹'],
  ]),
  ['iterations','Solver iterations',10,30,1,15,'']
]){
  const row=document.createElement('div')
  row.innerHTML='<label for="'+key+'">'+title+'<output></output></label><input type="range">'
  $('sliders').append(row)
  const input=row.querySelector('input')
  Object.assign(input,{id:key,min,max,step})
  input.oninput=()=>{
    params[key]=Number(input.value)
    row.querySelector('output').textContent=input.value+unit
    input.style.setProperty('--pct',100*(params[key]-min)/(max-min)+'%')
  }
  defaults.push(()=>{input.value=value;input.oninput()})
}
$('defaults').onclick=()=>defaults.forEach(set=>set())
$('defaults').click()
const ctx=$('chart').getContext('2d')
const trace=[]
function plot(y,count){
  const mm=(cloth?y:.025-y)*1000
  $('deflection').textContent=mm.toFixed(1)+' mm'
  for(let i=0;i<count;i++)trace.push(mm)
  if(trace.length>240)trace.splice(0,trace.length-240)
  ctx.clearRect(0,0,600,158)
  ctx.fillStyle='#293547'
  for(let i=0;i<=600;i+=75)ctx.fillRect(i,0,1,158)
  for(let j=0;j<158;j+=39)ctx.fillRect(0,j,600,1)
  ctx.beginPath()
  const high=Math.max(cloth?700:460,...trace),low=Math.min(-40,...trace)
  trace.forEach((v,i)=>ctx.lineTo(599-(trace.length-1-i)*2.5,150-(v-low)*142/(high-low)))
  ctx.lineWidth=3
  ctx.strokeStyle='#69ebce'
  ctx.stroke()
  ctx.lineTo(600,158)
  ctx.lineTo(600-trace.length*2.5,158)
  const fill=ctx.createLinearGradient(0,0,0,158)
  fill.addColorStop(0,'#69ebce40')
  fill.addColorStop(1,'#69ebce00')
  ctx.fillStyle=fill
  ctx.fill()
}

function fail(error){
  $('error').hidden=false
  $('error').textContent=error.message
  $('status').textContent='Stopped'
  console.error(error)
}
async function start(){
  if(!navigator.gpu || !document.createElement('canvas').getContext('webgl2')){
    throw Error('This demo needs WebGPU and WebGL2. Open it in a current Chrome or Edge browser with hardware acceleration enabled, over HTTPS or localhost.')
  }
  const scene=cloth?createDrape($('view')):createScene($('view'))
  const solver=await createSolver(cloth?'cloth':'beam')
  // Time completed steps including dispatch and readback, excluding rendering.
  const timing=document.createElement('output')
  timing.id='latency'
  timing.title='Mean solver time per physics step, including GPU readback'
  $('status').after(timing)
  let elapsed=0,steps=0
  let center=[...origin],sweep=null
  function setSweep(active){
    sweep=active?ticks:null
    $('kick').textContent=active?'Stop sweep':'\u2194  Sweep sphere'
    $('kick').setAttribute('aria-pressed',String(active))
    if(!active)scene.destination.fromArray(center)
  }
  let playing=true,single=false,kick=0,ticks=0,epoch=0,busy=false,last=0
  function play(value){
    playing=value
    elapsed=steps=0
    timing.textContent=''
    $('play').textContent=value?'Ⅱ':'▶'
    $('play').title=value?'Pause':'Play'
    $('play').setAttribute('aria-label',$('play').title)
    $('status').textContent=value?'WebGPU live':'Paused'
    $('status').title=solver.adapter
    last=performance.now()
  }
  if(cloth){
    function drop(fold){
      isFolded=fold
      $('flat').setAttribute('aria-pressed',String(!fold))
      $('fold').setAttribute('aria-pressed',String(fold))
      $('restart').click()
      play(true)
    }
    $('fold').onclick=()=>drop(true)
    $('flat').onclick=()=>drop(false)
    $('self').onchange=()=>{
      $('markers').disabled=!$('self').checked
      if(!$('self').checked){
        $('markers').checked=false
        $('markers').onchange()
      }
      // Restore an unpenetrated mesh when switching collision modes.
      $('restart').click()
    }
    $('markers').disabled=!$('self').checked
  }
  play(true)
  $('play').onclick=()=>play(!playing)
  $('step').onclick=()=>{play(false);single=true}
  $('kick').onclick=()=>{
    if(cloth)setSweep(sweep===null)
    else kick=3.2
    play(true)
  }
  $('kick').addEventListener('manual',()=>{setSweep(false);play(true)})
  $('restart').onclick=()=>{
    epoch++
    solver.reset(positions())
    if(cloth){center=[...origin];setSweep(false)}
    scene.reset(positions())
    ticks=kick=trace.length=0
    single=false
    $('error').hidden=true
    $('clock').textContent='0.000 s'
    plot(cloth?height:.025,1)
    play(playing)
  }
  if(cloth&&!layered)$(isFolded?'fold':'flat').click()
  async function frame(now){
    requestAnimationFrame(frame)
    if(busy||(!playing&&!single)||document.hidden)return
    let count=single||kick?1:Math.min(layered?1:3,Math.floor((now-last)*.12))
    if(count<1)return
    const motion=[0,0,0]
    if(cloth){
      if(sweep!==null){
        const phase=(ticks-sweep)*Math.PI/180
        scene.destination.set(.26*Math.sin(phase),origin[1]+.055*(1-Math.cos(2*phase)),0)
      }
      const delta=scene.destination.toArray().map((v,i)=>v-center[i])
      const distance=Math.hypot(...delta)
      if(distance>1e-7){
        count=1
        for(let i=0;i<3;i++)motion[i]=delta[i]*Math.min(1,.006/distance)
      }
    }
    const next=center.map((x,i)=>x+motion[i])
    const token=epoch
    last=Math.max(now-25,last+count*1000/120)
    busy=true
    single=false
    const impulse=kick
    kick=0
    try{
      const startTime=performance.now()
      const data=await solver.step({...params,selfCollision:cloth&&$('self').checked,center:next,motion,kick:impulse},count)
      if(token!==epoch)return
      if(playing){
        elapsed+=performance.now()-startTime
        steps+=count
        if(steps>=30){
          timing.textContent=(elapsed/steps).toFixed(1)+' ms/step'
          elapsed=steps=0
        }
      }
      center=next
      scene.update(data,center)
      ticks+=count
      $('clock').textContent=(ticks/120).toFixed(3)+' s'
      let y=cloth?data[1]:data[593]
      if(cloth)for(let i=1;i<data.length;i+=4)y=Math.min(y,data[i])
      plot(y,count)
    }catch(e){play(false);fail(e)}
    finally{busy=false}
  }
  requestAnimationFrame(frame)
}
start().catch(fail)
