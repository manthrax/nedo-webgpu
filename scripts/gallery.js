import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {mkdir} from 'node:fs/promises'
const app=await preview({preview:{host:'127.0.0.1',port:5197}})
await mkdir('public/gallery',{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:540,height:296}})
 p.on('pageerror',e=>console.log(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 for(const [name,at] of Object.entries({teapot:.46,scatter:.078,ball:.23,mass:.18,twist:.88,cape:.96,dance:.84,robot:1.44,beam:.4,cloth:1,layers:1,fold:1})){
  if(process.argv.length>2&&!process.argv.includes(name))continue
  await p.goto(app.resolvedUrls.local[0]+(name==='fold'?'?drop=fold':name==='scatter'?'?scene=teapot&start=scatter':'?scene='+name))
  await p.addStyleTag({content:'header,aside,#view>*:not(canvas){display:none!important}main,#view{display:block;width:540px;height:296px;min-height:0}'})
  await p.waitForFunction(t=>parseFloat(document.getElementById('clock').textContent)>=t,at,{timeout:14000})
  await p.evaluate(()=>document.getElementById('play').click())
  await p.mouse.move(270,148)
  await p.mouse.wheel(0,['ball','scatter'].includes(name)?-1540:name==='mass'?-490:-520)
  await p.waitForTimeout(100)
  await p.screenshot({type:'jpeg',quality:90,path:'public/gallery/'+name+'.jpg'})
  console.log(name,await p.textContent('#deflection'))
 }
}finally{await b.close();await app.close()}
