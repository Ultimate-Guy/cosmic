import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
 try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:false,args:['--no-sandbox','--window-size=1360,850','--window-position=0,0']});
try{
 const context=await browser.newContext({viewport:null,serviceWorkers:'block'}),base=`http://127.0.0.1:${server.address().port}`;
 await context.addInitScript(()=>{try{localStorage.setItem('savedCloak','classroom');localStorage.setItem('cosmicAutoCloakPromptV3','true');localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'SmokeTest',account_token:'mock'}))}catch(_){}});
 await context.route('**/api/**',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,profile:{username:'SmokeTest'},notifications:[],global:{}})}));
 await context.route('https://**',r=>r.abort());
 const page=await context.newPage();await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.locator('#cc-blank').waitFor();
 const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#cc-blank').click()]);await popup.frameLocator('#cosmic-frame').locator('#cc-dashboard').waitFor();await popup.bringToFront();await popup.waitForTimeout(1800);
 console.log('::notice title=Cloak test::'+JSON.stringify({url:popup.url(),title:await popup.title(),icon:await popup.locator('link[rel="icon"]').count()}));
 const launcher=await context.newPage();await launcher.goto(base+'/',{waitUntil:'domcontentloaded'});await launcher.locator('#cc-blob').waitFor();
 const [realBlob]=await Promise.all([launcher.waitForEvent('popup'),launcher.locator('#cc-blob').click()]);
 await realBlob.frameLocator('#cosmic-frame').locator('#cc-dashboard').waitFor();
 await realBlob.bringToFront();await realBlob.waitForTimeout(2000);
 console.log('::notice title=Real blob shell::'+JSON.stringify({url:realBlob.url().split(':')[0],title:await realBlob.title(),icon:await realBlob.locator('link[rel="icon"]').count()}));
 try{execFileSync('import',['-window','root','/tmp/cosmic-cloak-ui.png'],{stdio:'pipe'});}catch(e){console.log('::error title=Screenshot failure::'+String(e.stderr||e.message).replace(/\n/g,' '));throw e;}
}finally{await browser.close();await new Promise(r=>server.close(r));}
