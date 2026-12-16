import {getSavedEncounters} from './saved-encounter-service.mjs';
import {waitForSceneReady} from '../../../morelord-core/scripts/services/scene-ready.js';

export function savedCombatEncounters() {
  if (!game.user.isGM) throw Error('Only GMs can access saved encounters.');
  return getSavedEncounters().filter(entry => entry.encounter.kind !== 'guided').map(({id, name}) => ({id, name}));
}

export async function openSceneEncounter(id) {
  if (!game.user.isGM || !canvas.scene) throw Error('Open the combat scene as GM first.');
  await waitForSceneReady(canvas.scene);
  if (!savedCombatEncounters().some(entry => entry.id === id)) throw Error('The assigned saved encounter is unavailable.');
  const {configureEncounter} = await import('../apps/encounter-builder-dialog.mjs');
  const {mountMassCombat} = await import('../apps/mass-combat-dialog.mjs');
  const existing = foundry.applications.instances.get('morelord-encounters-configure');
  if (existing) await existing.close();
  void configureEncounter({initial: {encounterSource: 'mass'}}).catch(error => ui.notifications.error(error.message));
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const form = document.querySelector('#morelord-encounters-configure .ml-encounters-source-form');
    if (form?.querySelector('[name="encounterMode"][value="mass"]:checked')) {
      const controller = await mountMassCombat(form);
      await controller.loadEncounter(id);
      return controller;
    }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw Error('Mass Combat did not finish opening.');
}

async function drakkenheimService() {
  const {CoreAccessService} = await import('./core-access-service.mjs');
  const {DrakkenheimEncounterService} = await import('./drakkenheim-encounter-service.mjs');
  return new DrakkenheimEncounterService({coreAccess: new CoreAccessService()});
}

export async function sceneEncounterOptions(){
  const {ENCOUNTER_ARCHETYPES}=await import('../domain/encounter-generator.mjs');
  const {encounterDifficultyChoices}=await import('../domain/encounter-configuration.mjs');
  const drakkenheimTables = await (await drakkenheimService()).availableTables();
  return {drakkenheimTables,difficulties:encounterDifficultyChoices(),types:ENCOUNTER_ARCHETYPES.map(({id,name})=>({id,name}))};
}

export async function prepareSceneEncounter({mode='saved',id,drakkenheimTableId,difficulty='medium',type='random',partyUuids=[]}={}){
  if(!game.user.isGM)throw Error('Only GMs can prepare encounters.');
  const {isEncounterUuidAllowed}=await import('./system-pack-access.mjs');
  if(mode==='saved'){
    const saved=getSavedEncounters().find(entry=>entry.id===id);
    if(!saved||saved.encounter.kind==='guided')throw Error('The assigned saved encounter is unavailable.');
    if(saved.encounter.members?.some(member=>!isEncounterUuidAllowed(member.uuid)))throw Error('A saved encounter creature is excluded by Configure Sources.');
    return {...saved.encounter,savedEncounterId:saved.id,partyUuids};
  }
  if (mode === 'drakkenheim') {
    const service = await drakkenheimService();
    if (!service.isAvailable) throw Error('Drakkenheim Encounter requires Champion access and both official Drakkenheim modules with tables and monsters enabled in Configure Sources.');
    const tables = await service.availableTables();
    if (!tables.some(table => table.id === drakkenheimTableId)) throw Error('Choose an available Drakkenheim location in the Scene.');
    return {...await service.roll(drakkenheimTableId), partyUuids};
  }
  if(mode!=='random')throw Error('Choose an available encounter mode.');
  const {getDefaultEncounterConfiguration,getLastEncounterSources}=await import('../core/settings.mjs');
  const {CoreAccessService}=await import('./core-access-service.mjs');
  const {Dnd5eMonsterSourceService}=await import('./dnd5e-monster-source-service.mjs');
  const {Dnd5eMonsterCatalogService}=await import('./dnd5e-monster-catalog-service.mjs');
  const {initialSelectedSourceIds}=await import('../domain/source-tier-status.mjs');
  const {generateEncounterOptions}=await import('../domain/encounter-generator.mjs');
  const defaults=getDefaultEncounterConfiguration(),catalog=new Dnd5eMonsterCatalogService();
  const access=new CoreAccessService();
  const sources=(await new Dnd5eMonsterSourceService().availableSources()).filter(source=>access.canUseSource(source,access.access));
  const sourceIds=initialSelectedSourceIds(sources,defaults.sourceIds.length?defaults.sourceIds:getLastEncounterSources());
  if(!['easy','medium','hard','deadly'].includes(difficulty))throw Error('Choose an available encounter difficulty.');
  const selectedParty=new Set(partyUuids.length?partyUuids:defaults.partyUuids);
  const candidates=catalog.partyCandidates(),party=selectedParty.size?candidates.filter(actor=>selectedParty.has(actor.uuid)):candidates;
  if(!party.length)throw Error('Choose player characters before generating an encounter.');
  const pool=await catalog.monsterPool(sourceIds);if(pool.warning)throw Error(pool.warning);
  const options=generateEncounterOptions({monsters:pool.monsters,party,difficulty});
  const encounter=options.find(option=>option.id===type);if(!encounter)throw Error('Choose an available encounter type.');
  return {...encounter,partyUuids:party.map(actor=>actor.uuid),sourceIds};
}

/** Open the generated roster directly, reusing the standard placement controls. */
export async function openPreparedSceneRoster(encounter){
  if(!game.user.isGM)throw Error('Only GMs can open encounters.');
  const existing=foundry.applications.instances.get('morelord-encounters-roster');if(existing)await existing.close();
  const {showRoster}=await import('../apps/encounter-builder-dialog.mjs');
  let failure;
  void showRoster(encounter).catch(error=>{failure=error;});
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
    if(failure)throw failure;
    const app=foundry.applications.instances.get('morelord-encounters-roster');if(app?.rendered)return app;
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  throw Error('The encounter roster did not finish opening.');
}
export async function openSceneRoster(id,options={}){return openPreparedSceneRoster(await prepareSceneEncounter({mode:'saved',id,...options}));}
