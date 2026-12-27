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
## Stage 3 - timer, Assisted/Manual, best times, ghost, menus
## Stage 4 - town detail, locals, lighting, full sound
