import {catalog,experiment,kind,param} from './catalog.js'
const $=id=>document.getElementById(id)
$('about').onclick=()=>$('credits').showModal()
const gallery=$('gallery')
const selected=kind==='cloth'&&param.get('drop')==='fold'?'fold':kind==='teapot'&&param.get('start')==='scatter'?'scatter':kind
const landing=!['scene','drop','grid','self'].some(key=>param.has(key))
function populate(){
  if(!$('scenes').childElementCount){
    for(const [id,title,text] of catalog){
      const a=document.createElement('a')
      a.href=id==='fold'?'?drop=fold':id==='scatter'?'?scene=teapot&start=scatter':'?scene='+id
      if(!landing&&id===selected)a.setAttribute('aria-current','page')
      a.innerHTML='<img alt="" src="./gallery/'+id+'.jpg"><b>'+title+'</b><p>'+text+'</p>'
      $('scenes').append(a)
    }
  }
}
function show(){
  populate()
  gallery.showModal()
}
function fail(error){
  $('error').hidden=false
  $('error').textContent=error.message
  $('status').textContent='Stopped'
  console.error(error)
}
if(landing){
  document.body.classList.add('landing')
  document.querySelector('main').replaceChildren($('collection'))
  populate()
}else{
  $('browse').onclick=show
  if(param.has('gallery'))show()
  if(experiment)import('./experiments.js').then(m=>m.start(fail)).catch(fail)
  else import('./main.js').catch(fail)
}
