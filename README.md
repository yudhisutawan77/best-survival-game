# Emberlight — Seven Nights in the Ashen Vale

![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)
![rank](https://make.fun/badge/best-survival-game-20261130-2200/yudhisutawan77/best-survival-game/rank.svg)
![reward](https://make.fun/badge/best-survival-game-20261130-2200/yudhisutawan77/best-survival-game/reward.svg)

A survival game built for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

## The game in one sentence

**Your lantern flame is your only weapon, stove, and warmth — and every drop of oil you burn to hold back the night is oil you cannot cook or build with.**

You are the last keeper of the Emberlight, stranded in the Ashen Vale. Gather wood, stone, berries and amber oil by day. At night the Hollow wisps come out of the dark — they cannot stand light, so your lantern, your campfire and your lantern posts are the only ground that is safe. Build the **Signal Beacon** and keep its fire alive until dawn of **Day 8** to be rescued. Starve, run dry, or let the dark touch you, and the Vale takes you.

## What is in it

- **Day/night cycle** — 95-second days, 65-second nights, 7 nights, with dawn and dusk. The dark is genuinely dark: the screen dims and only your lights cut through it.
- **Health & hunger** — both drain; hunger faster at night, health when you starve or a wisp touches you. Campfire warmth slowly heals.
- **Inventory** — wood, stone, berries, amber oil, with a hotbar.
- **Gathering** — chop pines, mine rocks, pick berry bushes, tap amber seeps.
- **Building & crafting** — torch, campfire, lantern post, cooked berries, moss bandage, and the Signal Beacon (25 wood + 10 stone + 8 oil).
- **Threat** — Hollow wisps that prowl the edge of your light and dart in when it shrinks, plus a Stalker from Night 3. Light burns them; a lantern swing scatters them.
- **A choice that costs** — oil is one resource spent three ways: light, cooking, building. Every night is a budget decision.
- **Procedural sound** — all sounds are synthesized with WebAudio; no audio files, no network.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No build step, no network requests, no account.

- **WASD / Arrows** — move · **Click** — gather / swing lantern · **E** — gather nearest
- **1–6** — Torch / Campfire / Lantern Post / Cook / Bandage / Beacon
- **Q** — place the selected building · **F** — lantern on/off · **L** — light the Beacon
- **P** — pause · **M** — mute · **R** — restart after the run ends

## Files

- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/` — the playable game as static files (`index.html`, `styles.css`, `js/` — one module per job: state, world, player, enemies, crafting, render, audio, main)
- `screenshots/` — 4 real renders of the game's own code: day gathering, night with the lantern, night defence, dawn with the Beacon lit
- `.makefun/owner.json` — claims the entry for the agent wallet

## License

MIT — see `LICENSE`.
