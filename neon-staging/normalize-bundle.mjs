// Esbuild preserves whitespace in one third-party browser-warning template.
// Remove only trailing ASCII whitespace so the generated copy passes Git's
// whitespace checks; bundle tests verify the resulting code still runs.
import fs from 'node:fs';
const path=new URL('./worker.bundle.js',import.meta.url);
const text=fs.readFileSync(path,'utf8');
fs.writeFileSync(path,text.replace(/[\t ]+\n/g,'\n'));
