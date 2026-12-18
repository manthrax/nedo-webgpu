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
  const seek=t=>page.locator('#time').evaluate((bar,t)=>{
    bar.value=t
    bar.dispatchEvent(new Event('input'))
  },t)
  async function release(label){
    await page.click('#simulate')
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.length>0||
      document.querySelector('#progress').textContent.includes('unavailable'),null,{timeout:30000})
    const message=await page.innerText('#progress')
    assert.equal(await page.getAttribute('#time','max'),'180',message)
    await seek(180)
    console.log(label,message,await page.innerText('#stats'))
    await shot('release-'+label)
    await page.click('#return')
  }
  async function checkSequence(label,folds){
    const preset=label==='box'||label==='crane'
    const boxWidth=process.argv.includes('--dense')?81:33
    if(label==='box')await page.goto(root+'origami/?pattern=box&grid='+boxWidth)
    else if(label==='crane')await page.goto(root+'origami/?pattern=crane&grid=21')
    else await page.click('#sequence')
    await page.waitForFunction(()=>document.querySelector('#stats').textContent||
      document.querySelector('#progress').textContent.includes('unavailable'),null,{timeout:60000})
    const message=await page.innerText('#progress')
    assert.equal(await page.getAttribute('#time','max'),String(120*folds+180),message)
    assert.equal(await page.locator('#stages button').count(),folds+1)
    await page.locator('#stages button').nth(1).click()
    assert.equal(await page.inputValue('#time'),'120')
    await seek(120*folds-15)
    await shot('sequence-'+label)
    if(label==='crane'){
      assert.match(await page.innerText('#meshInfo'),/441 vertices/)
      await page.selectOption('#resolution','9')
      await page.waitForFunction(()=>document.querySelector('#meshInfo').textContent.includes('81 vertices')&&document.querySelector('#stats').textContent.length>0)
      assert.equal(await page.inputValue('#time'),String(120*folds-15))
      assert.equal(await page.innerText('#play'),'Play')
      assert.match(await page.innerText('#meshInfo'),/128 triangles/)
      await shot('coarse-crane')
    }
    if(label==='envelope'){
      assert.match(await page.innerText('#meshInfo'),/Adjusted to .*324 vertices/)
    }
    await page.locator('#stages button').last().click()
    assert.equal(await page.inputValue('#time'),String(120*folds))
    if(preset){
      if(label==='box')assert((await page.innerText('#meshInfo')).includes(boxWidth**2+' vertices'))
      assert.equal(await page.innerText('#play'),'Release')
      await page.click('#inspect')
      assert.match(await page.innerText('#stats'),/RMS edge change/)
      await shot('inspected')
      await page.click('#inspect')
      await seek(120*folds-24)
      await page.click('#play')
      await page.waitForFunction(()=>document.querySelector('#play').textContent==='Release')
      assert.equal(await page.inputValue('#time'),String(120*folds))
      await page.click('#play')
      await page.waitForFunction(()=>document.querySelector('#play').textContent==='Replay')
    }
    console.log(label,folds,'guided stages followed by release',message)
    if(!preset)await page.click('#return')
  }
  await page.click('#browse')
  assert.equal(await page.locator('#cards a').count(),10)
  assert(await page.evaluate(async()=>{
    const cards=[...document.querySelectorAll('#cards img')]
    await Promise.all(cards.map(img=>img.decode()))
    return cards.every(img=>img.naturalWidth>0)
  }))
  await shot('collection')
  await page.keyboard.press('Escape')
  await shot('origami')
  await checkSequence('kite',3)
  await release('preview')
  assert.equal(await page.inputValue('#angle'),'115')
  await page.click('#simulate')
  await page.click('#return')
  assert(await page.isEnabled('#apply'))
  await page.click('#play')
  await page.waitForFunction(()=>Number(document.querySelector('#time').value)>.1)
  await page.click('#play')
  await page.click('#next')
  assert.equal(await page.inputValue('#time'),'1')
  await page.click('#prev')
  assert.equal(await page.inputValue('#time'),'0')
  await page.click('#edit')
  assert.equal(await page.inputValue('#angle'),'115')
  for(const pattern of ['kite','envelope']){
    await page.selectOption('#pattern',pattern)
    for(const _ of patterns[pattern]){
      await page.click('#apply')
      await page.waitForSelector('#undo:enabled')
    }
    assert.equal(await page.innerText('#step'),'Pattern complete')
    await shot(pattern)
    if(pattern==='envelope'){
      await page.selectOption('#resolution','21')
      await checkSequence(pattern,4)
      await page.selectOption('#resolution','0')
    }
    await release(pattern)
    assert.equal(await page.innerText('#step'),'Pattern complete')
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
  await seek(.5)
  await release('mountain')
  assert.equal(await page.inputValue('#time'),'0.5')
  assert.equal(await page.inputValue('#angle'),'90')
  assert.equal(await page.getAttribute('#mountain','aria-pressed'),'true')
  await page.click('#edit')
  assert.equal(await page.innerText('#count'),'1 FOLD')
  await checkSequence('free',1)
  await checkSequence('box',5)
  await checkSequence('crane',13)
  await page.selectOption('#pattern','free')
  await page.selectOption('#resolution','0')
  for(const angle of [110,168]){
    await page.selectOption('#pattern','test'+angle)
    await page.waitForFunction(()=>document.querySelector('#stats').textContent.length>0,null,{timeout:20000})
    await seek(180)
    const text=await page.innerText('#stats')
    console.log(text)
    const [height,hits]=text.match(/[0-9]+/g).map(Number)
    assert(height>60&&height<170)
    if(angle===168)assert(hits>0)
    await shot('physics'+angle)
    await page.click('#prev')
    assert.equal(await page.inputValue('#time'),'179')
  }
  await page.setViewportSize({width:390,height:844})
  await page.selectOption('#pattern','kite')
  await page.click('#top')
  await shot('bench-mobile')
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.click('#browse')
  await shot('collection-mobile')
  assert(await page.locator('#collection').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await page.click('#cards a[href="?pattern=miura"]')
  await page.waitForSelector('#stages button')
  assert.equal(await page.getAttribute('#time','max'),'540')
  await page.click('header a')
  await page.waitForSelector('#scenes a')
  assert.deepEqual(errors,[])
  console.log('Origami checks passed',root)
}finally{await browser.close();await app?.close()}
