# Sources and Licenses

## Tidewater

The rendering engine and ocean, atmosphere, and postprocessing modules originate from
https://github.com/dgreenheck/tidewater

Source revision: `4811ba48d795197de5621985f404e765c0b7c0ef`.

Copyright (c) 2026 DRG Software Solutions LLC.
MIT license. The complete original copyright notice and license are preserved in `LICENSE`.

This build adds the code in `src/crescent/`, `server.mjs`, the Chinese interface, and race tests.
It modifies `src/post/AntiAlias.js` to disable loading the unused SMAA image tables.
It uses the upstream native WebGPU engine, whose math/scene/geometry API is Three.js-compatible.

The upstream fishing game, scanned models, character avatars, whale, public audio, fonts,
cloud noise files, and SMAA images are not included or loaded by this game.
The first-person character and coastal vegetation use the assets documented below.

The sardine, mackerel, and bream geometry, scale patterns, swimming deformation,
instance motion vectors, and habitat simulation in `src/crescent/Fish*.js` are
original additions for this build. They do not use upstream fishing/reef code,
downloaded fish models, photographs, or textures. No additional asset license is required.
The shrimp, crab, octopus and sea urchin meshes in `src/crescent/Invertebrates.js`
and their journal illustrations in `src/crescent/FishingUI.js` are original procedural artwork.

The first-person locomotion controller in `src/crescent/Player.js`, carried
surfboard, pier ramp, inventory controls, and associated tests are original additions.

## First-person surfer

`assets/character/surfer.glb` is adapted from the MakeHuman Community
[HM08 base mesh](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj).
The source file explicitly identifies its September 2020 release under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) and credits
Data Collection AB, Joel Palmius and Jonas Hauquier. The original OBJ is linked above.

The game uses separate first-person arm and body meshes, adapted proportions,
custom skin weights, wetsuit materials and procedural poses. The GLB contains
no full head or animation clips; `src/crescent/Character.js` drives the joints.

## Coastal vegetation

The local WebP textures in `assets/vegetation/` are custom projections of these
[Poly Haven CC0 assets](https://polyhaven.com/license), using their geometry,
diffuse maps and alpha masks. They were combined, shaded, cropped and compressed
for the game's instanced grass, shrubs and tree crowns.

- `grass.webp`: [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) by Rico Cilliers.
- `shrub.webp`: [Shrub 04](https://polyhaven.com/a/shrub_04) by Rico Cilliers.
- `tree.webp`: [Island Tree 02](https://polyhaven.com/a/island_tree_02) by Rob Tuytel and Rico Cilliers.

## Lucide

The subset in `vendor/lucide/` is Lucide v1.8.0, ISC license.
The complete license is in `vendor/lucide/LICENSE`.
The backpack icon was additionally adapted from the upstream Lucide
`icons/backpack.svg` on 2026-12-17 under the same ISC license.

## Published Techniques

- Tessendorf, *Simulating Ocean Water* (2001).
- Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020).
- Evan Wallace, rasterized water caustics.
- Cox and Munk, ocean surface slope statistics (1954).
- Gordon, multiple-scattering reflectance approximation.
- AMD FidelityFX, RCAS sharpening.
- Jimenez et al., GTAO / postprocessing techniques.

The supplied Chinese technical specification also credits Thuerey et al. (2007) for
breaking-wave lip concepts.
