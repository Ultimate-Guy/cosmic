(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CosmicGameBridge = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const PROTOCOL='cosmic.game-bridge', VERSION=1, MAX_PACKET_CHARS=4096;
  const EVENT_TYPES=new Set(['ready','capabilities','score','game-over','pause','resume','error']);
  const GAME_CAPABILITIES=new Set(['score','game-over','pause','resume']);
  const GAME_RESULTS=new Set(['won','lost','draw','complete']);
  function isRecord(value){if(!value||typeof value!=='object'||Array.isArray(value))return false;const p=Object.getPrototypeOf(value);return p===Object.prototype||p===null;}
  function onlyKeys(value,allowed){return Object.keys(value).every(key=>allowed.includes(key));}
  function validScore(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1000000000;}
  function normalizePayload(type,raw){
    if(!isRecord(raw))return {ok:false,error:'invalid-payload'};
    let out;
    switch(type){
      case 'ready':case 'pause':case 'resume':
        return Object.keys(raw).length===0?{ok:true,payload:{}}:{ok:false,error:'invalid-payload'};
      case 'capabilities':
        if(!onlyKeys(raw,['capabilities'])||!Array.isArray(raw.capabilities)||raw.capabilities.length>GAME_CAPABILITIES.size||!raw.capabilities.every(x=>typeof x==='string'&&GAME_CAPABILITIES.has(x))||new Set(raw.capabilities).size!==raw.capabilities.length)return {ok:false,error:'invalid-payload'};
        return {ok:true,payload:{capabilities:raw.capabilities.slice()}};
      case 'score':
        if(!onlyKeys(raw,['score'])||!validScore(raw.score))return {ok:false,error:'invalid-payload'};
        return {ok:true,payload:{score:raw.score}};
      case 'game-over':
        if(!onlyKeys(raw,['score','result'])||Object.keys(raw).length===0)return {ok:false,error:'invalid-payload'};
        out={};
        if(Object.prototype.hasOwnProperty.call(raw,'score')){if(!validScore(raw.score))return {ok:false,error:'invalid-payload'};out.score=raw.score;}
        if(Object.prototype.hasOwnProperty.call(raw,'result')){if(typeof raw.result!=='string'||!GAME_RESULTS.has(raw.result))return {ok:false,error:'invalid-payload'};out.result=raw.result;}
        return {ok:true,payload:out};
      case 'error':
        if(!onlyKeys(raw,['code','message'])||typeof raw.code!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(raw.code))return {ok:false,error:'invalid-payload'};
        if(raw.message!==undefined&&(typeof raw.message!=='string'||raw.message.length>240))return {ok:false,error:'invalid-payload'};
        out={code:raw.code};if(raw.message!==undefined)out.message=raw.message;return {ok:true,payload:out};
      default:return {ok:false,error:'unsupported-event'};
    }
  }
  function validatePacket(raw){
    let encoded;try{encoded=JSON.stringify(raw)}catch(_){return {ok:false,error:'invalid-packet'};}
    if(!encoded||encoded.length>MAX_PACKET_CHARS||!isRecord(raw)||!onlyKeys(raw,['protocol','version','type','payload']))return {ok:false,error:'invalid-packet'};
    if(raw.protocol!==PROTOCOL)return {ok:false,error:'unsupported-protocol'};
    if(raw.version!==VERSION)return {ok:false,error:'unsupported-version',receivedVersion:raw.version};
    if(typeof raw.type!=='string'||!EVENT_TYPES.has(raw.type))return {ok:false,error:'unsupported-event'};
    const parsed=normalizePayload(raw.type,raw.payload);if(!parsed.ok)return parsed;
    return {ok:true,packet:{protocol:PROTOCOL,version:VERSION,type:raw.type,payload:parsed.payload}};
  }
  function create(options){
    options=options||{};const frame=options.frame,targetWindow=options.window||root;
    if(!frame||!frame.contentWindow)throw new TypeError('A game iframe with a contentWindow is required');
    if(!targetWindow||typeof targetWindow.addEventListener!=='function')throw new TypeError('A window-like message target is required');
    let parsed;try{parsed=new URL(String(options.origin||''))}catch(_){throw new TypeError('A valid expected game origin is required');}
    if(!['https:','http:'].includes(parsed.protocol)||parsed.origin==='null'||parsed.username||parsed.password)throw new TypeError('The expected game origin must be an explicit HTTP(S) origin');
    const expectedOrigin=parsed.origin,onEvent=typeof options.onEvent==='function'?options.onEvent:()=>{},onReject=typeof options.onReject==='function'?options.onReject:()=>{};
    let active=true;const report=(fn,value)=>{try{fn(value)}catch(_){}};
    const post=packet=>{try{frame.contentWindow.postMessage(packet,expectedOrigin);return true}catch(_){return false}};
    function receive(event){
      if(!active||!event||event.source!==frame.contentWindow||event.origin!==expectedOrigin)return false;
      const result=validatePacket(event.data);
      if(!result.ok){
        report(onReject,{error:result.error});
        if(result.error==='unsupported-version'&&event.data&&event.data.protocol===PROTOCOL){
          const payload={code:'unsupported-version',message:'This Cosmic game bridge version is not supported.'};
          post({protocol:PROTOCOL,version:VERSION,type:'error',payload});
          report(onEvent,{protocol:PROTOCOL,version:VERSION,type:'error',payload,origin:expectedOrigin,observedAt:Date.now(),trust:'bridge-validation'});
        }
        return false;
      }
      report(onEvent,{protocol:PROTOCOL,version:VERSION,type:result.packet.type,payload:result.packet.payload,origin:expectedOrigin,observedAt:Date.now(),trust:'untrusted-game-telemetry'});
      return true;
    }
    targetWindow.addEventListener('message',receive);
    return {
      protocol:PROTOCOL,version:VERSION,origin:expectedOrigin,receive,
      send(type,payload){
        if(!active)return {ok:false,error:'bridge-closed'};
        if(type!=='pause'&&type!=='resume')return {ok:false,error:'unsupported-host-event'};
        const result=validatePacket({protocol:PROTOCOL,version:VERSION,type,payload:payload||{}});
        if(!result.ok)return {ok:false,error:result.error};
        return post(result.packet)?{ok:true}:{ok:false,error:'post-message-failed'};
      },
      close(){if(!active)return;active=false;targetWindow.removeEventListener('message',receive);}
    };
  }
  return {PROTOCOL,VERSION,EVENT_TYPES:Array.from(EVENT_TYPES),validatePacket,create};
});
