import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {sheet,origin,radius,resolution,layers,layered} from './cloth.js'

function textile(layer){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  c.fillStyle=layer.color
  c.fillRect(0,0,1024,1024)
  // Crossing threads and a double woven border, fixed in material coordinates.
  for(let i=0;i<1024;i+=4){
    c.fillStyle='#ffcd942e'
    c.fillRect(i,0,1,1024)
    c.fillStyle='#67251032'
    c.fillRect(0,i,1024,1)
  }
  for(const [inset,width,color] of [[2,5,'#2c10234a'],[18,17,layer.trim],[38,4,'#ffe6ae'],[52,4,layer.trim]]){
    c.lineWidth=width
    c.strokeStyle=color
    c.strokeRect(inset,inset,1024-inset*2,1024-inset*2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}
export function createDrape(view){
  const $=id=>document.getElementById(id)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,12)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  const canvas=renderer.domElement
  view.append(canvas)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.55
  controls.maxZoom=3
  controls.maxPolarAngle=Math.PI*.52
  function home(){
    camera.position.set(1.1,1.18,2.95)
    controls.target.set(0,.295,0)
    camera.zoom=1
    controls.update()
    camera.updateProjectionMatrix()
  }
  home()
  scene.add(new T.HemisphereLight(0xfffaff,0x9da6cc,1.2))
  function light(color,intensity,x,y,z){
    const l=new T.DirectionalLight(color,intensity)
    l.position.set(x,y,z)
    scene.add(l)
  }
  light(0xfff1d9,2.15,-2,4,2)
  light(0xc4e5ff,2.2,2,1,-2)
  const grid=new T.GridHelper(5,50,0x7390aa,0x526880)
  grid.material.transparent=true
  grid.material.opacity=.27
  scene.add(grid)
  scene.fog=new T.FogExp2(0x101926,.15)
  const ball=new T.Mesh(new T.SphereGeometry(radius,72,48),
    new T.MeshStandardMaterial({color:0x38cfbb,metalness:.4,roughness:.28,fog:false}))
  scene.add(ball)
  const ring=new T.Mesh(new T.TorusGeometry(radius,.0016,8,96),new T.MeshBasicMaterial({color:0xaffff5}))
  ring.rotation.x=Math.PI/2
  ball.add(ring)
  const shadowCanvas=document.createElement('canvas')
  shadowCanvas.width=shadowCanvas.height=256
  const ctx=shadowCanvas.getContext('2d')
  const gradient=ctx.createRadialGradient(128,128,0,128,128,128)
  gradient.addColorStop(0,'#020407e0')
  gradient.addColorStop(1,'#02040700')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,256,256)
  const shadow=new T.Mesh(new T.PlaneGeometry(1.2,1.2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  scene.add(shadow)
  const size=resolution*resolution
  const uv=sheet.rest.slice(0,size).flatMap((_,i)=>[Math.floor(i/resolution)/(resolution-1),(i%resolution)/(resolution-1)])
  const indices=sheet.faces.slice(0,sheet.faces.length/layers.length).flat()
  const surfaces=layers.map((layer,k)=>{
    const geo=new T.BufferGeometry()
    const pos=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',pos)
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    const fabric=new T.Mesh(geo,new T.MeshPhysicalMaterial({map:textile(layer),side:T.DoubleSide,
      roughness:.78,sheen:.57,sheenColor:layer.trim,sheenRoughness:.65,fog:false}))
    const wire=new T.Mesh(geo,new T.MeshBasicMaterial({wireframe:true,color:0x321627,transparent:true,opacity:.45,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    wire.visible=false
    wire.renderOrder=5
    fabric.renderOrder=k+1
    fabric.add(wire)
    scene.add(fabric)
    return {geo,pos,fabric,wire}
  })
  const dots=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(sheet.rest.length*3),3).setUsage(T.DynamicDrawUsage)
  dots.setAttribute('position',points)
  const markers=new T.Points(dots,new T.PointsMaterial({
    color:0x68ffe3,size:4,sizeAttenuation:false,transparent:true,opacity:.91,depthTest:false,depthWrite:false
  }))
  markers.frustumCulled=false
  markers.visible=false
  markers.renderOrder=6
  scene.add(markers)
  const draw=()=>renderer.render(scene,camera)
  let latest
  function refreshMarkers(){
    let active=0
    surfaces.forEach(({pos,fabric},k)=>{
      if(!fabric.visible)return
      for(let i=0;i<size;i++)if(latest[4*(i+k*size)+3]>0)points.copyAt(active++,pos,i)
    })
    $('contactCount').textContent=active
    dots.setDrawRange(0,active)
    points.needsUpdate=true
  }
  if(layered)layers.forEach(({name,color},k)=>{
    const button=document.createElement('button')
    button.id='layer'+k
    button.title='Hide or show the '+name.toLowerCase()+' sheet without changing the simulation'
    button.setAttribute('aria-pressed','true')
    button.innerHTML='<i></i>'+name
    button.firstChild.style.background=color
    button.onclick=()=>{
      const {fabric}=surfaces[k]
      fabric.visible=!fabric.visible
      button.setAttribute('aria-pressed',String(fabric.visible))
      refreshMarkers()
      draw()
    }
    $('visibility').prepend(button)
  })
  function update(data,center){
    latest=data
    surfaces.forEach(({geo,pos},k)=>{
      for(let i=0;i<size;i++){
        const j=4*(i+k*size)
        pos.setXYZ(i,data[j],data[j+1],data[j+2])
      }
      pos.needsUpdate=true
      geo.computeVertexNormals()
      geo.computeBoundingSphere()
    })
    refreshMarkers()
    ball.position.fromArray(center)
    shadow.position.set(center[0],.001,center[2])
    draw()
  }
  const destination=new T.Vector3(...origin)
  let drag=null
  const ray=new T.Raycaster()
  function pointer(e){
    const r=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-2*(e.clientY-r.top)/r.height),camera)
    return ray.ray
  }
  // Intersect through the sheet so the collider remains draggable when covered.
  const hit=e=>pointer(e).intersectsSphere(new T.Sphere(ball.position,radius))
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag||!hit(e))return
    e.stopImmediatePropagation()
    canvas.setPointerCapture(e.pointerId)
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new T.Vector3()),ball.position)
    const offset=ball.position.clone().sub(pointer(e).intersectPlane(plane,new T.Vector3()))
    drag={plane,offset,id:e.pointerId}
    destination.copy(ball.position)
    canvas.style.cursor='grabbing'
    $('kick').dispatchEvent(new Event('manual'))
  },true)
  canvas.addEventListener('pointermove',e=>{
    if(!drag){canvas.style.cursor=hit(e)?'move':'grab';return}
    if(e.pointerId!==drag.id)return
    if(pointer(e).intersectPlane(drag.plane,destination)){
      destination.add(drag.offset)
      destination.y=T.MathUtils.clamp(destination.y,radius+.01,.52)
      const factor=Math.max(1,Math.hypot(destination.x,destination.z)/.36)
      destination.x/=factor
      destination.z/=factor
    }
  })
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag?.id===e.pointerId){drag=null;canvas.style.cursor='grab'}
  })
  controls.addEventListener('change',draw)
  $('home').onclick=()=>{home();draw()}
  $('markers').onchange=()=>{markers.visible=$('markers').checked;draw()}
  $('wire').onchange=e=>{for(const {wire} of surfaces)wire.visible=e.target.checked;draw()}
  $('rest').onchange=e=>{
    for(const {fabric} of surfaces){
      fabric.material.transparent=e.target.checked
      fabric.material.opacity=e.target.checked ? (layered ? .22 : .38) : 1
      fabric.material.depthWrite=!e.target.checked
      fabric.material.needsUpdate=true
    }
    draw()
  }
  new ResizeObserver(()=>{
    const w=view.clientWidth,h=view.clientHeight
    const scale=Math.max(1.43/h,1.52/w)
    camera.left=-(camera.right=w*scale/2)
    camera.bottom=-(camera.top=h*scale/2)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    draw()
  }).observe(view)
  function reset(positions=sheet.rest){
    destination.fromArray(origin)
    update(positions.flatMap(x=>[...x,0]),origin)
  }
  reset()
  return {update,reset,destination}
}
