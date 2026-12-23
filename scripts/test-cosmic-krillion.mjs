// Offline bank integrity, aliases and deterministic daily compatibility.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const dir='pages/lessons/Krillion/';
const context=vm.createContext({window:{}});
for(const f of ['prompts-a','prompts-b','prompts-c','prompts-d','prompts-e','prompts-f','prompts-cosmic','prompts-facts','prompts-everyday','prompts-classic','bank'])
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
assert.equal(B.prompts.length,544,'exactly 544 playable questions');
assert.equal(B.openPrompts.length,173,'155 open-answer prompts plus 18 classic-style prompts');
assert.equal(B.factPrompts.length,371);
assert.equal(new Set(raw.map(p=>p.q)).size,544,'distinct question text');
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
assert.equal(localAssets.length,19,'all game scripts and styles are accounted for');
assert.ok(localAssets.every(asset=>asset.endsWith('?v=cosmic-krillion-v7')),'game assets must use the release cache version');
assert.equal(B.everydayPrompts.length,26);
for (const p of B.everydayPrompts) {
  assert.ok(p.answers.length >= 29, `${p.id} has a broad answer list`);
  assert.equal(p.byTier.p.length,5,`${p.id} has five top answers`);
  const data=raw.find(row=>row.id===p.id);
  for (const tier of B.ORDER) for (const chunk of data[tier].split(';')) {
    const aliases=chunk.split('/');
    for (const alias of aliases) {
      assert.equal(B.match(p,alias)?.id,B.key(aliases[0]),`${p.id} resolves ${alias}`);
      assert.equal(B.match(p,alias)?.tier,tier,`${p.id} tier for ${alias}`);
    }
  }
}
assert.equal(B.match(B.byId['everyday-seeds-we-eat'],'sunflwoer seed').near.display,'Sunflower Seed');
assert.equal(B.match(B.byId['everyday-seeds-we-eat'],'sunflower seed').display,'Sunflower Seed');
assert.ok(B.match({precise:true,index:new Map([['coat',{display:'Coat'}],['boat',{display:'Boat'}]])},'goat').ambiguous,'ties do not choose an answer for the player');
assert.equal(B.precisePrompts.length,18);
for(const prompt of B.precisePrompts){
  const data=raw.find(row=>row.id===prompt.id);
  assert.ok(prompt.answers.length>=14 && prompt.krill);
  for(const tier of B.ORDER)for(const chunk of data[tier].split(';')){
    const [canonical,...aliases]=chunk.split('/');
    for(const alias of [canonical,...aliases]){
      assert.equal(B.match(prompt,alias)?.tier,tier,`${prompt.id}: ${alias} tier`);
      assert.equal(B.match(prompt,alias)?.id,B.factKey(canonical),`${prompt.id}: ${alias} canon`);
    }
  }
}
const animals=B.byId['classic-animals-four'];
assert.ok(animals.answers.every(answer=>/^[a-z]{4}$/.test(answer.id)));
assert.equal(B.match(animals,'bears'),null,'five-letter plural cannot pass an exact four-letter prompt');
assert.equal(B.match(B.byId['classic-element-one'],'W')?.id,'tungsten');
assert.equal(B.match(B.byId['classic-element-one'],'He'),null);
assert.equal(B.match(B.byId['classic-ghibli'],'Nausicaä'),null,'pre-Ghibli production excluded');
assert.deepEqual(Array.from(B.ORDER,B.commonPoints),[100,85,65,40,20,10]);
console.log(`Cosmic Krillion: 544 prompts including ${B.factPrompts.length} new explained fact questions; ${total} open expansion answers; 1,000 legacy daily selections and all new aliases verified.`);
