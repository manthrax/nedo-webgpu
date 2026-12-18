import {models} from './models.js'
import {createPlayer} from './player.js'
import {square,fold,area,patterns,crease,split} from './paper.js'
import {createView} from './view.js'

const $=id=>document.getElementById(id)
const plan=$('plan'),view=createView($('view'))
let stack,history,future,preview,animation,drag
const recipe=()=>patterns[$('pattern').value]
const guided=()=>recipe().length>0
const next=()=>recipe()[history.length]
const points=face=>face.map(([x,y])=>[x*100,-y*100].join(',')).join(' ')
const dot=([x,y],color)=>'<circle cx="'+x*100+'" cy="'+(-y*100)+'" r="4" fill="'+color+'"/>'
function update(){
  const line=preview?.line
  const busy=!!animation
  const n=history.length
  const done=guided()&&!next()
  $('count').textContent=guided()?Math.min(n+1,recipe().length)+' / '+recipe().length:n+(n===1?' FOLD':' FOLDS')
  $('step').textContent=done?'Pattern complete':preview?.custom?'Custom crease':guided()?'Guided fold':'Free fold'
  $('message').textContent=done?'Undo a fold or start another pattern.':preview?.custom?'Adjust the angle to preview the fold.':next()?.[0]??'Drag on the map to set a crease.'
  $('simulate').disabled=busy
  $('sequence').disabled=busy||!(guided()||history.length||preview)
  $('apply').disabled=!line||busy
  $('undo').disabled=!n||busy
  $('redo').disabled=!future.length||busy
  $('angle').disabled=!line||busy
  for(const id of ['valley','mountain']){
    $(id).disabled=!line||busy
    $(id).setAttribute('aria-pressed',String(line?.sign===(id==='valley'?1:-1)))
  }
  map(stack,preview)
  draw()
  configureTimeline(busy)
}
function map(stack,preview){
  const line=preview?.line
  const pieces=line?split(stack,line):{stay:stack,move:[],seams:[]}
  let svg=''
  for(const face of [...pieces.stay,...pieces.move]){
    const color=pieces.move.includes(face)?'#ff9576':area(face)>0?'#588092':'#e8ccaa'
    svg+='<polygon points="'+points(face)+'" fill="'+color+'" stroke="#102332" stroke-width="1.5"/>'
  }
  for(const seam of pieces.seams)svg+='<polyline points="'+points(seam)+'" stroke="white" stroke-width="2" stroke-dasharray="5 3"/>'
  if(line)svg+=dot(preview.from,'#492621')+dot(preview.to,'#aeffec')
  plan.innerHTML=svg
}
function draw(){
  const degrees=preview?Number($('angle').value):0
  $('degrees').textContent=degrees+'°'
  view.draw(stack,preview?.line,degrees)
}
function suggest(){
  const step=next()
  preview=step?{from:step[1],to:step[2],line:crease(step[1],step[2])}:null
  $('angle').value=preview?(history.length?0:115):0
  update()
}
function reset(){
  job?.abort()
  activeRun=null
  simulation=null
  player.pause()
  $('edit').hidden=true
  $('editor').inert=false
  const test=$('pattern').value.startsWith('test')
  const preset=presets.get($('pattern').value)
  view.setPreset(preset)
  if(!preset&&Number(resolution.value)>25){
    denseChoice=resolution.value
    resolution.value='0'
  }
  dense.hidden=dense.disabled=!preset
  if(preset&&denseChoice)resolution.value=denseChoice
  describeMesh()
  $('inspect').hidden=!preset
  $('inspect').setAttribute('aria-pressed','false')
  $('stages').classList.toggle('crane',preset==='crane')
  $('editor').hidden=test
  $('physics').hidden=!test
  $('runs').hidden=!loadTest||test
  $('return').hidden=true
  cancelAnimationFrame(animation)
  animation=drag=null
  stack=square()
  history=[]
  future=[]
  if(test){
    if(preset)runTest(preset,true)
    else runTest(Number($('pattern').value.slice(4)))
    return
  }
  suggest()
}
$('pattern').onchange=$('reset').onclick=reset
$('angle').oninput=()=>{editingAngle=$('angle').value;draw()}
$('home').onclick=()=>view.reset()
$('top').onclick=()=>view.reset(true)
$('valley').onclick=()=>{preview.line.sign=1;update()}
$('mountain').onclick=()=>{preview.line.sign=-1;update()}
$('apply').onclick=()=>{
  const start=performance.now(),angle=Number($('angle').value)
  function tick(now){
    const f=Math.min(1,(now-start)/480)
    $('angle').value=angle+(180-angle)*(.5-.5*Math.cos(Math.PI*f))
    draw()
    if(f<1){animation=requestAnimationFrame(tick);return}
    animation=null
    const after=fold(stack,preview.line)
    history.push({before:stack,after,preview})
    stack=after
    future=[]
    suggest()
  }
  animation=requestAnimationFrame(tick)
  update()
}
$('undo').onclick=()=>{
  const item=history.pop()
  future.push(item)
  stack=item.before
  preview=structuredClone(item.preview)
  $('angle').value=0
  update()
}
$('redo').onclick=()=>{
  const item=future.pop()
  history.push(item)
  stack=item.after
  suggest()
}

