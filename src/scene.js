import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import beam from './beam.json'

export function createScene(view){
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  view.append(renderer.domElement)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.minZoom=.5
  controls.maxZoom=4
  function home(){
    controls.target.set(.099,-.19,.025)
    camera.position.set(.6,.19,1.4)
    camera.zoom=1
    camera.updateProjectionMatrix()
    controls.update()
  }
  home()
  scene.add(new T.HemisphereLight(0xe7f5ff,0xb2bedc,1.55))
  function light(color,intensity,x,y,z){
    const l=new T.DirectionalLight(color,intensity)
    l.position.set(x,y,z)
    scene.add(l)
  }
  light(0xfff4e8,2.25,2,4,2)
  light(0xaadfff,2,-1,1,-2)
  const grid=new T.GridHelper(4,80,0x6987aa,0x58769a)
  grid.position.y=-.54
  grid.material.transparent=true
  grid.material.opacity=.18
  scene.fog=new T.FogExp2(0x101926,.36)
  scene.add(grid)
  function solid(geometry,color,x,y,z,metalness=.4){
    const part=new T.Mesh(geometry,new T.MeshStandardMaterial({color,metalness,roughness:.43}))
    part.position.set(x,y,z)
    scene.add(part)
    return part
  }
  solid(new RoundedBoxGeometry(.032,.139,.13,3,.005),0x64758f,-.029,.025,.025)
  solid(new RoundedBoxGeometry(.019,.078,.078,3,.004),0x303b50,-.007,.025,.025)
  for(const y of [-.026,.076])for(const z of [-.02,.07]){
    solid(new T.CylinderGeometry(.009,.009,.005,24),0x263043,-.011,y,z).rotation.z=Math.PI/2
    solid(new T.CylinderGeometry(.005,.005,.006,6),0xb9c8da,-.009,y,z).rotation.z=Math.PI/2
  }
  const ghost=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(.4,.05,.05)),
    new T.LineDashedMaterial({color:0xb1cadf,dashSize:.006,gapSize:.005,transparent:true,opacity:.5}))
  ghost.position.set(.2,.025,.025)
  ghost.computeLineDistances()
  scene.add(ghost)
  const geo=new T.BufferGeometry()
  const indices=beam.faces.flatMap(f=>f.slice(0,3))
  const pos=new T.BufferAttribute(new Float32Array(indices.length*3),3)
  geo.setAttribute('position',pos)
  const colors=beam.faces.flatMap(f=>Array(3).fill(new T.Color(f[3]?0xffb72e:0xff5321).toArray()).flat())
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const surface=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.44,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}))
  const wire=new T.Mesh(geo,new T.MeshBasicMaterial({wireframe:true,color:0x331c1f,transparent:true,opacity:.54}))
  surface.material.fog=false
  scene.add(surface,wire)
  const tip=new T.Vector3()
  const tag=document.querySelector('#tip')
  function draw(){
    renderer.render(scene,camera)
    const screen=tip.clone().project(camera)
    tag.style.left=(screen.x+1)*view.clientWidth/2+'px'
    tag.style.top=(1-screen.y)*view.clientHeight/2+'px'
    tag.hidden=screen.x>1-230/view.clientWidth||screen.y<-.74||screen.y>.88
  }
  function update(data){
    indices.forEach((v,i)=>pos.setXYZ(i,data[v*4],data[v*4+1],data[v*4+2]))
    pos.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    tip.fromArray(data,148*4)
    draw()
  }
  const initial=beam.rest.flatMap(x=>[...x,1])
  update(initial)
  controls.addEventListener('change',draw)
  new ResizeObserver(()=>{
    const w=view.clientWidth,h=view.clientHeight
    const scale=Math.max((w<650?.99:.855)/h,.73/w)
    camera.left=-(camera.right=w*scale/2)
    camera.bottom=-(camera.top=h*scale/2)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    draw()
  }).observe(view)
  document.querySelector('#home').onclick=()=>{home();draw()}
  document.querySelector('#wire').onchange=e=>{wire.visible=e.target.checked;draw()}
  document.querySelector('#rest').onchange=e=>{ghost.visible=e.target.checked;draw()}
  return {update,reset:()=>update(initial)}
}
