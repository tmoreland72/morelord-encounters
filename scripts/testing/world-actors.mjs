import { assert, runChecks } from '../../../morelord-core/scripts/testing/in-game.js';
import { actorSourceOrigin } from '../../../morelord-core/scripts/ui/actor-identity.js';
import { Dnd5eMonsterSourceService } from '../services/dnd5e-monster-source-service.mjs';
import { Dnd5eMonsterCatalogService } from '../services/dnd5e-monster-catalog-service.mjs';
import { configureEncounter } from '../apps/encounter-builder-dialog.mjs';
import { saveEncounter, getSavedEncounters } from '../services/saved-encounter-service.mjs';
import { placeEncounterMonsters } from '../services/encounter-placement.mjs';

const until = async (read, message) => {
  const end=Date.now()+45000;
  while(Date.now()<end){const result=read();if(result)return result;await new Promise(resolve=>setTimeout(resolve,40));}
  throw Error(message);
};

/** A different authorizedWorld requires explicit user approval for that world. */
export function worldActorsCheck({ authorizedWorld='dev1' }={}) {
  return {id:'encounters.imported-actor-priority-and-custom-encounters',async run(){
    assert(game.world.id===authorizedWorld && game.user.isGM,'An explicitly authorized world and GM are required.');
    const ids=['morelord-encounters-configure','morelord-encounters-custom','morelord-encounters-roster'];
    for(const id of ids)assert(!document.getElementById(id),`Close ${id} before testing.`);
    const originals=game.actors.filter(actor=>['Urban Ranger','Chaplain'].includes(actor.name));
    const originalData=originals.map(actor=>JSON.stringify(actor.toObject()));
    const actorIds=new Set(game.actors.map(actor=>actor.id));
    const originalScene=canvas.scene?.id,originalSet=game.settings.set,originalGet=game.settings.get,originalPlaceTokens=canvas.tokens.placeTokens;
    let pending,journal,scene;
    const sheets=new Set();
    try{
      assert(originals.length>=2,'Import Urban Ranger and Chaplain from Dungeons of Drakkenheim first.');
      const sources=await new Dnd5eMonsterSourceService().availableSources();
      assert(sources.some(row=>row.packId==='world'&&row.book==='Dungeons of Drakkenheim'),'Imported Dungeons of Drakkenheim source is missing.');
      const source=sources.find(row=>row.id==='world');
      assert(source?.label==='World Actors','World Actors must offer all eligible world NPCs.');
      const catalog=new Dnd5eMonsterCatalogService();
      const custom=await catalog.monsters([source.id],{includeNonHostile:true});
      const examples=['Urban Ranger','Chaplain'].map(name=>custom.find(actor=>actor.name===name));
      assert(examples.every(Boolean),'Both friendly and hostile imported NPCs must be available for custom encounters.');
      for(const local of originals.filter(actor=>MorelordCore.sources.isWorldActorSourceAllowed(actor))){
        const example=custom.find(actor=>actor.uuid===local.uuid);
        assert(example,'Every eligible world copy must remain available, regardless of name or CR.');
        assert(example.ac===Number(local.system.attributes.ac.value??0)&&example.hp===Number(local.system.attributes.hp.max??0),'Catalog lost prepared Actor AC or HP.');
      }
      assert(!(await catalog.monsters([source.id])).some(actor=>actor.name==='Chaplain'),'Random generation included a friendly humanoid.');
      const mixed=await catalog.monsters(sources.map(row=>row.id),{includeNonHostile:true});
      const server=await catalog.monsters(sources.filter(row=>row.packId!=='world').map(row=>row.id),{includeNonHostile:true});
      assert(server.every(actor=>mixed.some(row=>row.uuid===actor.uuid)),'Mixing sources must not hide server copies behind world Actors.');
      assert(custom.every(actor=>mixed.some(row=>row.uuid===actor.uuid)),'Mixing sources must retain world copies.');
      assert(new Set(mixed.map(actor=>actor.uuid)).size===mixed.length,'Overlapping source selections must not repeat the same UUID.');
      assert(custom.every(actor=>actorSourceOrigin(actor)==='World')&&server.every(actor=>actorSourceOrigin(actor)==='Server'),'World and Server labels must follow native storage UUIDs.');
      const party=catalog.partyCandidates();assert(party.length,'A party character is required.');
      // Keep the campaign's remembered source choices unchanged while using the real dialogs.
      game.settings.set=function(namespace,key,value,...rest){if(namespace==='morelord-encounters'&&key==='lastEncounterSources')return Promise.resolve(value);return originalSet.call(this,namespace,key,value,...rest);};
      pending=configureEncounter({initial:{encounterSource:'custom',sourceIds:[source.id],partyUuids:[party[0].uuid]}});
      const configure=await until(()=>document.querySelector('#morelord-encounters-configure button[data-action="generate"]'),'Configure Encounter did not open.');
      assert(!(foundry.applications.instances.get(ids[0]) instanceof foundry.applications.api.DialogV2),'Configure Encounter must be an ordinary application window.');
      const choice=document.querySelector(`[name="sourceId"][value="${source.id}"]`);
      assert(choice?.checked,'Imported book source is not selectable with the current account access.');
      assert(!choice.closest('label').querySelector('button'),'Imported source offers a nonexistent compendium.');
      configure.click();
      const browser=await until(()=>document.querySelector('#morelord-encounters-custom'),'Custom creature browser did not open.');
      assert(!(foundry.applications.instances.get(ids[1]) instanceof foundry.applications.api.DialogV2),'Custom Encounter must be an ordinary application window.');
      const search=browser.querySelector('input[type="search"]');assert(search,'Missing creature search.');
      for(const monster of examples){
        search.value=monster.name;search.dispatchEvent(new Event('input',{bubbles:true}));
        const row=await until(()=>browser.querySelector(`.ml-encounters-browser-monster[data-uuid="${monster.uuid}"]`),`${monster.name} is missing from search.`);
        assert(row.textContent.includes('World'),'World origin must be visible beside the creature source.');
        row.click();
        const sheet=await until(()=>[...foundry.applications.instances.values()].find(app=>app.document?.uuid===monster.uuid&&app.rendered),`${monster.name} sheet did not open.`);
        sheets.add(sheet);assert(sheet.document.items.size>0,'Native sheet lacks the imported stat block.');
        const browserApp=foundry.applications.instances.get('morelord-encounters-custom');
        const previousPosition={...browserApp.position};
        browserApp.setPosition({left:0,top:0,width:900,height:750});
        sheet.setPosition({left:20,top:20});sheet.bringToFront();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const bounds=sheet.element.getBoundingClientRect();
        const foreground=document.elementFromPoint(bounds.left+25,bounds.top+18);
        assert(sheet.element.contains(foreground),'Actor sheet opened behind the primary Encounters page.');
        browserApp.setPosition(previousPosition);
        await sheet.close();
        row.querySelector('[data-custom-action="add"]').click();
      }
      await globalThis.__morelordWorldActorsVisual?.(browser);
      browser.querySelector('button[data-action="generate"]').click();
      const roster=await until(()=>document.querySelector('#morelord-encounters-roster'),'Final roster did not open.');
      assert(!(foundry.applications.instances.get(ids[2]) instanceof foundry.applications.api.DialogV2),'Encounter roster must be an ordinary application window.');
      assert(examples.every(monster=>roster.querySelector(`a[data-uuid="${monster.uuid}"]`)),'Final roster lost native Actor references.');
      const encounter={name:'Imported Actor regression fixture',kind:'roster',members:examples.map(monster=>({...monster,count:1}))};
      const saved=await saveEncounter(encounter.name,encounter);journal=game.journal.get(saved.id);
      const savedRoster=getSavedEncounters().find(row=>row.id===saved.id).encounter;
      const hydrated=await catalog.hydrateRosterMembers(savedRoster.members,[]);
      assert(hydrated.length===2&&hydrated.every(member=>member.hp>0),'Saved roster failed to recover imported Actor statistics.');
      scene=await Scene.create({name:'Imported Actor placement regression fixture',width:2000,height:2000,padding:0,grid:{type:1,size:100}});await scene.view();
      game.settings.get=function(namespace,key,...rest){if(namespace==='dnd5e'&&key==='encounterPlacementBehavior')return 'none';return originalGet.call(this,namespace,key,...rest);};
      canvas.tokens.placeTokens=async(tokens,options)=>{assert(tokens.length===2,'Native placement received incorrect quantities.');for(const [index,token]of tokens.entries())options.preConfirm({document:{...token,x:400+index*200,y:400},index});};
      await placeEncounterMonsters(savedRoster);
      assert(scene.tokens.size===2,'Native placement failed to create both creatures.');
      for(const member of examples)assert(scene.tokens.some(token=>token.actor?.name===member.name),`${member.name} was not placed.`);
      assert(game.actors.size===actorIds.size,'Using imported Actors created unwanted duplicates.');
      assert(originals.every((actor,index)=>JSON.stringify(actor.toObject())===originalData[index]),'Existing campaign Actors changed.');
    }finally{
      game.settings.set=originalSet;game.settings.get=originalGet;canvas.tokens.placeTokens=originalPlaceTokens;
      for(const sheet of sheets)if(sheet.rendered)await sheet.close();
      for(const id of ids)await foundry.applications.instances.get(id)?.close();
      if(pending)await pending;
      if(originalScene&&game.scenes.has(originalScene))await game.scenes.get(originalScene).view();
      await scene?.delete();await journal?.delete();
    }
  }};
}

export async function runWorldActorTests(options){const results=await runChecks([worldActorsCheck(options)]);return {suite:'encounters-world-actors',world:game.world.id,foundry:game.version,system:game.system.version,results,ok:results.every(row=>row.status==='pass')};}
