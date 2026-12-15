import {pathToFileURL} from 'node:url';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(process.env.MORELORD_PLAYWRIGHT??'E:/Code/morelord-gaming-web/node_modules/playwright/index.mjs').href);
const url=process.env.FOUNDRY_TEST_URL??'http://127.0.0.1:31400';
// Non-Dev1 values require the user's explicit approval for that world.
const authorizedWorld=process.env.FOUNDRY_TEST_AUTHORIZED_WORLD??'dev1';
if((await(await fetch(`${url}/api/status`)).json()).world!==authorizedWorld)throw Error('The loaded world is not authorized for this test.');
const reportDate=process.env.FOUNDRY_TEST_REPORT_DATE??new Date().toISOString().slice(0,10);
const output=new URL(`../test/in-game-reports/${reportDate}-world-actors`,import.meta.url);await mkdir(new URL('.',output),{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const page=await browser.newPage({viewport:{width:1480,height:1050}});
 if(process.argv.includes('--overlay'))await page.route('**/modules/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  const files=['/modules/morelord-core/scripts/main.js','/modules/morelord-core/scripts/services/world-actor-sources.js','/modules/morelord-encounters/scripts/apps/encounter-builder-dialog.mjs','/modules/morelord-encounters/scripts/morelord-encounters.mjs','/modules/morelord-encounters/scripts/services/dnd5e-monster-source-service.mjs','/modules/morelord-encounters/scripts/services/dnd5e-monster-catalog-service.mjs','/modules/morelord-encounters/scripts/services/encounter-monster-pool.mjs','/modules/morelord-encounters/scripts/services/system-pack-access.mjs','/modules/morelord-encounters/scripts/testing/world-actors.mjs'];
  if(files.includes(path))return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(new URL('../../'+path.slice('/modules/'.length),import.meta.url),'utf8')});
  return route.continue();
 });
 await page.goto(`${url}/join`);await page.locator('[name=username], [name=userId]').selectOption({label:process.env.FOUNDRY_TEST_USER??'Chuck'});await page.locator('button[name=join]').click();
 await page.waitForFunction(()=>globalThis.game?.ready&&game.modules.get('morelord-core')?.api?.sources?.getWorldActorIndex,{},{timeout:60000});
 console.log('Joined authorized world; checking imported actor selection and native placement.');
 await page.evaluate(({authorizedWorld})=>{
  if(game.world.id!==authorizedWorld||!game.user.isGM)throw Error('Wrong world or user');
  globalThis.__morelordWorldActorsVisual=()=>new Promise(resolve=>{globalThis.__worldActorsVisualReady=true;globalThis.__worldActorsVisualResume=resolve;});
  globalThis.__worldActorsReport=(async()=>{const {runWorldActorTests}=await import('/modules/morelord-encounters/scripts/testing/world-actors.mjs');const report=await runWorldActorTests({authorizedWorld});globalThis.__worldActorsDone=true;return report;})();
 },{authorizedWorld});
 await page.waitForFunction(()=>globalThis.__worldActorsVisualReady||globalThis.__worldActorsDone,{},{timeout:90000});
 if(await page.evaluate(()=>!!globalThis.__worldActorsVisualReady)){
  for(const theme of ['dark','light'])for(const width of [1200,900]){
   await page.evaluate(({theme,width})=>{document.body.classList.remove('theme-dark','theme-light');document.body.classList.add(`theme-${theme}`);foundry.applications.instances.get('morelord-encounters-custom').setPosition({width,left:20,top:20});},{theme,width});
   await page.locator('#morelord-encounters-custom').screenshot({path:new URL(`${output.href}-${theme}-${width}.png`).pathname.slice(1)});
  }
  await page.evaluate(()=>globalThis.__worldActorsVisualResume());
 }
 const report=await page.evaluate(()=>globalThis.__worldActorsReport);report.overlay=process.argv.includes('--overlay');
 await writeFile(new URL(`${output.href}.json`),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(!report.ok)process.exitCode=1;
}finally{await browser.close();}
