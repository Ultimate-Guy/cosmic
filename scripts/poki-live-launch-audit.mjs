import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await fs.mkdir('poki-live-shots',{recursive:true});
  for(const slug of ['drive-mad','repuls-io']){
    await page.goto(`http://127.0.0.1:${server.address().port}/pages/lessons/poki-shell.html?slug=${slug}`,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(35000);
    console.log('::notice title=Launcher observation::'+JSON.stringify({slug,phase:'initial',outerSource:(await page.locator('#frame').getAttribute('src')||'').split('/')[2],status:await page.locator('#status').textContent(),frames:page.frames().length}));
    await page.screenshot({path:`poki-live-shots/${slug}-initial.png`});
    await page.locator('#retry').click();
    await page.waitForTimeout(35000);
    console.log('::notice title=Launcher observation::'+JSON.stringify({slug,phase:'next',outerSource:(await page.locator('#frame').getAttribute('src')||'').split('/')[2],status:await page.locator('#status').textContent(),frames:page.frames().length}));
    await page.screenshot({path:`poki-live-shots/${slug}-next.png`});
  }
}finally{await browser.close();await new Promise(r=>server.close(r));}
