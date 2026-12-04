import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWave, dueWaves, addWave, deployWaves, setAutomatic, setWaveEnabled, waveStatus, registerMassCombatHooks, creatureGroups, defaultAttackerGroup, synchronizeMobTurns, synchronizeAttackerTurn, attackGroups, attackTargets, waveInputFromForm } from '../scripts/services/mass-combat-service.mjs';
import { mountMassCombat } from '../scripts/apps/mass-combat-dialog.mjs';
import {queueEncounterPlanWaves} from '../scripts/services/encounter-plan-service.mjs';
import {encounterPlan,addPlanVariant} from '../scripts/domain/encounter-plan.mjs';

test('wave input accepts saved encounters and rejects invalid schedule bounds', () => {
  assert.deepEqual(validateWave({encounterId:'saved',round:'2',repeats:'3',interval:'2',multiplier:'4'}), {encounterId:'saved',round:2,repeats:3,interval:2,multiplier:4});
  for (const input of [{}, {encounterId:'x',round:0}, {encounterId:'x',round:-1}, {encounterId:'x',repeats:101}, {encounterId:'x',interval:1.5}, {encounterId:'x',multiplier:Infinity}]) assert.throws(()=>validateWave(input));
});

test('only due, incomplete waves are eligible, without off-cadence catch-up', () => {
  const waves=[{round:2,repeats:3,interval:2,deployed:1},{round:1,repeats:1,interval:1,deployed:1}];
  assert.equal(dueWaves(waves,3).length,0);
  assert.deepEqual(dueWaves(waves,4),[waves[0]]);
  assert.deepEqual(dueWaves(waves,9),[]);
  assert.deepEqual(dueWaves(waves,10),[waves[0]]);
});

function fixture() {
  let sequence=0, fail=false,initiativeRolls=0;
  const tokens=new Map(), combatants=[];
  tokens.map=fn=>[...tokens.values()].map(fn);
  tokens.filter=fn=>[...tokens.values()].filter(fn);
  let state;
  const scene={id:'scene',grid:{type:1,size:100},dimensions:{sceneRect:{x:0,y:0,width:3000,height:2000}},tokens,
    async deleteEmbeddedDocuments(_type,ids){ids.forEach(id=>tokens.delete(id));},getFlag:()=>state,setFlag:async(_id,_key,value)=>{state=structuredClone(value);},
    async createEmbeddedDocuments(_type,rows){for(const row of rows){tokens.set(row._id,{...row,id:row._id});if(fail){fail=false;throw Error('interrupted');}}}};
  const combat={id:'combat',scene,round:1,combatants,async createEmbeddedDocuments(_type,rows){const created=rows.map(row=>({...row,id:`c${++sequence}`,initiative:row.initiative ?? null,getInitiativeRoll(){initiativeRolls++;return {async evaluate(){return {total:12,toJSON:()=>({class:'Roll',formula:'1d20',total:12})};}};}}));combatants.push(...created);combat.combatant ??= created[0];return created;},async updateEmbeddedDocuments(_type,rows){for(const row of rows){const c=combatants.find(c=>c.id===row._id);if(Object.hasOwn(row,'name'))c.name=row.name;if(Object.hasOwn(row,'initiative'))c.initiative=row.initiative;for(const [key,value] of Object.entries(row))if(key.startsWith('flags.morelord-encounters.')){c.flags ??={};c.flags['morelord-encounters'] ??={};c.flags['morelord-encounters'][key.slice('flags.morelord-encounters.'.length)]=value;}}},async deleteEmbeddedDocuments(_type,ids){for(let i=combatants.length-1;i>=0;i--)if(ids.includes(combatants[i].id))combatants.splice(i,1);},async rollInitiative(ids,options){assert.equal(options.messageMode,'gm');combatants.filter(c=>ids.includes(c.id)).forEach(c=>c.initiative=12);}};
  const actor={id:'npc',documentName:'Actor',type:'npc',async getTokenDocument(){return {toObject:()=>({actorId:'npc',width:1,height:1,actorLink:false})};}};
  const saved={id:'saved',name:'Troops',getFlag:()=>({members:[{uuid:'Actor.npc',name:'Troop',count:2}]})};
  globalThis.foundry={utils:{deepClone:structuredClone,escapeHTML:String,randomID:()=>`id${++sequence}`}};
  globalThis.game={user:{id:'gm',isGM:true},users:new Map([['gm',{id:'gm',active:true}]]),journal:[saved],modules:new Map(),combats:{get:()=>combat,viewed:combat,filter:()=>[combat]},scenes:[scene],messages:[]};
  globalThis.ChatMessage={getSpeaker:()=>({}),async create(data){const message={...data,getFlag:(id,key)=>data.flags?.[id]?.[key]};game.messages.push(message);return message;}};
  globalThis.MorelordCore={ui:{actorIdentity:({name})=>name},users:{list:()=>[{id:'gm',isGM:true,active:true}]},socket:{runSerialized:async(_key,fn)=>fn()}};
  globalThis.ui={notifications:{info(){},error(){}}};
  globalThis.fromUuid=async()=>actor;
  return {scene,combat,saved,actor,tokens,combatants,count:()=>[...tokens.values()].filter(t=>!t.flags?.['morelord-encounters']?.massCombatScheduler).length,state:()=>state,initiativeRolls:()=>initiativeRolls,interrupt:()=>{fail=true;}};
}

