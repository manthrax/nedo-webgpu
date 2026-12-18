import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {rotate,split} from './paper.js'

export function createView(host){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.01,60)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  host.append(renderer.domElement)
  const orbit=new OrbitControls(camera,renderer.domElement)
  orbit.enablePan=false
  orbit.minZoom=.45
  orbit.maxZoom=5
  camera.up.set(0,0,1)
  const render=()=>renderer.render(scene,camera)
  orbit.addEventListener('change',render)
  let crane=false
  function setCrane(value){
    if(crane===value)return
    crane=value
    reset()
  }
  function reset(top=false){
    orbit.target.set(0,0,crane ? .48 : 0)
    camera.position.set(...(top?[0,-.001,5]:crane?[3.6,-5,3.2]:[2,-4,4.6]))
    camera.zoom=crane?1.12:1
    camera.updateProjectionMatrix()
    orbit.update()
    render()
  }
  reset()
  new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight
    const span=1.72/Math.min(w,h-95)
    Object.assign(camera,{left:-w*span,right:w*span,top:(h-72)*span,bottom:-(h+72)*span})
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    render()
  }).observe(host)
  const grid=new T.GridHelper(20,100,0x719ca8,0x7093a4)
  grid.rotation.x=Math.PI/2
  grid.position.z=-.08
  grid.material.transparent=true
  grid.material.opacity=.17
  grid.material.depthWrite=false
  scene.add(grid,new T.HemisphereLight(0xfffafa,0xe4e8ff,1.9))
  const light=new T.DirectionalLight(0xffede0,2)
  light.position.set(-2,-3,5)
  scene.add(light)
  const paper=new T.Group()
  scene.add(paper)
  const materials=[0xff6846,0xffe3b7].map(color=>new T.MeshStandardMaterial({color,roughness:.88}))
  const outline=new T.LineBasicMaterial({color:0x733c37,transparent:true,opacity:.58})
  const guide=new T.LineDashedMaterial({color:0x103b4f,dashSize:.045,gapSize:.027,depthTest:false,transparent:true})
  function clear(){
    const used=new Set(paper.children.map(o=>o.geometry))
    paper.clear()
    used.forEach(g=>g.dispose())
  }
  function draw(stack,line,degrees){
    clear()
    const angle=degrees*Math.PI/180
    const {stay,move,seams}=line?split(stack,line):{stay:stack,move:[],seams:[]}
    const gap=.005/(stay.length+move.length)
    function panel(face,i,moving){
      // Rotate the layer offset about the outside of the stack as well.
      const pivot=line?.sign>0?stay.length+move.length:-move.length
      const height=moving?(line.sign>0?stay.length+i:i-move.length)*gap:i*gap
      const vertices=face.map(p=>{
        if(!moving)return new T.Vector3(...p,height)
        const [x,y,z]=rotate(p,line,angle)
        const offset=height-pivot*gap
        const shift=-offset*line.sign*Math.sin(angle)
        return new T.Vector3(x+shift*line.nx,y+shift*line.ny,z+pivot*gap+offset*Math.cos(angle))
      })
      const geo=new T.BufferGeometry().setFromPoints(vertices)
      const indices=[]
      for(let j=1;j<vertices.length-1;j++)indices.push(0,j,j+1)
      geo.setIndex(indices)
      geo.computeVertexNormals()
      paper.add(new T.Mesh(geo,materials[0]))
      const back=geo.clone()
      back.setIndex(indices.reverse())
      back.computeVertexNormals()
      paper.add(new T.Mesh(back,materials[1]))
      paper.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(vertices),outline))
    }
    stay.forEach((f,i)=>panel(f,i,false))
    move.forEach((f,i)=>panel(f,i,true))
    for(const seam of seams){
      const points=seam.map(p=>new T.Vector3(...p,.01))
      const stroke=new T.Line(new T.BufferGeometry().setFromPoints(points),guide)
      stroke.computeLineDistances()
      stroke.renderOrder=2
      paper.add(stroke)
    }
    render()
  }
  const contacts=new T.PointsMaterial({color:0x63fff1,size:6,depthTest:false,transparent:true})
  const facets=materials.map(m=>new T.MeshStandardMaterial({color:m.color,flatShading:true}))
  const border=new T.LineBasicMaterial({color:0x84361e,opacity:.5,transparent:true})
  function simulation({faces,frames},index,inspect=true){
    clear()
    const data=frames[index],points=[],hits=[]
    for(let k=0;k<data.length;k+=4){
      const v=new T.Vector3(data[k],-data[k+2],data[k+1]).multiplyScalar(6)
      points.push(v)
      if(data[k+3])hits.push(v)
    }
    const g=new T.BufferGeometry().setFromPoints(points)
    const ids=faces.flat()
    g.setIndex(ids)
    g.computeVertexNormals()
    const back=g.clone()
    back.setIndex(ids.reverse())
    back.computeVertexNormals()
    const palette=crane?facets:materials
    paper.add(new T.Mesh(g,palette[0]),new T.Mesh(back,palette[1]))
    if(inspect)paper.add(new T.LineSegments(new T.WireframeGeometry(g),outline))
    else{
      // Trace the four edges of the original square on the simulated sheet.
      const w=Math.sqrt(points.length),edge=[]
      for(let i=0;i<w-1;i++)edge.push(points[i],points[i+1],points[i*w],points[(i+1)*w],
        points[w*(w-1)+i],points[w*(w-1)+i+1],points[w*(i+1)-1],points[w*(i+2)-1])
      paper.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(edge),border))
    }
    const dots=new T.Points(new T.BufferGeometry().setFromPoints(hits),contacts)
    dots.renderOrder=2
    if(inspect&&hits.length)paper.add(dots)
    else dots.geometry.dispose()
    render()
    return hits.length
  }
  return {draw,reset,simulation,setCrane}
}
