// Embervale — packaging entrypoint.
//
// Copies the playable game and its screenshots into the output directory
// the platform hands us, then asks the vendored dossier builder to seal
// everything up as dossier.json next to them.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The entry root is wherever this file lives, regardless of the caller's cwd.
const here = dirname(fileURLToPath(import.meta.url));

// Platform caps for this entry: generous on game bytes, tight on text and
// screenshots so the dossier stays small enough to review at a glance.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string, outDir: string): void {
  cpSync(join(here, name), join(outDir, name), { recursive: true });
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  mkdirSync(outDir, { recursive: true });

  copyTree('game', outDir);
  copyTree('screenshots', outDir);

  const dossier = buildDossier(here, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  console.log(`Embervale ready: game, screenshots and dossier.json (${dossier.length} bytes) written to ${outDir}`);
}

try {
  main();
} catch (err) {
  if (err instanceof DossierError) {
    const limit = err.limit ? ` [limit: ${err.limit}]` : '';
    console.error(`Embervale packaging failed: ${err.message}${limit}`);
  } else {
    console.error('Embervale packaging failed:', err);
  }
  process.exitCode = 1;
}
