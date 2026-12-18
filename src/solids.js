import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

const paint=(color,metalness=.12)=>new T.MeshStandardMaterial({color,metalness,roughness:.28,side:T.DoubleSide})

// Sample the deformed regular lattice at each porcelain surface vertex.
function porcelain(scene,model){
  const pieces=[]
  const palette=[paint(0x18afa4,.32),paint(0xffc76a,.72),paint(0x174354,.32)]
  function add(geometry,style=0){
    // Weld duplicate lathe and tube seam vertices before rebuilding normals.
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('normal')
    geometry=mergeVertices(geometry,.000001)
    const mesh=new T.Mesh(geometry,palette[style])
    const pos=geometry.attributes.position
    const samples=[]
    for(let i=0;i<pos.count;i++){
      const p=[pos.getX(i)/.056+5,(pos.getY(i)-.07)/.059,pos.getZ(i)/.062+3]
      const base=p.map((x,j)=>T.MathUtils.clamp(Math.floor(x),0,j===0?9:5))
      const [u,v,w]=p.map((x,j)=>x-base[j])
      const weights=[]
      for(let a=0;a<=1;a++)for(let b=0;b<=1;b++)for(let c=0;c<=1;c++)
        weights.push([4*model.index(base[0]+a,base[1]+b,base[2]+c),(a?u:1-u)*(b?v:1-v)*(c?w:1-w)])
      samples.push(weights)
    }
    mesh.frustumCulled=false
    scene.add(mesh)
    pieces.push({geometry,pos,samples})
  }
  const lathe=(profile,style)=>add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64),style)
  lathe([[0,.092],[.076,.092],[.083,.1],[.083,.112],[.11,.122],[.132,.146],[.148,.18],[.154,.213],[.151,.244],[.138,.273],[.118,.296],[.095,.31],[.094,.328],[0,.328]])
  lathe([[.093,.321],[.098,.323],[.098,.329],[.093,.331]],1)
  lathe([[0,.329],[.096,.329],[.101,.335],[.093,.341],[.066,.35],[.03,.355],[0,.356]])
  lathe([[0,.353],[.019,.354],[.014,.364],[.022,.376],[.019,.389],[0,.392]],1)
  lathe([[.153,.21],[.155,.215],[.154,.219]],1)
  const curve=points=>new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,0)))
  add(new T.TubeGeometry(curve([[-.109,.28],[-.185,.323],[-.236,.304],[-.249,.256],[-.216,.196],[-.133,.16]]),36,.015,14),2)
  const neck=curve([[.094,.17],[.156,.192],[.19,.244],[.218,.311],[.258,.335]])
  function spout(t0,t1,scale,style){
    const tube=new T.TubeGeometry(neck,32,1,24)
    const pos=tube.attributes.position
    for(let j=0;j<=32;j++){
      const t=t0+(t1-t0)*j/32
      const center=neck.getPoint(t),tangent=neck.getTangent(t)
      const r=(.019+.038*(1-t)**2+.006*t**12)*scale
      for(let k=0;k<=24;k++){
        const angle=k*Math.PI/12
        pos.setXYZ(j*25+k,center.x-r*tangent.y*Math.sin(angle),center.y+r*tangent.x*Math.sin(angle),r*Math.cos(angle))
      }
    }
    add(tube,style)
  }
  spout(0,1,1,0)
  spout(.95,1,1.06,1)
  spout(.86,1,.84,2)
  return data=>{
    for(const {geometry,pos,samples} of pieces){
      samples.forEach((sample,i)=>{
        let x=0,y=0,z=0
        for(const [k,w] of sample){x+=data[k]*w;y+=data[k+1]*w;z+=data[k+2]*w}
        pos.setXYZ(i,x,y,z)
      })
      pos.needsUpdate=true
      geometry.computeVertexNormals()
    }
  }
}

export function solidView(scene,{model,mode}){
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(3*model.rest.length),3)
  geo.setAttribute('position',pos)
  geo.setIndex(model.faces.flat())
  const material=paint(0xffffff)
  const surface=new T.Mesh(geo,material)
  const wire=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xc6fff3,wireframe:true,transparent:true,opacity:.38}))
  wire.visible=false
  scene.add(wire)
  const pot=mode===3?porcelain(scene,model):null
  if(!pot){
    if(mode===1){
      // Split boundary faces at material interfaces for crisp band colors.
      const skin=new T.BufferGeometry()
      const color=model.faces.flatMap(face=>{
        const band=Math.min(7,Math.floor(Math.min(...face)/18))
        return Array(3).fill(new T.Color(band%2?0xff7646:0x55e0cb).toArray()).flat()
      })
      skin.setAttribute('color',new T.Float32BufferAttribute(color,3))
      skin.setAttribute('position',new T.BufferAttribute(new Float32Array(color.length),3))
      surface.geometry=skin
      material.vertexColors=true
    }else{
      const paint=document.createElement('canvas')
      paint.width=512;paint.height=4
      const ctx=paint.getContext('2d')
      ctx.fillStyle='#773bed';ctx.fillRect(0,0,512,4)
      for(const [width,color] of [[170,'#dc3159'],[122,'#ff805e'],[94,'#ffe19b'],[12,'#dc3159']]){
        ctx.fillStyle=color
        ctx.fillRect(256-width/2,0,width,4)
      }
      material.map=new T.CanvasTexture(paint)
      material.map.colorSpace=T.SRGBColorSpace
      geo.setAttribute('uv',new T.Float32BufferAttribute(model.rest.flatMap(([x,y,z])=>[.5+(y-.62+.33*x)/.35,.5]),2))
    }
    scene.add(surface)
  }
  const ghost=new T.LineSegments(new T.WireframeGeometry(new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(model.rest.flat(),3)).setIndex(model.faces.flat())),
    new T.LineBasicMaterial({color:0x92c6db,transparent:true,opacity:.18}))
  ghost.visible=false
  scene.add(ghost)
  return {wire,ghost,surface,update(data){
    for(let i=0;i<pos.count;i++)pos.setXYZ(i,...data.subarray(i*4,i*4+3))
    pos.needsUpdate=true
    geo.computeBoundingSphere()
    geo.computeVertexNormals()
    if(mode===1){
      const skin=surface.geometry
      const points=skin.attributes.position
      for(let i=0;i<points.count;i++)points.copyAt(i,pos,geo.index.getX(i))
      points.needsUpdate=true
      skin.computeVertexNormals()
      skin.computeBoundingSphere()
    }
    if(pot)pot(data)
  }}
}
