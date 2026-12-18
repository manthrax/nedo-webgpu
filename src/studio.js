import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {solidView} from './solids.js'

const $=id=>document.getElementById(id)
const mat=(color,metalness=.28)=>new T.MeshStandardMaterial({color,metalness,roughness:.37})
function textile(mode){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  c.fillStyle=mode===4?'#7154e3':mode===5?'#df2e58':mode===7?'#18a9ac':'#ffffff'
  c.fillRect(0,0,512,512)
  c.fillStyle='#fff3cb'
  if(mode===4){
    for(let j=0;j<=512;j+=64)c.fillRect(j,0,3,512)
    c.fillRect(0,228,512,56)
    c.fillStyle='#ff8a3d'
    c.fillRect(0,240,512,32)
  }
  if(mode===5){
    c.translate(256,240);c.rotate(Math.PI/4)
    c.fillRect(-67,-67,134,134)
    c.fillStyle='#7e113c';c.fillRect(-39,-39,78,78)
    c.resetTransform()
  }
  if(mode===7){
    c.font='bold 74px Arial';c.textAlign='center';c.fillText('07',256,317)
    c.fillRect(0,0,57,512);c.fillRect(455,0,57,512)
  }
  for(const y of [9,23,489,503]){
    c.fillStyle=mode===6?'#703373':'#ffe3a1'
    c.fillRect(0,y-3,512,6)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
function fabricView(scene,exp){
  const {model,mode}=exp
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(3*model.rest.length),3)
  geo.setAttribute('position',pos)
  geo.setAttribute('uv',new T.Float32BufferAttribute(model.uv,2))
  geo.setIndex(model.faces.flat())
  const material=new T.MeshPhysicalMaterial({map:textile(mode),side:T.DoubleSide,roughness:.7,sheen:.35,sheenColor:0xe6bba9})
  if(mode===6){
    material.vertexColors=true
    geo.setAttribute('color',new T.Float32BufferAttribute(model.rest.flatMap((_,i)=>
      new T.Color(i<model.bands[0]?0x7642eb:0xff6855).toArray()),3))
  }
  const surface=new T.Mesh(geo,material)
  const wire=new T.Mesh(geo,new T.MeshBasicMaterial({wireframe:true,color:0x121429,transparent:true,opacity:.5}))
  const split=mode===6?3*model.faces.findIndex(f=>f[0]>=model.bands[0]):0
  const markers=new T.BufferGeometry()
  const contacts=new T.BufferAttribute(new Float32Array(pos.count*3),3)
  markers.setAttribute('position',contacts)
  const dots=new T.Points(markers,new T.PointsMaterial({size:4,color:0x79ffdf,sizeAttenuation:false,depthTest:false,transparent:true}))
  dots.frustumCulled=false
  dots.renderOrder=4
  dots.visible=wire.visible=false
  scene.add(surface,wire,dots)
  return {surface,wire,ghost:dots,update(data){
    let count=0
    if(mode===6){
      const start=exp.lower?split:0
      const end=exp.upper?split:geo.index.count
      geo.setDrawRange(start,Math.max(0,end-start))
    }
    for(let i=0;i<pos.count;i++){
      pos.setXYZ(i,data[4*i],data[4*i+1],data[4*i+2])
      if(mode===6&&(i<model.bands[0]?exp.lower:exp.upper))continue
      if(data[4*i+3])contacts.copyAt(count++,pos,i)
    }
    markers.setDrawRange(0,count)
    contacts.needsUpdate=pos.needsUpdate=true
    geo.computeBoundingSphere()
    const {start,count:shown}=geo.drawRange
    geo.setDrawRange(0,Infinity)
    geo.computeVertexNormals()
    geo.setDrawRange(start,shown)
  }}
}

export function createStudio(exp,grab){
  const {mode,model}=exp
  const view=$('view'),scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,18)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  const canvas=renderer.domElement
  view.append(canvas)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.55
  controls.maxZoom=4
  const human=mode===5||mode===6
  const focus=[0,.295,.38,.246,.53,.89,.89,.13][mode]
  const span=[0,.91,1.29,.72,1.42,2.98,2.98,1.72][mode]
  function home(){
    controls.target.set(0,focus,0)
    camera.position.set(mode===7 ? .25:mode===5?-1.9:.85,focus+(mode===7?3.4:mode===4?2:.75),mode===5?-3:3)
    camera.zoom=1
    controls.update()
    camera.updateProjectionMatrix()
  }
  home()
  const draw=()=>renderer.render(scene,camera)
  controls.addEventListener('change',draw)
  $('home').onclick=()=>{home();draw()}
  scene.add(new T.HemisphereLight(0xedf7ff,0xc7cae4,1.42))
  const lighting=(color,x,y,z,strength)=>{
    const light=new T.DirectionalLight(color,strength)
    light.position.set(x,y,z)
    scene.add(light)
    return light
  }
  const sun=lighting(0xffe5cc,-2,4,2,2.3)
  lighting(0x94d9ff,1,2,-3,2)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.25,far:10})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.002
  const plane=new T.Mesh(new T.PlaneGeometry(span*4,span*4),new T.ShadowMaterial({opacity:.36}))
  plane.rotation.x=-Math.PI/2
  plane.receiveShadow=true
  const grid=new T.GridHelper(span*4,60,0x6285aa,0x617894)
  grid.material.transparent=true
  grid.material.opacity=.19
  grid.position.y=.0005
  scene.add(plane,grid)
  const obj=mode<4?solidView(scene,exp):fabricView(scene,exp)
  $('wire').onchange=e=>{obj.wire.visible=e.target.checked;draw()}
  $('rest').onchange=e=>{obj.ghost.visible=e.target.checked;draw()}
  const steel=mat(0x455774,.5),mint=mat(0x58e4d0),white=mat(0xe3edff)
  const styles={shell:white,joint:mat(0x303f58),helmet:white,visor:mat(0x132238),light:mint,jaw:mat(0xf5a130)}
  function box(x,y,z,w,h,d,material){
    const part=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,Math.min(w,h,d)*.18),material)
    part.position.set(x,y,z)
    scene.add(part)
    return part
  }
  const bars=[]
  if(mode===1){
    box(0,.54,0,.17,.06,.13,steel)
    box(0,.513,0,.105,.01,.092,mint)
  }
  if(mode===4)for(const s of [-1,1]){
    const bar=box(s*.512,.53,0,.038,.047,.44,steel)
    const stripe=box(0,0,0,.041,.05,.022,mint)
    bar.add(stripe)
    bars.push(bar)
  }
  if(mode===7){
    for(const s of [-1,1]){
      box(s*.622,.061,0,.195,.12,.24,steel)
      box(s*.622,.115,0,.156,.013,.22,mint)
    }
    box(0,-.024,0,1.064,.047,.94,mat(0x304361))
    for(const s of [-1,1])box(.46*s,.001,0,.009,.002,.87,mint)
  }
  const links=[],axis=new T.Vector3(0,1,0)
  // Unit cylinders and rounded joints follow the exact capsule endpoints.
  function pose(parts){
    parts.forEach(({a,b,r,style},j)=>{
      if(!links[j]){
        const group=new T.Group()
        const body=new T.Mesh(new T.CylinderGeometry(1,1,1,24),styles[style])
        const end=new T.Mesh(new T.SphereGeometry(1,24,16),styles[style])
        group.add(body,end,end.clone())
        group.children.forEach(mesh=>mesh.castShadow=true)
        scene.add(group)
        links.push(group)
      }
      const group=links[j],delta=new T.Vector3(...b).sub(new T.Vector3(...a))
      const len=delta.length()
      group.position.fromArray(a).addScaledVector(delta,.5)
      if(len>0)group.quaternion.setFromUnitVectors(axis,delta.normalize())
      group.children[0].scale.set(r,len,r)
      group.children[0].visible=len>0
      for(const i of [1,2]){
        group.children[i].scale.setScalar(r)
        group.children[i].position.y=(i-1.5)*len
        group.children[i].visible=i===1||len>0
      }
    })
  }
  scene.traverse(mesh=>{if(mesh.isMesh&&mesh!==plane&&mesh!==obj.wire&&mesh!==obj.ghost)mesh.castShadow=true})
  const observer=new ResizeObserver(()=>{
    const w=view.clientWidth,h=view.clientHeight
    const scale=Math.max(span*(w<600?1.12:1)/h,span*(human ? .8:1.06)/w)
    camera.left=-(camera.right=w*scale/2)
    camera.bottom=-(camera.top=h*scale/2)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    draw()
  })
  observer.observe(view)
  if(mode===2){
    const ray=new T.Raycaster(),dragPlane=new T.Plane()
    let pointer=null
    function aim(e){
      const rect=canvas.getBoundingClientRect()
      ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera)
    }
    canvas.addEventListener('pointerdown',e=>{
      aim(e)
      const hit=ray.intersectObject(obj.surface)[0]
      if(!hit)return
      e.stopImmediatePropagation()
      pointer=e.pointerId
      canvas.setPointerCapture(pointer)
      dragPlane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new T.Vector3()),hit.point)
      grab(hit.point.toArray(),true)
    },true)
    canvas.addEventListener('pointermove',e=>{
      if(pointer!==e.pointerId)return
      aim(e)
      const v=ray.ray.intersectPlane(dragPlane,new T.Vector3())
      if(v)grab(v.clamp(new T.Vector3(-.55,.02,-.5),new T.Vector3(.55,.85,.5)).toArray())
    })
    canvas.addEventListener('lostpointercapture',()=>{pointer=null;grab(null)})
  }
  return (data,parts,angle,stretch)=>{
    pose(parts)
    bars.forEach((bar,k)=>{
      bar.rotation.x=(k?1:-1)*angle
      bar.position.x=(k?1:-1)*.512*stretch
    })
    obj.update(data)
    draw()
  }
}
