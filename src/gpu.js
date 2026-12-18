import source from './solver.wgsl?raw'
import offsets from './offsets.json'
import clothSource from './cloth.wgsl?raw'
import beamSource from './beam.wgsl?raw'
import contactSource from './contact.wgsl?raw'
import {sheet,origin,radius,layered} from './cloth.js'
import beam from './beam.json'

// Store each input channel's output weights contiguously. The 96 lanes of a
// workgroup can then read consecutive floats for every dense multiply.
function packWeights(weights){
  const packed=weights.slice()
  for(const [name,start] of Object.entries(offsets)){
    if(!name.endsWith('.weight'))continue
    const bias=offsets[name.replace('.weight','.bias')]
    if(name.includes('norm'))continue // LayerNorm
    const width=name==='input_encoder.0.weight'?9:name==='blocks.0.mlp.2.weight'?384:96
    const outputs=(bias-start)/width
    for(let i=0;i<width;i++)for(let k=0;k<outputs;k++)
      packed[start+i*outputs+k]=weights[start+k*width+i]
  }
  return packed
}

export async function createSolver(kind='beam',experiment=null) {
  const cloth=kind==='cloth'
  const model=experiment?.model??(cloth?sheet:beam)
  const mode=experiment?.mode??0
  const pinned=experiment?.pins??(cloth?0:9)
  const n=model.rest.length
  const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
  if(!adapter) throw Error('WebGPU unavailable. Use Chrome or Edge with hardware acceleration on localhost or HTTPS.')
  const device = await adapter.requestDevice()
  let failure
  device.lost.then(info=>failure=Error(info.message || 'GPU device lost'))
  device.onuncapturederror=e=>failure=e.error
  device.pushErrorScope('validation')
  const links=Array(3*n)
  model.graph.forEach((neighbors,i)=>{
    links[3*i]=links.length
    links[3*i+1]=links.push(...model.incident[i])
    links[3*i+2]=links.push(...neighbors)
  })
  const topology=links.length
  const faces=cloth?model.faces.length:0, edges=cloth?model.segments.length:0
  const vertexTiles=Math.ceil(n/16),faceTiles=Math.ceil(faces/16),edgeTiles=Math.ceil(edges/16)
  // For the 21x21 sheet, direct tests cost about as much as building tiles.
  const tiled=n>441
  const tileCount=tiled?vertexTiles+faceTiles+edgeTiles:0
  if(cloth){
    for(const [a,b,c] of model.faces)links.push(a,b,c)
    for(const [a,b] of model.segments)links.push(a,b)
  }
  // Specialize the hinge at compile time to keep legacy cloth arithmetic intact.
  const material=clothSource.replace(/\/\*(paper|flat)\*\/([\s\S]*?)\/\*end\*\//g,
    (_,kind,body)=>(kind==='paper')===(mode===8)?body:'')
  const density=experiment?.density??1
  const contacts=experiment?.thin?contactSource
    .replace('thickness=.007','thickness='+(.0025/density))
    .replace('search=.018','search='+(.009/density)):contactSource
  // Large paper grids exceed the uniform binding limit. Append their
  // target vectors to the topology buffer instead of adding a ninth
  // storage binding. Topology indices remain unchanged.
  const packedTargets=mode===8&&(n+32)*16>device.limits.maxUniformBufferBindingSize
  const offset=links.length
  const linkData=new Uint32Array(offset+(packedTargets?4*n:0))
  linkData.set(links)
  let code=source.trim()
    .replace('// MATERIAL',()=>cloth?material+'\n'+contacts:beamSource)
    .replaceAll('PAIR_GROUP_SIZE',tiled?'8':'16')
    .replace('USE_TILES',String(tiled))
    .replace('TOPOLOGY_OFFSET',topology+'u')
    .replace('FACE_COUNT',faces+'u').replace('EDGE_COUNT',edges+'u')
    .replace('NODE_COUNT',n+'u').replace('PIN_COUNT',pinned+'u')
    .replace('EXPERIMENT',mode+'u')
    .replace('CONTROL_COUNT',(mode&&!packedTargets?n:1)+'u')
    .replace(/\$([\w.]+)/g,(_,name)=>offsets[name]+'u')
  if(packedTargets){
    code=code.replaceAll('driver.targets[i]','readTarget(i)')+`
fn readTarget(i:u32)->vec4f{
  let j=${offset}u+4u*i;
  return bitcast<vec4f>(vec4u(links[j],links[j+1],links[j+2],links[j+3]));
}`
  }
  const module=device.createShaderModule({code})
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
  if(errors.length) throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'))
  const weights = new Float32Array(await (await fetch(experiment?.checkpoint??'./nedo.bin')).arrayBuffer())
  if(weights.length!==offsets['scale_head.2.bias']+3) throw Error('Invalid checkpoint size')
  const initial=new Float32Array(n*228)

  const U=GPUBufferUsage
  const buffer=(data,usage=U.STORAGE)=>{
    const b=device.createBuffer({size:data.byteLength,usage:usage|U.COPY_DST})
    device.queue.writeBuffer(b,0,data)
    return b
  }
  const size=n*16
  const buffers=[buffer(initial),buffer(packWeights(weights)),buffer(new Float32Array(model.elements.flat().concat(model.second??[]))),
    buffer(linkData),buffer(new Float32Array(4)),
    buffer(new Float32Array(n*4),U.STORAGE|U.COPY_SRC),buffer(new Float32Array(16),U.UNIFORM)]
  if(cloth){
    // Two aligned vec3s per box, one atomic count plus 48 aligned pairs per vertex.
    buffers.push(device.createBuffer({size:(n+faces+edges+tileCount)*32,usage:U.STORAGE}),
      device.createBuffer({size:n*(16+48*48),usage:U.STORAGE}))
  }
  // Only small grids store driver targets alongside the body proxies.
  // Keep an explicit uniform binding even for the base scenes.
  const drivers=new Float32Array(4*((mode?n:1)+32))
  const control=buffer(packedTargets?new Float32Array(4*33):drivers,U.UNIFORM)
  const read=device.createBuffer({size,usage:U.COPY_DST|U.MAP_READ})
  const bgLayout=device.createBindGroupLayout({entries:[...buffers.map((_,binding)=>({
    binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:['storage','read-only-storage','read-only-storage','read-only-storage','storage','storage','uniform','storage','storage'][binding]}
  })),{binding:9,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}}]})
  const group=device.createBindGroup({layout:bgLayout,entries:[...buffers.map((buffer,binding)=>({binding,resource:{buffer}})),{binding:9,resource:{buffer:control}}]})
  const layout=device.createPipelineLayout({bindGroupLayouts:[bgLayout]})
  const pipelines={}
  const stages=['predict','gradient','gradientRms','encode','blockNet','scaleNet','update','finish']
  if(cloth)stages.push('bounds','tileBounds','vertexFace','edgeEdge','separate','applySeparation')
  await Promise.all(stages.map(async entryPoint=>{
    pipelines[entryPoint]=await device.createComputePipelineAsync({layout,compute:{module,entryPoint}})
  }))
  const error=await device.popErrorScope()
  if(error) throw error
  function reset(positions=model.rest,velocity=null){
    initial.fill(0)
    if(velocity)velocity.forEach((v,i)=>initial.set(v,228*i+4))
    positions.forEach((x,i)=>initial.set(x,228*i))
    device.queue.writeBuffer(buffers[0],0,initial)
    device.queue.writeBuffer(buffers[4],0,new Float32Array(3).fill(Math.log(1e-4)))
  }
  reset()
  async function step({gravity=9.81,damping=cloth?1.6:8,ratio=cloth?1:100,kick=0,iterations=15,center=origin,motion=[0,0,0],friction=.6,selfCollision=cloth,targets=null,bodies=[],hinges=null}={},count=1){
    if(failure) throw failure
    if(hinges)device.queue.writeBuffer(buffers[2],model.elements.length*5*4,hinges)
    if(mode){
      drivers.fill(0)
      drivers.set(targets??model.rest.flatMap(x=>[...x,0]))
      drivers.set(bodies,n*4)
      if(packedTargets){
        device.queue.writeBuffer(buffers[3],offset*4,drivers,0,n*4)
        device.queue.writeBuffer(control,16,drivers,n*4,32*4)
      }else device.queue.writeBuffer(control,0,drivers)
    }
    device.queue.writeBuffer(buffers[6],0,new Float32Array([gravity,damping,ratio,kick,...center,friction,...motion,mode?bodies.length/8:radius,Number(selfCollision)]))
    const encoder=device.createCommandEncoder()
    const pass=encoder.beginComputePass()
    pass.setBindGroup(0,group)
    function run(name,groups=Math.ceil(n/64),rows=1){
      pass.setPipeline(pipelines[name])
      pass.dispatchWorkgroups(groups,rows)
    }
    for(let t=0;t<count;t++){
      run('predict')
      if(cloth&&selfCollision){
        run('bounds',Math.ceil((n+faces+edges)/64))
        if(tiled)run('tileBounds',Math.ceil(tileCount/64))
        run('vertexFace',vertexTiles,faceTiles)
        run('edgeEdge',edgeTiles,edgeTiles)
      }
      for(let k=0;k<iterations;k++){
        run('gradient')
        run('gradientRms',1)
        run('encode',n)
        run('blockNet',n)
        run('scaleNet',1)
        run('update')
      }
      if(cloth&&selfCollision)for(let iter=0;iter<(layered&&n>1323?8:layered||mode===6||mode===7?6:3);iter++){
        run('separate')
        run('applySeparation')
      }
      run('finish')
    }
    pass.end()
    encoder.copyBufferToBuffer(buffers[5],0,read,0,size)
    device.queue.submit([encoder.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const result=new Float32Array(read.getMappedRange().slice(0))
    read.unmap()
    if(failure) throw failure
    if(!result.every(x=>Number.isFinite(x)&&Math.abs(x)<3)) throw Error('Simulation diverged. Restart the scene.')
    return result
  }
  return {step,reset,dispose:()=>device.destroy(),adapter:adapter.info.description||adapter.info.vendor}
}
