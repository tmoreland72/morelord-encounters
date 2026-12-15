---
title: Morelord Encounters Documentation
description: Build monster rosters and guided non-combat situations in Foundry VTT.
slug: morelord-encounters
product: morelord-encounters
version: 0.6.0
foundry: 14
order: 0
---

# Morelord Encounters Documentation

**Mass Combat is in alpha.** It is available for testing and feedback; controls and behavior may change, and bugs may remain. See the [Mass Combat instructions](gm-manual.md#mass-combat).

## See Encounters in action

<p class="docs-video-intro">
	Take a guided tour of building rosters, running encounters, and placing creatures on the scene.
</p>

<div class="docs-video">
	<iframe
		src="https://www.youtube-nocookie.com/embed/xADXldd1oRE"
		title="Morelord Encounters demo"
		loading="lazy"
		allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
		allowfullscreen
	></iframe>
</div>

<p class="docs-video-intro">
	Mass Combat tutorial (alpha, 20:22): save a roster, set up and deploy waves, resolve group attacks, and pause a wave.
</p>

<div class="docs-video">
	<iframe
		src="https://www.youtube-nocookie.com/embed/7qW947oLnfY"
		title="Run Mass Combat with Waves and Group Attacks | Morelord Encounters for Foundry VTT"
		loading="lazy"
		allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
		allowfullscreen
	></iframe>
</div>

Morelord Encounters is a Game Master tool for building D&D 5e encounters from monster compendiums already installed in Foundry Virtual Tabletop. Champion GMs with the official Drakkenheim modules can also generate published Drakkenheim encounters with GM descriptions and draggable Actors. It verifies the adventuring party, calculates a difficulty target where applicable, respects Morelord Gaming content access, and generates encounter compositions for the GM to review.

Choose Random Encounters, Custom Encounters, published Drakkenheim Encounters, or Saved Encounters. Party and monster-source lists offer Select All and Unselect All controls. The party list is a two-column grid. Sources without eligible monsters are omitted. dnd5e Configure Sources is the primary compendium filter; Encounter Source narrows that set. The system SRD packs are identified separately as 5.1 and 5.2 and are used only when that primary filter leaves them enabled and Encounter Source selects them.

The **Guide Me Encounters** workflow adds non-combat situations, including when the setting is undecided. Answer optional questions about the setting, interaction, and story purpose, choose the pressure, and add a campaign connection. Edit the resulting scene's motivations, approaches, checks, and consequences, then save it alongside existing encounters. The library contains 60 original offline situations and needs no party or monster sources. **Combat Encounters** retains the established workflows and opens all saved encounters.

The final roster contains Actor links that can be opened for inspection or dragged directly onto the current scene. Its footer provides Start Over, Save, and Close. Saved encounters are private to GMs in the current world and can be reviewed as cards before reopening. The roster also offers an optional encounter Stealth roll using the lowest creature modifier.

## Choose a guide

- [Player Guide](player-guide.md) — player participation, shared handouts, document permissions, and the GM-only scope of the builder.

- [Game Master Manual](gm-manual.md) — installation, account access, encounter setup, guided non-combat situations, generation, saved encounters, Drakkenheim rivals, Actor sheets, and scene placement.

These instructions describe Morelord Encounters 0.4.5, including the guided workflow, for Foundry Virtual Tabletop v14 and D&D 5e 5.3 or later, with Morelord Core 0.11.0 or later. GMs open the builder from **Token Controls** in the scene controls, or from a script macro with `MorelordEncounters.open()`.

Guide Me offers 60 original situations, twelve per interaction, and remembers recent choices in this browser to avoid repeats until matching options are exhausted. The [Encounter Story implementation notes](encounter-stories-design.md) describe the editable journal-based story workflow and its remaining integration boundaries.

The included Encounter Stories also offer **The Ninth Bell**, **The Ferry of Promises**, and **The House That Kept Tomorrow**. Each has six private GM pages and a complete non-combat resolution with no creature-pack requirement. Copy an included card to prepare it; optional combat and reviewed treasure use the existing builders.

**Encounter Stories** is the third builder option for Premium GMs. Create an editable Brother's Keeper copy (core Monster Manual), or a blank story. Native journals hold prose and references; independent roster snapshots reopen in the Combat Encounters custom builder. The story's treasure action opens Craftworks Hoard for explicit GM review and award.

Encounter Stories uses a left-aligned **+ Create a Story** toolbar and top-right card copy/pencil icons. Story categories are Fantasy or Eldritch Horror; reading views omit campaign/region/plane metadata. Player-safe passages use **Read aloud** callouts, separate from private GM guidance.

The fourth encounter type, **Mass Combat**, embeds its controls in Encounters and schedules saved combat rosters as repeated waves and provides group attack previews and explicit damage application. See [Mass Combat](gm-manual.md#mass-combat) for every field and action. Mass Combat is an alpha feature and requires Morelord Core 0.11.0 or later.

Start with [First session: deploy four Skeletons and ten Zombies](gm-manual.md#first-session-deploy-four-skeletons-and-ten-zombies) to save a roster, schedule three waves, and resolve a group attack. The same manual contains [deployment field reference](gm-manual.md#wave-fields-and-actions) and [attack controls](gm-manual.md#attack-fields-and-actions).


## Saved encounter editing (next update after 0.4.6)

Save an encounter, then use **Edit Saved Encounter** to change its name, **Notes**, starting creatures, and **Reinforcements**. **Save Changes** updates the existing record; **Cancel** discards the draft. **Add Reinforcement** opens a separate form; confirming creates a summary card, while Cancel adds nothing. **Edit Reinforcement** reopens its settings. The form selects a saved combat roster, **Arrival round**, and **Quantity (roster copies)**, with optional settings under **Repeat**.

In **Mass Combat → Load Encounter**, select **Saved Encounter** and click **Load Encounter**. The starting roster becomes a round-one wave and reinforcements retain their saved timing. Start native combat to deploy the starting creatures automatically; no separate placement is needed. Encounters without reinforcements are supported, and loading again does not duplicate waves. Notes remain GM-only. See the [GM manual](gm-manual.md#saved-encounter-notes-and-reinforcements-next-update) for every field, bounds, examples, and existing-data behavior.
