# Stardew Valley Mods

All my Stardew Valley mods in one place.

![GitHub Branch Check Runs](https://img.shields.io/github/check-runs/creeperkatze/stardew-mods/main)
![GitHub Issues](https://img.shields.io/github/issues/creeperkatze/stardew-mods)
![GitHub Pull Requests](https://img.shields.io/github/issues-pr/creeperkatze/stardew-mods)
![GitHub Repo stars](https://img.shields.io/github/stars/creeperkatze/stardew-mods?style=flat)

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/creeperkatze)

## 🔗 Quick links

- 🐛 [Report a bug](https://github.com/creeperkatze/stardew-mods/issues/new?template=1-bug_report.yml)
- 💡 [Suggest a feature](https://github.com/creeperkatze/stardew-mods/issues/new?template=2-feature_request.yml)
- 💬 [Ask for help on Discord](https://discord.gg/Qds5QMrnDv)

## 📦 Mods

| Mod                                         | Description                                                                                         | Download                                                                                                            | Requires                                                                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [More German Textures](MoreGermanTextures/) | Translates textures the game's German translation leaves out and improves existing translated ones. | [![Nexus Mods](https://img.shields.io/badge/Nexus_Mods-d98f40)](https://www.nexusmods.com/stardewvalley/mods/56488) | [Content Patcher](https://www.nexusmods.com/stardewvalley/mods/1915)                                                                               |
| [German RSV Textures](GermanRSVTextures/)   | Translates Ridgeside Village's textures into German.                                                | Not released yet                                                                                                    | [Content Patcher](https://www.nexusmods.com/stardewvalley/mods/1915), [Ridgeside Village](https://www.nexusmods.com/stardewvalley/mods/7286)       |
| [German SVE Textures](GermanSVETextures/)   | Translates Stardew Valley Expanded's textures into German.                                          | Not released yet                                                                                                    | [Content Patcher](https://www.nexusmods.com/stardewvalley/mods/1915), [Stardew Valley Expanded](https://www.nexusmods.com/stardewvalley/mods/3753) |

## 🛠️ Development

The scripts need Node.js 22.2 or newer and have no dependencies. Without a mod name they run for every Content Patcher mod.

| Command                                    | What it does                                                  |
| ------------------------------------------ | ------------------------------------------------------------- |
| `pnpm check [mod]`                         | Validate manifest.json, content.json and i18n                 |
| `pnpm build [mod]`                         | Zip a mod into `_releases/`                                   |
| `pnpm dev [mod]`                           | Link a mod into the game's Mods folder and start SMAPI        |
| `pnpm export [mod]`                        | Export the pack's PNGs from the Paint.NET documents in `pdn/` |
| `pnpm release <patch\|minor\|major> <mod>` | Release a mod from `## [Unreleased]` in its changelog         |

Set `STARDEW_PATH` if the game isn't in the default Steam folder, and `PAINTDOTNET_DIR` if Paint.NET isn't in `C:\Program Files\paint.net`.
