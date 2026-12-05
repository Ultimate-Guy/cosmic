// Explicit, anonymous provider check. It uses an ephemeral browser and does
// not visit the production Cosmic site or use any account credentials.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+decodeURIComponent(pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try {const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript'}[path.extname(file)]||'application/octet-stream')});res.end(body);} catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  let failures=0;
  page.on('response',r=>{if(r.status()>=400)failures++;});
  await page.goto('http://127.0.0.1:'+server.address().port+'/apps/cosmic-cloud-gaming/index.html');
  await page.locator('#featured-play').click();
  const frame=page.frameLocator('#game-frame');
  let launcher=false, clicked=false;
  try {await frame.getByText('launch',{exact:true}).first().waitFor({state:'visible',timeout:30000});launcher=true;await frame.getByText('launch',{exact:true}).first().click({timeout:5000});clicked=true;}catch{}
  await page.waitForTimeout(30000);
  // Report only booleans/counts: provider content, generated URLs, session
  // identifiers and console output are untrusted and must not enter logs.
  const result={launcherVisible:launcher,launchClicked:clicked,frames:page.frames().length,httpErrors:failures};
  console.log('::notice::Anonymous provider probe: '+JSON.stringify(result));
  if(!launcher)throw new Error('Cloud provider launcher was not reachable through the selected proxy.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
