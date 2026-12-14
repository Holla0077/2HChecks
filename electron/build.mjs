import { build } from 'vite';
import { mkdir, copyFile, cp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.PORT ||= '5173';
process.env.BASE_PATH = '/';
const ownerEdition = process.argv.includes('--owner');
const output = path.join(root, ownerEdition ? 'dist/owner-desktop-app' : 'dist/desktop-app');
await build({ configFile: path.join(root, 'artifacts/check-designer/vite.config.ts'),
  build: { outDir: path.join(output, 'renderer'), emptyOutDir: true },
});
await mkdir(output, { recursive: true });
await copyFile(path.join(root, 'electron/main.cjs'), path.join(output, 'main.cjs'));
for (const file of ['license.cjs', 'license-public.pem', ...(ownerEdition ? ['catalog.cjs'] : []), 'order-protection.cjs', 'catalog-preload.cjs', 'update-check.cjs', 'support-client.cjs', 'online-account.cjs', 'terms.cjs', 'plans.cjs']) {
  await copyFile(path.join(root, 'electron', file), path.join(output, file));
}
await cp(path.join(root, 'electron/README.md'), path.join(output, 'README.md'));
await writeFile(path.join(output, 'package.json'), JSON.stringify({
  name: '2hchecks-desktop', productName: 'CHEQBUK', version: '1.8.7', ganyaEdition: ownerEdition ? 'owner' : 'customer',
  accountEndpoint: process.env.CHEQBUK_ACCOUNT_URL || undefined,
  supportEndpoint: process.env.CHEQBUK_SUPPORT_URL || undefined,
  description: 'CHEQBUK check design and printing for Windows',
  author: 'CHEQBUK', license: 'MIT', main: 'main.cjs',
}, null, 2));
console.log('Desktop application built in ' + path.relative(root, output));
