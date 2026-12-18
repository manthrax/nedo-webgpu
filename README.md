# NeDO Physics Lab for WebGPU

Twelve interactive browser demos adapted from [Neural Deformable Optimizer](https://github.com/zhojyu/nedo) by Jingyu Zhou, Chenyang Zhou, Junjie Cao, Miles Macklin and Anka He Chen.

**[Open the gallery](https://manthrax.github.io/nedo-webgpu/)**  |  [Multilayer cloth](https://manthrax.github.io/nedo-webgpu/?scene=layers)  |  [Folded drop](https://manthrax.github.io/nedo-webgpu/?drop=fold)  |  [Elastic beam](https://manthrax.github.io/nedo-webgpu/?scene=beam)

[![Three layers of fabric draped over a sphere](public/preview.png)](https://manthrax.github.io/nedo-webgpu/?scene=layers)

This independent browser port runs the pretrained graph network, elastic gradients and contact solver locally in WebGPU. Three.js displays live geometry with WebGL2. Drag the sphere, pause the simulation or inspect individual contacts. No server-side inference is needed.

[Research project](https://zhoujingyu.com/nedo/)  |  [Paper](https://zhoujingyu.com/nedo.pdf)  |  [Upstream implementation](https://github.com/zhojyu/nedo)

## Run

Use Node 22.12+ or Node 24, and a hardware-accelerated WebGPU browser with WebGL2. Tested on Windows with Chrome.

```
npm ci
npm run dev
```

Open http://127.0.0.1:5174/ in Chrome or Edge. All presets use the same pretrained optimizer.

- Choose **Cloth over sphere** from the gallery. Drag the rounded center of the drape to move the sphere underneath. Drag outside it to orbit. Try **Sweep sphere** for continuous motion or **See through fabric** to inspect contact. Set friction near zero to make the cloth slip. The chart tracks the lowest vertex above the floor.
- **Layers** drops three differently sized sheets. Click **Top**, **Middle** or **Bottom** to show or hide individual sheets.
- **Beam** is available via the gallery or https://manthrax.github.io/nedo-webgpu/?scene=beam. Click **Apply impulse** to swing it sideways and inspect the tip displacement.

Scroll to zoom and use the upper-right control to reset the camera. Pause and single-step to inspect the mesh. Restart resets the simulation and retains your controls. Restore defaults resets the sliders.

`npm run build` creates a static site in `dist/`. Serve that directory over HTTPS or localhost. Opening index.html directly from disk will not work. No backend or Python environment is required to run the demo.

## More experiments

These browser adaptations use original procedural geometry and motion. Each link starts a live simulation with the same NeDO checkpoint. They illustrate the effects with simplified setups and have not been validated against the paper's trajectories.

| Demo | What to try |
| --- | --- |
| [Torsion ribbon](https://manthrax.github.io/nedo-webgpu/?scene=twist) | Watch the two clamps turn in opposite directions, then unwind them. |
| [Squishy ball](https://manthrax.github.io/nedo-webgpu/?scene=ball) | Throw the ball and watch it flatten and rebound. A vertical impulse supplements the elastic floor response. |
| [Porcelain recovery](https://manthrax.github.io/nedo-webgpu/?scene=teapot) | Flatten or crush the teapot and watch the silhouette recover. |
| [Scrambled teapot](https://manthrax.github.io/nedo-webgpu/?scene=teapot&start=scatter) | Inspect the randomized tetrahedral cage. A spring toward the rest pose guides recovery, and the surface follows the cage. |
| [Hanging beam](https://manthrax.github.io/nedo-webgpu/?scene=mass) | Change the density ratio between alternating bands from 1 to 100. |
| [Mannequin cape](https://manthrax.github.io/nedo-webgpu/?scene=cape) | Orbit the moving figure to see how the fabric hangs from the shoulders. |
| [Layered dance](https://manthrax.github.io/nedo-webgpu/?scene=dance) | Hide either skirt to inspect the other as the dancer turns. |
| [Shirt folding](https://manthrax.github.io/nedo-webgpu/?scene=robot) | Follow two grippers as they fold the hem toward the pinned shoulders. |

The mannequins use scripted poses and capsule collision shapes. The robot follows a scripted path with pinned grips. It demonstrates a single fold without autonomous grasp planning.

## Publishing

The [Pages workflow](.github/workflows/pages.yml) builds from the lockfile with Node 24 on every push to main and deploys only the contents of dist. For a fork, enable GitHub Actions in Settings > Pages and update the social metadata, links and preview URL in index.html. Vite emits relative asset paths for project sites.

## Three-sheet drape

Open [Layers](https://manthrax.github.io/nedo-webgpu/?scene=layers) to drop three separate meshes over the sphere. Try **Sweep sphere**, then hide the top sheet while the stack moves. You can still drag the sphere through the fabric. The view starts with a 21 by 21 grid on each sheet for interactive performance.

| Sheet | Side length | Initial rotation | Color |
| --- | ---: | ---: | --- |
| Top | 62 cm | -14 degrees | Vermilion |
| Middle | 78 cm | 25 degrees | Gold |
| Bottom | 94 cm | 0 degrees | Blue |

The sizes and angles expose each hem. The initial vertical gap is 12 mm. Each sheet has its own triangles, bending hinges, rest shape and mesh connectivity. They share the neural optimizer and contact search. The solver uses six separation passes per step on the default grid and eight on finer grids. Switching **Cloth collisions** restarts the scene and toggles both internal folds and contact between sheets. Sphere and floor contacts remain enabled.

The three colored buttons change visibility only. Hidden sheets continue to exert forces. The contact count and markers refer to vertices on visible sheets, including contacts with hidden sheets. The lowest-point graph and mesh totals always cover the entire stack.

| Per-sheet grid | Total vertices | Total triangles |
| --- | ---: | ---: |
| [21 by 21](https://manthrax.github.io/nedo-webgpu/?scene=layers&grid=21) | 1,323 | 2,400 |
| [31 by 31](https://manthrax.github.io/nedo-webgpu/?scene=layers&grid=31) | 2,883 | 5,400 |
| [41 by 41](https://manthrax.github.io/nedo-webgpu/?scene=layers&grid=41) | 5,043 | 9,600 |

The layered scene advances at most one step per displayed frame for responsiveness. At 60 FPS, a second of simulated motion takes at least two seconds of wall time.

## Comparing folds

Choose **Folded drop** or open https://manthrax.github.io/nedo-webgpu/?drop=fold to start with the sheet doubled over. **Self-collision** is enabled by default. Switching it restarts the drop from the selected shape so both runs begin with separated surfaces. **Contact points** highlights vertices involved in cloth-on-cloth contacts, including vertices hidden behind the visible surface. The number counts participating vertices, not unique pairs. **Flat drop** returns to the unfolded sheet.

Changing the resolution reloads the simulation with the current starting shape and self-collision setting. Other parameters return to their defaults.

| Grid | Vertices | Triangles | URL |
| --- | ---: | ---: | --- |
| 21 by 21 | 441 | 800 | [Coarse](https://manthrax.github.io/nedo-webgpu/?drop=fold&grid=21) |
| 31 by 31 | 961 | 1,800 | [Default](https://manthrax.github.io/nedo-webgpu/?drop=fold&grid=31) |
| 41 by 41 | 1,681 | 3,200 | [Fine](https://manthrax.github.io/nedo-webgpu/?drop=fold&grid=41) |

| Folded drop | Elastic beam |
| --- | --- |
| ![Contacts in folded cloth](docs/folded.png) | ![A cantilever after an impulse](docs/beam.png) |

## Scope

The cloth scene uses a single square sheet, a 0.235 m radius sphere and a horizontal floor. The geometry and timestep are adapted for browser interaction. src/cloth.js creates the triangle, hinge and neighbor lists. src/cloth.wgsl implements membrane stretching and area preservation, dihedral bending, analytic sphere and floor contact, and regularized friction. A final projection guards against penetration at vertices.

The browser-specific self-collision path in src/contact.wgsl builds bounding boxes and tests vertex/triangle and edge/edge pairs on the GPU. It excludes shared vertices. Closest-point weights and normals remain fixed during each time step. Contacts contribute normal and friction gradients to the neural solve. Three correction passes for a single sheet or six to eight for a stack reduce remaining overlap. The target separation is 7 mm.

Cloth simulations use discrete contact detection. The pair search scales quadratically and stores up to 48 candidate constraints per vertex within an 18 mm search distance. Fast motion or tightly packed folds can still cause intersections. The demo does not implement continuous collision detection.

The beam mesh has 153 nodes and 384 tetrahedra. The first nine nodes are fixed. The default stiffness bands alternate between 10 kPa and 1 MPa. The timestep is 1/120 s and the default solver budget is 15 iterations per step. The beam uses src/beam.wgsl for stable Neo-Hookean gradients and has no contacts.

The WGSL kernels in src/solver.wgsl compute damped prediction, feature normalization, message passing, direction and scale heads, and iterative state updates. src/gpu.js dispatches them using the converted FP32 checkpoint. Each render reads back vertex positions for Three.js WebGL2. The plots sample at render time. During sphere motion, the simulation advances one fixed step per displayed update. The clock shows simulated time, which can run slower than wall time on less capable devices. Extreme parameters or repeated impulses may require a restart.

## Measuring performance

On desktop, the number beside WebGPU live is the average wall time spent in the solver over at least 30 simulated steps. It includes command encoding and position readback, excludes rendering, and amortizes the work of a submission across its steps. The fixed simulation interval is still 8.33 ms. The scene can run slower than real time even when the display remains responsive.

Run `npm run bench` with Chrome installed to measure the solver alone. To compare two versions, put the previous source archive's `src` directory at `.bench-baseline/src` and run `npm run bench -- --compare`. Both solvers use the current checkpoint. The benchmark alternates their execution order in the same page, discards 24 warmup calls, and prints median, mean and 95th percentile times in milliseconds over 64 calls.

- `fold` uses one folded cloth step per submission with self-collision and 15 neural iterations.
- `noContact` disables cloth self-collision. The sphere and ground remain enabled.
- `contactOnly` uses zero gravity and zero neural iterations, batching 16 steps per readback. It includes prediction, pair search, separation passes and finalization on a nearly static sheet. It is a diagnostic workload, not a timing breakdown of the full simulation.

The optimized solver transposes the dense weights in memory once at startup so consecutive threads read consecutive floats. A single reduction computes gradient RMS per iteration for the entire mesh. At 31 and 41 vertices per side, the collision search rejects disjoint blocks of 16 primitives using current bounding boxes before testing individual pairs. The single 21 by 21 mesh uses direct tests. All stacked meshes use block rejection. This reduces the number of detailed checks while preserving the worst-case quadratic bound.

### Local paired run

Headless Chrome on an RTX 4090, measured against the NeDO-fold release. GPU load and submission overhead vary. Use the paired run for comparisons within a session.

| Folded mesh | Previous median | Optimized median | Optimized p95 |
| --- | ---: | ---: | ---: |
| 21 by 21 | 16.25 ms | 7.90 ms | 11.60 ms |
| 31 by 31 | 25.10 ms | 9.50 ms | 13.60 ms |
| 41 by 41 | 36.90 ms | 11.95 ms | 17.00 ms |

## Verification

Run `npm test` with Chrome installed. The test builds the site, starts isolated local Vite servers, checks the pinned beam nodes and compares every vertex against scripts/reference.json at steps 1, 4, 16 and 60 with a 2 mm maximum distance tolerance. It also exercises the controls, captures desktop and mobile screenshots, and checks the production build.

scripts/cloth-check.js uses the 21 by 21 mesh and runs 630 steps of falling, lateral motion and a sweep. It measures the closest point on each triangle to the sphere at every step, checks for ground penetration and verifies that friction carries the center of the sheet. It also exercises dragging and transparency. These checks cover default settings and do not compare the cloth against an upstream trajectory.

scripts/fold-check.js runs the folded drop at all three resolutions. An independent CPU segment/triangle intersection test checks every one of the first 120 steps with self-collision enabled and samples every 15th step with it disabled as a control. This checks discrete frames and does not detect coplanar overlap or intersections between frames. The test also operates the resolution selector, drop controls and contact overlay.

scripts/layers-check.js independently checks for nonincident edge/triangle intersections within and between sheets using CPU spatial bins. It checks all 480 steps of a drop and full sweep on the default mesh, and every sixth step of a 240-step drop and partial sweep at each higher resolution. It also checks center ordering, ground and sphere clearance, visibility controls and the mobile layout. These tests cannot exclude intersections between samples.

The beam fixture uses the upstream PyTorch LearnedOptimizer and an independent PyTorch implementation of the beam physics with the exported mesh. It does not use the upstream Warp/Triton runner. Expect numerical differences from reduction order, approximate GELU and floating-point behavior. This short comparison does not establish long-term equivalence.

Run `node scripts/gallery-check.js --live` to check every deployed gallery link in Chrome. To regenerate the thumbnails locally, run `npm run build` followed by `node scripts/gallery.js`, then rebuild to include the new images.

## Regenerate assets

With NumPy and PyTorch installed, place the upstream repository at `upstream/` at commit `7fdfb8c074c44d8257089f992e37cb431ed58933`. Run `python scripts/export.py` followed by `python scripts/reference.py` from the project root.

The WGSL implementation adapts NeDO's network, solver and tetrahedral energy equations for this beam. public/nedo.bin is the repacked 2026-12-05.pt checkpoint. See [NeDO's Apache 2.0 license](public/NeDO-LICENSE.txt). Three.js is distributed under the MIT license.
