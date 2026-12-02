import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? files(`${dir}/${e.name}`) : `${dir}/${e.name}`))).flat();
}
const paths = ['server.js', ...await files('src'), ...await files('scripts'), ...await files('test')].filter(p => p.endsWith('.js'));
for (const path of paths) {
  const result = spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(1);
}
