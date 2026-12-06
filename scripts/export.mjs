import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { fail, filesIn, modsFrom, packDir, readJson } from './lib.mjs';

// Usage: node scripts/export.mjs [mod...]
const chunk = (type, data) => {
	const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([length, body, crc]);
};

const encodePng = (width, height, bgra) => {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width);
	header.writeUInt32BE(height, 4);
	header.set([8, 6, 0, 0, 0], 8);
	for (let i = 0; i < bgra.length; i += 4) [bgra[i], bgra[i + 2]] = [bgra[i + 2], bgra[i]];
	const row = width * 4;
	const rows = Buffer.alloc((row + 1) * height);
	for (let y = 0; y < height; y++) bgra.copy(rows, y * (row + 1) + 1, y * row, (y + 1) * row);
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(rows, { level: 9 })),
		chunk('IEND', Buffer.alloc(0)),
	]);
};

// The layer index for each variant, from layers named after one or more variants
const layersByVariant = (layers, variants, document) => {
	const layerOf = {};
	layers.forEach((layer, index) => {
		if (layer.Name.endsWith('(base)')) return;
		const names = layer.Name.split(',').map((name) => name.trim());
		const known = names.filter((name) => name in variants);
		if (!known.length) return;
		if (known.length !== names.length) {
			fail(`${document}: "${layer.Name}" mixes variants with unknown names`);
		}
		if (layer.Opacity !== 255 || layer.BlendMode !== 'Normal') {
			fail(`${document}: "${layer.Name}" must have full opacity and the normal blend mode`);
		}
		for (const name of names) {
			if (name in layerOf) fail(`${document}: ${name} has more than one layer`);
			layerOf[name] = index;
		}
	});
	for (const variant in variants) {
		if (!(variant in layerOf)) fail(`${document}: no layer for ${variant}`);
	}
	return layerOf;
};

const mods = modsFrom(process.argv.slice(2)).filter((mod) => existsSync(`${mod}/pdn/export.json`));
if (!mods.length) fail('No mod with pdn/export.json');

for (const mod of mods) {
	const config = readJson(`${mod}/pdn/export.json`);
	const dump = mkdtempSync(join(tmpdir(), 'pdn-'));
	const counts = { written: 0, unchanged: 0, removed: 0 };
	try {
		execFileSync(
			'dotnet',
			['run', '--project', 'tools/pdn', '-c', 'Release', '--', 'dump', `${mod}/pdn`, dump],
			{
				stdio: ['ignore', 'ignore', 'inherit'],
			},
		);
		const documents = filesIn(dump)
			.filter((file) => file.endsWith('/layers.json'))
			.map((file) => dirname(file))
			.filter((document) => !config.ignore?.includes(document));
		for (const document of documents) {
			const info = JSON.parse(readFileSync(`${dump}/${document}/layers.json`, 'utf8'));
			const layerOf = layersByVariant(info.Layers, config.variants, `${mod}/pdn/${document}.pdn`);
			const everyVariant = config.everyVariant?.some((prefix) => document.startsWith(prefix));
			for (const [variant, folder] of Object.entries(config.variants)) {
				const target = `${packDir(mod)}/assets/${folder}/${document}.png`;
				// Variants that share the default layer use the default PNG
				const shared = variant !== config.default && layerOf[variant] === layerOf[config.default];
				if (shared && !everyVariant) {
					if (existsSync(target)) (rmSync(target), counts.removed++);
					continue;
				}
				const pixels = readFileSync(`${dump}/${document}/${layerOf[variant]}.bgra`);
				const png = encodePng(info.Width, info.Height, pixels);
				if (existsSync(target) && readFileSync(target).equals(png)) {
					counts.unchanged++;
					continue;
				}
				mkdirSync(dirname(target), { recursive: true });
				writeFileSync(target, png);
				counts.written++;
			}
		}
		console.log(
			`${mod}: ${counts.written} written, ${counts.unchanged} unchanged, ${counts.removed} removed`,
		);
	} finally {
		rmSync(dump, { recursive: true, force: true });
	}
}
