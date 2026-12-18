import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
const app=await createServer({server:{host:'127.0.0.1',port:5196}})
await app.listen()
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const open=async query=>{
    await page.goto(app.resolvedUrls.local[0]+query)
    await page.getByText('WebGPU live').waitFor({timeout:10000})
    await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.85)
  }
  await mkdir('docs',{recursive:true})
  await open('?drop=fold')
  await page.check('#markers')
  await page.click('#play')
  await page.screenshot({path:'docs/folded.png'})
  await open('?scene=beam')
  await page.click('#kick')
  await page.waitForTimeout(220)
  await page.screenshot({path:'docs/beam.png'})
  await page.setViewportSize({width:1200,height:630})
  await open('?scene=layers&grid=31')
  await page.click('#play')
  await page.addStyleTag({content:`
    header,aside,#home,footer,.hint,#visibility{display:none!important}
    main{display:block;height:630px}#view{height:100%;width:100%}
    #view canvas{transform:translate(290px,0);mask-image:linear-gradient(to right,transparent,black 33%)}
    .title{top:196px;left:65px}.title small{font-size:20px}
    h1{font-size:74px;line-height:1.1;letter-spacing:-3px;margin:16px 0 25px}
    .legend{display:flex!important;font:24px Consolas,monospace;color:#c3ccdb}
  `})
  await page.evaluate(()=>{
    document.querySelector('.title small').textContent='NEURAL DEFORMABLE OPTIMIZER'
    document.querySelector('h1').textContent='NeDO Physics Lab'
    const legend=document.querySelector('.legend')
    legend.hidden=false
    legend.textContent='WebGPU  ·  Three.js'
  })
  await page.mouse.move(830,312)
  await page.mouse.wheel(0,-660)
  await page.waitForTimeout(300)
  await writeFile('public/preview.png',await page.screenshot())
}finally{await browser.close();await app.close()}
