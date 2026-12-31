import {cpSync,mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const src=join(root,'..','src','messages');
const dest=join(root,'..','dist','messages');
mkdirSync(dest,{recursive:true});
cpSync(src,dest,{recursive:true});
