import {getSavedEncounters} from '../services/saved-encounter-service.mjs';
import {waveRoster} from '../services/mass-combat-service.mjs';
import {isEncounterUuidAllowed} from '../services/system-pack-access.mjs';
import {encounterPlan,activePlanOption,addPlanVariant,normalizeEncounterPlan,planMembers,OBJECTIVE_STATUSES} from '../domain/encounter-plan.mjs';
import {getCoreApi} from '../core/core-api.mjs';

const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
const statuses = value => OBJECTIVE_STATUSES.map(id=>({id,label:id[0].toUpperCase()+id.slice(1),selected:id===value}));
const rosterLabel = members => members.map(member=>`${member.count}× ${member.name}`).join(', ') || 'No creatures';

export class EncounterPlanApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(encounter,{editCreatures,onSave}) {
    super();
    if(!game.user?.isGM)throw Error('Only GMs can edit encounter plans.');
    if(!encounter.savedEncounterId)throw Error('Save the encounter before editing its plan.');
    this.encounter=encounter;this.encounterName=encounter.name;this.draft=encounterPlan(encounter);this.editCreatures=editCreatures;this.onSave=onSave;this.busy=false;
  }
  static DEFAULT_OPTIONS={id:'morelord-encounters-plan',classes:['ml-window','ml-encounters-module'],position:{width:800,height:800},window:{title:'Edit Saved Encounter',icon:'fa-solid fa-bullseye',resizable:true},actions:{
    'add-objective':this.act,'remove-objective':this.act,'add-variant':this.act,'delete-variant':this.act,
    'edit-creatures':this.act,'add-wave':this.act,'remove-wave':this.act,'save-plan':this.act,'cancel-plan':this.act
  }};
  static PARTS={content:{template:'modules/morelord-encounters/templates/encounter-plan.hbs'}};
  async _prepareContext() {
    const selected=activePlanOption(this.draft);
    const saved=getSavedEncounters().filter(entry=>entry.encounter.kind!=='guided'&&entry.encounter.members?.length);
    return {name:this.encounterName,newVariantName:this.newVariantName??'',guided:this.encounter.kind==='guided',variant:this.draft.activeVariantId?selected:null,
      variants:[{id:'',name:'Base encounter',selected:!this.draft.activeVariantId},...this.draft.variants.map(variant=>({...variant,selected:variant.id===this.draft.activeVariantId}))],
      roster:rosterLabel(selected.members),objectives:selected.objectives.map(objective=>({...objective,statuses:statuses(objective.status)})),
      waves:selected.waves.map(wave=>({...wave,roster:rosterLabel(wave.members),savedEncounters:saved.map(entry=>({id:entry.id,name:entry.name,selected:entry.id===wave.encounterId})),numbers:[['round','Start round',10000],['repeats','Deployments',100],['interval','Round interval',10000],['multiplier','Creature multiplier',100]].map(([key,label,max])=>({html:getCoreApi().ui.numberControl({name:key,label,value:wave[key],min:1,max,step:1})}))}))};
  }
  async _onRender(context,options) {
    await super._onRender(context,options);
    const core=getCoreApi();core.ui.applyPageLayout(this);core.ui.activateNumberControls(this.element);
    this.element.querySelector('[name="activeVariantId"]').addEventListener('change',async event=>{this.draft.activeVariantId=event.target.value||null;await this.render({force:true});});
    for(const input of this.element.querySelectorAll('input,textarea,select')){
      if(input.name==='activeVariantId')continue;
      const update=async()=>{
        if(input.name==='encounterName'){this.encounterName=input.value;return;}
        if(input.name==='newVariantName'){this.newVariantName=input.value;return;}
        const selected=activePlanOption(this.draft);
        const objective=input.closest('[data-objective-id]'),wave=input.closest('[data-wave-id]');
        const entry=objective?selected.objectives.find(item=>item.id===objective.dataset.objectiveId):wave?selected.waves.find(item=>item.id===wave.dataset.waveId):selected;
        if(entry&&wave&&input.name==='encounterId'){
          const saved=getSavedEncounters().find(item=>item.id===input.value);
          if(!saved||saved.encounter.kind==='guided')return;
          const members=waveRoster(saved.encounter);
          if(members.some(member=>!isEncounterUuidAllowed(member.uuid))){input.value=entry.encounterId??'';ui.notifications.error('A creature in this saved encounter is disabled in Configure Sources.');return;}
          entry.encounterId=saved.id;entry.members=structuredClone(members);await this.render({force:true});return;
        }
        if(entry)entry[input.name]=input.type==='number'?Number(input.value):input.value;
      };
      if(input.tagName!=='SELECT')input.addEventListener('input',update);input.addEventListener('change',update);
    }
    for(const control of this.element.querySelectorAll('input,textarea,select,button')){
      let reason=this.busy?'Wait for the creature picker to finish.':'';
      if(!reason&&control.dataset.action==='delete-variant'&&!this.draft.activeVariantId)reason='The base encounter cannot be deleted.';
      if(!reason&&['edit-creatures','add-wave'].includes(control.dataset.action)&&this.encounter.kind==='guided')reason='Creature rosters and waves belong to combat encounters.';
      if(reason)core.ui.setDisabled(control,reason);
    }
  }
  static async act(event,target) {
    event.preventDefault();if(this.busy)return;
    const selected=activePlanOption(this.draft),action=target.dataset.action;
    try {
      if(action==='cancel-plan'){await this.close();return;}
      if(action==='save-plan'){
        const name=String(this.encounterName??'').trim();
        if(!name||name.length>200)throw Error('Enter an encounter name from 1 to 200 characters.');
        this.busy=true;getCoreApi().ui.setDisabled(target,'Saving changes.\nPlease wait.');
        for(const input of this.element.querySelectorAll('input,textarea,select'))getCoreApi().ui.setDisabled(input,'Saving changes.\nPlease wait.');
        try{await this.onSave(normalizeEncounterPlan(this.draft),name);}finally{this.busy=false;}
        await this.close();return;
      }
      if(action==='add-variant'){addPlanVariant(this.draft,this.element.querySelector('[name="newVariantName"]').value);this.newVariantName='';}
      if(action==='delete-variant'){
        if(!this.draft.activeVariantId)return;
        if(!await getCoreApi().ui.confirm({title:'Delete Variant',content:`<p>Delete ${foundry.utils.escapeHTML(selected.name)} from this plan?</p>`,danger:true}))return;
        this.draft.variants=this.draft.variants.filter(variant=>variant.id!==this.draft.activeVariantId);this.draft.activeVariantId=null;
      }
      if(action==='add-objective')selected.objectives.push({id:crypto.randomUUID(),name:'New objective',success:'',failure:'',status:'pending'});
      if(action==='remove-objective')selected.objectives=selected.objectives.filter(objective=>objective.id!==target.dataset.id);
      if(action==='add-wave'){
        selected.waves.push({id:crypto.randomUUID(),name:'Reinforcements',members:[],round:1,repeats:1,interval:1,multiplier:1});
      }
      if(action==='remove-wave')selected.waves=selected.waves.filter(wave=>wave.id!==target.dataset.id);
      if(action==='edit-creatures'){
        const entry=selected;
        this.busy=true;await this.render({force:true});
        try {const edited=await this.editCreatures(structuredClone(entry.members));if(edited)entry.members=planMembers(edited.members,edited.published);}
        finally{this.busy=false;}
      }
      if(this.rendered)await this.render({force:true});
    }catch(error){getCoreApi().ui.setDisabled(target,'');if(this.rendered)await this.render({force:true});ui.notifications.error(error.message);}
  }
}