test('planned wave snapshots queue once per variant and retain their own roster after source edits',async()=>{
  const f=fixture();
  const plan=encounterPlan({members:[{uuid:'Actor.npc',name:'Troop',count:2}]});
  plan.base.waves=[{id:'wave',name:'Relief',members:[{uuid:'Actor.npc',name:'Troop',count:3}],round:2,repeats:1,interval:1,multiplier:1}];
  const variant=addPlanVariant(plan,'More relief');variant.waves[0].members[0].count=4;
  const saved={plan};game.journal=new Map([['plan',{getFlag:()=>saved}]]);
  const encounter={name:'Bridge',savedEncounterId:'plan',plan};
  await queueEncounterPlanWaves(f.scene,encounter);await queueEncounterPlanWaves(f.scene,encounter);
  assert.equal(f.state().waves.length,1);assert.equal(f.state().waves[0].members[0].count,4);
  encounter.plan.activeVariantId=null;await queueEncounterPlanWaves(f.scene,encounter);
  assert.equal(f.state().waves.length,2);assert.equal(f.state().waves[1].members[0].count,3);
  saved.plan.base.waves[0].members[0].count=9;assert.equal(f.state().waves[1].members[0].count,3);
  encounter.planDirty=true;await assert.rejects(queueEncounterPlanWaves(f.scene,encounter),/Save encounter/);
  encounter.planDirty=false;MorelordCore.sources={isUuidAllowed:()=>false};
  await assert.rejects(queueEncounterPlanWaves(f.scene,encounter),/Configure Sources/);
});

test('saved roster snapshot, repeated rounds, private initiative and interruption recovery', async () => {
  const f=fixture();
  await addWave(f.scene,{encounterId:'saved',repeats:3,multiplier:2});
  f.saved.getFlag=()=>({members:[]});
  await deployWaves(f.scene);
  assert.equal(f.count(),4);assert.equal(f.combatants.length,2);
  assert.ok(f.combatants.every(c=>c.sceneId==='scene' && (c.flags?.['morelord-encounters']?.massCombatSchedule ? c.initiative===1000000 : c.initiative===12)));
  await deployWaves(f.scene);assert.equal(f.count(),4);
  f.combat.round=2;f.interrupt();
  await assert.rejects(deployWaves(f.scene),/interrupted/);
  assert.equal(f.count(),5);assert.ok(f.state().pending);
  await deployWaves(f.scene);
  assert.equal(f.count(),8);assert.equal(f.combatants.length,2);assert.equal(f.state().pending,null);
  f.combat.round=3;await deployWaves(f.scene);await deployWaves(f.scene);
  assert.equal(f.count(),12);assert.equal(f.state().waves[0].deployed,3);
});

