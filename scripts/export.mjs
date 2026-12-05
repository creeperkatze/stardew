import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { encodePng, fail, filesIn, modsFromArgs, packDir, readJson, root } from './lib.mjs';

// Usage: node scripts/export.mjs [mod...]
const mods = modsFromArgs(process.argv.slice(2)).filter((mod) => existsSync(join(root, mod, 'pdn', 'export.json')));
if (!mods.length) fail('No mod with pdn/export.json');

for (const mod of mods) {
	const pdnDir = join(root, mod, 'pdn');
	const config = readJson(join(pdnDir, 'export.json'));
	const dump = mkdtempSync(join(tmpdir(), 'pdn-dump-'));
	try {
		execFileSync('dotnet', ['run', '--project', join(root, 'tools', 'pdn-dump'), '-c', 'Release', '--', pdnDir, dump], { stdio: ['ignore', 'ignore', 'inherit'] });
		let written = 0;
		let unchanged = 0;
		let removed = 0;
		for (const document of filesIn(dump).filter((file) => file.endsWith('/layers.json')).map((file) => file.slice(0, -'/layers.json'.length))) {
			if (config.ignore?.includes(document)) continue;
			const info = JSON.parse(readFileSync(join(dump, document, 'layers.json'), 'utf8'));
			const fail = (message) => {
				throw new Error(`${mod}/pdn/${document}.pdn: ${message}`);
			};
			const layerOf = {};
			info.Layers.forEach((layer, index) => {
				if (layer.Name.endsWith('(base)')) return;
				const parts = layer.Name.split(',').map((part) => part.trim());
				const known = parts.filter((part) => part in config.variants);
				if (!known.length) return;
				if (known.length !== parts.length) fail(`layer "${layer.Name}" mixes variants with unknown names`);
				if (layer.Opacity !== 255 || layer.BlendMode !== 'Normal') fail(`layer "${layer.Name}" must have full opacity and the normal blend mode`);
				for (const part of parts) {
					if (part in layerOf) fail(`${part} has more than one layer`);
					layerOf[part] = index;
				}
			});
			for (const variant of Object.keys(config.variants)) if (!(variant in layerOf)) fail(`no layer for ${variant}`);

			const everyVariant = (config.everyVariant ?? []).some((prefix) => document.startsWith(prefix));
			for (const [variant, folder] of Object.entries(config.variants)) {
				const target = join(packDir(mod), 'assets', folder, `${document}.png`);
				const own = variant === config.default || layerOf[variant] !== layerOf[config.default];
				if (!own && !everyVariant) {
					if (existsSync(target)) rmSync(target), removed++;
					continue;
				}
				const pixels = readFileSync(join(dump, document, `${layerOf[variant]}.bgra`));
				for (let i = 0; i < pixels.length; i += 4) [pixels[i], pixels[i + 2]] = [pixels[i + 2], pixels[i]];
				const png = encodePng(info.Width, info.Height, pixels);
				if (existsSync(target) && readFileSync(target).equals(png)) {
					unchanged++;
					continue;
				}
				mkdirSync(dirname(target), { recursive: true });
				writeFileSync(target, png);
				written++;
			}
		}
		console.log(`${mod}: ${written} written, ${unchanged} unchanged, ${removed} removed`);
	} finally {
		rmSync(dump, { recursive: true, force: true });
	}
}
