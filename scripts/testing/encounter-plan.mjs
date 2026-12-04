import {assert} from '../../../morelord-core/scripts/testing/in-game.js';
import {showRoster,configureEncounter} from '../apps/encounter-builder-dialog.mjs';
import {saveEncounter,getSavedEncounters} from '../services/saved-encounter-service.mjs';
import {queueEncounterPlanWaves} from '../services/encounter-plan-service.mjs';
import {waveStatus} from '../services/mass-combat-service.mjs';

export async function verifyEncounterPlan({onRendered=async()=>{}}={}) {
  assert(game.world.id==='dev1'&&game.user.isGM,'Dev1 GM required.');
  const ID='morelord-encounters',name='Encounter plan regression '+foundry.utils.randomID();
  let actor,partyActor,journal,waveJournal,scene,combat,controlCombat,rosterPromise,configurationPromise;
  const originalScene=canvas.scene;let viewedFixture=false;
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
      for(const label of application.element.querySelectorAll('[data-wave-id] .ml-setting-row > span:first-child')){
        const box=label.getBoundingClientRect();if(!box.width&&!box.height)continue;assert(box.width>=120&&box.height<80,'Wave number labels remain readable instead of wrapping vertically.');
      }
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
    await wait(()=>app('morelord-encounters-roster')?.rendered,'generated roster');
    assert(!app('morelord-encounters-roster').element.querySelector('[data-ml-encounters-plan]'),'Unsaved encounters have no saved encounter editor.');
    click('morelord-encounters-roster','[data-morelord-action="save-encounter"]');
    await wait(()=>app('morelord-encounters-save')?.rendered,'initial save prompt');
    click('morelord-encounters-save','[data-action="save"]');
    await wait(()=>encounter.savedEncounterId,'encounter saved first');
    journal=game.journal.get(encounter.savedEncounterId);const savedId=journal.id;
    await journal.createEmbeddedDocuments('JournalEntryPage',[{name:'Existing GM notes',type:'text',text:{content:'<p>Keep this preparation.</p>'}}]);
    configurationPromise=configureEncounter({initial:{encounterSource:'saved',savedEncounterId:savedId}});
    await wait(()=>app('morelord-encounters-configure')?.element.querySelector(`[data-morelord-action="edit-saved-encounter"][data-saved-encounter-id="${savedId}"]`),'Saved Encounters edit action');
    click('morelord-encounters-configure',`[data-morelord-action="edit-saved-encounter"][data-saved-encounter-id="${savedId}"]`);
    await wait(()=>app('morelord-encounters-plan')?.rendered,'plan editor');
    click('morelord-encounters-plan','[data-action="edit-creatures"]');
    await wait(()=>app('morelord-encounters-plan-configure')?.element.querySelector('[name="sourceId"]'),'native creature picker configuration');
    const configuration=app('morelord-encounters-plan-configure').element;
    assert(app('morelord-encounters-configure')?.rendered,'Editing creatures keeps the Saved Encounters list open.');
    const source=configuration.querySelector('[name="sourceId"]:not(:disabled)');assert(source,'An allowed monster source is available.');
    for(const input of configuration.querySelectorAll('[name="sourceId"], [name="partyUuid"]')){
      input.checked=input===source||input.value===partyActor.uuid;input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    click('morelord-encounters-plan-configure','[data-action="generate"]');
    await wait(()=>app('morelord-encounters-custom')?.element.querySelector('.ml-encounters-custom-members'),'native custom creature picker');
    assert(app('morelord-encounters-custom').element.textContent.includes(actor.name)&&!app('morelord-encounters-custom').element.textContent.includes('NaN'),'Native picker retains the saved world creature and its current statistics.');
    click('morelord-encounters-custom','[data-action="generate"]');
    await wait(()=>!app('morelord-encounters-plan').busy&&!app('morelord-encounters-custom')?.rendered,'native picker returns to plan');
    let editor=app('morelord-encounters-plan');
    assert(!editor.element.querySelector('[name="activeVariantId"], [data-objective-id], [data-action="add-variant"]'),'Variants and objectives are absent.');
    const notes='Use at the bridge after dusk.\nKeep <b>reinforcements</b> in reserve.';
    fill('morelord-encounters-plan','[name="gmNotes"]',notes);
    const waveSave=await saveEncounter('Reinforcement fixture '+name,{kind:'roster',members:[{uuid:actor.uuid,name:actor.name,img:actor.img,count:7}]});
    waveJournal=game.journal.get(waveSave.id);
    click('morelord-encounters-plan','[data-action="add-wave"]');
    await wait(()=>editor.element.querySelector('[data-wave-id]'),'reinforcement card');
    assert(!editor.element.querySelector('[name="repeats"]'),'Repeating arrivals are optional.');
    fill('morelord-encounters-plan','[data-wave-id] [name="encounterId"]',waveSave.id);
    await wait(()=>editor.draft.base.waves[0].members.length,'saved reinforcement selected');
    const round=editor.element.querySelector('[name="round"]');
    round.closest('.ml-stepper').querySelector('[data-ml-number-step="1"]').click();
    assert(editor.draft.base.waves[0].round===2,'Arrival round uses Core number controls.');
    fill('morelord-encounters-plan','[name="multiplier"]','2');
    assert(editor.element.querySelector('[data-reinforcement-total]').textContent==='14','Quantity immediately updates the creatures-per-arrival total.');
    fill('morelord-encounters-plan','[name="multiplier"]','1');
    const repeat=editor.element.querySelector('details');repeat.open=true;
    click('morelord-encounters-plan','[name="repeatEnabled"]');
    await wait(()=>editor.element.querySelector('[name="repeats"]'),'repeat controls');
    fill('morelord-encounters-plan','[name="repeats"]','3');
    fill('morelord-encounters-plan','[name="interval"]','2');
    const revisedName=name+' revised';fill('morelord-encounters-plan','[name="encounterName"]',revisedName);
    await capture(editor,'reinforcement-cards','[data-wave-id]');
    click('morelord-encounters-plan','[data-action="save-plan"]');
    await wait(()=>!app('morelord-encounters-plan')?.rendered&&journal.name===revisedName,'changes saved');
    assert(encounter.gmNotes===notes&&journal.getFlag(ID,'savedEncounter').gmNotes===notes,'Notes persist and update the open roster.');
    assert(encounter.savedEncounterId===savedId&&journal.pages.size===1,'Editing preserves the journal and its pages.');
    const stored=journal.getFlag(ID,'savedEncounter').plan.base.waves[0];
    assert(stored.encounterId===waveSave.id&&stored.members[0].count===7&&stored.repeats===3&&stored.interval===2,'Saved reinforcement keeps its source, quantity, and timing.');
    assert(app('morelord-encounters-roster').element.textContent.includes('<b>reinforcements</b>'),'Notes are displayed safely as plain text.');
    let reopened=getSavedEncounters().find(entry=>entry.id===savedId).encounter;reopened.savedEncounterId=savedId;
    await app('morelord-encounters-roster').close();await rosterPromise;rosterPromise=showRoster(reopened);
    await wait(()=>app('morelord-encounters-roster')?.rendered,'reopened roster');
    await capture(app('morelord-encounters-roster'),'notes-roster','[data-ml-encounters-plan]');
    click('morelord-encounters-roster','[data-morelord-action="plan-edit"]');
    await wait(()=>app('morelord-encounters-plan')?.rendered,'cancel editor');
    editor=app('morelord-encounters-plan');fill('morelord-encounters-plan','[name="gmNotes"]','Discard this change');
    click('morelord-encounters-plan','[data-action="remove-wave"]');
    await wait(()=>!editor.element.querySelector('[data-wave-id]'),'draft reinforcement removed');
    click('morelord-encounters-plan','[data-action="cancel-plan"]');
    await wait(()=>!app('morelord-encounters-plan')?.rendered,'draft discarded');
    assert(reopened.gmNotes===notes&&reopened.plan.base.waves.length===1,'Cancel discards notes and reinforcement changes.');
    scene=await Scene.create({name,width:2000,height:2000,padding:0,grid:{type:1,size:100}});
    const [token]=await scene.createEmbeddedDocuments('Token',[(await actor.getTokenDocument({actorLink:true,x:400,y:400},{parent:scene})).toObject()]);
    combat=await Combat.create({scene:scene.id,active:false,combatants:[{tokenId:token.id,actorId:actor.id,sceneId:scene.id}]});
    await queueEncounterPlanWaves(scene,reopened);await queueEncounterPlanWaves(scene,reopened);
    assert(waveStatus(scene).waves.length===1&&waveStatus(scene).waves[0].members[0].count===7,'Loading reinforcements twice creates one scheduled wave.');
    await app('morelord-encounters-configure')?.close();await configurationPromise;
    await scene.view();viewedFixture=true;
    configurationPromise=configureEncounter({initial:{encounterSource:'mass'}});
    await wait(()=>app('morelord-encounters-configure')?.element.querySelector('[data-action="mass-add"]'),'Mass Combat reinforcement controls');
    fill('morelord-encounters-configure','[name="encounterId"]',savedId);
    const mass=app('morelord-encounters-configure');
    assert(!mass.element.querySelector('[name="variantId"]'),'Mass Combat has no variant selector.');
    assert(mass.element.textContent.includes(notes.split('\n')[0]),'Mass Combat shows GM notes.');
    click('morelord-encounters-configure','[data-action="mass-add"]');
    await wait(()=>!mass.element.querySelector('[name="encounterId"]').disabled,'Mass Combat reinforcements loaded');
    assert(waveStatus(scene).waves.length===1,'Mass Combat shares duplicate protection.');
    const section=mass.element.querySelector('[data-ml-section-key="encounters.mass.prepare"]');section.open=true;
    await capture(mass,'mass-reinforcements','[name="encounterId"]');
    await mass.close();await configurationPromise;
    if(originalScene)await originalScene.view();viewedFixture=false;
  } finally {
    for(const id of ['morelord-encounters-custom','morelord-encounters-plan-configure','morelord-encounters-configure','morelord-encounters-plan','morelord-encounters-save','morelord-encounters-roster'])await app(id)?.close();
    await rosterPromise;await configurationPromise;
    if(combat&&game.combats.has(combat.id))await combat.delete();
    if(controlCombat&&game.combats.has(controlCombat.id))await controlCombat.delete();
    if(viewedFixture&&originalScene)await originalScene.view();
    if(scene&&game.scenes.has(scene.id))await scene.delete();
    if(waveJournal&&game.journal.has(waveJournal.id))await waveJournal.delete();
    if(journal&&game.journal.has(journal.id))await journal.delete();
    if(actor)await actor.delete();
    if(partyActor)await partyActor.delete();
    await game.settings.set(ID,'lastEncounterSources',lastSources);
  }
}
