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
  $('apply').disabled=!line||busy
  $('undo').disabled=!n||busy
  $('redo').disabled=!future.length||busy
  $('angle').disabled=!line||busy
  for(const id of ['valley','mountain']){
    $(id).disabled=!line||busy
    $(id).setAttribute('aria-pressed',String(line?.sign===(id==='valley'?1:-1)))
  }
  const pieces=line?split(stack,line):{stay:stack,move:[],seams:[]}
  let svg=''
  for(const face of [...pieces.stay,...pieces.move]){
    const color=pieces.move.includes(face)?'#ff9576':area(face)>0?'#588092':'#e8ccaa'
    svg+='<polygon points="'+points(face)+'" fill="'+color+'" stroke="#102332" stroke-width="1.5"/>'
  }
  for(const seam of pieces.seams)svg+='<polyline points="'+points(seam)+'" stroke="white" stroke-width="2" stroke-dasharray="5 3"/>'
  if(line)svg+=dot(preview.from,'#492621')+dot(preview.to,'#aeffec')
  plan.innerHTML=svg
  draw()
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
  cancelAnimationFrame(animation)
  animation=drag=null
  stack=square()
  history=[]
  future=[]
  suggest()
}
$('pattern').onchange=$('reset').onclick=reset
$('angle').oninput=draw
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
  if(drag?.id!==e.pointerId)return
  const from=drag.from,to=position(e)
  const line=crease(from,to,preview?.line.sign)
  if(!line||!split(stack,line).seams.length)return
  $('pattern').value='free'
  preview={line,from,to,custom:true}
  if(!$('angle').valueAsNumber)$('angle').value=70
  update()
}
plan.onlostpointercapture=()=>{drag=null}
reset()
