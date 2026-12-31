import { build } from 'esbuild';
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) ||
    lock.version !== version || lock.packages[''].version !== version) {
  throw new Error('Dreiteilige Version und npm-Lockdatei prüfen.');
}
await mkdir('src/JellyBall/Assets', { recursive: true });
await build({
  entryPoints: ['web/main.ts'],
  outfile: 'src/JellyBall/Assets/client.js',
  bundle: true,
  define: { __JELLYBALL_VERSION__: JSON.stringify(version) },
  format: 'iife',
  target: ['chrome63'],
  minify: true,
  legalComments: 'none'
});
await copyFile('web/style.css', 'src/JellyBall/Assets/style.css');
await writeFile('src/JellyBall/Assets/version.txt', version);
