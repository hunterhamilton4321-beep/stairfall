# Lessons

- **Test handling with a rider that uses keys like a person** (on/off, 0.2 s late), not a smooth analogue bot. The smooth bot finished everything while the first real player found it far too twitchy, too slow and with no use for the brakes.
- **Turning sensitivity down alone breaks cornering.** The bike has to share the work: it follows most of the bend by itself and straightens on release, and speed (so braking) decides whether you make it.
- **Player's default mode must show the core skill.** Assisted as the default hid the brakes completely.

- Half-size screen passes: sample points land exactly between depth pixels, and rounding makes stripes. Snap to a pixel centre first (post.js, contact shading).
- Before tuning detail distances, list who actually uses the triangles; the "light" distant houses were the biggest cost, not the detailed near ones.
- Generated models: check that faces point outwards. The bike and gloves were inside-out from stage 1 and only a Retina close-up showed it. `kit.py` now turns tubes and lathes itself; look at close-ups, not just whole-screen shots.
- A clean test browser hides update bugs. Every publish must also pass `node tests/update.mjs <last published dist> dist` (a returning player with a warm cache). Load game files only through `file()` in `src/files.js`, which fingerprints the address.
