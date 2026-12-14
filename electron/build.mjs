import { build } from 'vite';
import { mkdir, copyFile, cp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.PORT ||= '5173';
process.env.BASE_PATH = '/';
const output = path.join(root, 'dist/desktop-app');
await build({ configFile: path.join(root, 'artifacts/check-designer/vite.config.ts'),
  build: { outDir: path.join(output, 'renderer'), emptyOutDir: true },
});
await mkdir(output, { recursive: true });
await copyFile(path.join(root, 'electron/main.cjs'), path.join(output, 'main.cjs'));
for (const file of ['license.cjs', 'license-public.pem', 'catalog.cjs', 'order-protection.cjs', 'catalog-preload.cjs', 'update-check.cjs', 'terms.cjs', 'plans.cjs']) {
  await copyFile(path.join(root, 'electron', file), path.join(output, file));
}
await cp(path.join(root, 'electron/README.md'), path.join(output, 'README.md'));
await writeFile(path.join(output, 'package.json'), JSON.stringify({
  name: '2hchecks-desktop', productName: 'GANYA', version: '1.8.2',
  description: 'GANYA check design and printing for Windows',
  author: 'GANYA', license: 'MIT', main: 'main.cjs',
}, null, 2));
console.log('Desktop application built in dist/desktop-app');