function position(event){
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(plan.getScreenCTM().inverse())
  const snap=x=>Math.max(-1,Math.min(1,Math.round(x/5)/20))
  return [snap(p.x),snap(-p.y)]
}
plan.onpointerdown=e=>{
  if(animation||drag||!e.isPrimary)return
  const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(plan.getScreenCTM().inverse())
  if(Math.max(Math.abs(local.x),Math.abs(local.y))>106)return
  const [x,y]=position(e)
  if(!stack.some(face=>face.every(([a,b],i)=>{
    const [u,v]=face[(i+1)%face.length]
    return Math.sign(area(face))*((u-a)*(y-b)-(v-b)*(x-a))>=-1e-6
  })))return
  drag={from:[x,y],id:e.pointerId}
  plan.setPointerCapture(e.pointerId)
}
plan.onpointermove=e=>{
  if(animation||drag?.id!==e.pointerId)return
  const from=drag.from,to=position(e)
  const line=crease(from,to,preview?.line.sign)
  if(!line||!split(stack,line).seams.length)return
  $('pattern').value='free'
  preview={line,from,to,custom:true}
  if(!$('angle').valueAsNumber)$('angle').value=70
  update()
}
plan.onlostpointercapture=()=>{drag=null}
let editingAngle,clips=[],simulation,job
const player=createPlayer(display,()=>{
  $('edit').hidden=true
  $('editor').inert=false
  $('angle').value=editingAngle
  update()
})
function configureTimeline(busy){
  editingAngle=$('angle').value
  clips=history.slice()
  if(guided()){
    let before=stack
    for(let i=history.length;i<recipe().length;i++){
      const [,from,to]=recipe()[i]
      const saved=future[future.length-1-(i-history.length)]
      const choice=i===history.length?preview:saved?.preview??{from,to,line:crease(from,to)}
      const after=fold(before,choice.line)
      clips.push({before,after,preview:choice})
      before=after
    }
  }
  const n=clips.length
  player.configure(busy?0:n,n?'Playback · '+n+(n===1?' fold':' folds'):'Complete a fold to replay',history.length)
}

const inspecting=()=>$('inspect').hidden||$('inspect').getAttribute('aria-pressed')==='true'
$('inspect').onclick=()=>{
  $('inspect').setAttribute('aria-pressed',String(!inspecting()))
  if(simulation)display(Number($('time').value))
}
function display(t){
  if(simulation){
    const index=Math.round(t)
    const hits=view.simulation(simulation,index,inspecting())
    const frame=simulation.frames[index]
    if(simulation.labels){
      const current=Math.min(simulation.labels.length,Math.floor(index/simulation.duration))
      for(const [k,button] of [...$('stages').children].entries()){
        button.setAttribute('aria-pressed',String(k===current))
      }
    }
    if(simulation.custom){
      const height=Math.max(...frame.filter((_,i)=>i%4===1))
      $('stats').textContent='Peak height '+Math.round(height*1000)+' mm · '+hits+' contact vertices'
      if(simulation.objectName){
        if(inspecting()){
          const length=(f,i,j)=>Math.hypot(f[4*i]-f[4*j],f[4*i+1]-f[4*j+1],f[4*i+2]-f[4*j+2])
          const sum=simulation.segments.reduce((total,[a,b])=>{
            const change=length(frame,a,b)/length(simulation.frames[0],a,b)-1
            return total+change*change
          },0)
          $('stats').textContent='RMS edge change '+(100*Math.sqrt(sum/simulation.segments.length)).toFixed(1)+'% · '+hits+' contact vertices'
        }
        const stage=simulation.labels[Math.floor(index/simulation.duration)]
        return (stage??(index===simulation.stop?'Completed '+simulation.objectName:'Gravity test'))+'  /  '+(index/120).toFixed(2)+' s'
      }
      return (index/120).toFixed(2)+' s / '+((simulation.frames.length-1)/120).toFixed(2)+' s'
    }
    const mm=Math.round(frame[simulation.center*4+1]*1000)
    $('stats').textContent='Ridge height '+mm+' mm · '+hits+' contact vertices'
    return (index/120).toFixed(2)+' s / 1.50 s'
  }
  $('edit').hidden=false
  $('editor').inert=true
  const i=Math.min(Math.floor(t),clips.length-1)
  const {before,preview}=clips[i]
  const degrees=Math.round(180*(t-i))
  $('angle').value=degrees
  $('degrees').textContent=degrees+'°'
  $('message').textContent=recipe()[i]?.[0]??'Recorded crease'
  $('step').textContent='Playback'
  $('count').textContent=(i+1)+' / '+clips.length
  $('apply').disabled=true
  for(const id of ['valley','mountain'])$(id).setAttribute('aria-pressed',String(preview.line.sign===(id==='valley'?1:-1)))
  map(before,preview)
  view.draw(before,preview.line,degrees)
  return 'Fold '+(i+1)+' of '+clips.length+' · '+degrees+'°'
}

