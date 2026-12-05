import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { allMods, fail, packDir, root } from './lib.mjs';

// Usage: node scripts/release.mjs <patch|minor|major|x.y.z> <mod> [--dry-run]
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [bump, name] = args.filter((argument) => !argument.startsWith('--'));
const mod = allMods().find((candidate) => candidate.toLowerCase() === name?.toLowerCase());
if (!bump || !mod) fail(`usage: pnpm release <patch|minor|major|x.y.z> <mod> [--dry-run]. Mods: ${allMods().join(', ')}`);

const git = (...values) => execFileSync('git', values, { cwd: root, encoding: 'utf8' }).trim();
const manifestPath = join(packDir(mod), 'manifest.json');
const changelogPath = join(root, mod, 'CHANGELOG.md');

const manifest = readFileSync(manifestPath, 'utf8');
const versionPattern = /("Version"\s*:\s*")([^"]*)(")/;
const current = manifest.match(versionPattern)?.[2];
if (!current) fail(`Missing Version in ${manifestPath}`);

const [major, minor, patch] = current.split('.').map(Number);
const next =
	{
		major: `${major + 1}.0.0`,
		minor: `${major}.${minor + 1}.0`,
		patch: `${major}.${minor}.${patch + 1}`,
	}[bump] ?? bump;
if (!/^\d+\.\d+\.\d+$/.test(next)) fail(`Unknown version bump: ${bump}`);
if (next === current) fail(`Version is already ${current}`);
if (git('status', '--porcelain')) fail('Commit or stash your changes first');
if (git('branch', '--show-current') !== 'main') fail('Release from the main branch');

const changelog = readFileSync(changelogPath, 'utf8').replace(/\r\n/g, '\n');
const unreleased = changelog.split(/^## /m).find((section) => section.startsWith('[Unreleased]'));
const notes = unreleased?.slice('[Unreleased]'.length).trim();
if (!notes) fail(`Nothing under ## [Unreleased] in ${mod}/CHANGELOG.md`);

const tag = `${mod}/v${next}`;
console.log(`${mod}: ${current} -> ${next}, tag ${tag}`);
if (dryRun) process.exit(0);

const date = new Date().toISOString().slice(0, 10);
writeFileSync(changelogPath, changelog.replace('## [Unreleased]', `## [Unreleased]\n\n## [${next}] - ${date}`));
writeFileSync(manifestPath, manifest.replace(versionPattern, `$1${next}$3`));
git('add', manifestPath, changelogPath);
git('commit', '-m', `chore(${mod}): release ${next}`);
git('tag', '-a', tag, '-m', `chore(${mod}): release ${next}`);
git('push', '--atomic', 'origin', 'HEAD', `refs/tags/${tag}`);
console.log(`Pushed ${tag}`);
