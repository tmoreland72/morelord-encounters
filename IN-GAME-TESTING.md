# Creature source copies — December 14, 2026

## Optional Game Master Scenes integration — December 14, 2026

The owning Game Master regression is `node tools/verify-scenes-favorites.mjs` in that repository, using Core's shared runner in verified Dev1. It creates a private saved fixture roster, assigns it to a Scene, plays that Scene, checks the selected Mass Combat encounter and queued wave run, then intentionally replays and verifies a new combat binding with exactly one fresh wave. Previous native combat documents remain; the test removes its own documents and restores settings/scene/combat activity. `Game Master/tests/in-game-reports/2026-12-14-scenes-favorites.json` passed on Foundry 14.371 / dnd5e 6.1.2 with no browser errors. All 162 Encounters tests passed. This integration reuses existing wave scheduling and Core scene readiness; it adds no window patches or local UI styling. Documentation is staged locally only.

## Primary window stacking regression — December 14, 2026

Run `node tools/verify-world-actors.mjs` in verified Dev1. The check asserts that setup, custom builder, and final roster are ordinary application windows. It opens native Actor sheets over an overlapping custom builder and uses the browser's foreground hit test to verify the sheet is visible above its parent. Before evidence: `test/in-game-reports/2026-12-14-stacking-before-world-actors.json` reproduces “Actor sheet opened behind the primary Encounters page.” After evidence: `test/in-game-reports/2026-12-14-stacking-after-world-actors.json` passes on Dev1, Foundry 14.371 / D&D5e 6.1.2, using installed files without overlays. Game Master's original popup classification is retained. Core's existing page-layout and footer components are reused. Documentation changes remain local; no website deployment is authorized.

The World/Server workflow also passed in Dev1 on December 14; the earlier Setup blocker below is historical. Dark/light screenshots at 1200px and 900px are adjacent to the reports.

Encounters now retains same-name world and server entries, with World/Server storage labels and unchanged UUIDs. The regression covers one server copy and two world copies at different CRs, source-only selection, overlapping source selection, custom roster UUID preservation, and disabled-source filtering. Core's card tests verify labels remain visible on compact cards and that existing consumers retain their default presentation. The owning live regression is `worldActorsCheck` in Encounters' `scripts/testing/world-actors.mjs`, run through Core's shared runner in verified Dev1. Core 293/293 and Encounters 162/162 tests passed, as did the seven-module design-system check. Craftworks passed 204 tests with one existing skip and Game Master passed 183 tests, covering shared-component consumers. Website preview documentation deployment 49322120718 succeeded and both live guides were checked. Live testing and rendered UI verification remain pending: the running server is at Setup (active:false), so Dev1 identity cannot be verified. No server restart or world launch was performed. Historical priority/deduplication evidence below describes superseded behavior.

# Morelord Encounters in-game regression tests

## Imported creature sources and duplicate priority

December 10 World Actors follow-up: the selector now offers `world` / **World Actors** for all eligible world NPCs, alongside book-specific choices and the preserved `world::` / **World Actors (No Source Book)** choice. The regression now starts from World Actors and verifies Urban Ranger and Chaplain appear there, retaining highest-local-CR selection and prepared AC/HP. The installed Dev1 check passed on Foundry 14.371 / D&D5e 6.1.2 without a script overlay; the current `2026-12-10-world-actors.json` records `world:dev1` and `overlay:false`. The source-service test also verifies that the uncredited group stays narrow and that World Actors cannot reintroduce a disabled book.

Run `node tools/verify-world-actors.mjs` with Dev1 loaded and GM Chuck available. It requires Urban Ranger and Chaplain already imported from Dungeons of Drakkenheim, current Core source APIs, account access to that book, and a party character. Close Encounters' setup, custom browser, and roster before running. The launcher refuses another world unless Troy explicitly authorizes it and `FOUNDRY_TEST_AUTHORIZED_WORLD` names that world. The owning check is `worldActorsCheck` in `scripts/testing/world-actors.mjs`, executed through Core's shared `runChecks` runner.

The regression checks source discovery, both friendly and hostile NPCs in custom encounters, continued random-generation filtering, deduplication across selected sources, imported-over-compendium priority, highest CR among local copies, native sheets, current AC/HP, private saved references, and native token placement. A temporary scene and private journal are deleted afterward; remembered source choices and existing Actors remain unchanged. No adventure import or actor creation is required.