test('round hooks deploy all due waves before ordinary turns and ignore unrelated updates',async()=>{
 const f=fixture(),hooks=new Map();globalThis.CONFIG=undefined;globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};
 registerMassCombatHooks();await addWave(f.scene,{encounterId:'saved',repeats:2});
 f.combat.combatant={id:'pc-turn'};
 hooks.get('updateCombat')(f.combat,{name:'rename'});await new Promise(r=>setImmediate(r));assert.equal(f.count(),0);
 hooks.get('updateCombat')(f.combat,{round:1});await new Promise(r=>setImmediate(r));assert.equal(f.count(),2);
 hooks.get('updateCombat')(f.combat,{round:1});await new Promise(r=>setImmediate(r));assert.equal(f.count(),2);
});

test('round-start schedules enforce rounds 1,3,5 and resolve simultaneous arrivals once',async()=>{
 const f=fixture();await addWave(f.scene,{encounterId:'saved',round:1,interval:2,repeats:3});await addWave(f.scene,{encounterId:'saved',round:3});
 await deployWaves(f.scene);assert.equal(f.count(),2);
 f.combat.round=2;await deployWaves(f.scene);assert.equal(f.count(),2);
 f.combat.round=3;await deployWaves(f.scene);await deployWaves(f.scene);assert.equal(f.count(),6);
 f.combat.round=5;await deployWaves(f.scene);assert.equal(f.count(),8);
 assert.equal(game.messages.length,4);assert.ok(game.messages.every(m=>m.whisper.includes('gm') && m.rolls.length===1));
});

test('missing actors and another active GM stop deployment without spawning', async () => {
  const f=fixture();await addWave(f.scene,{encounterId:'saved'});
  globalThis.fromUuid=async()=>null;
  await assert.rejects(deployWaves(f.scene),/unavailable/);assert.equal(f.count(),0);
  game.user.id='other';
  await assert.rejects(deployWaves(f.scene),/controls this schedule|non-ignored/);
});

test('compendium rosters import a private world Actor once and reuse it across waves', async () => {
  const f=fixture(),imports=[];
  Object.assign(f.actor,{pack:'monsters',uuid:'Compendium.monsters.Actor.npc',flags:{},toObject:()=>({name:'Troop',type:'npc'})});
  game.actors=[];
  globalThis.Actor={async create(data){
    imports.push(data);
    const actor={...f.actor,pack:null,getFlag:(_id,key)=>data.flags['morelord-encounters'][key]};
    game.actors.push(actor);return actor;
  }};
  await addWave(f.scene,{encounterId:'saved',repeats:2});await deployWaves(f.scene);
  f.combat.round=2;await deployWaves(f.scene);
  assert.equal(imports.length,1);assert.equal(imports[0].ownership.default,0);
  assert.equal(f.count(),4);
});

test('four haze wights and ten haze husks deploy fourteen tokens in two shared turns', async()=>{
  const f=fixture();
  f.saved.getFlag=()=>({members:[{uuid:'Actor.wight',name:'Haze Wight',count:4},{uuid:'Actor.husk',name:'Haze Husk',count:10}]});
  globalThis.fromUuid=async uuid=>({...f.actor,id:uuid,async getTokenDocument(){return {toObject:()=>({actorId:uuid,name:uuid,width:1,height:1,actorLink:false})};}});
  await addWave(f.scene,{encounterId:'saved'});await deployWaves(f.scene);
  assert.equal(f.count(),14);assert.equal(f.combatants.length,2);
  assert.equal([...f.tokens.values()].filter(t=>t.flags['morelord-encounters'].massCombatGroup==='Actor.wight').length,4);
  assert.equal([...f.tokens.values()].filter(t=>t.flags['morelord-encounters'].massCombatGroup==='Actor.husk').length,10);
  await deployWaves(f.scene);assert.equal(f.count(),14);
});

