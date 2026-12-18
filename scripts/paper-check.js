import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const app=await createServer({server:{host:'127.0.0.1',port:5211}})
await app.listen()
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage()
  await page.route('**/fixture.html',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
  await page.goto(app.resolvedUrls.local[0]+'fixture.html')
  const rows=await page.evaluate(async()=>{
    const {sequence}=await import('/src/paper-sequence.js')
    const {simulate}=await import('/src/paper-test.js')
    const {Vector3,Ray,Box3,Plane}=await import('/node_modules/three/build/three.module.js')
    const rows=[]
    const {patterns,crease}=await import('/origami/paper.js')
    const guided=name=>patterns[name].map(([,a,b])=>({line:crease(a,b),degrees:180}))
    const cases={
      tent:110,tight:168,
      preview:[{...guided('kite')[0],degrees:115}],
      kite:guided('kite'),envelope:guided('envelope'),
      mountain:[{line:crease([1,0],[-1,0],-1),degrees:90}],
      quarter:[{line:crease([1,0],[-1,0]),degrees:180},{line:crease([0,1],[0,-1]),degrees:180}]
    }
    const {models}=await import('/origami/models.js')
    const studies=Object.fromEntries(Object.keys(models).map(k=>[k,k]))
    const sequences={...studies,kiteRun:cases.kite,envelopeRun:cases.envelope,quarterRun:cases.quarter}
    for(const [name,angle] of Object.entries({...cases,...sequences})){
      const run=name in sequences?sequence:simulate
      const {frames,faces,segments}=await run(angle,new AbortController().signal,()=>{})
      const folds=run===simulate?0:name==='crane'?13:name==='box'?5:models[name]?.stages.length??angle.length
      let maxJump=0
      for(let t=1;t<frames.length;t++){
        const a=frames[t-1],b=frames[t]
        for(let k=0;k<a.length;k+=4){
          maxJump=Math.max(maxJump,Math.hypot(a[k]-b[k],a[k+1]-b[k+1],a[k+2]-b[k+2]))
        }
      }
      if(name==='crane'){
        // The original corners are now two wing tips, the beak and the tail.
        const held=frames[folds*120],w=Math.sqrt(held.length/4)
        if(held[2]-held[held.length-2]<.28||
           held[4*w*(w-1)]-held[4*(w-1)]<.22)throw Error('Crane tips did not separate')
      }
      const plane=new Plane()
      const sheet={rest:Array.from({length:frames[0].length/4}),faces,segments}
      const vs=sheet.rest.map(()=>new Vector3())
      const ray=new Ray(),point=new Vector3(),box=new Box3()
      // Independent CPU check for nonincident segment/triangle crossings.
      function crossings(data){
        vs.forEach((v,i)=>v.fromArray(data,4*i))
        const faces=sheet.faces.map(([a,b,c])=>({a,b,c,box:new Box3().setFromPoints([vs[a],vs[b],vs[c]])}))
          .sort((a,b)=>a.box.min.x-b.box.min.x)
        let hits=0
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
            if(ray.intersectTriangle(vs[a],vs[b],vs[c],false,point)&&point.distanceTo(vs[i])<len)hits++
          }
        }
        return hits
      }

      rows.push({name,folds,maxJumpMM:Math.round(1000*maxJump),frames:frames.length,crossings:frames.reduce((total,f)=>total+crossings(f),0)})
    }
    return rows
  })
  console.table(rows)
  for(const row of rows){
    assert.equal(row.crossings,0)
    assert.equal(row.frames,181+row.folds*120)
    assert(row.maxJumpMM<50,row.name+' moved '+row.maxJumpMM+' mm in one frame')
  }
}finally{await browser.close();await app.close()}
