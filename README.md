# Morelord Encounters

The encounter builder refreshes Morelord Core account access before showing source books. Opening Encounters settings first is unnecessary; D&D 5e Configure Sources remains the primary filter and account access further limits the available books.

Imported NPCs are available by source book, including adventure-only Actors such as Urban Ranger and Chaplain. The catalog retains same-name entries from selected sources, labeled World or Server beside their book/source text. Multiple world copies remain available at their own CRs. Custom encounters include friendly NPCs. See the [GM manual](docs/gm-manual.md#custom-encounters) for source restrictions and reference behavior.

Final combat rosters offer **Place Monsters**, which uses native D&D 5e group placement, as Tidy Sheets’ **Place Members** does. It places the full roster quantities on the viewed scene. See the [GM manual](docs/gm-manual.md#saved-encounters) for requirements, cancellation, and repeated placement.

In verified Dev1 as GM, close the builder and Encounters settings, then run `const { runSourceStartupTests } = await import('/modules/morelord-encounters/scripts/testing/source-startup.mjs'); await runSourceStartupTests();`. This shared-runner regression emulates cold access in memory, checks the first-open books against enabled account sources, and restores its overrides without changing source selections.

For placement, close the roster and run `const { runMonsterPlacementTests } = await import('/modules/morelord-encounters/scripts/testing/monster-placement.mjs'); await runMonsterPlacementTests();`. It uses disposable actors and a scene to check native placement quantities, cancellation, and duplicate-click protection, then restores the viewed scene and removes its fixtures. Both regressions passed in Dev1 on Foundry 14.370 / D&D 5e 6.1.1; reports are in `test/in-game-reports/2026-11-23-*.json`.

**Mass Combat is an alpha feature in version 0.2.0.** It is available for testing and feedback; controls and behavior may change, and bugs may remain. See the [GM manual](docs/gm-manual.md#mass-combat).

Published Drakkenheim encounters require a **Morelord Gaming Champion subscription** and the official **Dungeons of Drakkenheim** and **Monsters of Drakkenheim** Foundry modules. The selector is labeled **Encounter Location**. Actor resolution prefers Monsters of Drakkenheim, then other official Drakkenheim sources and installed D&D core compendiums that dnd5e Configure Sources still enables. System SRD packs are used only when that setting leaves them enabled. Original imported adventure-only NPCs remain usable when no compendium replacement exists. Missing sources remain explicit. Published result paragraphs use Core's normal body weight and no longer display a JavaScript function signature.

The resolver reconciles the official table titles **Living Ruin** and **Hooded Lanterns Scouts** with the book headings **Living Ruins** and **Hooded Lantern Patrol**. Both Living Ruin results offer the four CR 5 adventure elementals, not the CR 0 summon template. Results without creatures retain their travel or follow-up instructions and omit monster-drag help. The source audit checks all 117 results across eight tables for missing descriptions and unresolved creatures; the Dev1 regression also checks expected creature-free results and the actual Living Ruin roster window.

Optional reporting: with a compatible Core and fresh GM consent, builder/selection/roster opens and generation errors are reported without account linking. Core owns privacy, transport and sanitized errors; see [Core telemetry](../morelord-core/TELEMETRY.md). Existing Core versions keep working without reporting. The website endpoint must be deployed before release.

A standalone combat and non-combat encounter builder for Foundry VTT v14 and D&D 5e.

Enable the module, enter a world as a GM, and open **Morelord Tools** in the scene controls. Click **Morelord Encounters** (the hydra icon) to launch the encounter builder. The button is GM-only. A script macro opens that same window:

```js
await game.modules.get("morelord-encounters").api.open();
```

`MorelordEncounters.open()` is the same call.

Choose **Combat Encounters** for Random Encounters, Custom Encounters, published Drakkenheim Encounters, and Saved Encounters, or **Guide Me Encounters** to create a non-combat situation even when its setting is unknown. Custom encounters provide a filterable monster browser with a live difficulty rating. Every completed roster presents linked, draggable monster Actors and Start Over, Save, and Close controls. Saved encounters are stored privately for GMs in the current world.

## Guided non-combat encounters

**Guide Me Encounters** asks about setting, interaction, story purpose, and pressure, with an optional campaign connection. Leave **Choose for me** or **Surprise me** selected for anything undecided. **Generate Situation** creates a scene with an opening, GM truth, motivations, approaches, optional checks, pressure, success, setbacks, walk-away consequences, and a reward or campaign connection.

The library contains 60 original situations across conversation, investigation, rescue, obstacles, and discovery, with eight possible settings. Generation runs locally without an AI service, monster packs, or a selected party. Pressure changes suggested DCs and the cost or urgency of setbacks; this is GM guidance, not a combat difficulty calculation. Checks are suggestions and do not send roll requests or modify Actors.

Expand **Edit this scene** to change any text. **Save** stores an independent snapshot; reopen it through **Combat Encounters → Saved Encounters**. **New Scene** replaces the current draft using the same answers and avoids repeating the immediately preceding situation. Save edits before replacing a draft. **Start Over** returns to setup with your current configuration. **Save as Default** also remembers guided mode and its answers. Saving an edited scene again creates another snapshot; it does not overwrite earlier saves.

### Guided workflow verification

Run `npm test` for isolated checks. In a development world, close Encounters windows and run this as GM in a browser console or Script macro:

```js
const { runGuidedEncounterTests } = await import("./modules/morelord-encounters/scripts/testing/guided-encounters.mjs");
console.log(JSON.stringify(await runGuidedEncounterTests(), null, 2));
```

This opt-in suite uses Core's in-game runner. It verifies mode switching, unknown-setting defaults, answer persistence, generation, editing, private saves, reopening, and regeneration. It deletes its own temporary Journal Entry and restores changed default settings. It does not alter existing saved encounters, Actors, or tokens. See Core's `IN-GAME-TESTING.md` for the shared runner and full visual verification requirements.

Generated styles include Pack Skirmish, Boss Battle, Boss and Minions, The Horde, Elite Team / Mirror Team, and Random.

Boss Battle chooses creatures from the available XP tier closest to the party's difficulty target. Regenerating or rerolling the boss varies the creature within that tier, rather than randomly shifting its strength. Equally close tiers favor the lower XP; if there is no other boss in the chosen tier, reroll keeps the current creature. Restricted source selections may leave only a tier far from the target; review the displayed total and target XP.

Boss Battle keeps the closest XP tier. Pack, Boss and Minions, and Random vary creature count and Challenge Rating inside the 2024 XP budget and a character-count cap. The Horde is always ten of one creature from the enabled sources, chosen from the highest Challenge Rating whose ten-fold XP fits that budget, and it warns when none do. Elite Team is one rival per selected character. Each rival starts at the Challenge Rating nearest that character's level, then those ratings step down evenly until the total fits the XP budget. It warns only when even the lowest ratings still do not fit, and it does not drop a rival. Moderate stays at or under the number of player characters; NPC companions add XP and do not raise that cap. Group traits such as Coven, Death Glare, Pack Tactics, and auras are kept out of packs and hordes, and a warning appears when a roster still stacks them or outnumbers the characters. Individual rerolls preserve creature XP and quantity, retaining the current creature when no eligible same-XP alternative exists. The monster pool is only compendiums enabled in dnd5e Configure Sources and selected in Encounter Source. A license tier does not insert SRD packs, and references to a disabled pack are skipped.

In-game regression: after selecting sources containing CR 4 and CR 5 creatures, run `const { runEncounterStrengthTests } = await import("./modules/morelord-encounters/scripts/testing/boss-strength.mjs"); console.log(await runEncounterStrengthTests());` in the Foundry console. This uses Core's runner and the loaded source catalog to check all six styles and repeated rerolls without changing world data.

Monster sources follow explicit Morelord Core features: `encounters.standard` enables SRD creatures, while `encounters.premium` enables every installed monster source book, including SRD, core, and third-party content. Source selection is tracked at the individual book level even when Foundry combines several books into one constructed compendium index.

## Product goal

The completed workflow will produce a ready-to-use encounter containing linked monster Actor documents. The GM will be able to review the generated roster and drag its monsters directly into a scene.

Integration entry points for Morelord Journeys, Morelord Craftworks, and other modules will be added after the standalone workflow is established.

## Installation

Install Morelord Encounters and its required Morelord Core dependency in Foundry using this permanent manifest URL:

```text
https://raw.githubusercontent.com/tmoreland72/morelord-encounters/main/module.json
```

## Release workflow

Morelord Encounters uses the standard Morelord Foundry module release workflow. Dispatch **Release** from the `main` branch (`.github/workflows/release.yml`). Project-specific settings are stored in `release.config.json`. See `RELEASING.md` for the workflow inputs, secrets, and local equivalents.

The workflow uses the repository secrets `RELEASE_PUBLISH_TOKEN` (website release feed) and `FOUNDRY_RELEASE_TOKEN` (Foundry VTT package listing). A normal run builds the ZIP, creates the GitHub Release, publishes that release to Foundry, and publishes it to `https://morelordgaming.com/releases`. `release.ps1` rebuilds the root `CHANGELOG.md` from `release-notes/` and commits it with `module.json`.

`release.config.json` does not set `documentationWebsiteRepository`. The release does not request a documentation deployment from `tmorelord72/morelord-gaming-web`. Marketplace's repository-dispatch step returns 403 with the Actions `GITHUB_TOKEN`, and the parked Marketplace PR that adds `DOCS_DISPATCH_TOKEN` was not copied. The website release record still publishes with `RELEASE_PUBLISH_TOKEN`.

Local website publishing credentials belong in an untracked `.env` file copied from `.env.example`:

```text
RELEASE_PUBLISH_TOKEN=your-token-here
```

Release notes use the standard filename format `release-notes/RELEASE-NOTES-x.y.z.md` and must include a `## What Changed` section. Those per-version files stay out of the release archive. `release.ps1` rebuilds the root `CHANGELOG.md` from them, newest version first, and packages that file at the root of the release ZIP for GitHub and in-Foundry changelog viewers.

Every release must also include current product documentation in `docs/`. The documentation landing page and manuals must identify the release version. Because `docs/` is a required release path, packaging fails if product documentation is missing. The release script still requires the landing-page frontmatter version to match the release.

Validate the cumulative changelog and release ZIP without modifying the working tree:

```powershell
.\release.ps1 -ValidateOnly
```

Validate a release without modifying GitHub or the website:

```powershell
.\release.ps1 -Version 0.1.0 -DryRun
```

Publish the release:

```powershell
.\release.ps1 -Version 0.1.0
```

The workflow validates the repository and release notes, updates `module.json`, rebuilds `CHANGELOG.md`, builds and verifies the Foundry ZIP, commits and tags the release, pushes it, creates the GitHub Release, publishes the package to Foundry VTT, and publishes the same release metadata to MorelordGaming.com. Draft and prerelease builds skip the public website feed. `publish_only` republishes an existing version with `-WebsiteOnly` and then `-FoundryOnly`.


The party selector uses Core’s standard actor selection cards and shared eligibility: player-owned characters plus character and NPC members of the primary party. NPCs outside that party and unowned characters outside it are excluded. Select participating pets and summons in Verify Party; saved selections are preserved, so select newly added companions explicitly. NPC cards show CR and their XP contribution. Each selected NPC adds its XP value (falling back to CR-derived XP) to every difficulty budget, after the Deadly multiplier on character budgets. This is an estimate, not an official NPC-to-character conversion; deselect companions that will not fight.

To regression-test companion selection in Foundry, close Encounters windows and run as GM; the test creates its own NPC:

```js
const { runPartyCompanionTests } = await import("./modules/morelord-encounters/scripts/testing/party-companions.mjs");
console.log(await runPartyCompanionTests());
```

The check uses Core's in-game runner, verifies NPC selection and budget contributions, and closes its window without saving or changing world data. Live visual review, including narrow windows and themes, remains a separate verification step.


The read-only Encounters Settings page has a Core page footer with a Close action; content scrolls independently.


Settings use Morelord Core’s shared headers, sections, content cards, settings rows, and footer. Descriptions remain beside checkboxes at narrow widths.


Settings separates Morelord Account management from Monster Sources. Account connection and refresh controls appear in the account section above the source-access cards.

Guide Me now includes 60 original situations (12 per interaction) and remembers recently generated situations in this browser. Unseen matching situations appear before repeats. See the [GM manual](docs/gm-manual.md) and [Encounter Story implementation notes](docs/encounter-stories-design.md).

Encounter Stories also includes **The Ninth Bell** (Eldritch Horror, 180 minutes), **The Ferry of Promises** (Fantasy, 150 minutes), and **The House That Kept Tomorrow** (Eldritch Horror, 210 minutes). Each has six private GM pages, read-aloud passages, clues, alternative solutions, and a complete ending. These three require no creature pack; optional combat can be added through the existing builder. Their optional Craftworks rewards start at Challenge 0–4.

Encounter Stories is now the third builder option. Premium GMs can create the original Brother's Keeper template or author a blank story, edit native GM journals, duplicate independently, and change prepared rosters through the Combat Encounters custom builder. Brother's Keeper requires the core Monster Manual; its hoard opens Morelord Craftworks at Challenge 5–10. See the [GM manual](docs/gm-manual.md#encounter-stories-premium).

Encounter Stories uses a left-aligned **+ Create a Story** toolbar and top-right card copy/pencil icons. Story categories are Fantasy or Eldritch Horror; reading views omit campaign/region/plane metadata. Player-safe passages use **Read aloud** callouts, separate from private GM guidance.

## Release dependency

This release requires Morelord Core 0.11.0 or newer. The Encounters button registers with Core's Morelord Tools control. Optional integrations remain optional.

Per-version release history lives in `release-notes/`. The packaged root `CHANGELOG.md` is the cumulative history. Foundry links to the GitHub Releases page through the manifest `changelog` URL. Use the module-local `/tmp/` directory for working files; it is ignored by Git and excluded from release packages.

## Mass combat (working tree)

The fourth encounter type, **Mass Combat**, shows embedded controls inside the existing Encounters window: schedule saved combat encounters as round-start waves, resume interrupted arrivals, and resolve group attacks with a separate damage preview/apply step. Game Master is optional; install the matching updated Core build. **Attack Group** contains living NPC groups; **Attack Target** includes groups and individual NPCs and PCs, with enemies by disposition first. **Show Group Attacks** defaults off and is available only after combat starts. Deployed monsters share one turn per type, and action buttons update in place. Group attacks require D&D5e 6.0.3+ while encounter generation retains 5.3+ support. See [the GM manual](docs/gm-manual.md#mass-combat) for all controls, limits, and verification status.

Saved encounters retain creature references, quantities, GM Notes, and reinforcement definitions. Mass Combat's **Load Encounter** section selects a **Saved Encounter**, previews its full schedule and Notes, and queues the starting roster once at round one plus its defined reinforcements. Starting creatures deploy automatically when native combat starts; no manual placement is needed. Legacy saves without reinforcement plans work too. Stable starting-wave identities and existing reinforcement keys prevent duplicate loads, including after editing a legacy save. Ending combat clears schedules while preserving saves and deployed creatures.

Mass Combat prepares each participating NPC type’s shared initiative before the first native turn, including whichever group acts first. The shared Attack dropdown selects native weapon or saving-throw activities and updates their fields. Saving throws use each target’s native bonuses, activity-defined full/half/no damage, defenses and temporary HP, with a private preview before application. A saved wave **Rounds between arrivals** of 1 means every round.

Combined attacks keep on-hit saves with their parent weapon, accept zero-damage saving throws, and default a directly named/linked repeated-weapon Multiattack count. Save results appear with attack results; non-damage effects remain GM-controlled. Mixed weapon routines use separate batches.

Legacy round-zero data is migrated to positive schedules without deleting deployed counts or saved sources. Unstarted waves become round 1; waves already underway preserve their next cadence. The retained `roundZeroWaveCheck` export in `scripts/testing/round-zero-waves.mjs` now verifies migration and rejection of new zero values; the older round-zero arrival report remains historical evidence.

Mass Combat UX: choose a saved encounter instead of re-entering wave fields. Empty schedules are hidden, and selectable wave cards provide **Remove Wave**, **Pause Wave** / **Enable Wave**, plus **Pause All Waves** and **Enable All Waves**. Paused cards show a Paused badge, dashed border, and muted quantities while remaining selectable. All-waves controls override individual pauses. **Close** remains in the fixed footer. Group attacks cycle across living targets. Custom rosters use **Save Encounter**.

Mass Combat verification: `node tools/verify-mass-combat-ux.mjs` passed as Chuck in verified Dev1 on Foundry 14.370 / D&D 5e 6.1.1 on November 23, 2026. Eight shared-runner checks cover the controls, per-wave/all-wave pauses, placeholder priority above extreme ordinary initiative, exclusion of placeholders from rolls, round-start arrivals through startCombat/nextRound/nextTurn, real fresh group rolls, duplicate suppression, source-data migration, group attacks, native activities/saves, and damage application. Twelve 560px/720px dark/light layout measurements passed. Evidence is `test/in-game-reports/2026-11-23-mass-combat-ux.json` and the matching `mass-ux-*.png` captures. Owning-module checks are `massCombatUXCheck`, `roundStartWaveCheck`, and the legacy migration check, run through Core's shared runner.

Offline validation: Core 255/255 and Encounters 139/139 Node checks passed; the six-module Core design-system check passed. The earlier Game Master release-metadata failures are outside this scheduling change. Other active-module windows were not separately live retested.


### Saved encounter Notes and reinforcements (next update)

Edit Saved Encounter provides name, plain-text GM Notes, starting creatures, and reinforcement cards. **Add Reinforcement** opens a separate definition form for saved encounter, arrival round, quantity, and optional Repeat settings. Only confirming that form adds a summary card; Edit Reinforcement reopens it, and Cancel leaves no placeholder. No objective or variant controls remain. Existing version-1 plan data is preserved internally for compatibility, including its last active roster and queue identities. Notes use the separate `gmNotes` key, preserving legacy published `notes` arrays. Save Changes updates the existing journal without replacing pages or ownership.

Dev1 regression: run `verifyEncounterPlan` from `scripts/testing/encounter-plan.mjs` through Core `runInGameTests`. It verifies Notes save/reload/cancel/plain-text display, private saving, source-filtered creature editing, saved reinforcement selection, repeat controls, journal preservation, and Mass Combat loading without duplicates. Evidence is in `test/in-game-reports/2026-12-03-saved-encounter-editor.json`; reinforcement, Notes roster, and Mass Combat captures cover dark/light themes at 1000px and 560px. A disposable scene is viewed only in the automated browser and its original scene is restored.

Development preview: **Adjust CR** in custom and final rosters opens immediate step-up/down stat comparisons. **Save Adjusted NPC** creates a private copy and updates the roster; save the encounter separately. See the [GM manual](docs/gm-manual.md#adjusting-npc-cr) for the scaling formula and limits.
