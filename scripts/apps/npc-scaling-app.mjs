import { CR_STEPS, formatCr, scaledNpcData } from '../domain/npc-scaling.mjs';
import { isEncounterUuidAllowed } from '../services/system-pack-access.mjs';
import { monsterXp } from '../domain/encounter-generator.mjs';
import { getCoreApi } from '../core/core-api.mjs';

const {ApplicationV2,HandlebarsApplicationMixin} = foundry.applications.api;

function statistics(actor) {
  const system = actor.system;
  const rows = new Map([
    ['CR',formatCr(Number(system.details.cr))], ['XP',monsterXp({cr:system.details.cr})],
    ['AC',system.attributes.ac.value], ['HP',system.attributes.hp.max], ['Proficiency bonus',system.attributes.prof]
  ]);
  for (const [key, ability] of Object.entries(system.abilities ?? {})) {
    rows.set(`${key.toUpperCase()} modifier`,ability.mod);
    rows.set(`${key.toUpperCase()} save`,ability.save?.value ?? ability.save);
  }
  for (const [key, skill] of Object.entries(system.skills ?? {})) rows.set(`Skill: ${key}`,skill.total);
  for (const item of actor.items) for (const activity of item.system.activities ?? []) {
    const label = `${item.name}: ${activity.name || activity.type}`;
    if (activity.type === 'attack') rows.set(`${label} attack`,activity.labels?.modifier ?? activity.labels?.toHit);
    if (Number.isFinite(activity.save?.dc?.value)) rows.set(`${label} DC`,activity.save.dc.value);
    if (['attack','damage','save'].includes(activity.type) && activity.getDamageConfig) {
      const config = activity.getDamageConfig();
      rows.set(`${label} damage`,config.rolls.map(roll => Roll.replaceFormulaData(roll.parts.join(' + '),roll.data)).join('; '));
    }
  }
  return rows;
}

export class NpcScalingApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, onSave) {
    super();
    if (!game.user?.isGM) throw Error('Only GMs can adjust NPCs.');
    this.source = actor;
    const snapshot = actor.toObject();
    if (actor.pack) {
      snapshot._stats ??= {};
      snapshot._stats.compendiumSource = actor.uuid;
    }
    this.original = new CONFIG.Actor.documentClass(snapshot);
    this.target = Number(actor.system.details.cr);
    if (!CR_STEPS.includes(this.target)) throw Error('This NPC has an unsupported CR.');
    this.onSave = onSave;
    this.busy = false;
  }
  static DEFAULT_OPTIONS = {classes:['ml-window','ml-encounters-module'],position:{width:700,height:760},
    window:{title:'Adjust NPC CR',icon:'fa-solid fa-arrows-up-down',resizable:true},actions:{
      'cr-down':this.act,'cr-up':this.act,'cr-reset':this.act,'cr-save':this.act,'cr-cancel':this.act
    }};
  static PARTS = {content:{template:'modules/morelord-encounters/templates/npc-scaling.hbs'}};
  async close(options) { if (!this.busy) return super.close(options); }
  async _prepareContext() {
    this.adjustment = scaledNpcData(this.original,this.target);
    this.adjustment.data.flags ??= {};
    if (this.target !== Number(this.original.system.details.cr)) {
      this.adjustment.data.flags['morelord-encounters'].crAdjustment.sourceUuid = this.source.uuid;
    }
    this.preview = new CONFIG.Actor.documentClass(this.adjustment.data);
    const before = statistics(this.original), after = statistics(this.preview);
    return {name:this.source.name,target:formatCr(this.target),
      large:Math.abs(CR_STEPS.indexOf(this.target)-CR_STEPS.indexOf(Number(this.original.system.details.cr)))>3,
      rows:[...before].filter(([,value])=>value!==undefined && value!=='').map(([label,value])=>({label,before:String(value),after:String(after.get(label)??value),changed:String(value)!==String(after.get(label)??value)}))};
  }
  async _onRender(context,options) {
    await super._onRender(context,options);
    const core = getCoreApi();
    core.ui.applyPageLayout(this);
    const index = CR_STEPS.indexOf(this.target);
    for (const button of this.element.querySelectorAll('button[data-action]')) {
      let reason = this.busy ? 'Saving adjusted NPC.\nPlease wait.' : '';
      if (!reason && button.dataset.action === 'cr-down' && index === 0) reason = 'Minimum CR reached.\nCR cannot be lower than 0.';
      if (!reason && button.dataset.action === 'cr-up' && index === CR_STEPS.length-1) reason = 'Maximum CR reached.\nCR cannot exceed 30.';
      if (!reason && button.dataset.action === 'cr-save' && this.target === Number(this.original.system.details.cr)) reason = 'No CR adjustment.\nStep up or down before saving.';
      core.ui.setDisabled(button,reason);
    }
  }
  static async act(event,button) {
    event.preventDefault();
    if (this.busy) return;
    try {
      const action = button.dataset.action;
      if (action === 'cr-cancel') return this.close();
      if (action === 'cr-save') {
        if (!game.user?.isGM) throw Error('Only GMs can save adjusted NPCs.');
        if (this.target === Number(this.original.system.details.cr)) return;
        if (!isEncounterUuidAllowed(this.source.uuid)) throw Error('This NPC is disabled in Configure Sources.');
        this.busy = true;
        await this.render({force:true});
        let copy;
        try {
          copy = await CONFIG.Actor.documentClass.create(this.adjustment.data);
          const member = {uuid:copy.uuid,name:copy.name,img:copy.img,cr:this.target,xp:monsterXp({cr:this.target}),
            ac:copy.system.attributes.ac.value,hp:copy.system.attributes.hp.max,sourceLabel:'Adjusted World Actor'};
          await this.onSave(member);
        } catch (error) {
          if (copy) await copy.delete();
          throw error;
        } finally { this.busy = false; }
        await this.close();
        return;
      }
      if (action === 'cr-reset') this.target = Number(this.original.system.details.cr);
      else {
        const index = CR_STEPS.indexOf(this.target) + (action === 'cr-up' ? 1 : -1);
        if (index < 0 || index >= CR_STEPS.length) return;
        this.target = CR_STEPS[index];
      }
      await this.render({force:true});
    } catch (error) { this.busy=false; await this.render({force:true}); ui.notifications.error(error.message); }
  }
}

export async function openNpcScaling(member,onSave) {
  if (!game.user?.isGM) throw Error('Only GMs can adjust NPCs.');
  if (!isEncounterUuidAllowed(member.uuid)) throw Error('This NPC is disabled in Configure Sources.');
  const actor = await fromUuid(member.uuid);
  if (actor?.type !== 'npc') throw Error('The NPC is unavailable.');
  return new NpcScalingApp(actor,onSave).render({force:true});
}
