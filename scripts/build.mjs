import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createZip, filesIn, manifestOf, modsFromArgs, packDir, relativeToRoot, root } from './lib.mjs';

// Usage: node scripts/build.mjs [mod...]
mkdirSync(join(root, '_releases'), { recursive: true });
for (const mod of modsFromArgs(process.argv.slice(2))) {
	const manifest = manifestOf(mod);
	const src = packDir(mod);
    
	// SMAPI writes config.json while testing.
	const files = filesIn(src).filter((file) => file !== 'config.json' && !file.split('/').some((part) => part.startsWith('.')));
	const zip = join(root, '_releases', `${mod}-${manifest.Version}.zip`);
	const folder = basename(src);
	writeFileSync(zip, createZip(files.map((file) => ({ name: `${folder}/${file}`, data: readFileSync(join(src, file)) }))));
	console.log(`${relativeToRoot(zip)}: ${files.length} files in "${folder}/"`);
}
