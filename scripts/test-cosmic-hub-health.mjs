import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const hub=await readFile('scripts/cosmic-hub.js','utf8');
const start=hub.indexOf('  let healthScanGeneration=0,healthScanController=null;');
const end=hub.indexOf('\n  ',hub.indexOf('\n  }',start)+4);
assert.ok(start>=0&&end>start,'find the actual Hub health scanner');
const source=hub.slice(start,end)+'\nglobalThis.openHealth=healthModal;';
const items=Array.from({length:80},(_,i)=>({kind:'game',name:'Game '+i,path:'pages/lessons/Game'+i+'/'}));
let calls=[],confirmResult=false,resolvePending=null,hold=false,lastModal;
const context={allItems:items,base:'/',location:{origin:'https://cosmic.test'},URL,AbortController,setTimeout,clearTimeout,
  safe:String,confirm:()=>confirmResult,
  openModal:()=>{
    const nodes=Object.fromEntries(['#ch-results','#ch-status','#ch-full','#ch-stop'].map(id=>[id,{innerHTML:'',textContent:'',disabled:false,onclick:null}]));
    return lastModal={nodes,style:{display:'grid'},querySelector:id=>nodes[id]};
  },
  fetch:async(url,options)=>{
    calls.push(url);assert.equal(options.method,'HEAD');
    if(hold)return await new Promise((resolve,reject)=>{resolvePending=()=>resolve({ok:true,status:200});options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});});
    return {ok:true,status:200};
  }
};
vm.runInNewContext(source,context);
async function finished(){for(let i=0;i<200;i++){await new Promise(resolve=>setImmediate(resolve));if(lastModal.nodes['#ch-stop'].disabled)return;}throw Error('scan did not finish');}
context.openHealth();await finished();
assert.equal(calls.length,25,'default health check must be bounded');
assert.match(lastModal.nodes['#ch-results'].innerHTML,/25<\/b> of 80 checked/);
assert.match(lastModal.nodes['#ch-status'].textContent,/55.*additional requests/);
assert.match(calls[0],/Game0/);assert.match(calls[24],/Game76/,'sample spans the catalog');
lastModal.nodes['#ch-full'].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,25,'full scan requires confirmation');
confirmResult=true;lastModal.nodes['#ch-full'].onclick();await finished();
assert.equal(calls.length,80,'full scan checks only the remaining entries');
assert.match(lastModal.nodes['#ch-results'].innerHTML,/80<\/b> of 80 checked/);
// Stop aborts the in-flight request and does not start another one.
calls=[];hold=true;context.openHealth();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
lastModal.nodes['#ch-stop'].onclick();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);assert.equal(lastModal.nodes['#ch-status'].textContent,'Check stopped.');
// Closing the modal also prevents subsequent requests after the pending one finishes.
calls=[];context.openHealth();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
lastModal.style.display='none';resolvePending();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
console.log('Registry health check request budget, explicit full scan, cancellation and modal close passed.');
