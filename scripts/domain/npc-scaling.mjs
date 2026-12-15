import { monsterXp } from './encounter-generator.mjs';

export const CR_STEPS = Object.freeze([0, 0.125, 0.25, 0.5, ...Array.from({length:30}, (_, i) => i + 1)]);
export const formatCr = cr => ({0.125:'1/8',0.25:'1/4',0.5:'1/2'}[cr] ?? String(cr));
const proficiency = cr => Math.max(2, Math.ceil(cr / 4) + 1);
const add = (formula, bonus) => bonus ? `(${formula || 0}) + (${bonus})` : (formula || '');

/** Morelord estimates, not an official CR conversion table. Always start from the unchanged Actor. */
export function scalingParameters(original, target) {
  if (!CR_STEPS.includes(original) || !CR_STEPS.includes(target)) throw Error('Choose a supported CR from 0 through 30.');
  const ratio = (target + 1) / (original + 1);
  const signedRound = value => Math.sign(value) * Math.round(Math.abs(value));
  return {hpFactor:ratio,damageFactor:Math.sqrt(ratio),acDelta:signedRound((target-original)/3),
    modifierDelta:signedRound((target-original)/2),pbDelta:proficiency(target)-proficiency(original)};
}

export function scaledNpcData(actor, target) {
  if (actor.type !== 'npc') throw Error('Only NPCs can have their CR adjusted.');
  const original = Number(actor.system.details.cr);
  const parameters = scalingParameters(original, target);
  const data = actor.toObject();
  if (target === original) return {data,parameters};
  delete data._id;
  data.name = `${actor.name} (CR ${formatCr(target)})`;
  data.ownership = {default:0};
  data.folder = null;
  if (actor.pack) {
    data._stats ??= {};
    data._stats.compendiumSource = actor.uuid;
  }
  data.prototypeToken ??= {};
  data.prototypeToken.name = data.name;
  delete data.prototypeToken.actorId;
  data.system.details.cr = target;
  data.system.details.xp = {value:monsterXp({cr:target})};
  const hp = Math.max(1, Math.round(actor.system.attributes.hp.max * parameters.hpFactor));
  data.system.attributes.hp.value = hp;
  // Override prepared defenses so equipped armor and existing effects are included exactly once.
  data.effects ??= [];
  data.effects.push({name:'Morelord CR adjustment',transfer:false,changes:[
    {key:'system.attributes.ac.override',mode:5,value:String(Math.max(1,actor.system.attributes.ac.value+parameters.acDelta)),priority:99},
    {key:'system.attributes.hp.max',mode:5,value:String(hp),priority:99}
  ]});
  for (const item of data.items ?? []) {
    const prepared = actor.items.get(item._id);
    for (const [id, activity] of Object.entries(item.system?.activities ?? {})) {
      const live = prepared?.system.activities?.get(id);
      if (activity.type === 'attack') {
        const correction = parameters.modifierDelta - (activity.attack?.flat ? 0 : parameters.pbDelta * (prepared?.system.prof?.multiplier ?? 1));
        activity.attack.bonus = add(activity.attack.bonus, correction);
      }
      if (activity.save?.dc && Number.isFinite(live?.save?.dc?.value)) {
        activity.save.dc.calculation = '';
        activity.save.dc.formula = String(Math.max(1, live.save.dc.value + parameters.modifierDelta));
        if ('bonus' in activity.save.dc) activity.save.dc.bonus = '';
      }
      // shortcut: scale damaging dice and flat bonuses; scripted damage and descriptive text need GM review.
      if (['attack','damage','save'].includes(activity.type)) {
        for (const part of activity.damage?.parts ?? []) scaleDamage(part, parameters.damageFactor);
      }
    }
    if (item.type === 'weapon' && item.system?.damage?.base) {
      scaleDamage(item.system.damage.base, parameters.damageFactor);
      if (item.system.damage.versatile) scaleDamage(item.system.damage.versatile, parameters.damageFactor);
    }
  }
  data.flags ??= {};
  data.flags['morelord-encounters'] = {...data.flags['morelord-encounters'],crAdjustment:{sourceUuid:actor.uuid,originalCr:original,targetCr:target}};
  return {data,parameters};
}

function scaleDamage(part, factor) {
  if (part.custom?.enabled) {
    if (part.custom.formula) part.custom.formula = `max(0, floor((${part.custom.formula}) * ${factor}))`;
    return;
  }
  if (part.number > 0) part.number = Math.max(1, Math.round(part.number * factor));
  if (part.bonus && Number.isFinite(Number(part.bonus))) part.bonus = String(Math.round(Number(part.bonus) * factor));
}
