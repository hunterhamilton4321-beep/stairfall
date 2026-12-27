# Stairfall

First-person downhill bike racing. Three.js + Vite, published with GitHub Pages. Stop after each stage for feedback.

## Stage 1 - bike handling on a test slope
- [x] track + physics (120 Hz, pure JS) with numeric tests
- [x] generated textures (tools/textures.py)
- [x] Blender-built bike, gloves, houses (tools/blender/*.py)
- [x] test slope: S-bend, stairs, ramp + 6 m gap, tight corner
- [x] baked bounce light, sunset sky, sea, post
- [x] camera feel, wind + landing sound, crash, R / Esc / C
- [x] headless checks: real keys, screenshots, fps at Retina size
- [x] published on GitHub Pages
- [ ] feedback

## Stage 2 - full course (~500 m, shortcuts, 2-3 gaps)
- [x] course layout, branching shortcuts, speed-planning test rider
- [x] walls with automatic openings, packed house rows, harbour quay
- [x] corner boards, signs, bunting, laundry, planting, near/far house detail
- [x] tests: holes, blocked lanes, 400 messy rides; pictures of every section; fps
- [x] published
- [ ] feedback (stages 1 and 2)

Notes: after changing the course run `npm run light`. tests/level.test.mjs caught walls being dropped when their length was not a multiple of 0.25 m.
## Stage 3 - timer, modes, ghost, menus
- [x] clock starts on the first push of the pedal; splits at 121, 238, 398.5 m
- [x] Assisted (brakes only, never steers) and Manual, separate records and ghosts
- [x] records tied to a hash of course + handling, so retuning starts them fresh
- [x] ghost from a 20 Hz tape, rider modelled in tools/blender/rider.py
- [x] title, pause and results screens; keyboard and mouse
- [x] published
- [ ] feedback (stages 1 to 3)

Notes: frame cost swings between 8 and 16 ms on battery for every build, old and new. Compare builds with tests/ab.mjs, alternating, before blaming a change.

## Stage 4 - town detail, locals, lighting, full sound

## Handling round 1 (first play feedback: too twitchy, too slow, brakes pointless)
- [x] key-like test rider (src/keyrider.js, tests/keys.test.mjs)
- [x] taps move about a quarter as far; bike follows most of a bend and straightens on release
- [x] top speed 55 -> 84 km/h; never braking always crashes in Manual
- [x] Manual is the default; going straight at a fork takes the shortcut
- [x] lanes slightly wider; hillside no longer shows in front of houses
- [ ] feedback on the new handling

## Photo-real pass and less lag (done, awaiting feedback)
- [x] Photo-scanned stone, plaster, wood, grass and leaves; photographed sunset sky, also used for haze, reflections and the light bake
- [x] Natural film response, contact shading, softer motion blur, fuller creepers, sleeves run out of view
- [x] Temporal upsampling (draw at .67 size, no MSAA), town shadows redrawn only every 5 m, small sharp bike shadow, mini houses for the distant town
- [x] Review: tests 41/41; keys 11, modes 18, crash 4; no console errors. Alternating with the previous build, one frame takes 11.3 -> 7.5 ms (top), 9.9 -> 7.0 (middle), 8.6 -> 6.0 (lower town)
- [ ] Not tested: Safari, Firefox

## Reversed to the version before the photo-real pass (8e22a75), keeping only fingerprinted file addresses
- [ ] Waiting for the player's verdict. The photo-real version is in git history (last commit with it: the parent of this one).
