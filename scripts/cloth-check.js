import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const app=await createServer({server:{host:'127.0.0.1',port:5189}})
await app.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/fixture.html*',route=>route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
  await page.goto(app.resolvedUrls.local[0]+'fixture.html?grid=21')
  const results=await page.evaluate(async()=>{
    const {createSolver}=await import('/src/gpu.js')
    const {origin,sheet,radius}=await import('/src/cloth.js')
    const solver=await createSolver('cloth')
    const {Triangle,Vector3}=await import('/node_modules/three/build/three.module.js')
    const nearest=new Vector3(),sphere=new Vector3(),tri=new Triangle()
    const rows=[]
    let minGap=Infinity
    let center=[...origin]
    for(let step=1;step<=630;step++){
      const phase=(step-270)*Math.PI/180
      const motion=step<=270?[step>160&&step<=215?.004:0,0,0]:
        [.26*Math.sin(phase)-center[0],origin[1]+.055*(1-Math.cos(2*phase))-center[1],0]
      const cap=Math.max(1,Math.hypot(...motion)/.006)
      for(let i=0;i<3;i++)motion[i]/=cap
      center=center.map((v,i)=>v+motion[i])
      const x=await solver.step({center,motion})
      const pos=sheet.rest.map((_,i)=>x.slice(i*4,i*4+3))
      const gaps=pos.map(v=>Math.hypot(...v.map((p,k)=>p-center[k]))-radius)
      const heights=pos.map(v=>v[1])
      const min=Math.min(...heights),gap=Math.min(...gaps)
      sphere.fromArray(center)
      for(const [a,b,c] of sheet.faces){
        tri.a.fromArray(pos[a])
        tri.b.fromArray(pos[b])
        tri.c.fromArray(pos[c])
        tri.closestPointToPoint(sphere,nearest)
        minGap=Math.min(minGap,sphere.distanceTo(nearest)-radius)
      }
      if(min<0||gap<0)throw Error('penetration at '+step)
      if([1,20,50,100,160,215,270,450,630].includes(step))rows.push({step,minGap,min,max:Math.max(...heights),gap,contacts:gaps.filter(v=>v<.007).length,x:pos[220][0]})
    }
    return rows
  })
  console.table(results.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(4)]))))
  assert(results.at(-1).minGap>=0)
  assert(results[4].contacts>0 && results[4].min<.35 && results[4].max>.53)
  assert(results[6].x>results[4].x+.03)
  await page.goto(app.resolvedUrls.local[0]+'?grid=21')
  await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>1.4,null,{timeout:12000})
  await page.screenshot({path:'cloth.png'})
  await page.mouse.move(470,425)
  await page.mouse.down()
  await page.mouse.move(620,365,{steps:12})
  await page.mouse.up()
  await page.waitForTimeout(1200)
  assert(parseFloat(await page.innerText('#deflection'))>40)
  await page.click('#rest')
  await page.screenshot({path:'drag.png'})
  await page.click('#kick')
  await page.waitForTimeout(3000)
  assert.equal(await page.getAttribute('#kick','aria-pressed'),'true')
  await page.click('#rest')
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(500)
  await page.screenshot({path:'drape-mobile.png',fullPage:true})
  await page.click('#restart')
  assert.equal(await page.getAttribute('#kick','aria-pressed'),'false')
  assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
