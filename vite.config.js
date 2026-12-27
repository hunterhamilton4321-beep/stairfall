import { defineConfig } from 'vite'; import { createHash } from 'node:crypto'; import { readdirSync, readFileSync } from 'node:fs';
// A fingerprint of every file in public/assets. It goes in the file's address, so a browser never pairs new code with an old copy.
const root = 'public/assets/', prints = Object.fromEntries(readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const p = `${f.parentPath}/${f.name}`.replace(/\/+/g, '/'); return [p.slice(root.length), createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 10)]; }));
export default defineConfig({ base: './', define: { __PRINTS__: JSON.stringify(prints) }, build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
