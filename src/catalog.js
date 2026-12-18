export const catalog=[
  ['cloth','Cloth over sphere','Drag a sphere under a woven sheet and change its friction.'],
  ['fold','Folded drop','Inspect the contacts between two halves of one sheet.'],
  ['layers','Three-sheet drape','Peel back colored layers as they slide across each other.'],
  ['twist','Torsion ribbon','Counter-rotate two clamps and watch a ribbon buckle.'],
  ['ball','Squishy ball','Grab, throw or squash an elastic ball on the floor.'],
  ['teapot','Porcelain recovery','Flatten, crush or scatter the nodes of a teapot cage.'],
  ['scatter','Scrambled teapot','Recover a recognizable shape from a randomized cage.'],
  ['mass','Hanging beam','Swing a beam with alternating light and heavy bands.'],
  ['beam','Cantilever beam','Compare bending across a 100-fold difference in stiffness.'],
  ['cape','Mannequin cape','Orbit a moving mannequin wearing a shoulder-pinned cape.'],
  ['dance','Layered dance','Follow two flared skirts as a mannequin turns and steps.'],
  ['robot','Shirt folding','Two animated grippers lift a shirt hem toward the shoulders.']
]
export const param=new URLSearchParams(location.search)
export const kind=param.get('scene')==='scatter'?'teapot':param.get('scene')||'cloth'
export const experiment=catalog.slice(3).some(([id])=>id===kind)&&kind!=='beam'
