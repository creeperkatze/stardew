import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export const fail = (message) => {
	console.error(`error: ${message}`);
	process.exit(1);
};

// Content Patcher allows comments and trailing commas
export const readJson = (path) =>
	JSON.parse(
		readFileSync(path, 'utf8')
			.replace(/^\uFEFF/, '')
			.replace(/("(?:\\.|[^"\\])*")|\/\/.*|\/\*[\s\S]*?\*\//g, '$1')
			.replace(/,(\s*[}\]])/g, '$1'),
	);

const folders = (dir) =>
	readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
		.map((entry) => entry.name);

// The folder in a mod that holds its manifest.json
export const packDir = (mod) => {
	const packs = folders(mod).filter((folder) => existsSync(`${mod}/${folder}/manifest.json`));
	return packs.length === 1 ? `${mod}/${packs[0]}` : undefined;
};

export const allMods = folders('.').filter(packDir);

// The mods named in args, or all of them
export const modsFrom = (args) => {
	for (const mod of args) {
		if (!allMods.includes(mod)) fail(`No mod named ${mod}. Mods: ${allMods.join(', ')}`);
	}
	return args.length ? args : allMods;
};

export const filesIn = (dir) =>
	readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
		.sort();
