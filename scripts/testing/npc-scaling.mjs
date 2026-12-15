import {runInGameTests,assert} from '../../../morelord-core/scripts/testing/in-game.js';
import {NpcScalingApp} from '../apps/npc-scaling-app.mjs';
import {saveEncounter,combatRosterMembers} from '../services/saved-encounter-service.mjs';
import {scaledNpcData} from '../domain/npc-scaling.mjs';

export function runNpcScalingTests() {
  return runInGameTests({checks:[{id:'encounters.npc-scaling-preview-save-reset',async run() {
    assert(game.user.isGM,'Run as GM in Dev1.');
    const original = await CONFIG.Actor.documentClass.create({name:'CR scaling regression',type:'npc',
      system:{details:{cr:4},attributes:{ac:{calc:'natural',flat:17},hp:{max:40,value:40}},
        abilities:{str:{value:16},dex:{value:14},con:{value:14},int:{value:10},wis:{value:12},cha:{value:10}}},
      items:[{name:'Regression Strike',type:'weapon',system:{type:{value:'natural'},proficient:1,
        damage:{base:{number:2,denomination:6,bonus:'3'}},activities:{regressionattack:{_id:'regressionattack',type:'attack',attack:{flat:true,bonus:'6'},damage:{includeBase:true}}}}}]});
    const before=JSON.stringify(original.toObject()),actorCount=game.actors.size;
    let saved, journal, app;
    try {
      app = new NpcScalingApp(original,member=>{saved=member;});
      await app.render({force:true});
      assert(app.element.querySelector('[data-action="cr-save"]').disabled,'Unchanged preview can be saved.');
      await NpcScalingApp.act.call(app,new Event('click'),app.element.querySelector('[data-action="cr-up"]'));
      assert(app.target===5 && app.element.querySelector('input[aria-label="Target CR"]').value==='5','Step up did not immediately update CR.');
      assert(app.preview.system.attributes.hp.max===48,'Prepared HP did not scale.');
      assert(app.preview.system.attributes.ac.value===17,'Small CR adjustment unexpectedly raised AC.');
      const strike=app.preview.items.find(item=>item.name==='Regression Strike');
      const attack=strike?.system.activities.find(activity=>activity.type==='attack');
      assert(attack,`Fixture attack missing: ${JSON.stringify(app.preview.items.map(item=>({name:item.name,activities:[...item.system.activities??[]].map(activity=>({id:activity.id,type:activity.type}))})))}`);
      assert(Number(attack.labels.modifier)===7,'Flat attack bonus was not scaled.');
      assert(game.actors.size===actorCount,'Preview wrote an Actor.');
      await NpcScalingApp.act.call(app,new Event('click'),app.element.querySelector('[data-action="cr-down"]'));
      assert(app.target===4 && JSON.stringify(app.adjustment.data)===before,'Stepping back drifted from original.');
      for(const target of [0,0.125,0.25,0.5,1,3,5,7,30]) {
        const preview = new CONFIG.Actor.documentClass(scaledNpcData(original,target).data);
        assert(Number.isFinite(preview.system.attributes.hp.max)&&preview.system.attributes.hp.max>=1,`Invalid HP at CR ${target}.`);
      }
      app.target=7;await app.render({force:true});
      assert(app.preview.system.attributes.ac.value===18,'Prepared armor override did not apply.');
      await globalThis.__morelordNpcScalingVisual?.(app);
      await NpcScalingApp.act.call(app,new Event('click'),app.element.querySelector('[data-action="cr-save"]'));
      assert(saved,'Saving the adjusted fixture NPC failed.');
      const copy=game.actors.get(saved.uuid.split('.')[1]);
      assert(copy && copy.system.details.cr===7 && copy.system.attributes.ac.value===18,'Saved Actor differs from preview.');
      assert(copy.system.attributes.hp.max===64 && copy.system.attributes.hp.value===64,'Saved HP differs from preview.');
      const entry=await saveEncounter('CR scaling regression',{members:[{...saved,count:2}]});
      journal=game.journal.get(entry.id);
      assert(combatRosterMembers(entry.encounter)[0].uuid===copy.uuid,'Saved roster lost adjusted Actor.');
      assert(JSON.stringify(original.toObject())===before,'Source NPC changed.');
      const cancel=new NpcScalingApp(original,()=>{throw Error('Cancel saved a copy.');});
      await cancel.render({force:true});await cancel.close();
      assert(game.actors.size===actorCount+1,'Closing preview wrote another Actor.');
    } finally {
      await app?.close();
      if(journal)await journal.delete();
      if(saved)await game.actors.get(saved.uuid.split('.')[1])?.delete();
      await original.delete();
    }
  }}]});
}
