// DRIFTLINE GP — hand-in program (Node 22+). The game is the static
// site in game/: 3 circuits, 8 karts, 12 items, a 3-race cup, and one
// signature rule — drifting paints a glowing groove that boosts
// whoever rides it, painter or thief. Festival layer on top: 14
// badges, rival chatter, circuit air, bunting, best-lap ghost (G).
// This file validates the grader caps, copies game/ + screenshots/
// to the output dir, and writes dossier.json via the vendored helper.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Limits mirrored from the scoring side: dossier text budget, up to four
// screenshots of 256 KiB each, and the game/ tree ceilings.
const LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function auditEntry(): string[] {
  const faults: string[] = [];
  const gameRoot = join(here, 'game');
  if (!existsSync(join(gameRoot, 'index.html'))) faults.push('game/index.html is absent');

  let entryCount = 0;
  let byteTotal = 0;
  const descend = (dir: string, prefix: string): void => {
    for (const child of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix === '' ? child.name : `${prefix}/${child.name}`;
      entryCount += 1;
      if (Buffer.byteLength(rel) > LIMITS.game_path_max_bytes!) {
        faults.push(`game/${rel}: path exceeds ${LIMITS.game_path_max_bytes} bytes`);
      }
      if (child.isDirectory()) descend(join(dir, child.name), rel);
      else if (child.isFile()) byteTotal += lstatSync(join(dir, child.name)).size;
      else faults.push(`game/${rel}: not a regular file`);
    }
  };
  if (existsSync(gameRoot)) descend(gameRoot, '');
  if (entryCount > LIMITS.game_max_files!) faults.push(`game/ holds ${entryCount} entries (cap ${LIMITS.game_max_files})`);
  if (byteTotal > LIMITS.game_max_bytes!) faults.push(`game/ weighs ${byteTotal} bytes (cap ${LIMITS.game_max_bytes})`);

  const shotRoot = join(here, 'screenshots');
  const shots = existsSync(shotRoot)
    ? readdirSync(shotRoot).filter((name) => !name.startsWith('.')).sort()
    : [];
  if (shots.length === 0) faults.push('screenshots/ is empty');
  if (shots.length > LIMITS.screenshots.max) faults.push(`screenshots/ holds ${shots.length} files (cap ${LIMITS.screenshots.max})`);
  // The entry promises exactly four staged scenes (cover, grid,
  // chaos, podium); a missing one means the dossier undersells it.
  const expectedShots = ['1-cover.jpg', '2-grid.jpg', '3-chaos.jpg', '4-podium.jpg'];
  for (const name of expectedShots) {
    if (!shots.includes(name)) {
      faults.push(`screenshots/${name} is missing (expected cover/grid/chaos/podium)`);
    }
  }
  for (const name of shots) {
    const full = join(shotRoot, name);
    const size = lstatSync(full).size;
    if (size > LIMITS.screenshots.max_bytes) faults.push(`screenshots/${name} is ${size} bytes (cap ${LIMITS.screenshots.max_bytes})`);
    const magic = readFileSync(full).subarray(0, 3);
    const jpeg = magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff;
    const png = magic[0] === 0x89 && magic[1] === 0x50 && magic[2] === 0x4e;
    if (!jpeg && !png) faults.push(`screenshots/${name} is not PNG or JPEG`);
  }
  return faults;
}

const faults = auditEntry();
if (faults.length > 0) {
  for (const fault of faults) console.error(`main.ts: ${fault}`);
  process.exitCode = 1;
} else {
  mkdirSync(destination, { recursive: true });
  cpSync(join(here, 'game'), join(destination, 'game'), { recursive: true });
  mkdirSync(join(destination, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(destination, 'screenshots'), { recursive: true });
  try {
    writeFileSync(join(destination, 'dossier.json'), buildDossier(destination, LIMITS));
    console.log('DRIFTLINE GP delivered — game/, screenshots/ and dossier.json are in', destination);
    console.log('3 tracks · 8 karts · 12 items · 3-race cup · every drift paints a stealable groove');
    console.log('festival layer: 14 badges · rival chatter · circuit air · best-lap ghost (G)');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: dossier.json not written: ${err.message}`);
    process.exitCode = 1;
  }
}
