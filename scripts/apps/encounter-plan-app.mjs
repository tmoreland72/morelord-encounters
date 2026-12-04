import {encounterCreatureCard} from './encounter-creature-card.mjs';
import {getSavedEncounters} from '../services/saved-encounter-service.mjs';
import {waveRoster} from '../services/mass-combat-service.mjs';
import {isEncounterUuidAllowed} from '../services/system-pack-access.mjs';
import {encounterPlan,activePlanOption,normalizeEncounterPlan,planMembers} from '../domain/encounter-plan.mjs';
import {getCoreApi} from '../core/core-api.mjs';

const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export class EncounterPlanApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(encounter,{editCreatures,onSave}) {
    super();
    if(!game.user?.isGM)throw Error('Only GMs can edit encounter plans.');
    if(!encounter.savedEncounterId)throw Error('Save the encounter before editing its plan.');
    this.encounter=encounter;this.encounterName=encounter.name;this.notes=encounter.gmNotes??'';this.draft=encounterPlan(encounter);this.editCreatures=editCreatures;this.onSave=onSave;this.busy=false;
  }
  static DEFAULT_OPTIONS={id:'morelord-encounters-plan',classes:['ml-window','ml-encounters-module'],position:{width:800,height:800},window:{title:'Edit Saved Encounter',icon:'fa-solid fa-bullseye',resizable:true},actions:{
    'edit-creatures':this.act,'add-wave':this.act,'remove-wave':this.act,'save-plan':this.act,'cancel-plan':this.act
  }};
  static PARTS={content:{template:'modules/morelord-encounters/templates/encounter-plan.hbs'}};
  async _prepareContext() {
    const selected=activePlanOption(this.draft);
    const saved=getSavedEncounters().filter(entry=>entry.encounter.kind!=='guided'&&entry.encounter.members?.length);
    const number=(wave,key,label,max)=>getCoreApi().ui.numberControl({name:key,label,value:wave[key],min:1,max,step:1});
    return {name:this.encounterName,notes:this.notes,guided:this.encounter.kind==='guided',
      waves:selected.waves.map((wave,index)=>({...wave,title:`Reinforcement ${index+1}`,
        creatureCount:wave.members.reduce((sum,member)=>sum+member.count,0)*wave.multiplier,repeating:wave.repeats>1,
        savedEncounters:saved.map(entry=>({id:entry.id,name:entry.name,selected:entry.id===wave.encounterId})),
        arrival:number(wave,'round','Arrival round',10000),quantity:number(wave,'multiplier','Quantity (roster copies)',100),
        repeats:number(wave,'repeats','Total arrivals',100),interval:number(wave,'interval','Rounds between arrivals',10000)}))};
  }
  async _onRender(context,options) {
    await super._onRender(context,options);
    const core=getCoreApi();core.ui.applyPageLayout(this);core.ui.activateNumberControls(this.element);
    const selected=activePlanOption(this.draft);
    for(const container of this.element.querySelectorAll('[data-creature-cards]')){
      const members=container.dataset.creatureWaveId?selected.waves.find(wave=>wave.id===container.dataset.creatureWaveId)?.members: selected.members;
      if(members?.length)container.replaceChildren(...members.map(member=>encounterCreatureCard(member)));
      else container.textContent='No creatures';
    }
    for(const input of this.element.querySelectorAll('input,textarea,select')){
      const update=async()=>{
        if(input.name==='encounterName'){this.encounterName=input.value;return;}
        if(input.name==='gmNotes'){this.notes=input.value;return;}
        const selected=activePlanOption(this.draft);
        const wave=input.closest('[data-wave-id]');
        const entry=wave?selected.waves.find(item=>item.id===wave.dataset.waveId):selected;
        if(entry&&input.name==='repeatEnabled'){entry.repeats=input.checked?2:1;await this.render({force:true});return;}
        if(entry&&wave&&input.name==='encounterId'){
          const saved=getSavedEncounters().find(item=>item.id===input.value);
          if(!saved||saved.encounter.kind==='guided')return;
          const members=waveRoster(saved.encounter);
          if(members.some(member=>!isEncounterUuidAllowed(member.uuid))){input.value=entry.encounterId??'';ui.notifications.error('A creature in this saved encounter is disabled in Configure Sources.');return;}
          entry.encounterId=saved.id;entry.name=saved.name.slice(0,100);entry.members=structuredClone(members);await this.render({force:true});return;
        }
        if(entry)entry[input.name]=input.type==='number'?Number(input.value):input.value;
        if(wave&&input.name==='multiplier')wave.querySelector('[data-reinforcement-total]').textContent=entry.members.reduce((sum,member)=>sum+member.count,0)*entry.multiplier;
      };
      if(input.tagName!=='SELECT')input.addEventListener('input',update);input.addEventListener('change',update);
    }
    for(const control of this.element.querySelectorAll('input,textarea,select,button')){
      let reason=this.busy?'Wait for the creature picker to finish.':'';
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
        try{await this.onSave(normalizeEncounterPlan(this.draft),name,this.notes);}finally{this.busy=false;}
        await this.close();return;
      }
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
