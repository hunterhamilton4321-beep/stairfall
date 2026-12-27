import test from 'node:test'; import assert from 'node:assert/strict'; import { createAdapt } from '../src/adapt.js';
const run = (a, n, cost) => { for (let i = 0; i < n; i++) a.frame(cost(a.scale)); };
test('a slow graphics chip gets a lower resolution and becomes smooth', () => { const a = createAdapt(() => {}), c = (s) => Math.max(8.3, 27 * s * s); run(a, 1500, c); assert.ok(!a.capped && a.scale < .9 && c(a.scale) < 19, `${a.scale}`); });
test('the same on a 60 Hz screen, where frames only come in whole steps', () => { const a = createAdapt(() => {}), c = (s) => Math.ceil(24 * s * s / 16.7) * 16.7; run(a, 1500, c); assert.ok(!a.capped && c(a.scale) < 17, `${a.scale}`); });
test('a 30 fps cap keeps full sharpness', () => { const a = createAdapt(() => {}); run(a, 1500, () => 33.3); assert.ok(a.capped); assert.equal(a.scale, 1); });
test('when the cap lifts it starts watching again', () => { const a = createAdapt(() => {}); run(a, 1500, () => 33.3); run(a, 400, () => 8.3); assert.ok(!a.capped); assert.equal(a.scale, 1); });
test('a fast machine is left alone', () => { let n = 0; const a = createAdapt(() => n++); run(a, 2000, () => 8.3); assert.equal(n, 0); });
