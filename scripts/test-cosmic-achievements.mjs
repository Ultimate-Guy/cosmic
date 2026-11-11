#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const helperStart=worker.indexOf('function cosmicAchievementTitleKey(value) {');
const helperEnd=worker.indexOf('function cosmicLevelForXp(',helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,'achievement title helpers must exist');
const helperSource=worker.slice(helperStart,helperEnd);
const helperModule={exports:{}};
vm.runInNewContext(helperSource+'\nmodule.exports={cosmicAchievementTitleKey,cosmicUniqueCustomAchievements};', {module:helperModule});
const {cosmicAchievementTitleKey,cosmicUniqueCustomAchievements}=helperModule.exports;

assert.equal(cosmicAchievementTitleKey('  Becoming   a MOD '),'becoming a mod');
const deduped=cosmicUniqueCustomAchievements([
  {id:'newer',title:'Becoming  a Mod',created_at:200},
  {id:'older',title:'Becoming a Mod',created_at:100},
  {id:'other',title:'First Cloud Sync',created_at:150}
]);
assert.deepEqual(deduped.map(row=>row.id),['older','other'],'same-title custom achievements must collapse to the oldest canonical definition');

const counterStart=worker.indexOf('  async featureCounter(username,event,delta=1,absolute=false) {');
const counterEnd=worker.indexOf('  async featureEvaluateAchievements(username) {',counterStart);
assert.ok(counterStart>=0&&counterEnd>counterStart,'featureCounter must exist');
const counterSource=worker.slice(counterStart,counterEnd).trim();
const methodModule=new Function(
  'COSMIC_ACHIEVEMENT_TRIGGERS','cosmicUniqueCustomAchievements',
  'return ({'+counterSource+'});'
)(
  new Set(['visit','chat_message','favorite','moderator_role']),
  cosmicUniqueCustomAchievements
);
const counters=new Map([
  ['alice|chat_message',100],
  ['alice|favorite',3]
]);
const progress=new Map();
const customRows=[
  {id:'custom_chat',title:'Fresh Chat Challenge',trigger_type:'chat_message',created_at:Date.now()-1000},
  {id:'custom_favorites',title:'Fresh Favorite Challenge',trigger_type:'favorite',created_at:Date.now()-1000}
];
const sql={
  exec(query,...args){
    if(query.startsWith('SELECT count FROM cosmic_user_counters')){
      const [username,event]=args;
      const count=counters.get(username+'|'+event);
      return {toArray:()=>count===undefined?[]:[{count}]};
    }
    if(query.startsWith('INSERT INTO cosmic_user_counters')){
      const [username,event,amount,now,absolute]=args;
      const key=username+'|'+event,prior=counters.get(key)||0;
      counters.set(key,absolute?amount:prior+amount);
      return {rowsWritten:1,toArray:()=>[]};
    }
    if(query.startsWith('SELECT id,title,created_at FROM cosmic_custom_achievements')){
      const [event,now]=args;
      return {toArray:()=>customRows.filter(row=>row.trigger_type===event&&row.created_at<=now)};
    }
    if(query.startsWith('INSERT INTO cosmic_custom_achievement_progress')){
      const [username,id,amount]=args,key=username+'|'+id;
      progress.set(key,(progress.get(key)||0)+amount);
      return {rowsWritten:1,toArray:()=>[]};
    }
    throw new Error('Unexpected achievement test SQL: '+query);
  }
};
const instance={
  state:{storage:{sql}},
  async featureEvaluateAchievements(){return [];}
};
await methodModule.featureCounter.call(instance,'alice','chat_message',1,false);
assert.equal(counters.get('alice|chat_message'),101,'the lifetime chat counter still increments normally');
assert.equal(progress.get('alice|custom_chat'),1,'a newly created custom achievement starts from zero instead of inheriting 100 old messages');

await methodModule.featureCounter.call(instance,'alice','favorite',5,true);
assert.equal(progress.get('alice|custom_favorites'),2,'absolute counters add only the real increase from 3 to 5');
await methodModule.featureCounter.call(instance,'alice','favorite',2,true);
assert.equal(progress.get('alice|custom_favorites'),2,'decreasing an absolute counter does not award more progress');
await methodModule.featureCounter.call(instance,'alice','favorite',6,true);
assert.equal(progress.get('alice|custom_favorites'),3,'only the next genuine increase adds one more progress point');

assert.ok(worker.includes("featureCounter(target.key,'moderator_role',1,false)"),'a real owner-assigned Mod promotion advances the moderator achievement');
assert.ok(worker.includes("trigger_type='moderator_role'"),'legacy Becoming a Mod definitions migrate to the dedicated role trigger');
assert.ok(worker.includes("SELECT username,?,1,? FROM cosmic_chat_roles WHERE role='mod'"),'the one-time migration preserves the achievement for current Mods without recurring awards');
assert.ok(!worker.includes("featureCounter(user,'moderator_role',1,false)"),'opening or refreshing the achievement list must not award a new Mod event');

console.log('Cosmic custom achievement isolation, duplicate-title, absolute-counter, and real Mod-promotion tests passed.');
