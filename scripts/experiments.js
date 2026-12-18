import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const app=await createServer({server:{host:'127.0.0.1',port:5195}})
await app.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 await page.route('**/probe.html',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
 for(const name of ['teapot','scatter','ball','mass','twist','robot','cape','dance']){
  await page.goto(app.resolvedUrls.local[0]+'probe.html')
  const result=await page.evaluate(async name=>{
    const {buildExperiment,distort}=await import('/src/models.js')
    const {drive}=await import('/src/motion.js')
    const {createSolver}=await import('/src/gpu.js')
    const exp=buildExperiment(name==='scatter'?'teapot':name)
    const {mode,model}=exp
    const solver=await createSolver(mode>=4?'cloth':'beam',exp)
    if(mode===3)solver.reset(distort(model,name))
    const results=[]
    const n=mode===7?350:mode>=4?240:150
    for(let i=1;i<=n;i++){
      const t=i/120
      const data=await solver.step({...drive(exp,t),gravity:mode===3||mode===4?0:9.81,
        kick:mode===1&&i===1?1:0,friction:mode===3?170:.45,
        ratio:[0,100,26000,14000,1,1,1,1][mode],damping:[0,3,.7,18,2,2,2,4][mode],iterations:mode===3?8:15})
      if(i===1||i%30===0||i===n){
        let err=0,min=10,max=-10,c=0
        model.rest.forEach((v,j)=>{
          err+=v.reduce((s,p,k)=>s+(p-data[j*4+k])**2,0)
          min=Math.min(min,data[4*j+1])
          max=Math.max(max,data[4*j+1])
          c+=data[4*j+3]
        })
        results.push([i,Math.round(Math.sqrt(err/model.rest.length)*1000),Math.round(min*1000),Math.round(max*1000),c])
      }
    }
    return results
  },name)
  console.log(name,JSON.stringify(result))
  const final=result.at(-1)
  if(name==='teapot'||name==='scatter')assert(final[1]<2)
  if(name==='twist')assert(final[1]>80&&final[3]>600)
  if(name==='mass')assert(result[1][1]>10)
  if(name==='robot')assert(final[4]>20&&final[3]<80)
  if(name==='ball')assert(result.some(row=>row[2]===0))
  if(name==='cape'||name==='dance')assert(final[1]>30&&final[2]>0)
 }
}finally{await browser.close();await app.close()}
