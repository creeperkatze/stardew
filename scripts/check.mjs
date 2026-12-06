import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { filesIn, modsFrom, packDir, readJson } from './lib.mjs';

// Usage: node scripts/check.mjs [mod...]
const contentPatcher = 'Pathoschild.ContentPatcher';
let mod;
let errors = 0;
const error = (message) => {
	errors++;
	console.error(`${mod}: error: ${message}`);
};
const warn = (message) => console.warn(`${mod}: warning: ${message}`);

const parse = (path) => {
	try {
		return readJson(path);
	} catch (exception) {
		error(`${path}: ${exception.message}`);
	}
};

const list = (text) =>
	String(text ?? '')
		.split(',')
		.map((value) => value.trim())
		.filter(Boolean);

const checkManifest = (manifest, pack) => {
	for (const field of ['Name', 'Author', 'Version', 'Description', 'UniqueID']) {
		if (!manifest[field]) error(`manifest.json has no ${field}`);
	}
	if (!/^\d+\.\d+\.\d+$/.test(manifest.Version)) {
		error(`manifest.json Version ${manifest.Version} is not x.y.z`);
	}
	const folder =
		(manifest.ContentPackFor?.UniqueID === contentPatcher ? '[CP] ' : '') + manifest.Name;
	if (basename(pack) !== folder) {
		error(`the pack folder should be named "${folder}" after its manifest`);
	}
	if (manifest.UpdateKeys?.some((key) => key.includes('?'))) {
		warn(`manifest.json has a placeholder update key: ${manifest.UpdateKeys}`);
	}
};

// Every value each token can take
const tokenValues = (content) => {
	const config = content.ConfigSchema ?? {};
	const tokens = { season: ['spring', 'summer', 'fall', 'winter'] };
	for (const [field, schema] of Object.entries(config)) {
		tokens[field.toLowerCase()] = list(schema.AllowValues);
	}
	const dynamic = {};
	for (const { Name, Value, When = {} } of content.DynamicTokens ?? []) {
		const values = (dynamic[Name.toLowerCase()] ??= new Set());
		const field = String(Value).match(/^\{\{\s*(\w+)\s*\}\}$/)?.[1];
		if (!String(Value).includes('{{')) {
			values.add(String(Value));
		} else if (config[field]) {
			// Values ruled out by a condition like "Field |contains=automatic": false
			const excluded = Object.entries(When)
				.filter(([, condition]) => String(condition).toLowerCase() === 'false')
				.flatMap(([key]) => list(key.match(/\|\s*contains\s*=(.+)$/i)?.[1]));
			for (const value of tokens[field.toLowerCase()]) {
				if (!excluded.includes(value)) values.add(value);
			}
		} else {
			error(`can't work out the values of dynamic token ${Name}: ${Value}`);
		}
	}
	for (const [name, values] of Object.entries(dynamic)) tokens[name] = [...values];
	return tokens;
};

// A path for every combination of its tokens' values
const expand = (path, tokens) => {
	const match = path.match(/\{\{\s*([^}|:\s]+)\s*\}\}/);
	if (!match) return [path];
	const values = tokens[match[1].toLowerCase()];
	if (!values) return (error(`unknown token ${match[0]} in ${path}`), []);
	return values.flatMap((value) => expand(path.replace(match[0], value), tokens));
};

const checkPatches = (pack, changes, tokens) => {
	const used = new Set();
	for (const { Action, Target, FromFile, When = {} } of changes) {
		if (!FromFile) continue;
		const optional = Object.entries(When).some(
			([key, value]) =>
				/^hasfile\s*:\s*\{\{\s*fromfile\s*\}\}$/i.test(key) && String(value) === 'true',
		);
		for (const file of expand(FromFile.replace(/\/{2,}/g, '/'), tokens)) {
			used.add(file);
			if (!optional && !existsSync(`${pack}/${file}`)) {
				error(`missing ${file} (${Action} ${Target})`);
			}
		}
	}
	if (existsSync(`${pack}/assets`)) {
		for (const file of filesIn(`${pack}/assets`)) {
			if (!used.has(`assets/${file}`)) warn(`assets/${file} isn't used by any patch`);
		}
	}
	return used;
};

const checkTranslations = (pack, config) => {
	if (!existsSync(`${pack}/i18n`)) return;
	const languages = filesIn(`${pack}/i18n`);
	if (!languages.includes('default.json')) return error('i18n has no default.json');
	const fallback = parse(`${pack}/i18n/default.json`) ?? {};
	for (const [field, schema] of Object.entries(config)) {
		const values = list(schema.AllowValues);
		const keys = [`config.${field}.name`, `config.${field}.description`];
		if (values.join() !== 'true,false') {
			keys.push(...values.map((value) => `config.${field}.values.${value}`));
		}
		for (const key of keys) if (!(key in fallback)) warn(`i18n/default.json has no ${key}`);
	}
	for (const language of languages.filter((file) => file !== 'default.json')) {
		const translation = parse(`${pack}/i18n/${language}`) ?? {};
		for (const key in fallback) if (!(key in translation)) warn(`i18n/${language} has no ${key}`);
		for (const key in translation) {
			if (!(key in fallback)) error(`i18n/${language} has ${key}, which default.json doesn't`);
		}
	}
};

for (mod of modsFrom(process.argv.slice(2))) {
	const pack = packDir(mod);
	const manifest = parse(`${pack}/manifest.json`);
	if (!manifest) continue;
	checkManifest(manifest, pack);
	if (manifest.ContentPackFor?.UniqueID !== contentPatcher) {
		console.log(`${mod}: not a Content Patcher pack, only the manifest was checked`);
		continue;
	}
	const content = parse(`${pack}/content.json`);
	if (!content) continue;
	const used = checkPatches(pack, content.Changes ?? [], tokenValues(content));
	checkTranslations(pack, content.ConfigSchema ?? {});
	console.log(`${mod}: checked ${used.size} asset paths`);
}

if (errors) process.exit(1);
