# Morelord Encounters 0.5.0

## What Changed

### Improvements

- Add Edit Saved Encounter to update names, GM-only Notes, starting creatures, and reinforcements while preserving journal IDs and pages.
- Simplify reinforcement setup to cards selecting a saved roster, arrival round, and quantity, with optional Repeat settings.
- Remove objective and variant controls; preserve existing stored prototype data for compatibility.
- Load saved reinforcements directly in Mass Combat with schedule previews, GM Notes, duplicate protection, and Configure Sources validation.
- Reuse Core cards, number controls, details, and footers with readable wide and narrow layouts.

- Show saved-roster creature cards in the encounter editor, including reinforcement previews and Actor-sheet actions.

- Add Reinforcement opens a separate form; only confirmed definitions appear as summary cards with Edit and Remove actions. Cancel leaves no placeholder.

- Preserve the combat-sort wrapper chain for every comparison, fixing the libWrapper conflict warning with Monk’s Combat Details while retaining reinforcement marker priority.

- Mark saved encounter cards with a reinforcement-count badge when they contain reinforcement definitions.

- Mass Combat Load Encounter schedules starting creatures as a round-one wave and saved reinforcements together, including older encounters without reinforcement plans. No separate starting-creature placement is required.

## Compatibility

- Verified Foundry build: 14.371. Existing supported minimum and maximum bounds are preserved.
- Requires Morelord Core 0.10.0 or later.
