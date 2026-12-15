import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry={applications:{api:{ApplicationV2:class {},HandlebarsApplicationMixin:Base=>Base}}};
const {NpcScalingApp}=await import('../scripts/apps/npc-scaling-app.mjs');

function setup({isGM=true,allowed=true,onSave=()=>{}}={}) {
  let creates=0,deletes=0,closes=0,resolveCreate;
  const errors=[];
  globalThis.game={user:{isGM},actors:new Map(),modules:new Map()};
  globalThis.MorelordCore={sources:{isUuidAllowed:()=>allowed}};
  globalThis.ui={notifications:{error:message=>errors.push(message)}};
  const copy={uuid:'Actor.copy',name:'Guard (CR 5)',img:'guard.webp',system:{attributes:{ac:{value:17},hp:{max:48}}},delete:async()=>{deletes++;}};
  globalThis.CONFIG={Actor:{documentClass:{create:()=>{creates++;return new Promise(resolve=>{resolveCreate=()=>resolve(copy);});}}}};
  const app={busy:false,target:5,original:{system:{details:{cr:4}}},source:{uuid:'Actor.original'},adjustment:{data:{name:copy.name}},
    render:async()=>{},close:async()=>{closes++;},onSave};
  return {app,errors,resolve:()=>resolveCreate(),counts:()=>({creates,deletes,closes})};
}
const click=app=>NpcScalingApp.act.call(app,{preventDefault(){}},{dataset:{action:'cr-save'}});

test('saving is single-flight and passes the new private copy reference to the roster',async()=>{
  let member;
  const fixture=setup({onSave:value=>{member=value;}});
  const first=click(fixture.app);await Promise.resolve();
  await click(fixture.app);
  assert.equal(fixture.counts().creates,1);
  fixture.resolve();await first;
  assert.equal(member.uuid,'Actor.copy');assert.equal(member.cr,5);assert.equal(member.xp,1800);
  assert.deepEqual(fixture.counts(),{creates:1,deletes:0,closes:1});
});
test('a rejected roster update removes only its newly created Actor and keeps the preview open',async()=>{
  const fixture=setup({onSave:()=>{throw Error('Roster changed.');}});
  const pending=click(fixture.app);await Promise.resolve();fixture.resolve();await pending;
  assert.deepEqual(fixture.counts(),{creates:1,deletes:1,closes:0});
  assert.deepEqual(fixture.errors,['Roster changed.']);assert.equal(fixture.app.busy,false);
});
test('permissions and Configure Sources are rechecked at save time',async()=>{
  for(const options of [{isGM:false},{allowed:false}]) {
    const fixture=setup(options);await click(fixture.app);
    assert.equal(fixture.counts().creates,0);assert.equal(fixture.errors.length,1);
  }
});
test('unchanged previews do not create Actors',async()=>{
  const fixture=setup();fixture.app.target=4;await click(fixture.app);
  assert.equal(fixture.counts().creates,0);
});
