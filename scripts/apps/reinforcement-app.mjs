import {getSavedEncounters} from '../services/saved-encounter-service.mjs';
import {waveRoster} from '../services/mass-combat-service.mjs';
import {isEncounterUuidAllowed} from '../services/system-pack-access.mjs';
import {normalizeEncounterPlan} from '../domain/encounter-plan.mjs';
import {encounterCreatureCard} from './encounter-creature-card.mjs';
import {getCoreApi} from '../core/core-api.mjs';

const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
export class ReinforcementApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(wave,{onSave,onClose}){
    super();if(!game.user?.isGM)throw Error('Only GMs can edit reinforcements.');this.editing=Boolean(wave);this.draft=wave?structuredClone(wave):{id:crypto.randomUUID(),name:'Reinforcements',members:[],round:1,repeats:1,interval:1,multiplier:1};
    this.onSave=onSave;this.onClose=onClose;
  }
  static DEFAULT_OPTIONS={id:'morelord-encounters-reinforcement',classes:['ml-window','ml-encounters-module'],position:{width:640,height:740},window:{title:'Define Reinforcement',icon:'fa-solid fa-users',resizable:true},actions:{save:this.act,cancel:this.act}};
  static PARTS={content:{template:'modules/morelord-encounters/templates/reinforcement.hbs'}};
  async _prepareContext(){
    const wave=this.draft,number=(key,label,max)=>getCoreApi().ui.numberControl({name:key,label,value:wave[key],min:1,max,step:1});
    return {editing:this.editing,saved:getSavedEncounters().filter(entry=>entry.encounter.kind!=='guided'&&entry.encounter.members?.length).map(entry=>({id:entry.id,name:entry.name,selected:entry.id===wave.encounterId})),
      count:wave.members.reduce((sum,member)=>sum+member.count,0)*wave.multiplier,repeating:wave.repeats>1,
      arrival:number('round','Arrival round',10000),quantity:number('multiplier','Quantity (roster copies)',100),repeats:number('repeats','Total arrivals',100),interval:number('interval','Rounds between arrivals',10000)};
  }
  async _onRender(context,options){
    await super._onRender(context,options);const core=getCoreApi();core.ui.applyPageLayout(this);core.ui.activateNumberControls(this.element);
    this.element.querySelector('[data-creature-cards]').replaceChildren(...this.draft.members.map(member=>encounterCreatureCard(member)));
    for(const input of this.element.querySelectorAll('input,select')){
      const update=async()=>{
        try{
          if(input.name==='repeatEnabled'){this.draft.repeats=input.checked?2:1;await this.render({force:true});return;}
          if(input.name==='encounterId'){
            const saved=getSavedEncounters().find(entry=>entry.id===input.value);
            if(!saved){this.draft.encounterId='';this.draft.members=[];await this.render({force:true});return;}
            const members=waveRoster(saved.encounter);
            if(members.some(member=>!isEncounterUuidAllowed(member.uuid))){input.value=this.draft.encounterId??'';throw Error('A creature in this saved encounter is disabled in Configure Sources.');}
            this.draft.encounterId=saved.id;this.draft.name=saved.name.slice(0,100);this.draft.members=structuredClone(members);await this.render({force:true});return;
          }
          this.draft[input.name]=Number(input.value);
          this.element.querySelector('[data-reinforcement-total]').textContent=this.draft.members.reduce((sum,member)=>sum+member.count,0)*this.draft.multiplier;
        }catch(error){ui.notifications.error(error.message);}
      };
      if(input.tagName!=='SELECT'&&input.type!=='checkbox')input.addEventListener('input',update);input.addEventListener('change',update);
    }
    core.ui.setDisabled(this.element.querySelector('[data-action="save"]'),this.draft.members.length?'':'Choose a saved encounter containing creatures.');
  }
  static async act(event,target){
    event.preventDefault();if(target.dataset.action==='cancel'){await this.close();return;}
    try{
      const wave=normalizeEncounterPlan({version:1,base:{members:[],waves:[this.draft]},variants:[],activeVariantId:null}).base.waves[0];
      if(wave.members.some(member=>!isEncounterUuidAllowed(member.uuid)))throw Error('A reinforcement creature is disabled in Configure Sources.');
      await this.onSave(wave);await this.close();
    }catch(error){ui.notifications.error(error.message);}
  }
  async close(options){await super.close(options);this.onClose?.();}
}
