import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const live=process.argv.includes('--live')
const app=live?null:await preview({base:'/nedo-webgpu/',preview:{host:'127.0.0.1',port:5198}})
const base=live?'https://manthrax.github.io/nedo-webgpu/':app.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  await mkdir('qa',{recursive:true})
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const shot=name=>page.screenshot({path:'qa/'+name+'.jpg',quality:85})
  const wait=t=>page.waitForFunction(t=>parseFloat(document.querySelector('#clock').textContent)>=t,t,{timeout:20000})
  await page.goto(base)
  await page.locator('#scenes a').first().waitFor({state:'visible'})
  assert.equal(await page.locator('canvas').count(),0)
  assert.equal(await page.locator('#browse').isVisible(),false)
  await page.waitForFunction(()=>Array.from(document.images).every(x=>x.naturalWidth>0))
  await shot('gallery')
  const links=await page.locator('#scenes a').evaluateAll(items=>items.map(a=>a.href))
  assert.equal(links.length,12)
  for(const url of links){
    const kind=new URL(url).searchParams.get('scene')||'fold'
    await page.goto(url)
    await wait(.12)
    assert.equal(await page.locator('nav a,nav button').count(),1)
    assert(await page.locator('#browse').isVisible())
    await page.click('#home')
    if(kind==='ball'){
      await page.waitForFunction(()=>parseFloat(document.querySelector('#deflection').textContent)<150)
      await page.waitForFunction(()=>parseFloat(document.querySelector('#deflection').textContent)>190,null,{timeout:3500})
      await page.click('#choices button')
      await wait(.42)
      await page.click('#kick')
    }
    if(kind==='teapot'){
      await page.getByText('Scramble',{exact:true}).click()
      assert(parseFloat(await page.innerText('#deflection'))>200)
      await page.click('#kick')
      await wait(.6)
      assert(parseFloat(await page.innerText('#deflection'))<5)
    }
    if(kind==='robot'){
      await wait(1.4)
      assert(parseFloat(await page.innerText('#deflection'))>250)
      await shot('robot-mid')
      await wait(3)
      assert(parseFloat(await page.innerText('#deflection'))<25)
    }
    if(kind==='twist'){
      await wait(1)
      await page.click('#kick')
      await wait(1.7)
      assert(parseFloat(await page.innerText('#deflection'))<70)
    }
    if(kind==='dance'||kind==='cape'){
      await wait(.8)
      if(kind==='dance'){await page.click('#upper');await page.click('#upper')}
      await page.click('#kick')
      assert.equal(await page.innerText('#kick'),'Resume motion')
    }
    await shot(kind)
    console.log(kind,await page.innerText('#deflection'))
    assert.deepEqual(errors,[])
  }
  await page.setViewportSize({width:390,height:844})
  await page.goto(base+'?scene=teapot&start=scatter')
  await wait(.57)
  await shot('mobile')
  await page.click('#browse')
  await shot('gallery-mobile')
  assert.deepEqual(errors,[])
}finally{await browser.close();await app?.close()}
