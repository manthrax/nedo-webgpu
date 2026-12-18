import {Vector3,Ray,Plane,Box3} from 'three'

// Discrete guard against a mesh piercing itself during sampling or release.
export function crossingTest(sheet){
  const plane=new Plane()
  const vs=sheet.rest.map(()=>new Vector3())
  const ray=new Ray(),point=new Vector3(),box=new Box3()

  // Partition triangles once in material space. Refit boxes bottom-up
  // each frame so a segment can skip entire patches of the folded mesh.
  const nodes=[]
  const width=Math.sqrt(vs.length)
  function build(faces){
    const node={box:new Box3()}
    nodes.push(node)
    if(faces.length===1){
      node.face=faces[0]
    }else{
      const bounds=new Box3()
      for(const face of faces)bounds.expandByPoint(face.center)
      const axis=bounds.max.x-bounds.min.x>bounds.max.y-bounds.min.y?'x':'y'
      faces.sort((a,b)=>a.center[axis]-b.center[axis])
      const mid=faces.length>>1
      node.left=build(faces.slice(0,mid))
      node.right=build(faces.slice(mid))
    }
    node.end=nodes.length
    return node.box
  }
  build(sheet.faces.map(([a,b,c])=>({a,b,c,center:new Vector3(
    a%width+b%width+c%width,Math.floor(a/width)+Math.floor(b/width)+Math.floor(c/width),0)})))

  return function crosses(data){
    vs.forEach((v,i)=>v.fromArray(data,4*i))
    for(let i=nodes.length-1;i>=0;i--){
      const node=nodes[i]
      if(node.face){
        const {a,b,c}=node.face
        node.box.set(vs[a],vs[a]).expandByPoint(vs[b]).expandByPoint(vs[c])
      }else node.box.copy(node.left).union(node.right)
    }
    for(const [i,j] of sheet.segments){
      box.set(vs[i],vs[i]).expandByPoint(vs[j])
      ray.origin.copy(vs[i])
      ray.direction.subVectors(vs[j],vs[i])
      const len=ray.direction.length()
      ray.direction.normalize()
      for(let k=0;k<nodes.length;){
        const node=nodes[k++]
        if(!box.intersectsBox(node.box)){k=node.end;continue}
        if(!node.face)continue
        const {a,b,c}=node.face
        if(a===i||b===i||c===i||a===j||b===j||c===j)continue
        // Reject coplanar pairs before ray testing the flat initial panels.
        plane.setFromCoplanarPoints(vs[a],vs[b],vs[c])
        if(Math.max(Math.abs(plane.distanceToPoint(vs[i])),Math.abs(plane.distanceToPoint(vs[j])))<1e-10)continue
        if(ray.intersectTriangle(vs[a],vs[b],vs[c],false,point)&&point.distanceTo(vs[i])<len)return true
      }
    }
    return false
  }
}
