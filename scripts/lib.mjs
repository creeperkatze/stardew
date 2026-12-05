import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';

export const root = join(import.meta.dirname, '..');

export const fail = (message) => {
	console.error(`error: ${message}`);
	process.exit(1);
};

// The one folder in a mod with a manifest.json.
export const packDir = (mod) => {
	const packs = readdirSync(join(root, mod), { withFileTypes: true }).filter(
		(entry) => entry.isDirectory() && existsSync(join(root, mod, entry.name, 'manifest.json')),
	);
	return packs.length === 1 ? join(root, mod, packs[0].name) : null;
};

export const allMods = () =>
	readdirSync(root, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && packDir(entry.name))
		.map((entry) => entry.name);

// Mods named on the command line, or all.
export const modsFromArgs = (args) => {
	const mods = allMods();
	if (!args.length) return mods;
	return args.map((name) => mods.find((mod) => mod.toLowerCase() === name.toLowerCase()) ?? fail(`No mod named ${name}. Mods: ${mods.join(', ')}`));
};

// JSON with comments and trailing commas.
export const readJson = (path) => {
	const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
	let out = '';
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === '"') {
			const start = i;
			for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++;
			out += text.slice(start, i + 1);
		} else if (text.startsWith('//', i)) {
			while (i < text.length && text[i] !== '\n') i++;
			out += '\n';
		} else if (text.startsWith('/*', i)) {
			i = text.indexOf('*/', i) + 1;
		} else out += char;
	}
	return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
};

export const manifestOf = (mod) => readJson(join(packDir(mod), 'manifest.json'));

// Folder name in the Mods folder.
export const releaseFolder = (manifest) =>
	(manifest.ContentPackFor?.UniqueID === 'Pathoschild.ContentPatcher' ? '[CP] ' : '') + manifest.Name;

export const gamePath = () =>
	process.env.STARDEW_PATH ??
	{
		win32: 'C:/Program Files (x86)/Steam/steamapps/common/Stardew Valley',
		linux: join(process.env.HOME ?? '', '.local/share/Steam/steamapps/common/Stardew Valley'),
		darwin: join(process.env.HOME ?? '', 'Library/Application Support/Steam/steamapps/common/Stardew Valley/Contents/MacOS'),
	}[process.platform];

// Relative paths of all files under dir.
export const filesIn = (dir) =>
	readdirSync(dir, { recursive: true })
		.filter((path) => statSync(join(dir, path)).isFile())
		.map((path) => path.split(sep).join('/'))
		.sort();

const chunk = (type, data) => {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length);
	head.write(type, 4, 'latin1');
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
	return Buffer.concat([head, data, crc]);
};

// RGBA pixels to PNG.
export const encodePng = (width, height, rgba) => {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width);
	header.writeUInt32BE(height, 4);
	header.set([8, 6, 0, 0, 0], 8);
	const rows = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; y++) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(rows, { level: 9 })),
		chunk('IEND', Buffer.alloc(0)),
	]);
};

// [{ name, data }] to zip.
export const createZip = (entries) => {
	const locals = [];
	const centrals = [];
	let offset = 0;
	const now = new Date();
	const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
	const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
	for (const { name, data } of entries) {
		const nameBytes = Buffer.from(name, 'utf8');
		const compressed = deflateRawSync(data, { level: 9 });
		const fields = Buffer.alloc(26);
		fields.writeUInt16LE(20, 0);
		fields.writeUInt16LE(0x0800, 2);
		fields.writeUInt16LE(8, 4);
		fields.writeUInt16LE(time, 6);
		fields.writeUInt16LE(date, 8);
		fields.writeUInt32LE(crc32(data), 10);
		fields.writeUInt32LE(compressed.length, 14);
		fields.writeUInt32LE(data.length, 18);
		fields.writeUInt16LE(nameBytes.length, 22);
		const local = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), fields, nameBytes, compressed]);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		fields.copy(central, 6, 0, 26);
		central.writeUInt32LE(offset, 42);
		centrals.push(Buffer.concat([central, nameBytes]));
		locals.push(local);
		offset += local.length;
	}
	const directory = Buffer.concat(centrals);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(directory.length, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...locals, directory, end]);
};

export const relativeToRoot = (path) => relative(root, path).split(sep).join('/');
