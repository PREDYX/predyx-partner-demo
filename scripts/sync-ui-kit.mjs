// Copies the UI kit's all-in-one build into vendor/ (served at /assets/predyx-ui-kit.js).
// Usage: npm run ui-kit:sync [-- <path to partner-ui-kit>]   (build the kit first: npm run build there)
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const kit = resolve(process.argv[2] ?? '../partner-ui-kit');
const from = join(kit, 'dist', 'predyx-ui-kit.bundle.js');
if (!existsSync(from)) {
  console.error(`no build at ${from}; run "npm run build" in the UI kit first`);
  process.exit(1);
}
copyFileSync(from, 'vendor/predyx-ui-kit.bundle.js');
console.log(`vendor/predyx-ui-kit.bundle.js <- ${from} (${statSync(from).size} bytes)`);