December 10, 2026: Troy explicitly authorized the current `drakkenheim` world. The regression passed as Chuck on Foundry 14.371 / D&D5e 6.1.2, first with an isolated browser overlay and then against the installed files without an overlay. Final evidence: `test/in-game-reports/2026-12-10-world-actors.json` (`overlay:false`). Dark/light 1200px/900px browser captures are adjacent; the dark normal and light narrow captures were inspected. All 153 Encounters tests, all 287 Core tests, and Core's seven-consumer design-system check passed. Older Core APIs retain the existing compendium-only behavior. No module release was published.

## NPC CR adjustment development preview

Run only in verified Dev1 as a GM:

```js
const {runNpcScalingTests} = await import('/modules/morelord-encounters/scripts/testing/npc-scaling.mjs');
console.log(await runNpcScalingTests());
```

The Core-runner check uses an unsaved fixture NPC, steps through the actual application actions, checks no-write previews, exact reset, CR fractions and bounds, prepared AC/HP/attack bonuses, saved private NPC statistics, and saved roster references. It removes its Actor copy and Journal. Inspect the window in dark/light themes at normal/narrow widths, test keyboard controls and scrolling, and confirm the opaque footer stays visible. Also verify custom-builder and final-roster Adjust CR actions, encounter ratings, adjusted Actor sheets, dragging, Place Monsters, and reopening saved encounters.

December 10, 2026: live verification skipped because the local Foundry status endpoint identifies the loaded world as `drakkenheim`, not `dev1`. No login, world switch, or in-game test was performed. The repeatable test and visual/placement checks remain pending. The feature reuses Core's existing setting-row, stepper, table/horizontal-scroll, callout, button, disabled-reason, page-layout, footer, and website-documentation assets; no Core implementation or public API changed. Website source and local guide are updated with a development-preview notice. The isolated website snapshot at main commit `c8d87ee5057054af77d61b55a0217d9735af17de` built successfully and deployed as `dbb49605-a11f-4e07-ba86-190ea4414d90`. Headless Chrome verified the live guide, all new action labels, the preview notice and 0.5.0 version, public health (200), and anonymous auth-status protection (404). Evidence: `test/in-game-reports/2026-12-10-npc-scaling-documentation.json`. A plain HTTP client received 403; the subsequent browser check passed. All 162 Encounters Node tests and the seven-module Core design-system check passed. No module was released.

December 10 follow-up: removed the Documentation button and its unused handler from Adjust NPC CR at Troy's request. Existing Core section-heading and all other shared UI remain unchanged. Four relevant application tests, syntax validation and Core's seven-module design-system check passed. The guide correction built, deployed as `bf56d19a-5fba-4ed9-ad92-280b31151e51`, and passed a live Chrome content check. Live Foundry visual verification remains pending under the Dev1-only rule.

## Game Master Scene roster integration

Game Master's `tools/verify-scenes-favorites.mjs` uses Core's shared runner in verified Dev1 to open saved rosters and generate a Boss Battle using temporary source defaults. It verifies the resulting creature, normal roster placement window, independent combat preparation, and NPC initiative. The test restores the original defaults and removes its fixture documents. The December 15 report passes with zero browser errors. Ordinary Encounters tests pass 162/162.

## Release verification — December 15, 2026

`node tools/verify-npc-scaling.mjs` passed in Dev1 on Foundry 14.371 / dnd5e 6.1.2. The existing fixture was corrected to use a temporary world NPC and an explicit attack activity ID, matching source validation and D&D5e activity identities. The check verifies no-write previews, prepared AC/HP/attack statistics, reset, fractional CR bounds, saving an adjusted NPC, and saved roster references; its NPCs and journal are removed. Normal dark and narrow light screenshots were inspected. Evidence: `test/in-game-reports/2026-12-15-npc-scaling.json` and adjacent captures.

The December 15 Game Master owning regression supersedes the earlier Mass Combat Scene integration: saved and random generated rosters open directly, auto combat independently rolls NPC initiative, and round one remains manual. Both owning checks pass with zero browser errors.