test('creature dropdowns exclude PCs and dead NPCs and default to the active mob',()=>{
  const f=fixture();
  const token=(id,type,hp,group)=>({id,actorId:id,actor:{name:id,type,system:{attributes:{hp:{value:hp}}}},flags:{'morelord-encounters':{massCombatGroup:group,massCombatWave:'wave'}}});
  f.tokens.set('pc',token('pc','character',20,'pc'));
  f.tokens.set('dead',token('dead','npc',0,'dead'));
  f.tokens.set('a',token('a','npc',10,'husks'));f.tokens.set('b',token('b','npc',10,'husks'));f.tokens.set('c',token('c','npc',10,'wights'));
  const groups=creatureGroups(f.scene);
  assert.deepEqual(groups.map(g=>g.key),['husks','wights']);assert.equal(groups[0].tokens.length,2);
  f.combat.combatant={flags:{'morelord-encounters':{massCombatGroup:'wights'}}};
  assert.equal(defaultAttackerGroup(f.scene,f.combat),'wights');
});

test('wave actions stay in the existing Encounters panel without creating another window',async()=>{
  const f=fixture(),listeners=new Map();let closed=0;
  const plan=encounterPlan({members:[{uuid:'Actor.npc',name:'Troop',count:2}]});
  plan.base.waves=[{id:'relief',name:'Relief',members:structuredClone(plan.base.members),round:2,repeats:2,interval:3,multiplier:1}];
  const variant=addPlanVariant(plan,'Night');variant.waves[0].members[0].count=7;
  f.saved.getFlag=()=>({kind:'roster',members:plan.base.members,plan});game.journal.get=id=>id===f.saved.id?f.saved:null;
  const NativeFormData=globalThis.FormData;
  globalThis.FormData=class{constructor(form){return new Map(Object.entries(form.data));}};
  globalThis.canvas={ready:true,scene:f.scene};globalThis.Hooks={on:()=>1,off(){}};
  const form={isConnected:true,data:{encounterId:'saved'},querySelector:()=>panel};
  const panel={hidden:false,querySelectorAll:()=>[],querySelector:()=>null,contains:()=>true,closest:selector=>selector==='form'?form:null,addEventListener:(name,fn)=>listeners.set(name,fn)};
  foundry.applications={instances:new Map([['builder',{id:'morelord-encounters-configure',addEventListener(){},close(){closed++;}}]])};
  MorelordCore.ui.createCollapsibleSection=()=>{};
  let controller;
  try {
    controller=await mountMassCombat(form);
    const button={dataset:{action:'mass-add'}};
    await listeners.get('click')({target:{closest:()=>button},preventDefault(){},stopImmediatePropagation(){}});
    assert.equal(f.state().waves.length,2);assert.equal(closed,0);
    assert.equal(f.state().waves[0].members[0].count,2);assert.equal(f.state().waves[0].round,1);
    assert.equal(f.state().waves[1].members[0].count,7);assert.equal(f.state().waves[1].interval,3);
    await listeners.get('click')({target:{closest:()=>button},preventDefault(){},stopImmediatePropagation(){}});
    assert.equal(f.state().waves.length,2,'Loading the same variant twice cannot duplicate waves.');
    assert.ok(panel.innerHTML.includes('Load Encounter'));assert.ok(!panel.innerHTML.includes('name="variantId"'));
    assert.ok(!panel.innerHTML.includes('name="multiplier"'));
    assert.equal(await mountMassCombat(form),controller);
    assert.ok(panel.innerHTML.includes('Saved Encounter'));
    assert.ok(!panel.innerHTML.includes('Documentation'));
    assert.ok(!panel.innerHTML.includes('ml-app-shell'));
  }finally{controller?.dispose();globalThis.FormData=NativeFormData;}
});

