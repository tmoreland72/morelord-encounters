import {MODULE_ID} from '../domain/constants.mjs';
import {normalizeEncounterPlan,activePlanOption,encounterPlan} from '../domain/encounter-plan.mjs';
import {isEncounterUuidAllowed} from './system-pack-access.mjs';
import {addWave} from './mass-combat-service.mjs';

export async function queueEncounterPlanWaves(scene, encounter, {includeStartingRoster=false}={}) {
  if (!game.user?.isGM) throw Error('Only GMs can queue encounter waves.');
  if (!encounter.savedEncounterId || encounter.planDirty) throw Error('Save encounter changes before queuing waves.');
  const saved=game.journal.get(encounter.savedEncounterId)?.getFlag(MODULE_ID,'savedEncounter');
  if(!saved||saved.kind==='guided'||(!saved.plan&&!includeStartingRoster))throw Error('The saved encounter plan is unavailable.');
  const plan=saved.plan?normalizeEncounterPlan({...saved.plan,activeVariantId:encounter.plan?encounter.plan.activeVariantId:saved.plan.activeVariantId}):encounterPlan(saved);
  if(!saved.plan)plan.id=`saved:${encounter.savedEncounterId}`;
  const selected=activePlanOption(plan);
  const waves=[...(includeStartingRoster&&selected.members.length?[{id:'starting-roster',startingRoster:true,name:'Starting creatures',members:selected.members,round:1,repeats:1,interval:1,multiplier:1}]:[]),...selected.waves];
  for(const wave of waves){
    if(wave.members.reduce((sum,member)=>sum+member.count,0)*wave.multiplier>200)throw Error('Deploy at most 200 creatures per wave.');
    for(const member of wave.members){
      if(!isEncounterUuidAllowed(member.uuid))throw Error(`${member.name} is disabled in Configure Sources.`);
    }
  }
  const queued=[];
  for(const wave of waves)queued.push(await addWave(scene,{encounterId:plan.id,round:wave.round,repeats:wave.repeats,interval:wave.interval,multiplier:wave.multiplier},{
    snapshot:{name:`${encounter.name} — ${wave.name}`,members:wave.members},planKey:wave.startingRoster?`saved:${encounter.savedEncounterId}:starting-roster`:`${plan.id}:${plan.activeVariantId??'base'}:${wave.id}`
  }));
  return queued;
}
