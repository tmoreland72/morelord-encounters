import { MODULE_ID } from "../domain/constants.mjs";

export function publishEncounterApi(open, game = globalThis.game) {
  const api = { open,
    sceneEncounterOptions: async () => (await import('../services/scene-encounter-integration.mjs')).sceneEncounterOptions(),
    prepareSceneEncounter: async options => (await import('../services/scene-encounter-integration.mjs')).prepareSceneEncounter(options),
    openSceneEncounter: async encounter => (await import('../services/scene-encounter-integration.mjs')).openPreparedSceneRoster(encounter),
    openSavedEncounter: async (id, options) => (await import('../services/scene-encounter-integration.mjs')).openSceneRoster(id, options),
    savedCombatEncounters: async () => (await import('../services/scene-encounter-integration.mjs')).savedCombatEncounters(),
    openMassCombatEncounter: async id => (await import('../services/scene-encounter-integration.mjs')).openSceneEncounter(id),
    prepareSceneCombat: async combatId => {
      const combat = game.combats.get(combatId);
      const scene = combat?.scene;
      if (!scene) throw Error('The new combat scene is unavailable.');
      return (await import('../services/mass-combat-service.mjs')).prepareSceneCombat(scene, combat);
    }
  };
  game.modules.get(MODULE_ID).api = api;
  globalThis.MorelordEncounters = api;
  return api;
}