test('missing combat clears the schedule without removing creatures',async()=>{
 const f=fixture(); await addWave(f.scene,{encounterId:'saved',repeats:2,interval:2});await deployWaves(f.scene);
 game.combats={get:()=>undefined,viewed:null,filter:()=>[]};game.combat=null;
 await synchronizeMobTurns(f.scene);
 const state=f.state();assert.equal(state.combatId,null);assert.equal(state.pending,null);assert.deepEqual(state.waves,[]);
 assert.equal(f.count(),2);assert.equal(f.tokens.size,2);
 await synchronizeMobTurns(f.scene);assert.deepEqual(f.state().waves,[]);
});

test('ending combat resets counters and removes only scheduler entries',async()=>{
 const f=fixture(),hooks=new Map();globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};registerMassCombatHooks();
 await addWave(f.scene,{encounterId:'saved',repeats:2});await deployWaves(f.scene);
 f.combat.round=0;hooks.get('updateCombat')(f.combat,{round:0});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.state().combatId,null);assert.deepEqual(f.state().waves,[]);
 assert.equal(f.combatants.length,1);assert.equal(f.count(),2);assert.equal(f.tokens.size,2);
});

test('published saved rolled quantities determine wave size and deployed creatures',async()=>{
 const f=fixture();f.saved.getFlag=()=>({published:true,members:[{uuid:'Actor.wight',name:'Haze Wight',count:1,rolledQuantity:4},{uuid:'Actor.husk',name:'Haze Husk',count:1,rolledQuantity:10}]});
 const wave=await addWave(f.scene,{encounterId:'saved'});
 assert.deepEqual(wave.members.map(m=>m.count),[4,10]);
 await deployWaves(f.scene);assert.equal(f.count(),14);
});

test('skipped spawn rounds convert to cadence without changing stored schedule values',()=>{
 assert.equal(waveInputFromForm({skippedRounds:'0'}).interval,1);assert.equal(waveInputFromForm({skippedRounds:'1'}).interval,2);
 for(const skippedRounds of [-1,1.5,10000])assert.throws(()=>waveInputFromForm({skippedRounds}),/Skipped Rounds/);
});
test('a group attack consolidates non-wave NPC turns and preserves active initiative and PC turns',async()=>{
 const f=fixture();
 for(let i=0;i<4;i++)f.tokens.set('v'+i,{id:'v'+i,actorId:'veteran',name:'Veteran',actor:{type:'npc',name:'Veteran',system:{attributes:{hp:{value:50}}}}});
 f.combatants.push(...[...f.tokens.values()].map((t,i)=>({id:'c-v'+i,tokenId:t.id,sceneId:'scene',initiative:10+i})),{id:'pc',tokenId:'pc',sceneId:'scene',initiative:19});
 f.combat.combatant=f.combatants[2];
 await synchronizeAttackerTurn(f.scene,'Actor.veteran');
 assert.equal(f.combatants.length,2);assert.ok(f.combatants.some(c=>c.id==='c-v2' && c.initiative===12));assert.ok(f.combatants.some(c=>c.id==='pc' && c.initiative===19));assert.equal(f.tokens.size,4);
});

test('mass combat consolidates every NPC type before the native first turn begins',async()=>{
 const f=fixture();
 const types=['archer','guard'];
 for(const [j,type] of types.entries())for(let i=0;i<4;i++){
  const id=type+i;f.tokens.set(id,{id,actorId:type,name:type,actor:{type:'npc',name:type,system:{attributes:{hp:{value:20}}}}});
  f.combatants.push({id:'turn-'+id,tokenId:id,sceneId:'scene',initiative:30-j*10-i});
 }
 f.combatants.push({id:'pc-turn',tokenId:'pc',sceneId:'scene',initiative:4});f.combat.round=0;
 await synchronizeMobTurns(f.scene);
 // Add duplicate native turns after opening Mass Combat, reproducing pre-start additions.
 for(let i=1;i<4;i++)f.combatants.push({id:'late-'+i,tokenId:'archer'+i,sceneId:'scene',initiative:29-i});
 let started=false;
 class NativeCombat{async startCombat(){assert.equal(this.combatants.length,3);assert.ok(this.combatants.some(c=>c.id==='turn-archer0' && c.initiative===30));started=true;this.round=1;return this;}}
 Object.setPrototypeOf(f.combat,NativeCombat.prototype);
 globalThis.CONFIG={Combat:{documentClass:NativeCombat}};globalThis.Hooks={on(){}};
 registerMassCombatHooks();
 assert.equal(await f.combat.startCombat(),f.combat);assert.equal(started,true);assert.equal(f.tokens.size,8);
});

