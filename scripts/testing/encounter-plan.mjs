import {assert} from '../../../morelord-core/scripts/testing/in-game.js';
import {showRoster} from '../apps/encounter-builder-dialog.mjs';
import {getSavedEncounters} from '../services/saved-encounter-service.mjs';
import {queueEncounterPlanWaves} from '../services/encounter-plan-service.mjs';
import {waveStatus} from '../services/mass-combat-service.mjs';

export async function verifyEncounterPlan({onRendered=async()=>{}}={}) {
  assert(game.world.id==='dev1'&&game.user.isGM,'Dev1 GM required.');
  const ID='morelord-encounters',name='Encounter plan regression '+foundry.utils.randomID();
  let actor,partyActor,journal,scene,combat,controlCombat,rosterPromise;
  const lastSources=structuredClone(game.settings.get(ID,'lastEncounterSources'));
  const wait=async(fn,label)=>{for(let i=0;i<400;i++){const value=fn();if(value)return value;await new Promise(resolve=>setTimeout(resolve,40));}throw Error('Timed out: '+label);};
  const app=id=>foundry.applications.instances.get(id);
  const click=(id,selector)=>{const element=app(id)?.element.querySelector(selector);assert(element,'Control exists: '+selector);element.click();};
  const fill=(id,selector,value)=>{const input=app(id).element.querySelector(selector);assert(input,'Field exists: '+selector);input.value=value;input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));};
  const capture=async(application,label,selector)=>{
    for(const theme of ['dark','light'])for(const width of [1000,560]){
      application.element.classList.remove('theme-dark','theme-light');application.element.classList.add('themed','theme-'+theme);application.element.style.colorScheme=theme;
      application.setPosition({width,left:20,top:20});
      application.element.querySelector(selector).scrollIntoView({block:'center'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      assert(application.element.querySelector(selector).scrollWidth<=application.element.querySelector(selector).clientWidth+2,'Plan fields fit the window.');
      const footer=application.element.querySelector('.ml-form-footer');assert(footer&&getComputedStyle(footer).backgroundColor!=='rgba(0, 0, 0, 0)','Core footer remains opaque.');
      await onRendered(application,`${label}-${theme}-${width}`);
    }
  };
  try {
    actor=await Actor.create({name:name+' guard',type:'npc',ownership:{default:0}});
    const player=MorelordCore.users.list().find(user=>!user.isGM);assert(player,'A non-ignored player account is required for the party fixture.');
    partyActor=await Actor.create({name:name+' traveler',type:'character',ownership:{default:0,[player.id]:3}});
    const encounter={name,kind:'roster',members:[{uuid:actor.uuid,name:actor.name,img:actor.img,count:2}]};
    rosterPromise=showRoster(encounter);
    await wait(()=>app('morelord-encounters-roster')?.element.querySelector('[data-morelord-action="plan-edit"]'),'roster plan panel');
    click('morelord-encounters-roster','[data-morelord-action="plan-edit"]');
    await wait(()=>app('morelord-encounters-plan')?.rendered,'plan editor');
    click('morelord-encounters-plan','[data-action="edit-creatures"]');
    await wait(()=>app('morelord-encounters-configure')?.element.querySelector('[name="sourceId"]'),'native creature picker configuration');
    const configuration=app('morelord-encounters-configure').element;
    const source=configuration.querySelector('[name="sourceId"]:not(:disabled)');assert(source,'An allowed monster source is available.');
    for(const input of configuration.querySelectorAll('[name="sourceId"], [name="partyUuid"]')){
      input.checked=input===source||input.value===partyActor.uuid;input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    click('morelord-encounters-configure','[data-action="generate"]');
    await wait(()=>app('morelord-encounters-custom')?.element.querySelector('.ml-encounters-custom-members'),'native custom creature picker');
    assert(app('morelord-encounters-custom').element.textContent.includes(actor.name)&&!app('morelord-encounters-custom').element.textContent.includes('NaN'),'Native picker retains the saved world creature and its current statistics.');
    click('morelord-encounters-custom','[data-action="generate"]');
    await wait(()=>!app('morelord-encounters-plan').busy&&!app('morelord-encounters-custom')?.rendered,'native picker returns to plan');
    click('morelord-encounters-plan','[data-action="add-objective"]');
    await wait(()=>app('morelord-encounters-plan').element.querySelector('[data-objective-id]'),'objective fields');
    fill('morelord-encounters-plan','[data-objective-id] [name="name"]','Hold the bridge');
    fill('morelord-encounters-plan','[name="success"]','Protect the bridge through round three.');
    fill('morelord-encounters-plan','[name="failure"]','The courier crosses the bridge.');
    click('morelord-encounters-plan','[data-action="add-wave"]');
    await wait(()=>app('morelord-encounters-plan').element.querySelector('[data-wave-id]'),'wave controls');
    const start=app('morelord-encounters-plan').element.querySelector('[name="round"]');
    assert(start.closest('.ml-stepper'),'Wave fields use Core number controls.');
    start.closest('.ml-stepper').querySelector('[data-ml-number-step="1"]').click();
    assert(app('morelord-encounters-plan').draft.base.waves[0].round===2,'Core number controls update the plan.');
    fill('morelord-encounters-plan','[name="newVariantName"]','Night assault');
    click('morelord-encounters-plan','[data-action="add-variant"]');
    await wait(()=>app('morelord-encounters-plan').draft.activeVariantId,'variant created');
    let editor=app('morelord-encounters-plan');
    const variantId=editor.draft.activeVariantId;
    editor.editCreatures=async members=>({members:members.map(member=>({...member,count:5}))});
    click('morelord-encounters-plan','[data-action="edit-creatures"]');
    await wait(()=>!editor.busy&&editor.draft.variants[0].members[0].count===5,'variant roster edit');
    assert(editor.draft.base.members[0].count===2,'Editing a variant preserves the base roster.');
    fill('morelord-encounters-plan','[data-objective-id] [name="name"]','Stop the courier');
    editor.editCreatures=async members=>({members:members.map(member=>({...member,count:7}))});
    click('morelord-encounters-plan','[data-action="edit-wave-creatures"]');
    await wait(()=>!editor.busy&&editor.draft.variants[0].waves[0].members[0].count===7,'variant wave roster edit');
    assert(editor.draft.base.waves[0].members[0].count===2,'Variant waves are independent.');
    await capture(editor,'encounter-plan-editor','[data-objective-id]');
    click('morelord-encounters-plan','[data-action="save-plan"]');
    await wait(()=>!app('morelord-encounters-plan')?.rendered,'plan applied');
    assert(encounter.plan?.variants[0].objectives[0].name==='Stop the courier'&&encounter.members[0].count===5,'Save Plan applies the selected variant.');
    const save=async()=>{
      click('morelord-encounters-roster','[data-morelord-action="save-encounter"]');
      await wait(()=>app('morelord-encounters-save')?.rendered,'save prompt');
      click('morelord-encounters-save','[data-action="save"]');
      await wait(()=>!app('morelord-encounters-save')?.rendered&&encounter.savedEncounterId&&!encounter.planDirty,'saved encounter');
    };
    await save();journal=game.journal.get(encounter.savedEncounterId);
    const savedId=journal.id;
    await journal.createEmbeddedDocuments('JournalEntryPage',[{name:'Existing GM notes',type:'text',text:{content:'<p>Keep this preparation.</p>'}}]);
    fill('morelord-encounters-roster','[data-plan-field="variant"]','');
    assert(encounter.members[0].count===2,'Switching to Base restores its roster.');
    fill('morelord-encounters-roster','[data-plan-field="status"]','succeeded');
    await save();
    assert(encounter.savedEncounterId===savedId&&journal.pages.size===1,'Updating the saved plan preserves its journal ID and existing pages.');
    assert([...game.journal].filter(entry=>entry.name===name).length===1,'Updating creates no duplicate saved encounter.');
    let reopened=getSavedEncounters().find(entry=>entry.id===savedId).encounter;reopened.savedEncounterId=savedId;
    assert(reopened.plan.base.objectives[0].status==='succeeded'&&reopened.plan.variants[0].waves[0].members[0].count===7,'Saved objectives and variant waves survive reload.');
    await app('morelord-encounters-roster').close();await rosterPromise;rosterPromise=showRoster(reopened);
    await wait(()=>app('morelord-encounters-roster')?.rendered,'reopened roster');
    fill('morelord-encounters-roster','[data-plan-field="variant"]',variantId);
    assert(reopened.members[0].count===5&&app('morelord-encounters-roster').element.textContent.includes('Stop the courier'),'Reopened variant restores its own creatures and objectives.');
    await capture(app('morelord-encounters-roster'),'encounter-plan-roster','[data-ml-encounters-plan]');
    click('morelord-encounters-roster','[data-morelord-action="plan-edit"]');
    await wait(()=>app('morelord-encounters-plan')?.rendered,'cancel editor');
    editor=app('morelord-encounters-plan');editor.draft.variants[0].members[0].count=9;
    click('morelord-encounters-plan','[data-action="delete-variant"]');
    await wait(()=>document.querySelector('.ml-confirm-dialog [data-action="no"]'),'delete variant confirmation');
    document.querySelector('.ml-confirm-dialog [data-action="no"]').click();
    await wait(()=>!document.querySelector('.ml-confirm-dialog'),'keep variant');
    assert(editor.draft.variants.length===1,'Declining deletion keeps the variant draft.');
    click('morelord-encounters-plan','[data-action="delete-variant"]');
    await wait(()=>document.querySelector('.ml-confirm-dialog [data-action="yes"]'),'confirm variant deletion');
    document.querySelector('.ml-confirm-dialog [data-action="yes"]').click();
    await wait(()=>editor.draft.variants.length===0,'variant deleted from draft');
    click('morelord-encounters-plan','[data-action="cancel-plan"]');
    await wait(()=>!app('morelord-encounters-plan')?.rendered,'discard changes');
    assert(reopened.members[0].count===5&&reopened.plan.variants.length===1,'Cancel discards roster edits and variant deletion.');
    if(canvas.ready&&canvas.scene){
      const queue=()=>app('morelord-encounters-roster').element.querySelector('[data-morelord-action="plan-queue-waves"]');
      const wasDisabled=queue().disabled;
      controlCombat=await Combat.create({scene:canvas.scene.id,active:false});
      await wait(()=>!queue().disabled,'Queue Waves enables when a scene combat is created');
      await controlCombat.delete();controlCombat=null;
      await wait(()=>queue().disabled===wasDisabled,'Queue Waves restores its scene dependency state');
    }
    scene=await Scene.create({name,width:2000,height:2000,padding:0,grid:{type:1,size:100}});
    const [token]=await scene.createEmbeddedDocuments('Token',[(await actor.getTokenDocument({actorLink:true,x:400,y:400},{parent:scene})).toObject()]);
    combat=await Combat.create({scene:scene.id,active:false,combatants:[{tokenId:token.id,actorId:actor.id,sceneId:scene.id}]});
    await queueEncounterPlanWaves(scene,reopened);await queueEncounterPlanWaves(scene,reopened);
    assert(waveStatus(scene).waves.length===1&&waveStatus(scene).waves[0].members[0].count===7,'Native Mass Combat queues the variant wave once, with its independent roster.');
    reopened.plan.activeVariantId=null;await queueEncounterPlanWaves(scene,reopened);
    assert(waveStatus(scene).waves.length===2&&waveStatus(scene).waves[1].members[0].count===2,'Base waves have a separate queue identity.');
  } finally {
    for(const id of ['morelord-encounters-custom','morelord-encounters-configure','morelord-encounters-plan','morelord-encounters-save','morelord-encounters-roster'])await app(id)?.close();
    await rosterPromise;
    if(combat&&game.combats.has(combat.id))await combat.delete();
    if(controlCombat&&game.combats.has(controlCombat.id))await controlCombat.delete();
    if(scene&&game.scenes.has(scene.id))await scene.delete();
    if(journal&&game.journal.has(journal.id))await journal.delete();
    if(actor)await actor.delete();
    if(partyActor)await partyActor.delete();
    await game.settings.set(ID,'lastEncounterSources',lastSources);
  }
}
