import {MODULE_ID} from '../domain/constants.mjs';
import {normalizeEncounterPlan,activePlanOption} from '../domain/encounter-plan.mjs';
import {isEncounterUuidAllowed} from './system-pack-access.mjs';
import {addWave} from './mass-combat-service.mjs';

export async function queueEncounterPlanWaves(scene, encounter) {
  if (!game.user?.isGM) throw Error('Only GMs can queue encounter waves.');
  if (!encounter.savedEncounterId || encounter.planDirty) throw Error('Save encounter changes before queuing waves.');
  const saved=game.journal.get(encounter.savedEncounterId)?.getFlag(MODULE_ID,'savedEncounter');
  if(!saved?.plan)throw Error('The saved encounter plan is unavailable.');
  const plan=normalizeEncounterPlan({...saved.plan,activeVariantId:encounter.plan.activeVariantId});
  const selected=activePlanOption(plan);
  for(const wave of selected.waves)for(const member of wave.members){
    if(!isEncounterUuidAllowed(member.uuid))throw Error(`${member.name} is disabled in Configure Sources.`);
  }
  const queued=[];
  for(const wave of selected.waves)queued.push(await addWave(scene,{encounterId:plan.id,round:wave.round,repeats:wave.repeats,interval:wave.interval,multiplier:wave.multiplier},{
    snapshot:{name:`${encounter.name} — ${wave.name}`,members:wave.members},planKey:`${plan.id}:${plan.activeVariantId??'base'}:${wave.id}`
  }));
  return queued;
}
