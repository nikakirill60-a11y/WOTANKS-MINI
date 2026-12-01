// Build a static publish directory, never serve the checkout or its database/tooling directories.
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), out = join(root, 'dist');
const live = process.env.VERCEL_ENV === 'production';
const template = readFileSync(join(root, 'index.html'), 'utf8');
const marker = '<html lang="ru" data-channel="preview">';
if (template.split(marker).length !== 2) throw Error('Expected exactly one isolated source entry point');
for (const name of ['CITY-TANKS.zip','CITY-TANKS-1.6-TRAILER.mp4','UPDATE-1.6.txt']) {
  if (!existsSync(join(root, name))) throw Error('Missing release file: '+name);
}
rmSync(out, {recursive:true, force:true});
mkdirSync(out);
function copy(name) {
  mkdirSync(dirname(join(out,name)),{recursive:true});
  cpSync(join(root,name),join(out,name),{recursive:true});
}
for (const dir of ['assets','css','docs','js','models','vendor']) copy(dir);
for (const name of readdirSync(root)) {
  if (/^CITY-TANKS(?:-[\w.-]+)?\.(?:zip|mp4)$/.test(name) || /^UPDATE-[\d.]+\.txt$/.test(name) || name==='README.md') copy(name);
}
// Keep the public film catalogue and clean narration available, not its build tools.
function filmLibrary(dir) {
  for (const entry of readdirSync(join(root,dir),{withFileTypes:true})) {
    const name = join(dir,entry.name);
    if (entry.isDirectory() && !entry.name.startsWith('.')) filmLibrary(name);
    else if (entry.isFile() && /(?:\.md|\.mp3|voices\.json)$/i.test(entry.name)) copy(name);
  }
}
filmLibrary('trailer');
writeFileSync(join(out,'index.html'),live ? template.replace(marker,'<html lang="ru" data-channel="production">') : template);
// Public receipt: verify the promoted channel and both large downloads without loading either on first paint.
const files = ['index.html','CITY-TANKS.zip','CITY-TANKS-1.6-TRAILER.mp4','models/catalog.js'].map(path => {
  const bytes = readFileSync(join(out,path));
  return {path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
});
writeFileSync(join(out,'release.json'),JSON.stringify({version:'1.6',channel:live?'production':'preview',files},null,2)+'\n');
console.log(`CITY TANKS 1.6 / ${live?'production: existing guest and cloud saves':'preview: isolated local garages'} / dist`);
