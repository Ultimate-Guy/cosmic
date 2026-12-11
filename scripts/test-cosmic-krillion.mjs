// Offline bank integrity, aliases and deterministic daily compatibility.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir='pages/lessons/Krillion/';
const context=vm.createContext({window:{}});
for(const f of ['prompts-a','prompts-b','prompts-c','prompts-d','prompts-e','prompts-f','prompts-cosmic','prompts-facts','bank'])
  vm.runInContext(readFileSync(`${dir}js/${f}.js`,'utf8'),context,{filename:f});
const {KBank:B,KRILLION_PROMPTS:raw}=context.window;
const days=Array.from({length:1000},(_,i)=>Array.from(B.dailyPrompts(i),p=>p.id));
assert.equal(createHash('sha256').update(JSON.stringify(days)).digest('hex'),'e9f3c9302aee1e40ab74d6ac38d871bf6f3da89392b56ed1f2fffc63f426c9e3','legacy daily schedule must not change');
assert.equal(new Set(raw.map(p=>p.id)).size,raw.length,'prompt ids are unique');
const added=raw.filter(p=>p.id.startsWith('cosmic-'));
assert.ok(added.length>=14);
let total=0;
for(const p of added){
  const seen=new Map(); const parsed=B.byId[p.id];
  assert.ok(p.q && p.cat && parsed.krill,`${p.id} complete`);
  for(const tier of B.ORDER){
    assert.ok(p[tier],`${p.id}: ${tier} is nonempty`);
    for(const chunk of p[tier].split(';')){
      const aliases=chunk.split('/'); const canonical=B.key(aliases[0]);
      for(const alias of aliases){
        const key=B.key(alias);assert.ok(key);
        assert.ok(!seen.has(key)||seen.get(key)===canonical,`${p.id} collision: ${alias}`);
        seen.set(key,canonical);
        const hit=B.match(parsed,alias);
        assert.equal(hit?.id,canonical,`${p.id}: ${alias} matches canonical`);
        assert.equal(hit?.tier,tier,`${p.id}: ${alias} tier`);
      }
    }
  }
  total+=parsed.answers.length;
}
assert.ok(total>=260);
assert.equal(B.match(B.byId.insect,'spider').id,'spider');
assert.match(B.byId.insect.q,/arachnid/i,'historical spider entry is factually included');
assert.equal(B.prompts.length,500,'exactly 500 playable questions');
assert.equal(B.openPrompts.length,129,'preserve the existing open-answer pool');
assert.equal(B.factPrompts.length,371);
assert.equal(new Set(raw.map(p=>p.q)).size,500,'distinct question text');
for(const p of B.factPrompts){
  assert.equal(p.answers.length,1,`${p.id} has one factual answer`);
  assert.ok(p.fact.length>25,`${p.id} explains the answer`);
  const data=raw.find(entry=>entry.id===p.id);
  for(const alias of data.k.split('/')) assert.equal(B.match(p,alias),p.answers[0],`${p.id} alias ${alias} matches`);
  assert.equal(B.match(p,'xyzzynotananswer123'),null);
}
assert.equal(B.match(B.byId['fact-science-ohm'],'Ω').display,'Ohm');
assert.equal(B.match(B.byId['fact-capital-ukraine'],'Kiev').display,'Kyiv');
assert.equal(B.match(B.byId['fact-element-74'],'wolfram').display,'Tungsten');
assert.equal(B.match(B.byId['fact-element-7'],'nitro gen'),null,'word boundaries are significant');
assert.equal(B.match(B.byId['fact-capital-virginia'],'rich land'),null,'no fuzzy awards on Fact Dive');
const html=readFileSync(dir+'index.html','utf8');
assert.match(html,/prompts-cosmic\.js/);
assert.match(html,/<title>Cosmic Krillion<\/title>/);
const localAssets=[...html.matchAll(/(?:src|href)="((?:js\/[^"?]+\.js|(?:styles|retro)\.css)(?:\?[^\"]*)?)"/g)].map(match=>match[1]);
assert.equal(localAssets.length,17,'all game scripts and styles are accounted for');
assert.ok(localAssets.every(asset=>asset.endsWith('?v=cosmic-krillion-v3')),'game assets must use the release cache version');
console.log(`Cosmic Krillion: 500 prompts including ${B.factPrompts.length} new explained fact questions; ${total} open expansion answers; 1,000 legacy daily selections and all new aliases verified.`);
