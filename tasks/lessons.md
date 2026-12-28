# Lessons

- **Test handling with a rider that uses keys like a person** (on/off, 0.2 s late), not a smooth analogue bot. The smooth bot finished everything while the first real player found it far too twitchy, too slow and with no use for the brakes.
- **Turning sensitivity down alone breaks cornering.** The bike has to share the work: it follows most of the bend by itself and straightens on release, and speed (so braking) decides whether you make it.
- **Player's default mode must show the core skill.** Assisted as the default hid the brakes completely.

- Half-size screen passes: sample points land exactly between depth pixels, and rounding makes stripes. Snap to a pixel centre first (post.js, contact shading).
- Before tuning detail distances, list who actually uses the triangles; the "light" distant houses were the biggest cost, not the detailed near ones.
- Generated models: check that faces point outwards. The bike and gloves were inside-out from stage 1 and only a Retina close-up showed it. `kit.py` now turns tubes and lathes itself; look at close-ups, not just whole-screen shots.
- A clean test browser hides update bugs. Every publish must also pass `node tests/update.mjs <last published dist> dist` (a returning player with a warm cache). Load game files only through `file()` in `src/files.js`, which fingerprints the address.
- Speed: "way too slow" (stage 3) was answered with +50% top speed, which was too much: holding W left the ramps at 73 km/h and landed 17 m on, in the wall. Top speed is back to about 55 km/h with the calmer steering. Change speed in small steps, and run `node tests/ramps.mjs` to see what each ramp does to someone just holding W.
- Hidden help belongs in Assisted only. Road-following was added to both modes to make corners possible, and it read as "autoturning". Manual must do nothing the player did not ask for; `tests/keys.test.mjs` checks it.
- The driving in commit 8e22a75 is the approved one ("perfect driving before the graphics change"). The two retunes after it (slower top speed; no road-following in Manual) were both rejected. Do not touch physics, assist, camera or speed sound while doing other work. If driving "feels" different after a visual change, suspect the visuals (smaller cobbles, less blur, smoother frames look faster) and ask before changing the driving.
- The whole graphics update (17b39d8 to 1 before this) was reversed at the player's request: with it, even byte-identical driving code felt wrong. Bring visual changes back one at a time, each approved in play, never as one big swap.
- "Before" means the version the player last PLAYED, not the last one published. The driving retune (351348e) went live minutes before the graphics update, so the player met both at once; I kept "restoring" the retune. When someone says it was better before, line up publish times with their messages first. This supersedes the notes above calling 8e22a75 the approved driving: the reference is 4571ba5 (stage 3).
- Never ship a driving change and a visual change close together, and say plainly which one is live.
