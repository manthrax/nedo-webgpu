// The timeline owns a cursor, never the undo stack.
export function createPlayer(show,restore){
  const $=id=>document.getElementById(id)
  let length=0,position=0,request=0,previous=0,seconds=1.6,increment=1
  let hold=null
  const bar=$('time')
  function pause(){
    cancelAnimationFrame(request)
    request=0
    $('play').textContent=position===hold?'Release':position>=length&&length?'Replay':'Play'
  }
  function seek(value){
    position=Math.max(0,Math.min(length,value))
    bar.value=position
    $('position').textContent=show(position)
    if(position>=length||!request)pause()
  }
  function tick(now){
    const delta=Math.min(.1,(now-previous)/1000)
    previous=now
    const next=position+delta*Number($('speed').value)/seconds
    if(hold!==null&&position<hold&&next>=hold){
      seek(hold)
      pause()
      return
    }
    seek(next)
    if(request)request=requestAnimationFrame(tick)
  }
  function play(){
    if(request){pause();return}
    if(position>=length)seek(0)
    previous=performance.now()
    request=requestAnimationFrame(tick)
    $('play').textContent='Pause'
  }
  function configure(size,label,start=0,duration=1.6,step=1,stopAt=null){
    hold=stopAt
    pause()
    length=size
    position=start
    seconds=duration
    increment=step
    bar.max=size||1
    bar.value=start
    $('position').textContent=label
    $('play').textContent='Play'
    for(const id of ['time','prev','play','next','speed'])$(id).disabled=!size
  }
  $('prev').onclick=()=>{pause();seek((Math.ceil(position/increment-1e-7)-1)*increment)}
  $('next').onclick=()=>{pause();seek((Math.floor(position/increment+1e-7)+1)*increment)}
  $('play').onclick=play
  bar.oninput=()=>{pause();seek(Number(bar.value))}
  $('edit').onclick=()=>{pause();restore()}
  return {configure,play,seek,pause,get playing(){return !!request}}
}
