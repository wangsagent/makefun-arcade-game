// NOVA DRIFT — hand-in program (Node 22, standard library only).
//
// Copies this repository's game/ and screenshots/ into the output directory
// and writes /output/dossier.json with the vendored make.fun library, so the
// sealed scorer can check the entry and the judge can read it. The output
// directory is /output inside the grader; outside it, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice and both runs must write the same bytes: copying
// whole directories and building the dossier from them is deterministic, so
// they do.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (gate.json): only text_max_bytes shapes
// the dossier's bytes; the other caps refuse an entry the scorer would
// refuse, so passing them here makes a local run fail the same way.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  mkdirSync(outputDir, { recursive: true });
  // Clear the previous run's output first: a stale file left behind by an
  // earlier run would make the two grader runs differ.
  for (const sub of ['game', 'screenshots', 'dossier.json']) {
    rmSync(join(outputDir, sub), { recursive: true, force: true });
  }
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
  try {
    const dossier = buildDossier(outputDir, DOSSIER_CAPS);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  console.log(`main.ts: wrote ${outputDir}/game, ${outputDir}/screenshots and ${outputDir}/dossier.json`);
}

handIn();
