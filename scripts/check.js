import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const reference=JSON.parse(readFileSync('scripts/reference.json'))
import {createServer,preview} from 'vite'
const server=await createServer({server:{host:'127.0.0.1',port:5187}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(server.resolvedUrls.local[0]+'?scene=beam')
  await page.getByText('WebGPU live').waitFor({timeout:8000})
  await page.waitForTimeout(3200)
  await page.click('#play')
  await page.screenshot({path:'preview.png'})
  console.log(await page.locator('#deflection').innerText())
  await page.click('#restart')
  await page.click('#step')
  await page.getByText('0.008 s',{exact:true}).waitFor({timeout:2000})
  const rows=await page.evaluate(async reference=>{
    const {createSolver}=await import('/src/gpu.js')
    const solver=await createSolver()
    const results=[]
    for(let step=1;step<=60;step++){
      const data=await solver.step()
      if(reference[step]){
        const distances=reference[step].map((x,i)=>Math.hypot(...x.map((v,k)=>data[4*i+k]-v))*1000)
        results.push({step,maxMM:Math.max(...distances),pinMM:Math.max(...distances.slice(0,9))})
      }
    }
    return results
  },reference)
  console.table(rows)
  assert(rows.every(r=>r.pinMM===0&&r.maxMM<2))
  await page.click('#kick')
  await page.waitForTimeout(2500)
  await page.click('#kick')
  await page.waitForTimeout(240)
  await page.screenshot({path:'kick.png'})
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(1300)
  await page.screenshot({path:'mobile.png',fullPage:true})
  await page.click('#wire')
  await page.click('#rest')
  await page.click('#defaults')
  const built=await preview({preview:{host:'127.0.0.1',port:5188}})
  try{
    await page.goto(built.resolvedUrls.local[0]+'?scene=cloth')
    await page.getByText('WebGPU live').waitFor({timeout:8000})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.12)
    await page.click('#browse')
    await page.click('#scenes a[href*=layers]')
    await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.35)
    assert.equal(await page.innerText('.metrics div:first-child b'),'1323')
    assert(Number(await page.innerText('#contactCount'))>0)
    assert.deepEqual(errors,[])
  }finally{await built.close()}
}finally{await browser.close();await server.close()}
