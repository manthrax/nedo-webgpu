// Measure single-step latency including submission and readback, without rendering.
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
const server=await createServer({server:{host:'127.0.0.1',port:5193}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  await page.route('**/bench.html*',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'}))
  const compare=process.argv.includes('--compare')
  for(const grid of [21,31,41]){
    await page.goto(server.resolvedUrls.local[0]+'bench.html?grid='+grid)
    const stats=await page.evaluate(async compare=>{
      const {folded,resolution}=await import('/src/cloth.js')
      const {createSolver}=await import('/src/gpu.js')
      const solvers={}
      if(compare){
        const before=await import('/.bench-baseline/src/gpu.js')
        solvers.before=await before.createSolver('cloth')
      }
      solvers.current=await createSolver('cloth')
      const result={grid:resolution,adapter:solvers.current.adapter}
      for(const [name,config] of [['fold',{}],['noContact',{selfCollision:false}],['contactOnly',{iterations:0,gravity:0}]]){
        const times={}
        const keys=Object.keys(solvers)
        for(const key of keys){
          solvers[key].reset(folded)
          times[key]=[]
        }
        // Alternate order and exclude compilation / initial drop.
        // Amortize JS and readback for the isolated collision workload.
        const batch=name==='contactOnly'?16:1
        for(let k=0;k<88;k++){
          for(const key of keys.reverse()){
            const t=performance.now()
            await solvers[key].step(config,batch)
            if(k>=24)times[key].push((performance.now()-t)/batch)
          }
        }
        result[name]={}
        for(const [key,values] of Object.entries(times)){
          values.sort((a,b)=>a-b)
          const mean=values.reduce((a,b)=>a+b)/values.length
          result[name][key]=[(values[31]+values[32])/2,mean,values[60]].map(v=>+v.toFixed(3))
        }
      }
      return result
    },compare)
    console.log('ms [median, mean, p95]',JSON.stringify(stats))
  }
}finally{await browser.close();await server.close()}
