// Lowers the resolution when frames run slow and restores it when there is room. If lowering it does not help (a laptop on low battery is often held at 30 frames a second), it goes back to full sharpness and leaves it there.
export function createAdapt(apply) {
  let slow = 0, frames = 0, scale = 1, steps = 0, first = 0, capped = 0;
  const set = (v) => { scale = v; apply(v); };
  return { get scale() { return scale; }, get capped() { return capped > 0; }, frame(ms) {
    if (ms > 100) return; slow += (ms - slow) * .05; if (++frames < 60) return;
    if (capped) { if (slow < capped * .8 || slow > capped * 1.3) { capped = steps = 0; frames = 0; } return; }
    if (slow > 18.8) { if (!steps) first = slow; if (steps >= 3 && slow > first * .93) { capped = slow; set(1); frames = -60; return; } if (scale > .5) { steps++; set(Math.max(.5, scale * .87)); frames = 0; } }
    else { steps = 0; if (slow < 11 && scale < 1) { set(Math.min(1, scale * 1.08)); frames = -120; } } } };
}
