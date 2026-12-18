# Origami bench

[Open the bench](https://manthrax.github.io/nedo-webgpu/origami/)

Select Kite base or Envelope and use the angle slider to preview the highlighted flap. Complete fold flattens it and advances to the next crease. Choose Free fold to start from a square. Drag on the map from a point on the sheet to where it should land. Drawing over a guided pattern switches to free folding while keeping the completed folds. Changing the pattern in the dropdown starts a new sheet.

The dashed line bisects the two points. The orange side rotates above the sheet for valley folds and below it for mountain folds. Orbit the 3D preview to inspect either side. Undo restores the flat stack before the last fold.

## Scope

This is a geometric model with rigid panels. It runs without WebGPU or NeDO. All layers on one side of a straight crease move together. The model has no force solver, collision checks, permanent material deformation or selection of individual layers. Gaps between faces are for display only. A pattern can request a physically impossible fold. Reverse folds and the full crane sequence are outside this prototype.

## Extracting this project

- paper.js contains the geometry and guided sequences and has no dependencies.
- view.js uses Three.js with OrbitControls for WebGL rendering.
- main.js connects the UI to the fold history and preview.
- The Gallery link in index.html is the only navigation back to the parent site.

From the repository root, run `npx vite origami` to serve just the bench or `npx vite build origami --base=./ --outDir ../qa/standalone` for a standalone build.

To extract it, copy this folder, update the Gallery link, then run `npm init -y`, `npm install three@0.187.0`, `npm install -D vite@8.4.4` and `npx vite` in the copy. Include the Three.js MIT license when distributing a build.

Run `npm run build` and `node scripts/origami-check.js` from the parent repository to check the geometry and browser interactions using Chrome.
