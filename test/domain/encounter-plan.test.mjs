import test from 'node:test';
import assert from 'node:assert/strict';
import {encounterPlan,normalizeEncounterPlan,addPlanVariant,activePlanOption,applyEncounterPlan} from '../../scripts/domain/encounter-plan.mjs';

const encounter=()=>({name:'Bridge',published:true,members:[{uuid:'Actor.guard',name:'Guard',count:1,rolledQuantity:3}]});
const objective=()=>({id:'goal',name:'Protect the bridge',success:'Hold for three rounds.',failure:'The bridge is destroyed.',status:'pending'});
const wave=members=>({id:'wave',name:'Relief',members,round:3,repeats:2,interval:2,multiplier:1});

test('legacy encounters acquire a plan draft without changing their saved data',()=>{
  const original=encounter(),before=structuredClone(original),plan=encounterPlan(original);
  assert.equal(plan.base.members[0].count,3);assert.deepEqual(plan.base.objectives,[]);assert.deepEqual(original,before);
});
test('variants independently retain their roster, objectives, statuses, and waves',()=>{
  const original=encounter(),plan=encounterPlan(original);
  plan.base.objectives.push(objective());plan.base.waves.push(wave(plan.base.members));
  const variant=addPlanVariant(plan,'Night assault');variant.members[0].count=5;variant.objectives[0].status='failed';variant.waves[0].round=5;
  assert.equal(plan.base.members[0].count,3);assert.equal(plan.base.objectives[0].status,'pending');assert.equal(plan.base.waves[0].round,3);
  applyEncounterPlan(original,plan);assert.equal(original.members[0].count,5);assert.equal(original.kind,'roster');assert.equal(original.published,false);
  plan.activeVariantId=null;applyEncounterPlan(original,plan);assert.equal(original.members[0].count,3);
  assert.equal(original.plan.variants[0].objectives[0].status,'failed');
});
test('plans reject invalid conditions, duplicate variant names, bad selection, and unsupported versions',()=>{
  const plan=encounterPlan(encounter());plan.base.objectives=[objective()];
  assert.throws(()=>normalizeEncounterPlan({...plan,version:2}),/version/);
  assert.throws(()=>normalizeEncounterPlan({...plan,activeVariantId:'missing'}),/no longer exists/);
  addPlanVariant(plan,'Ambush');assert.throws(()=>addPlanVariant(plan,' ambush '),/different name/);
  plan.base.objectives[0].status='automatic';assert.throws(()=>normalizeEncounterPlan(plan),/Status|Pending/);
  plan.base.objectives[0].status='pending';plan.base.objectives[0].name=' ';assert.throws(()=>normalizeEncounterPlan(plan),/Objective/);
});
test('wave bounds match the scheduler and cap each deployment at 200 creatures',()=>{
  const plan=encounterPlan(encounter());plan.base.waves=[wave(plan.base.members)];
  assert.equal(activePlanOption(normalizeEncounterPlan(plan)).waves[0].interval,2);
  for(const [key,value] of [['round',0],['interval',0],['repeats',101],['multiplier',100]]){
    const bad=structuredClone(plan);bad.base.waves[0][key]=value;assert.throws(()=>normalizeEncounterPlan(bad));
  }
});

test('saved wave roster references survive normalization without altering snapshot counts',()=>{
 const plan=encounterPlan(encounter());plan.base.waves=[{...wave(plan.base.members),encounterId:'saved-roster'}];
 const saved=normalizeEncounterPlan(plan);assert.equal(saved.base.waves[0].encounterId,'saved-roster');assert.equal(saved.base.waves[0].members[0].count,3);
});
