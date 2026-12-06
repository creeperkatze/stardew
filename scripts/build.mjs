import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { zipSync } from 'fflate';
import { filesIn, modsFrom, packDir, readJson } from './lib.mjs';

// Usage: node scripts/build.mjs [mod...]
mkdirSync('dist', { recursive: true });
for (const mod of modsFrom(process.argv.slice(2))) {
	const pack = packDir(mod);
	const { Version } = readJson(`${pack}/manifest.json`);
	// SMAPI writes config.json while testing
	const files = filesIn(pack).filter(
		(file) => file !== 'config.json' && !file.split('/').some((part) => part.startsWith('.')),
	);
	const zip = `dist/${mod}-${Version}.zip`;
	const entries = files.map((file) => [
		`${basename(pack)}/${file}`,
		readFileSync(`${pack}/${file}`),
	]);
	writeFileSync(zip, zipSync(Object.fromEntries(entries), { level: 9 }));
	console.log(`${zip}: ${files.length} files`);
}
