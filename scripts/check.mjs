import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { filesIn, modsFromArgs, packDir, readJson, releaseFolder } from './lib.mjs';

// Usage: node scripts/check.mjs [mod...]
const seasons = ['spring', 'summer', 'fall', 'winter'];
let errors = 0;

for (const mod of modsFromArgs(process.argv.slice(2))) {
	const src = packDir(mod);
	const error = (message) => {
		errors++;
		console.error(`${mod}: error: ${message}`);
	};
	const warn = (message) => console.warn(`${mod}: warning: ${message}`);
	const parse = (file) => {
		try {
			return readJson(join(src, file));
		} catch (exception) {
			error(`${file}: ${exception.message}`);
		}
	};

	const manifest = parse('manifest.json');
	if (!manifest) continue;
	for (const field of ['Name', 'Author', 'Version', 'Description', 'UniqueID']) if (!manifest[field]) error(`manifest.json has no ${field}`);
	if (!/^\d+\.\d+\.\d+$/.test(manifest.Version ?? '')) error(`manifest.json Version ${manifest.Version} is not x.y.z`);
	if (basename(src) !== releaseFolder(manifest)) error(`the pack folder "${basename(src)}" should be named "${releaseFolder(manifest)}" after its manifest`);
	if ((manifest.UpdateKeys ?? []).some((key) => key.includes('?'))) warn(`manifest.json has a placeholder update key: ${manifest.UpdateKeys}`);
	if (manifest.ContentPackFor?.UniqueID !== 'Pathoschild.ContentPatcher' || !existsSync(join(src, 'content.json'))) {
		console.log(`${mod}: not a Content Patcher pack, only the manifest was checked`);
		continue;
	}

	const content = parse('content.json');
	if (!content) continue;
	const config = content.ConfigSchema ?? {};
	const values = (field) => (config[field]?.AllowValues ?? '').split(',').map((value) => value.trim()).filter(Boolean);

	// Every value each token can take.
	const tokens = { season: seasons };
	for (const field of Object.keys(config)) tokens[field.toLowerCase()] = values(field);
	const dynamicValues = {};
	for (const dynamic of content.DynamicTokens ?? []) {
		const set = (dynamicValues[dynamic.Name.toLowerCase()] ??= new Set());
		const passThrough = String(dynamic.Value).match(/^\{\{\s*([^}|:\s]+)\s*\}\}$/);
		if (passThrough && config[passThrough[1]]) {
			const excluded = Object.entries(dynamic.When ?? {})
				.map(([key, value]) => String(value).toLowerCase() === 'false' && key.match(/\|\s*contains\s*=\s*(.+)$/i)?.[1])
				.filter(Boolean)
				.flatMap((list) => list.split(',').map((value) => value.trim()));
			for (const value of values(passThrough[1])) if (!excluded.includes(value)) set.add(value);
		} else if (!String(dynamic.Value).includes('{{')) set.add(String(dynamic.Value));
		else error(`can't work out the values of dynamic token ${dynamic.Name}: ${dynamic.Value}`);
	}
	for (const [name, set] of Object.entries(dynamicValues)) tokens[name] = [...set];

	const expand = (path) => {
		const match = path.match(/\{\{\s*([^}|:\s]+)\s*\}\}/);
		if (!match) return [path];
		const options = tokens[match[1].toLowerCase()];
		if (!options) {
			error(`unknown token ${match[0]} in ${path}`);
			return [];
		}
		return options.flatMap((value) => expand(path.replace(match[0], value)));
	};

	const referenced = new Set();
	const changes = (list) =>
		list.flatMap((change) =>
			change.Action === 'Include'
				? String(change.FromFile)
						.split(',')
						.flatMap((file) => expand(file.trim()))
						.flatMap((file) => (existsSync(join(src, file)) ? changes(readJson(join(src, file)).Changes ?? []) : (error(`missing include ${file}`), [])))
				: [change],
		);
	for (const change of changes(content.Changes ?? [])) {
		if (!change.FromFile) continue;
		const optional = Object.entries(change.When ?? {}).some(([key, value]) => /^hasfile\s*:\s*\{\{\s*fromfile\s*\}\}$/i.test(key) && String(value) === 'true');
		for (const file of expand(change.FromFile.replace(/\/{2,}/g, '/'))) {
			referenced.add(file);
			if (!optional && !existsSync(join(src, file))) error(`missing ${file} (${change.Action} ${change.Target})`);
		}
	}
	for (const file of filesIn(src).filter((file) => file.startsWith('assets/'))) if (!referenced.has(file)) warn(`${file} isn't used by any patch`);

	const languages = existsSync(join(src, 'i18n')) ? filesIn(join(src, 'i18n')) : [];
	if (languages.length) {
		const fallback = languages.includes('default.json') ? parse('i18n/default.json') : (error('i18n has no default.json'), {});
		const wanted = Object.keys(config).flatMap((field) => [
			`config.${field}.name`,
			`config.${field}.description`,
			...(values(field).join() === 'true,false' ? [] : values(field).map((value) => `config.${field}.values.${value}`)),
		]);
		for (const key of wanted) if (!(key in fallback)) warn(`i18n/default.json has no ${key}`);
		for (const language of languages.filter((file) => file !== 'default.json')) {
			const translation = parse(`i18n/${language}`) ?? {};
			for (const key of Object.keys(fallback)) if (!(key in translation)) warn(`i18n/${language} has no ${key}`);
			for (const key of Object.keys(translation)) if (!(key in fallback)) error(`i18n/${language} has ${key}, which default.json doesn't`);
		}
	}
	console.log(`${mod}: checked ${referenced.size} asset paths`);
}

if (errors) process.exit(1);
