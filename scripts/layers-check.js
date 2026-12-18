import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const app=await createServer({server:{host:'127.0.0.1',port:5194}})
await app.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/fixture.html*',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
  for(const grid of [21,31,41]){
    await page.goto(app.resolvedUrls.local[0]+'fixture.html?scene=layers&grid='+grid)
    const result=await page.evaluate(async()=>{
      const {sheet,origin,resolution,radius}=await import('/src/cloth.js')
      const {createSolver}=await import('/src/gpu.js')
      const {Vector3,Ray,Triangle,Box3}=await import('/node_modules/three/build/three.module.js')
      const solver=await createSolver('cloth')
      const size=resolution**2
      const layer=i=>Math.floor(i/size)
      if(sheet.rest.length!==3*size||sheet.segments.some(([i,j])=>layer(i)!==layer(j)))throw Error('Invalid layer topology')
      const vs=sheet.rest.map(()=>new Vector3())
      const ray=new Ray(),point=new Vector3(),box=new Box3(),sphere=new Vector3()
      let gap=Infinity,inter=0,within=0,first=null
      // Independent CPU spatial bins for nonincident edge/triangle intersections.
      function bins(bounds,visit){
        const {min,max}=bounds
        for(let x=Math.floor(min.x*16);x<=max.x*16;x++)
          for(let y=Math.floor(min.y*16);y<=max.y*16;y++)
            for(let z=Math.floor(min.z*16);z<=max.z*16;z++)visit((x*128+y)*128+z)
      }
      function check(step){
        const cells=new Map()
        for(const [a,b,c] of sheet.faces){
          const f={a,b,c,seen:-1}
          const tri=new Triangle(vs[a],vs[b],vs[c])
          tri.closestPointToPoint(sphere,point)
          gap=Math.min(gap,point.distanceTo(sphere)-radius)
          bins(box.setFromPoints([tri.a,tri.b,tri.c]),key=>{
            if(!cells.has(key))cells.set(key,[])
            cells.get(key).push(f)
          })
        }
        for(const [index,[i,j]] of sheet.segments.entries()){
          ray.origin.copy(vs[i])
          ray.direction.subVectors(vs[j],vs[i])
          const len=ray.direction.length()
          ray.direction.normalize()
          bins(box.setFromPoints([vs[i],vs[j]]),key=>{
            for(const f of cells.get(key)??[]){
              if(f.seen===index)continue
              f.seen=index
              const {a,b,c}=f
              if(a===i||b===i||c===i||a===j||b===j||c===j)continue
              if(ray.intersectTriangle(vs[a],vs[b],vs[c],false,point)&&point.distanceTo(vs[i])<len){
                if(layer(i)===layer(a))within++
                else inter++
                first??=[step,i,j,a,b,c]
              }
            }
          })
        }
      }
      let center=[...origin],peak=0,ms=0,drop
      const steps=resolution===21?480:240
      for(let step=1;step<=steps;step++){
        const phase=Math.max(0,step-120)*Math.PI/180
        const next=[.26*Math.sin(phase),origin[1]+.055*(1-Math.cos(2*phase)),0]
        const motion=next.map((x,i)=>x-center[i])
        center=next
        const t=performance.now()
        const data=await solver.step({center,motion})
        ms+=performance.now()-t
        let touching=0
        vs.forEach((v,i)=>{
          v.fromArray(data,4*i)
          touching+=data[i*4+3]
          if(v.y<0)throw Error('Ground penetration')
        })
        peak=Math.max(peak,touching)
        sphere.fromArray(center)
        if(resolution===21||step%6===0)check(step)
        if(step===120)drop=[0,1,2].map(k=>vs[k*size+(size-1)/2].y)
      }
      return {resolution,inter,within,first,gap,peak,drop,ms:ms/steps}
    })
    console.log(JSON.stringify(result))
    assert.equal(result.resolution,grid)
    assert.equal(result.inter,0)
    assert.equal(result.within,0)
    assert(result.gap>0 && result.peak>0)
    assert(result.drop[2]>result.drop[1]+.005&&result.drop[1]>result.drop[0]+.005)
  }
  await page.goto(app.resolvedUrls.local[0])
  await page.click('#scenes a[href*=layers]')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.4)
  await page.screenshot({path:'layers.png'})
  await page.click('#play')
  for(const k of [2,1,0]){
    await page.click('#layer'+k)
    assert.equal(await page.getAttribute('#layer'+k,'aria-pressed'),'false')
  }
  assert.equal(await page.innerText('#contactCount'),'0')
  for(const k of [0,1,2])await page.click('#layer'+k)
  assert(Number(await page.innerText('#contactCount'))>0)
  await page.click('#kick')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>2)
  await page.click('#restart')
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.1)
  await page.screenshot({path:'layers-mobile.png',fullPage:true})
  await page.check('#wire')
  await page.check('#rest')
  await page.check('#markers')
  assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
