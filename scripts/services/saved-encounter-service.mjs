import { MODULE_ID } from "../domain/constants.mjs";
import {normalizeEncounterPlan,activePlanOption} from '../domain/encounter-plan.mjs';

export function combatRosterMembers(encounter) {
  if (encounter.plan) return structuredClone(activePlanOption(normalizeEncounterPlan(encounter.plan)).members);
  return (encounter.members ?? []).map(member => ({
    uuid: member.uuid, name: member.name, img: member.img,
    count: encounter.published ? member.rolledQuantity ?? member.count : member.count
  }));
}

function snapshot(name, encounter) {
  const saved = encounter.kind === 'guided' ? structuredClone({...encounter,name})
    : {name,kind:'roster',members:combatRosterMembers(encounter)};
  if(encounter.gmNotes!==undefined){
    if(typeof encounter.gmNotes!=='string'||encounter.gmNotes.length>10000)throw Error('Notes must contain at most 10,000 characters.');
    saved.gmNotes=encounter.gmNotes;
  }
  delete saved.savedEncounterId;delete saved.planDirty;
  if (encounter.plan) saved.plan=normalizeEncounterPlan(encounter.plan);
  return saved;
}

export function getSavedEncounters() {
  if (!game.user?.isGM) throw new Error("Only GMs can access saved encounters.");
  return Array.from(game.journal ?? [])
    .filter(journal => journal.getFlag(MODULE_ID, "savedEncounter"))
    .map(journal => ({
      id: journal.id,
      name: journal.name,
      encounter: snapshot(journal.name, journal.getFlag(MODULE_ID, "savedEncounter"))
    }));
}

export async function saveEncounter(name, encounter) {
  if (!game.user?.isGM) throw new Error("Only GMs can save encounters.");
  name = String(name ?? "").trim();
  if (!name) throw new Error("Enter an encounter name.");
  const saved = snapshot(name, encounter);
  if (saved.plan) saved.plan.id=crypto.randomUUID();
  const journal = await JournalEntry.create({
    name,
    ownership: { default: 0 },
    flags: { [MODULE_ID]: { savedEncounter: saved } }
  });
  return { id: journal.id, name, encounter: saved };
}

export async function updateSavedEncounter(id, name, encounter) {
  if (!game.user?.isGM) throw Error('Only GMs can save encounters.');
  const journal=game.journal.get(id);
  if (!journal?.getFlag(MODULE_ID,'savedEncounter')) throw Error('That saved encounter is unavailable.');
  name=String(name??'').trim();if(!name)throw Error('Enter an encounter name.');
  const saved=snapshot(name,encounter);
  await journal.update({name,[`flags.${MODULE_ID}.savedEncounter`]:{...journal.getFlag(MODULE_ID,'savedEncounter'),...saved}});
  return {id:journal.id,name,encounter:saved};
}

export async function deleteSavedEncounter(id) {
  if (!game.user?.isGM) throw new Error('Only GMs can delete saved encounters.');
  const journal = game.journal.get(id);
  if (!journal?.getFlag(MODULE_ID, 'savedEncounter')) throw new Error('That saved encounter is unavailable.');
  await journal.delete();
}
