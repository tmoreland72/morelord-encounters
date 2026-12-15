import test from 'node:test';
import assert from 'node:assert/strict';
import {CR_STEPS,formatCr,scalingParameters,scaledNpcData} from '../../scripts/domain/npc-scaling.mjs';

function fixture(cr=4) {
  const source={_id:'original',name:'Test Guard',type:'npc',ownership:{default:2},
    system:{details:{cr,xp:{value:1100}},attributes:{ac:{flat:15},hp:{value:10,max:40}}},
    items:[{_id:'sword',type:'weapon',name:'Sword',system:{damage:{base:{number:2,denomination:6,bonus:'3'}},activities:{
      normal:{type:'attack',attack:{bonus:''},damage:{includeBase:true,parts:[]}},
      flat:{type:'attack',attack:{flat:true,bonus:'6'},damage:{parts:[{number:1,denomination:4,bonus:'1'}]}},
      save:{type:'save',save:{dc:{calculation:'str',formula:'',bonus:'1'}},damage:{parts:[{custom:{enabled:true,formula:'2d6'}}]}},
      heal:{type:'heal',healing:{number:2,denomination:6}}
    }}}],effects:[]};
  const actor={type:'npc',uuid:'Actor.original',name:source.name,toObject:()=>structuredClone(source),
    system:{details:{cr},attributes:{ac:{value:17},hp:{max:40}}},
    items:new Map([['sword',{system:{prof:{multiplier:1},activities:new Map([['save',{save:{dc:{value:15}}}]])}}]])};
  return {actor,source};
}

test('CR steps include fractions and reject invalid targets',()=>{
  assert.deepEqual(CR_STEPS.slice(0,6),[0,0.125,0.25,0.5,1,2]);
  assert.equal(formatCr(0.125),'1/8');assert.equal(CR_STEPS.at(-1),30);
  for(const value of [-1,0.3,31,NaN,Infinity])assert.throws(()=>scalingParameters(1,value));
});
test('up/down preview is deterministic, preserves source, resets exactly',()=>{
  const {actor,source}=fixture();const before=JSON.stringify(source);
  const up=scaledNpcData(actor,6),down=scaledNpcData(actor,2);
  assert.equal(up.data.system.details.cr,6);assert.equal(up.data.system.details.xp.value,2300);
  assert.equal(up.data.system.attributes.hp.value,56);
  assert.equal(down.data.system.attributes.hp.value,24);
  assert.equal(up.data.effects[0].changes[0].key,'system.attributes.ac.override');
  assert.equal(up.data.effects[0].changes[0].value,'18');
  assert.equal(up.data.ownership.default,0);assert.equal(up.data._id,undefined);
  assert.equal(up.data.flags['morelord-encounters'].crAdjustment.sourceUuid,'Actor.original');
  assert.deepEqual(scaledNpcData(actor,6),up);
  assert.deepEqual(scaledNpcData(actor,4).data,source);
  assert.equal(JSON.stringify(source),before);
});
test('proficiency crossing adjusts calculated attacks once; flat attacks and DCs also scale',()=>{
  const {actor}=fixture();const {data,parameters}=scaledNpcData(actor,6);
  const activities=data.items[0].system.activities;
  assert.equal(parameters.pbDelta,1);assert.equal(parameters.modifierDelta,1);
  assert.equal(activities.normal.attack.bonus,'');
  assert.equal(activities.flat.attack.bonus,'(6) + (1)');
  assert.deepEqual(activities.save.save.dc,{calculation:'',formula:'16',bonus:''});
  assert.equal(activities.heal.healing.number,2);
  assert.match(activities.save.damage.parts[0].custom.formula,/floor/);
});
test('weakening has valid HP and dice, including CR zero, and characters are rejected',()=>{
  const {actor}=fixture(30);const {data}=scaledNpcData(actor,0);
  assert.ok(data.system.attributes.hp.value>=1);
  assert.ok(data.items[0].system.damage.base.number>=1);
  assert.throws(()=>scaledNpcData({...actor,type:'character'},1));
  assert.equal(scalingParameters(2,1).modifierDelta,-1);
});
test('compendium copies retain their source filter provenance and discard compendium folders',()=>{
  const {actor}=fixture();actor.pack='monsters.actors';actor.uuid='Compendium.monsters.actors.Actor.original';
  const {data}=scaledNpcData(actor,5);
  assert.equal(data._stats.compendiumSource,actor.uuid);
  assert.equal(data.folder,null);
});
