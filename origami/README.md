# Origami bench

[Open the bench](https://manthrax.github.io/nedo-webgpu/origami/)

Select Kite base or Envelope and use the angle slider to preview the highlighted flap. Complete fold flattens it and advances to the next crease. Choose Free fold to start from a square. Drag on the map from a point on the sheet to where it should land. Drawing over a guided pattern switches to free folding while keeping the completed folds. Changing the pattern in the dropdown starts a new sheet.

The dashed line bisects the two points. The orange side rotates above the sheet for valley folds and below it for mountain folds. Orbit the 3D preview to inspect either side. NeDO uses Y up. The preview maps its coordinates to (x, -z, y) so that Z is up. Undo restores the flat stack before the last fold.

## Origami gallery

[Browse all ten models](https://manthrax.github.io/nedo-webgpu/origami/?pattern=gallery) or click **Browse origami** beside the pattern selector. The previews show the held poses from the default WebGPU simulations. Each card opens a shareable link. Choose **Mesh** to inspect edge deformation, then **Release** to watch the guides switch off.

Alongside the crane and corner box, eight three-stage studies explore the silhouette of a paper airplane, butterfly, sailboat, frog, waterbomb and lotus, plus Miura-ori and a Kresling cylinder. They use prescribed shapes that can stretch the sheet substantially. The frog has no jumping actuator, the waterbomb has no internal pressure and the cylinder has an open seam. The eight studies use extra damping for the first 0.1 seconds of release to reduce recoil. Use Auto for the tested paths. Other resolutions may stop early when the crossing check detects a problem.

The three-stage guides live in models.js. Each pose receives the original square coordinates and three successive fold amounts. The sequence runner maps the resulting surface to NeDO coordinates and evolves the connected sheet through the entire recording.

## Playback

Play the entire guided sequence, or complete free folds to record a custom sequence. Scrub or step between creases. Back to editing restores your work. The speed menu adjusts playback without changing simulation steps.

## Mesh resolution

Use **Mesh resolution** to select Auto or 9, 13, 17, 21 or 25 vertices per side. The paper stays 30 cm wide. Auto preserves the original per-pattern grid choices. The setting applies to NeDO sequences and releases, including the crane and tent presets. The geometric editor is unchanged.

All ten gallery models also offer 33, 41, 49, 61 and 81 vertices per side. The [81 by 81 crane](https://manthrax.github.io/nedo-webgpu/origami/?pattern=crane&grid=81) has 12,800 triangles and uses about 174 MiB for the recording alone. Allow a minute or more depending on hardware. Above 25, the solver scales the contact gap and search radius in proportion to the grid spacing and increases guide strength with the inverse square of that spacing. These are experimental settings. At 81 the contact gap is 0.75 mm.

Changing resolution reruns an active simulation. Pause first to compare the same frame across grids. The readout reports the actual grid, vertex and triangle counts. If a folded mesh intersects itself, the bench may try nearby sizes and display **Adjusted to**. Finer sampling costs more and can change crease alignment, contact and stiffness. It does not guarantee more accurate physics.

Use the grid query parameter to share a starting resolution, for example [the paper crane on a 21 by 21 grid](https://manthrax.github.io/nedo-webgpu/origami/?pattern=crane&grid=21).

## Simulate your folds

In a WebGPU browser, choose **Simulate sequence** to start with a flat sheet. Kite base and Envelope run all their guided steps. Free fold runs your recorded folds and includes a pending crease at the current angle. The bench shows samples during computation, then plays the recording. Click a stage to jump to its first frame or use the step buttons to inspect individual frames.

NeDO carries positions and velocities across the sequence. Every second of simulated folding has 120 steps. Each step updates preferred hinge angles and applies spring forces toward a prescribed shape at every vertex. These forces guide the fold without pinning vertices. Gravity, elastic forces and discrete self-contact act throughout. The guides switch off for the last 1.5 seconds, leaving the final preferred angles in place. This tests a specified fold path and does not plan one.

## Paper crane

[Run the crane](https://manthrax.github.io/nedo-webgpu/origami/?pattern=crane). The first six stages form a square base. The next seven lift two petals, open the body, raise the tail and neck, turn the beak and spread the wings. Click **Finished crane** to jump to the held pose. Playback pauses there automatically. **Release** removes all guide forces for the final 1.5 seconds. Expect sagging or loss of shape.

The solver uses one connected sheet throughout. The later steps approximate the folded silhouette with moving guide points on the same triangles. They allow significant stretching and compression instead of resolving the exact layer rearrangements of a traditional reverse fold. This is a visual experiment, not a validated paper folding method.

Use **Mesh** to see triangles and self-contact markers. The RMS edge change measures how far simulated edge lengths deviate from their original flat lengths. The finished 13 by 13 mesh measured about 20% in a local test. Individual edges can change more. The crossing check does not test whether the material could be folded this way without stretching.

## Corner box

[Fold the corner box](https://manthrax.github.io/nedo-webgpu/origami/?pattern=box). The center of the sheet forms a square floor. All four walls rise together while the corners fold along their diagonals. Four more stages wrap the triangular flaps around the outside. Click **Finished box**, then **Release** to watch how the walls respond.

To design a new preset, start with the original sheet coordinates of each hinge and tip. In src/box.js the distance from a point to the quarter lines determines whether it lies on the floor, a wall or a corner. The two triangles at each corner share a moving tip. Compute its position from the wall edges, then rotate the flap around the corner. Return the points in the original grid order for every stage. The shared sequence runner converts them into guide forces and preferred hinge angles. Check edge change with **Mesh** and watch the release to see where the design relies on guidance.

## Release a single pose

Choose **Release pose** in a WebGPU browser. The bench releases the current shape under gravity with no pins. This includes the angle slider preview, even before you complete the fold. During playback, the shape comes from the current timeline position instead. Try the initial kite at 115 degrees, then compare it with the completed kite.

The simulation records up to 1.5 seconds on your device. Scrub through the release to compare peak height above the floor and the number of vertices in self-contact. Use **Back to folds** to cancel or return to your original editor or playback position. Switching patterns starts a new sheet.

The release samples a 30 cm square on a connected grid. Each point follows the fold sequence in material coordinates. Triangles approximate the creases and the starting hinge angles become preferred angles for the simulation. Bends have a finite allowance and the solver targets 2.5 mm between contacting faces. This can change the shape, especially for narrow folds. The editor itself remains geometric. Only Simulate sequence tests the path to the released shape.

A separate CPU check looks for edge/triangle crossings at each frame. The bench tries alternative grid resolutions for early intersections. If a crossing persists, it rejects the release or truncates the recording before the crossing. Small details, coplanar overlap and crossings between frames can escape detection. The results are experimental and do not establish long-term stability.

## NeDO experiments

In the parent project, choose Tent release or Tight fold. Each run records 1.5 seconds of unpinned motion locally on WebGPU. Step buttons advance by one 1/120 s frame. The two trials start with a 30 cm sheet already folded to 110 or 168 degrees. Creases use a signed rest angle and panels resist bending. Gravity, floor friction and discrete self-contact act during release. Dots count vertices near active self-contact constraints, not intersections.

These two presets use a 7 mm contact separation. They do not establish long-term stability or model the thickness of real paper. Run `node scripts/paper-check.js` to check nonincident edge/triangle crossings at each recorded frame. This misses coplanar overlap and crossings between frames.

## Geometric editor

The guided and free folds use a geometric model with rigid panels. It runs without WebGPU or NeDO. All layers on one side of a straight crease move together. The editor does not run a force solver or check collisions while you fold. Gaps between faces are for display only. A pattern can request a physically impossible fold. The gallery models run separately from this editor.

## Extracting this project

- paper.js contains the geometry and guided sequences and has no dependencies.
- view.js uses Three.js with OrbitControls for WebGL rendering.
- main.js connects the UI to the fold history and preview. player.js manages playback. The parent supplies the optional src/paper-test.js and src/paper-sequence.js adapters. Copying only this folder leaves the geometric editor and timeline.
- The Gallery link in index.html is the only navigation back to the parent site.

From the repository root, run `npx vite origami` to serve just the bench or `npx vite build origami --base=./ --outDir ../qa/standalone` for a standalone build.

To extract it, copy this folder, update the Gallery link, then run `npm init -y`, `npm install three@0.187.0`, `npm install -D vite@8.4.4` and `npx vite` in the copy. Include the Three.js MIT license when distributing a build.

Run `npm run build` and `node scripts/origami-check.js` from the parent repository to check the geometry and browser interactions using Chrome.
