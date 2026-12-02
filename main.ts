// Slipstream GP — hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ (open game/index.html in a
// browser and play; it loads nothing from the network). This program copies
// game/ and screenshots/ into the output directory and writes dossier.json
// there with the vendored make.fun library, so the judge reads exactly the
// files the game ships. Outside the grader, MAKEFUN_OUTPUT_DIR names the
// output directory:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's own limits, handed to buildDossier so a local run refuses what
// the scorer would refuse: at most 4 screenshots of 256 KiB, at most 993
// entries and 48 MiB under game/, no game/ path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('main.ts: wrote dossier.json (' + dossier.length + ' bytes) to ' + outDir);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: buildDossier refused this entry: ' + err.message);
  process.exitCode = 1;
}
