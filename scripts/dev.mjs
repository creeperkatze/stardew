import { spawn } from 'node:child_process';
import { existsSync, lstatSync, rmSync, symlinkSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fail, modsFrom, packDir } from './lib.mjs';

// Usage: node scripts/dev.mjs [mod...] [--no-launch] [--remove]
const args = process.argv.slice(2);
const remove = args.includes('--remove');
const launch = !remove && !args.includes('--no-launch');
const game =
	process.env.STARDEW_PATH ?? 'C:/Program Files (x86)/Steam/steamapps/common/Stardew Valley';
if (!existsSync(`${game}/Mods`)) {
	fail(`No Mods folder in ${game}. Set STARDEW_PATH to the game folder.`);
}

for (const mod of modsFrom(args.filter((argument) => !argument.startsWith('--')))) {
	const pack = packDir(mod);
	const link = `${game}/Mods/${basename(pack)}`;
	const existing = lstatSync(link, { throwIfNoEntry: false });
	if (existing && !existing.isSymbolicLink()) {
		fail(`${link} is an installed copy. Remove it first.`);
	}
	if (existing) rmSync(link);
	if (!remove) symlinkSync(resolve(pack), link, 'junction');
	console.log(`${mod}: ${remove ? 'removed' : 'linked'} ${link}`);
}

if (launch) {
	const smapi = `${game}/StardewModdingAPI.exe`;
	if (!existsSync(smapi)) fail(`SMAPI isn't installed in ${game}`);
	// start opens SMAPI in its own console window
	spawn('cmd.exe', ['/c', 'start', '"SMAPI"', `"${smapi}"`], {
		cwd: game,
		windowsVerbatimArguments: true,
		stdio: 'ignore',
	});
	console.log('Started SMAPI');
}
