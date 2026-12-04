const clone = value => structuredClone(value);
const id = () => crypto.randomUUID();
export const OBJECTIVE_STATUSES = ['pending', 'succeeded', 'failed'];

function text(value, label, max, required = false) {
  value = String(value ?? '').trim();
  if ((required && !value) || value.length > max) throw Error(`${label} must contain ${required ? '1' : '0'}–${max} characters.`);
  return value;
}
function integer(value, label, max) {
  if (value === '' || !Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > max) throw Error(`${label} must be a whole number from 1 to ${max}.`);
  return Number(value);
}
export function planMembers(members = [], published = false) {
  return members.map(member => ({uuid:text(member.uuid,'Creature UUID',500,true),name:String(member.name ?? ''),img:String(member.img ?? ''),
    count:integer(published ? member.rolledQuantity ?? member.count : member.count,'Creature count',Number.MAX_SAFE_INTEGER)}));
}
function normalizeOption(option) {
  const members = planMembers(option.members);
  const objectives = (option.objectives ?? []).map(objective => {
    if (!OBJECTIVE_STATUSES.includes(objective.status)) throw Error('Choose Pending, Succeeded, or Failed for each objective.');
    return {id:objective.id || id(),name:text(objective.name,'Objective',200,true),success:text(objective.success,'Success condition',2000),
      failure:text(objective.failure,'Failure condition',2000),status:objective.status};
  });
  const waves = (option.waves ?? []).map(wave => {
    const roster = planMembers(wave.members);
    const multiplier = integer(wave.multiplier,'Wave multiplier',100);
    if (!roster.length || roster.reduce((sum,member)=>sum+member.count,0)*multiplier > 200) throw Error('A wave must contain 1–200 creatures after its multiplier.');
    return {id:wave.id || id(),name:text(wave.name,'Wave name',100,true),members:roster,...(wave.encounterId?{encounterId:text(wave.encounterId,'Saved encounter ID',100,true)}:{}),
      round:integer(wave.round,'Start round',10000),repeats:integer(wave.repeats,'Deployments',100),
      interval:integer(wave.interval,'Round interval',10000),multiplier};
  });
  for (const entries of [objectives,waves]) if (new Set(entries.map(entry=>entry.id)).size !== entries.length) throw Error('Plan entries must have unique IDs.');
  return {members,objectives,waves};
}
export function normalizeEncounterPlan(plan) {
  if (plan.version !== 1) throw Error('This encounter plan version is not supported.');
  const base = normalizeOption(plan.base);
  const variants = (plan.variants ?? []).map(variant=>({id:variant.id || id(),name:text(variant.name,'Variant name',100,true),...normalizeOption(variant)}));
  if (variants.some(variant=>variant.id==='base') || new Set(variants.map(variant=>variant.id)).size !== variants.length) throw Error('Variant IDs must be unique.');
  if (new Set(variants.map(variant=>variant.name.toLowerCase())).size !== variants.length) throw Error('Give each variant a different name.');
  const activeVariantId = plan.activeVariantId || null;
  if (activeVariantId && !variants.some(variant=>variant.id===activeVariantId)) throw Error('The selected variant no longer exists.');
  return {version:1,id:plan.id || id(),base,variants,activeVariantId};
}
export function encounterPlan(encounter) {
  return encounter.plan ? normalizeEncounterPlan(encounter.plan) : {version:1,id:id(),base:{members:planMembers(encounter.members,encounter.published),objectives:[],waves:[]},variants:[],activeVariantId:null};
}
export function activePlanOption(plan) {
  return plan.activeVariantId ? plan.variants.find(variant=>variant.id===plan.activeVariantId) : plan.base;
}
export function addPlanVariant(plan, name) {
  name = text(name,'Variant name',100,true);
  if (plan.variants.some(variant=>variant.name.toLowerCase()===name.toLowerCase())) throw Error('Give each variant a different name.');
  const variant = {...clone(activePlanOption(plan)),id:id(),name};
  plan.variants.push(variant);plan.activeVariantId=variant.id;
  return variant;
}
export function applyEncounterPlan(encounter, plan) {
  encounter.plan = normalizeEncounterPlan(plan);
  encounter.members = clone(activePlanOption(encounter.plan).members);
  if (encounter.kind !== 'guided') {
    encounter.kind='roster';encounter.published=false;
    // Generated ratings describe the old roster; variants use explicit saved-roster quantities.
    for(const key of ['totalXp','budget','difficulty','creatureCount','warnings'])delete encounter[key];
  }
  return encounter;
}