// The parent project supplies the optional WebGPU experiment.
const loadSequence=typeof __PAPER_PHYSICS__!=='undefined'&&import.meta.glob('../src/paper-sequence.js')['../src/paper-sequence.js']
const loadTest=typeof __PAPER_PHYSICS__!=='undefined'&&import.meta.glob('../src/paper-test.js')['../src/paper-test.js']
const presets=new Map()
if(loadTest){
  const gallery=$('collection')
  $('browse').hidden=false
  $('browse').onclick=()=>{player.pause();gallery.showModal()}
  $('close').onclick=()=>gallery.close()
  const previews=import.meta.glob('./previews/*.jpg',{eager:true,query:'?url',import:'default'})
  for(const [name,model] of Object.entries(models)){
    const key='test'+name[0].toUpperCase()+name.slice(1)
    presets.set(key,name)
    $('pattern').add(new Option('NeDO \u00b7 '+model.title,key))
    const link=document.createElement('a')
    link.href='?pattern='+name
    const img=new Image()
    img.alt=''
    img.src=previews['./previews/'+name+'.jpg']??'data:,'
    const caption=document.createElement('span')
    caption.textContent=model.title
    const count=document.createElement('small')
    count.textContent=(model.stages?.length??(name==='crane'?13:5))+' stages'
    caption.append(count)
    link.append(img,caption)
    $('cards').append(link)
  }
  $('pattern').add(new Option('NeDO · Tent release','test110'))
  $('pattern').add(new Option('NeDO · Tight fold','test168'))
}
const resolution=$('resolution')
const dense=document.createElement('optgroup')
let denseChoice=null
let activeRun=null
function describeMesh(actual=0){
  const requested=Number(resolution.value)
  const width=actual||requested
  const adjusted=!!(actual&&requested&&requested!==actual)
  $('meshInfo').classList.toggle('adjusted',adjusted)
  const prefix=adjusted?'Adjusted to ':actual?'Using ':''
  $('meshInfo').textContent=width?
    prefix+width+'×'+width+' · '+width**2+' vertices · '+2*(width-1)**2+' triangles':
    'NeDO chooses the grid for each simulation.'
}
if(loadTest){
  $('meshControls').hidden=false
  for(const width of [9,13,17,21,25])resolution.add(new Option(width+' × '+width,width))
  dense.label='Dense (slower)'
  for(const width of [33,41,49,61,81])dense.append(new Option(width+' \u00d7 '+width,width))
  resolution.append(dense)
  const grid=new URLSearchParams(location.search).get('grid')
  if([...resolution.options].some(o=>o.value===grid))resolution.value=grid
  resolution.onchange=()=>{
    denseChoice=null
    describeMesh()
    if(activeRun){
      const {angle,full}=activeRun
      const paused=simulation&&!player.playing
      runTest(angle,full,paused?Number($('time').value):activeRun.cursor)
    }
  }
}
let resumeTime=null
$('simulate').onclick=()=>startRun(false)
$('sequence').onclick=()=>startRun(true)
function startRun(full){
  player.pause()
  resumeTime=$('edit').hidden?null:Number($('time').value)
  const steps=[]
  if(full){
    for(const [i,item] of clips.entries()){
      steps.push({line:item.preview.line,degrees:180,label:recipe()[i]?.[0]})
    }
    if(!guided()&&preview&&editingAngle>0){
      steps.push({line:preview.line,degrees:Number(editingAngle)})
    }
  }else if(resumeTime===null){
    for(const item of history)steps.push({line:item.preview.line,degrees:180})
    if(preview&&$('angle').valueAsNumber)steps.push({line:preview.line,degrees:$('angle').valueAsNumber})
  }else{
    for(let i=0;i<resumeTime;i++){
      const degrees=Math.round(Math.min(1,resumeTime-i)*180)
      if(degrees)steps.push({line:clips[i].preview.line,degrees})
    }
  }
  $('edit').hidden=true
  $('editor').hidden=true
  $('physics').hidden=false
  $('runs').hidden=true
  $('return').hidden=false
  runTest(steps,full)
}
$('return').onclick=()=>{
  job?.abort()
  activeRun=null
  describeMesh()
  simulation=null
  $('physics').hidden=true
  $('editor').hidden=false
  $('editor').inert=false
  $('runs').hidden=false
  $('angle').value=editingAngle
  update()
  if(resumeTime!==null)player.seek(resumeTime)
}
const releaseDescription=$('description').textContent
async function runTest(angle,full=false,cursor=null){
  job?.abort()
  activeRun={angle,full,cursor}
  simulation=null
  const cells=Math.max(0,Number(resolution.value)-1)
  describeMesh()
  $('stages').replaceChildren()
  $('stages').hidden=true
  const objectName=typeof angle==='string'?angle:null
  $('description').textContent=objectName?(models[angle].description??
    'Guided shape study. The sheet can stretch and compress. Release tests the held shape under gravity.'):full?
    'Spring forces guide one sheet through each fold. The guides then release it under gravity. Cyan dots mark self-contact.':releaseDescription
  job=new AbortController()
  const {signal}=job
  player.configure(0,'Recording simulation')
  $('progress').textContent='Preparing WebGPU…'
  $('stats').textContent=''
  if(!Array.isArray(angle))view.draw([],null,0)
  try{
    const simulate=full?(await loadSequence()).sequence:(await loadTest()).simulate
    signal.throwIfAborted()
    const result=await simulate(angle,signal,(f,label,partial)=>{
      if(signal.aborted)return
      if(partial)view.simulation(partial,partial.frames.length-1,inspecting())
      $('progress').textContent=(label??'Simulating')+' '+Math.round(f*100)+'%'
    },cells)
    if(signal.aborted)return
    simulation=result
    activeRun.cursor=null
    describeMesh(Math.sqrt(result.frames[0].length/4))
    if(!result.custom)$('progress').textContent=angle+'° crease · 30 cm sheet · 120 steps/s'
    if(result.custom){
      $('progress').textContent=angle.length+(angle.length===1?' fold':' folds')+' · 30 cm sheet'
      if(result.warning)$('progress').textContent+=' — '+result.warning
    }
    if(result.labels){
      $('progress').textContent=result.warning??'NeDO · 120 steps/s'
      $('stages').hidden=false
      for(const [i,label] of [...result.labels,objectName?'Finished '+(models[objectName].stages?models[objectName].title:objectName):'Release'].entries()){
        const button=document.createElement('button')
        button.textContent=(i+1)+'  '+label
        const start=i*result.duration
        button.disabled=start>=result.frames.length
        button.onclick=()=>{player.pause();player.seek(start)}
        $('stages').append(button)
      }
    }
    if(result.frames.length<2)throw Error(result.warning??'Could not start the sequence.')
    result.objectName=objectName&&models[objectName].title
    player.configure(result.frames.length-1,'',0,1/120,1,result.objectName&&!result.warning?result.stop:null)
    player.seek(cursor??0)
    if(cursor===null)player.play()
  }catch(e){
    if(signal.aborted)return
    $('progress').textContent='Simulation unavailable. '+e.message
    player.configure(0,Array.isArray(angle)?'Return to the editor to adjust the fold':'Select a geometric pattern to continue')
  }
}
const initialPattern=new URLSearchParams(location.search).get('pattern')
if(loadTest)for(const [key,name] of presets)if(name===initialPattern)$('pattern').value=key
reset()

if(loadTest&&initialPattern==='gallery')$('browse').click()