test('the first wave of a new schedule re-enables spawning after combat reset without unpausing existing schedules',async()=>{
 const f=fixture(),hooks=new Map();globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};
 globalThis.CONFIG=undefined;registerMassCombatHooks();
 await addWave(f.scene,{encounterId:'saved'});
 f.combat.round=0;hooks.get('updateCombat')(f.combat,{round:0});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.state().automatic,false);assert.deepEqual(f.state().waves,[]);
 const wave=await addWave(f.scene,{encounterId:'saved'});
 assert.equal(f.state().automatic,true);
 f.combat.round=1;f.combat.combatant=f.combatants.find(c=>c.id===wave.combatantId);
 hooks.get('updateCombat')(f.combat,{round:1,turn:0});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.count(),2);assert.equal(f.state().waves[0].deployed,1);
 await setAutomatic(f.scene,false);await addWave(f.scene,{encounterId:'saved'});assert.equal(f.state().automatic,false);
});

test('reset swallows a save that loses the race with scene deletion', async () => {
  const f = fixture(), hooks = new Map(), errors = [];
  globalThis.Hooks = { on: (name, fn) => hooks.set(name, fn) };
  registerMassCombatHooks();
  await addWave(f.scene, { encounterId: 'saved' });
  assert.ok(game.scenes.includes(f.scene));
  f.scene.setFlag = async () => {
    game.scenes = game.scenes.filter(scene => scene !== f.scene);
    const error = new TypeError("Cannot read properties of undefined (reading 'id')");
    error.stack = "TypeError: Cannot read properties of undefined (reading 'id')\n    at Scene.getMany\n    at server-backend._updateDocuments";
    throw error;
  };
  const report = console.error;
  console.error = (...args) => errors.push(args);
  try {
    hooks.get('deleteCombat')(f.combat);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(errors.length, 0);
  } finally {
    console.error = report;
  }
});

test('reset still logs a save failure while the scene remains', async () => {
  const f = fixture(), hooks = new Map(), errors = [];
  globalThis.Hooks = { on: (name, fn) => hooks.set(name, fn) };
  registerMassCombatHooks();
  await addWave(f.scene, { encounterId: 'saved' });
  f.scene.setFlag = async () => { throw new TypeError("Cannot read properties of undefined (reading 'id')"); };
  const report = console.error;
  console.error = (...args) => errors.push(args);
  try {
    hooks.get('deleteCombat')(f.combat);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(errors.length, 1);
    assert.equal(errors[0][0], 'morelord-encounters | Reset mass combat');
  } finally {
    console.error = report;
  }
});

test('reset does not pass a missing scheduler id to the scene', async () => {
  const f = fixture(), hooks = new Map();
  globalThis.Hooks = { on: (name, fn) => hooks.set(name, fn) };
  registerMassCombatHooks();
  await addWave(f.scene, { encounterId: 'saved' });
  const scheduler = [...f.tokens.values()].find(token => token.flags?.['morelord-encounters']?.massCombatScheduler);
  scheduler.id = undefined;
  const deleted = [];
  f.scene.deleteEmbeddedDocuments = async (_type, ids) => { deleted.push(...ids); };
  hooks.get('deleteCombat')(f.combat);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(deleted, []);
  assert.equal(f.state().waves.length, 0);
});

