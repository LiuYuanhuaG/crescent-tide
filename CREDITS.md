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
All scene geometry and sound used here are procedural.

The sardine, mackerel, and bream geometry, scale patterns, swimming deformation,
instance motion vectors, and habitat simulation in `src/crescent/Fish*.js` are
original additions for this build. They do not use upstream fishing/reef code,
downloaded fish models, photographs, or textures. No additional asset license is required.

The first-person locomotion controller in `src/crescent/Player.js`, first-person
arms, carried surfboard, pier ramp, inventory controls, and associated tests are
original additions. They reuse this build's procedural meshes and existing renderer.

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
