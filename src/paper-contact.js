import {Vector3,Ray,Plane,Box3} from 'three'

// Discrete guard against a mesh piercing itself during sampling or release.
export function crossingTest(sheet){
  const plane=new Plane()
  const vs=sheet.rest.map(()=>new Vector3())
  const ray=new Ray(),point=new Vector3(),box=new Box3()

  return function crosses(data){
    vs.forEach((v,i)=>v.fromArray(data,4*i))
    const faces=sheet.faces.map(([a,b,c])=>({a,b,c,box:new Box3().setFromPoints([vs[a],vs[b],vs[c]])}))
      .sort((a,b)=>a.box.min.x-b.box.min.x)

    for(const [i,j] of sheet.segments){
      box.setFromPoints([vs[i],vs[j]])
      ray.origin.copy(vs[i])
      ray.direction.subVectors(vs[j],vs[i])
      const len=ray.direction.length()
      ray.direction.normalize()
      for(const f of faces){
        if(f.box.min.x>box.max.x)break
        if(!box.intersectsBox(f.box))continue
        const {a,b,c}=f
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
