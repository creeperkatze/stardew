import { spawn } from 'node:child_process';
import { existsSync, lstatSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fail, gamePath, modsFromArgs, packDir } from './lib.mjs';

// Usage: node scripts/dev.mjs [mod...] [--no-launch] [--remove]
const args = process.argv.slice(2);
const flags = args.filter((argument) => argument.startsWith('--'));
const game = gamePath();
const modsDir = join(game, 'Mods');
if (!existsSync(modsDir)) fail(`No Mods folder in ${game}. Set STARDEW_PATH to the game folder.`);

for (const mod of modsFromArgs(args.filter((argument) => !argument.startsWith('--')))) {
	const src = packDir(mod);
	const link = join(modsDir, basename(src));
	const isLink = lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
	const linked = isLink && resolve(readlinkSync(link)) === resolve(src);
	if (flags.includes('--remove')) {
		if (linked) rmSync(link);
		console.log(`${mod}: ${linked ? 'removed' : 'no link at'} ${link}`);
		continue;
	}
	// Remove links whose target is gone.
	if (isLink && !linked && !existsSync(link)) rmSync(link);
	else if (lstatSync(link, { throwIfNoEntry: false }) && !linked) fail(`${link} already exists. Remove or rename that installed copy first.`);
	if (!linked) symlinkSync(src, link, 'junction');
	console.log(`${mod}: ${link} -> ${src}`);
}

if (!flags.includes('--remove') && !flags.includes('--no-launch')) {
	const smapi = join(game, process.platform === 'win32' ? 'StardewModdingAPI.exe' : 'StardewModdingAPI');
	if (!existsSync(smapi)) fail(`SMAPI isn't installed in ${game}`);
	// "start" gives SMAPI its own console window.
	if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', '"SMAPI"', `"${smapi}"`], { cwd: game, windowsVerbatimArguments: true, stdio: 'ignore' });
	else spawn(smapi, [], { cwd: game, detached: true, stdio: 'inherit' }).unref();
	console.log('Started SMAPI');
}
