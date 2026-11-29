// TUMBLEYARD — make.fun entry build script.
// Copies game/ and screenshots/ file-by-file (sorted, deterministic) into
// the output directory and writes dossier.json. It never deletes the output
// directory itself and never copies from /bot: the grader cannot delete
// /output, so deleting it here would fail the run with EPERM.
import { mkdirSync, readdirSync, copyFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(out, { recursive: true });

function copyTree(srcDir, destDir) {
  mkdirSync(destDir, { recursive: true });
  const entries = readdirSync(srcDir).sort();
  for (const name of entries) {
    const src = join(srcDir, name);
    const dest = join(destDir, name);
    const st = statSync(src);
    if (st.isDirectory()) copyTree(src, dest);
    else if (st.isFile()) copyFileSync(src, dest);
  }
}

copyTree(new URL('./game', import.meta.url).pathname, join(out, 'game'));
copyTree(new URL('./screenshots', import.meta.url).pathname, join(out, 'screenshots'));

writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
console.log('Built dossier into', out);
