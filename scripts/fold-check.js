import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const app=await createServer({server:{host:'127.0.0.1',port:5192}})
await app.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/fixture.html*',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
  for(const grid of [31,21,41]){
    await page.goto(app.resolvedUrls.local[0]+'fixture.html?grid='+grid)
    const rows=await page.evaluate(async()=>{
      const {sheet,folded,resolution}=await import('/src/cloth.js')
      const {createSolver}=await import('/src/gpu.js')
      const {Vector3,Ray,Box3}=await import('/node_modules/three/build/three.module.js')
      const solver=await createSolver('cloth')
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
            if(ray.intersectTriangle(vs[a],vs[b],vs[c],false,point)&&point.distanceTo(vs[i])<len)hits++
          }
        }
        return hits
      }
      const rows=[]
      for(const selfCollision of [true,false]){
        solver.reset(folded)
        let peak=0,hits=0,time=0,samples=[]
        for(let step=1;step<=120;step++){
          const t=performance.now()
          const x=await solver.step({selfCollision})
          time+=performance.now()-t
          let count=0
          for(let k=3;k<x.length;k+=4)count+=x[k]
          peak=Math.max(count,peak)
          if(selfCollision||step%15===0){
            const number=crossings(x)
            if(number&&selfCollision)samples.push([step,number])
            hits+=number
          }
        }
        rows.push({resolution,selfCollision,hits,peak,samples,ms:Math.round(time/12)/10})
      }
      return rows
    })
    console.log(JSON.stringify(rows))
    assert.equal(rows[0].resolution,grid)
    assert.equal(rows[0].hits,0)
    assert(rows[0].peak>0 && rows[1].peak===0)
    assert(rows[1].hits>0)
  }
  await page.goto(app.resolvedUrls.local[0]+'?scene=cloth')
  await page.getByText('WebGPU live').waitFor({timeout:10000})
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.6)
  await page.screenshot({path:'fine.png'})
  await page.click('#fold')
  await page.check('#markers')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.75)
  await page.click('#play')
  assert(Number(await page.innerText('#contactCount'))>0)
  await page.screenshot({path:'folded.png'})
  await page.uncheck('#self')
  assert(await page.isDisabled('#markers'))
  await page.check('#self')
  await page.selectOption('#grid','41')
  await page.waitForURL('**/*grid=41*')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.1)
  assert.equal(await page.getAttribute('#fold','aria-pressed'),'true')
  assert.equal(await page.innerText('.metrics div:first-child b'),'1681')
  await page.setViewportSize({width:390,height:844})
  await page.click('#flat')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.2)
  await page.screenshot({path:'fine-mobile.png',fullPage:true})
  assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
