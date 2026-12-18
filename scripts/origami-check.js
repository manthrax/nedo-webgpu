import {chromium} from 'playwright-core'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {area,square,crease,split,rotate,fold,patterns} from '../origami/paper.js'
for(const pattern of Object.values(patterns)){
  let stack=square()
  for(const [,from,to] of pattern){
    const line=crease(from,to)
    assert(split(stack,line).seams.length)
    assert(Math.hypot(...rotate(from,line,Math.PI).map((x,i)=>x-(to[i]??0)))<1e-8)
    stack=fold(stack,line)
    assert(Math.abs(stack.reduce((s,f)=>s+Math.abs(area(f)),0)-4)<1e-8)
  }
}
for(const sign of [1,-1]){
  const [bottom,top]=fold(square(),crease([1,0],[-1,0],sign))
  assert(Math.sign(area(bottom))===sign&&Math.sign(area(top))===-sign)
}
const live=process.argv.includes('--live')
const app=live?null:await preview({base:'/nedo-webgpu/',preview:{host:'127.0.0.1',port:5199}})
const root=live?'https://manthrax.github.io/nedo-webgpu/':app.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  await mkdir('qa',{recursive:true})
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push([m.location().url,m.text()])})
  const shot=name=>page.screenshot({path:'qa/'+name+'.jpg',quality:88,fullPage:true})
  await page.goto(root)
  await page.click('.bench',{timeout:8000})
  await page.waitForSelector('#plan polygon')
  await page.waitForTimeout(300)
  await shot('origami')
  for(const pattern of ['kite','envelope']){
    await page.selectOption('#pattern',pattern)
    for(const _ of patterns[pattern]){
      await page.click('#apply')
      await page.waitForSelector('#undo:enabled')
    }
    assert.equal(await page.innerText('#step'),'Pattern complete')
    await shot(pattern)
    await page.click('#undo')
    await page.click('#redo')
    assert.equal(await page.innerText('#step'),'Pattern complete')
  }
  await page.selectOption('#pattern','free')
  const {x,y,width,height}=await page.locator('#plan').boundingBox()
  await page.mouse.move(x+width/2+height*.32,y+height*.5)
  await page.mouse.down()
  await page.mouse.move(x+width/2-height*.32,y+height*.5,{steps:8})
  await page.mouse.up()
  await page.click('#mountain')
  await page.click('#apply')
  await page.waitForSelector('#undo:enabled')
  assert.equal(await page.innerText('#count'),'1 FOLD')
  await page.setViewportSize({width:390,height:844})
  await page.selectOption('#pattern','kite')
  await page.click('#top')
  await shot('bench-mobile')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.click('header a')
  await page.waitForSelector('#scenes a')
  assert.deepEqual(errors,[])
  console.log('Origami checks passed',root)
}finally{await browser.close();await app?.close()}