test('a non-controlling GM reset stays quiet and other reset errors are still logged',async()=>{
 const f=fixture(),hooks=new Map(),errors=[];
 globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};
 registerMassCombatHooks();
 await addWave(f.scene,{encounterId:'saved'});
 MorelordCore.users.list=()=>[{id:'gm',isGM:true,active:true},{id:'other',isGM:true,active:true}];
 game.user={id:'other',isGM:true};
 const report=console.error;
 console.error=(...args)=>errors.push(args);
 try {
  hooks.get('deleteCombat')(f.combat);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(errors.length,0);
  assert.equal(f.state().waves.length,1);
  MorelordCore.socket.runSerialized=async()=>{throw Error('socket failed');};
  hooks.get('deleteCombat')(f.combat);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(errors.length,1);
  assert.equal(errors[0][0],'morelord-encounters | Reset mass combat');
  assert.match(errors[0][1].message,/socket failed/);
 } finally { console.error=report; }
});

test('wave markers use fixed top priority while arriving groups roll fresh initiative each time',async()=>{
 const f=fixture();const wave=await addWave(f.scene,{encounterId:'saved',repeats:2});
 assert.equal(f.initiativeRolls(),0);assert.equal(wave.initiative,1000000);
 await deployWaves(f.scene);assert.equal(f.initiativeRolls(),1);
 const mob=f.combatants.find(c=>!c.flags?.['morelord-encounters']?.massCombatSchedule);assert.equal(mob.initiative,12);
 f.combat.round=2;await deployWaves(f.scene);assert.equal(f.initiativeRolls(),2);assert.equal(f.count(),4);
});

test('selected-wave and all-wave pause controls preserve other waves and skip missed arrivals',async()=>{
 const f=fixture();const first=await addWave(f.scene,{encounterId:'saved',repeats:3}),second=await addWave(f.scene,{encounterId:'saved',repeats:3});
 await setWaveEnabled(f.scene,first.id,false);await deployWaves(f.scene);
 assert.deepEqual(f.state().waves.map(w=>w.deployed),[0,1]);
 await setAutomatic(f.scene,false);f.combat.round=2;await deployWaves(f.scene);assert.equal(f.count(),2);
 await setWaveEnabled(f.scene,first.id,true);assert.deepEqual(f.state().waves.map(w=>w.paused),[false,true]);
 await deployWaves(f.scene);assert.deepEqual(f.state().waves.map(w=>w.deployed),[1,1]);
 await setAutomatic(f.scene,true);assert.ok(f.state().waves.every(w=>!w.paused));
 f.combat.round=3;await deployWaves(f.scene);assert.deepEqual(f.state().waves.map(w=>w.deployed),[2,2]);
 await assert.rejects(setWaveEnabled(f.scene,'missing',true),/existing wave/);
});

test('legacy zero schedules migrate without deleting counters, sources, or pauses',async()=>{
 const f=fixture();await f.scene.setFlag('', '',{automatic:false,waves:[{id:'fresh',round:0,interval:2,deployed:0},{id:'started',round:0,interval:2,deployed:1,lastDeploymentRound:0}]});
 const state=waveStatus(f.scene);assert.deepEqual(state.waves.map(w=>[w.round,w.deployed,w.paused]),[[1,0,true],[2,1,true]]);
 await setWaveEnabled(f.scene,'fresh',true);assert.equal(f.state().roundStartVersion,1);assert.equal(f.state().waves[1].lastDeploymentRound,0);
 assert.throws(()=>validateWave({encounterId:'saved',round:0}),/whole number from 1/);
});

test('arrival retry reuses saved initiative rolls and produces one chat card',async()=>{
 const f=fixture();await addWave(f.scene,{encounterId:'saved'});
 const update=f.combat.updateEmbeddedDocuments;let fail=true;
 f.combat.updateEmbeddedDocuments=async(type,rows)=>{if(fail && rows.some(r=>Object.hasOwn(r,'initiative'))){fail=false;throw Error('initiative update interrupted');}return update.call(f.combat,type,rows);};
 await assert.rejects(deployWaves(f.scene),/initiative update interrupted/);assert.equal(f.initiativeRolls(),1);
 await deployWaves(f.scene);assert.equal(f.initiativeRolls(),1);assert.equal(f.count(),2);assert.equal(game.messages.length,1);
});

