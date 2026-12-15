import {chromium} from 'file:///E:/Code/morelord-gaming-web/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const url=process.env.FOUNDRY_TEST_URL??'http://127.0.0.1:31400';
if((await(await fetch(`${url}/api/status`)).json()).world!=='dev1')throw Error('Dev1 required.');
await mkdir('test/in-game-reports',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const page=await browser.newPage({viewport:{width:1400,height:1000}});
 await page.goto(`${url}/join`);await page.locator('[name=userId]').selectOption({label:'Chuck'});await page.locator('button[name=join]').click();
 await page.waitForFunction(()=>globalThis.game?.ready&&globalThis.MorelordCore?.socket?.ready,null,{timeout:60000});
 if(await page.evaluate(()=>game.world.id)!=='dev1')throw Error('Dev1 required.');
 await page.exposeFunction('captureScaling',async(id,label)=>page.locator(`#${id}`).screenshot({path:`test/in-game-reports/2026-12-15-npc-scaling-${label}.png`}));
 await page.evaluate(()=>{globalThis.__scalingErrors=[];const notify=ui.notifications.error.bind(ui.notifications);ui.notifications.error=(message,...args)=>{globalThis.__scalingErrors.push(String(message));return notify(message,...args);};globalThis.__morelordNpcScalingVisual=async app=>{
  const theme=document.body.classList.contains('theme-light')?'light':'dark';
  try{for(const selected of ['dark','light'])for(const width of [850,480]){
   document.body.classList.remove('theme-light','theme-dark');document.body.classList.add(`theme-${selected}`);app.setPosition({width,left:20,top:20});
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await globalThis.captureScaling(app.id,`${selected}-${width}`);
  }}finally{document.body.classList.remove('theme-light','theme-dark');document.body.classList.add(`theme-${theme}`);}
 };});
 const report=await page.evaluate(async()=>{const {runNpcScalingTests}=await import('/modules/morelord-encounters/scripts/testing/npc-scaling.mjs');const report=await runNpcScalingTests();report.errors=globalThis.__scalingErrors;return report;});
 await writeFile('test/in-game-reports/2026-12-15-npc-scaling.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(!report.ok)process.exitCode=1;
}finally{await browser.close();}
