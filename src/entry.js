import {catalog,experiment,kind,param} from './catalog.js'
const $=id=>document.getElementById(id)
$('about').onclick=()=>$('credits').showModal()
const gallery=$('gallery')
const selected=kind==='cloth'&&param.get('drop')==='fold'?'fold':kind==='teapot'&&param.get('start')==='scatter'?'scatter':kind
let loaded=false
function show(){
  if(!loaded){
    for(const [id,title,text] of catalog){
      const a=document.createElement('a')
      a.href=id==='fold'?'?drop=fold':id==='scatter'?'?scene=teapot&start=scatter':'?scene='+id
      if(id===selected)a.setAttribute('aria-current','page')
      a.innerHTML='<img alt="" src="./gallery/'+id+'.jpg"><b>'+title+'</b><p>'+text+'</p>'
      $('scenes').append(a)
    }
    loaded=true
  }
  gallery.showModal()
}
$('browse').onclick=show
if(param.has('gallery'))show()
function fail(error){
  $('error').hidden=false
  $('error').textContent=error.message
  $('status').textContent='Stopped'
  console.error(error)
}
if(experiment)import('./experiments.js').then(m=>m.start(fail)).catch(fail)
else import('./main.js').catch(fail)
