// Duskline GP — hand-in program for the make.fun racing bounty.
//
// The entry itself is the static site under game/: open game/index.html in a
// desktop browser and it plays with no network access. This program's only
// job is the hand-in. It stages game/ and screenshots/ into the output
// directory and asks the vendored library (vendor/makefun-game.ts) to write
// dossier.json over exactly those staged files, so the dossier the judge
// reads is built from the bytes that ship.
//
// Run it locally the same way the grader does:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// With MAKEFUN_OUTPUT_DIR unset the output directory is /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own ceilings, passed down so a local run fails on the same
// entries the gate would refuse: 4 screenshots of at most 256 KiB, at most
// 993 entries and 48 MiB below game/, no game/ path over 1,000 bytes, and
// the dossier's source text capped at 160 KiB.
const gateCaps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

function stageTree(name: string): void {
  const from = path.join(repoDir, name);
  if (!existsSync(from)) return;
  cpSync(from, path.join(outDir, name), { recursive: true });
}

mkdirSync(outDir, { recursive: true });
stageTree('game');
stageTree('screenshots');

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, gateCaps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: the gate would refuse this entry — ${err.message}`);
  process.exit(1);
}

writeFileSync(path.join(outDir, 'dossier.json'), dossier);
console.log(`main.ts: dossier.json written to ${outDir} (${dossier.length} bytes)`);