test('attack groups omit singletons while targets include PCs and prefer enemies',()=>{
 const f=fixture();
 for(const [id,actorId,type,disposition] of [['a1','a','npc',-1],['a2','a','npc',-1],['ally','ally','npc',-1],['enemy1','e','npc',1],['enemy2','e','npc',1],['pc','pc','character',1],['dead','d','npc',1]])f.tokens.set(id,{id,actorId,name:id,disposition,actor:{type,name:actorId,uuid:'Actor.'+actorId,system:{attributes:{hp:{value:id==='dead'?0:20}}}}});
 const attackers=attackGroups(f.scene);
 assert.deepEqual(attackers.map(g=>g.key),['Actor.a','Actor.e']);
 const targets=attackTargets(f.scene,attackers[0].tokens);
 assert.deepEqual(targets.map(g=>g.key),['Actor.e:1','Token.pc','Actor.ally:-1']);
 assert.equal(targets[0].tokens.length,2);assert.ok(targets.slice(0,2).every(g=>g.enemy));
});

test('unpausing or adding a wave mid-round waits for the next round-start pass',async()=>{
 const f=fixture();const first=await addWave(f.scene,{encounterId:'saved',repeats:2});await setWaveEnabled(f.scene,first.id,false);
 await deployWaves(f.scene,{automatic:true,combatId:f.combat.id});assert.equal(f.count(),0);
 await setWaveEnabled(f.scene,first.id,true);await addWave(f.scene,{encounterId:'saved'});
 await deployWaves(f.scene,{automatic:true,combatId:f.combat.id});assert.equal(f.count(),0);
 f.combat.round=2;await deployWaves(f.scene,{automatic:true,combatId:f.combat.id});assert.equal(f.count(),4);
});


test('loading an encounter schedules its starting roster at round one and reinforcements afterward',async()=>{
 const f=fixture();const plan=encounterPlan({members:[{uuid:'Actor.npc',name:'Troop',count:2}]});
 plan.base.waves=[{id:'relief',name:'Relief',members:[{uuid:'Actor.npc',name:'Troop',count:3}],round:3,repeats:1,interval:1,multiplier:1}];
 f.saved.getFlag=()=>({kind:'roster',plan});game.journal.get=id=>id==='saved'?f.saved:null;
 const encounter={name:'Battle',savedEncounterId:'saved',plan};
 await queueEncounterPlanWaves(f.scene,encounter,{includeStartingRoster:true});await queueEncounterPlanWaves(f.scene,encounter,{includeStartingRoster:true});
 assert.equal(f.state().waves.length,2);assert.deepEqual(f.state().waves.map(w=>w.round),[1,3]);
 await deployWaves(f.scene);assert.equal(f.count(),2);assert.deepEqual(f.state().waves.map(w=>w.deployed),[1,0]);
 f.combat.round=3;await deployWaves(f.scene);assert.equal(f.count(),5);
});

test('legacy saved encounters without a plan load a stable round-one wave without duplicates',async()=>{
 const f=fixture();game.journal.get=id=>id==='saved'?f.saved:null;
 const encounter={name:'Troops',savedEncounterId:'saved'};
 await queueEncounterPlanWaves(f.scene,encounter,{includeStartingRoster:true});await queueEncounterPlanWaves(f.scene,encounter,{includeStartingRoster:true});
 assert.equal(f.state().waves.length,1);assert.equal(f.state().waves[0].round,1);assert.equal(f.state().waves[0].members[0].count,2);
 assert.equal(f.saved.getFlag().plan,undefined);
 const plan=encounterPlan(f.saved.getFlag());f.saved.getFlag=()=>({kind:'roster',plan});
 await queueEncounterPlanWaves(f.scene,encounter,{includeStartingRoster:true});assert.equal(f.state().waves.length,1,'Adding a plan to a legacy save retains the starting-wave identity.');
});
