import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { ACTIVITY, validateSnapshot } from '../src/isolation/protocol.mjs'
const root = fileURLToPath(new URL('../../', import.meta.url))
const built = await build({stdin:{contents:`export * from './plugin/src/client/liveSignals'; export * from './plugin/src/client/derive'; export * from './plugin/src/client/visualSignals'; export * from './plugin/src/client/dwell'; export * from './plugin/src/client/bridgeSnapshot'; export {DEFAULT_LOOK} from './plugin/src/client/look'; export {ACTIVITY_ORDER,DEFAULT_ROTATION} from './plugin/src/client/activities'; export {officialStateForActivity} from './plugin/src/official/catalog';`,resolveDir:root,loader:'ts'},bundle:true,write:false,format:'esm',platform:'node'})
const api = await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'))
test('live positionless errors are session-scoped, repeated, transient, text-free and disposable',()=>{
 let listener,stopped=false,time=1000,output=new Map()
 const stop=api.bindSystemErrorRemote({$on:(name,fn)=>{assert.equal(name,'api-session/error');listener=fn;return()=>{stopped=true}}})
 let notify,delta={kind:'replace',entries:[]}
 const source={getSnapshot:()=>({entries:[],change:delta}),subscribe:fn=>{notify=fn;return()=>{}}}
 const watcher=api.watchLiveSignals(()=>({binding:()=>({eventSource:source})}),['s'],value=>{output=value},()=>time)
 listener('other','private error');assert.equal(output.size,0)
 listener('s','');assert.equal(output.size,0)
 listener('s','private error');assert.equal(output.get('s'),'system-error')
 let otherView=new Map();const switched=api.watchLiveSignals(()=>undefined,['s'],value=>{otherView=value},()=>time);assert.equal(otherView.get('s'),'system-error','live error survives switching drawing surfaces');switched.dispose()
 time+=14000;listener('s','same error');time+=14000;watcher.reconcile();assert.equal(output.get('s'),'system-error')
 time+=1000;watcher.reconcile();assert.equal(output.size,0)
 listener('s','live error');notify();assert.equal(output.size,0,'baseline replacement clears the old system error')
 listener('s','live error');delta={kind:'append',entries:[{event:{type:'user/message',time}}]};notify();assert.notEqual(output.get('s'),'system-error','fresh input clears prior system error')
 watcher.dispose();listener('s','after disposal');assert.notEqual(output.get('s'),'system-error')
 stop();assert.equal(stopped,true)
})
test('system errors select turntable without changing HTTP, provider or Team failures',()=>{
 const input={row:{id:'s',updatedAt:1000},status:{running:false},now:1000,sleepMinutes:30,livePhase:'system-error'}
 assert.equal(api.deriveActivity(input),'system_error')
 assert.equal(api.officialStateForActivity('system_error'),'turntable')
 assert.equal(api.selectVisualState('turntable','dragging',true),'turntable')
 const proj={tool:null,tools:0,bg:0,compacting:false,errorAt:1000,errorKind:'http'}
 assert.equal(api.deriveActivity({...input,proj}),'warning')
 assert.equal(api.deriveActivity({...input,proj:{...proj,errorKind:'provider'}}),'error')
 assert.equal(api.deriveActivity({...input,teamPhase:'failed'}),'error')
})
const now = 100000
const entry = (type, data={}, time=now) => ({type:type==='assistant/live-chunk'?'transient':'event',event:{type,data,time}})
const live = (type, attemptId='a', extra={}) => entry('assistant/live-chunk',{attemptId,chunk:{type,...extra}})
const change = (...entries) => ({kind:'append',entries})
test('real stream kinds distinguish reasoning, text and tool preparation without storing content',()=>{
 let signal = api.reduceLiveSignal(undefined,change(live('reasoning-delta','a',{text:'private'})),now)
 assert.equal(signal.phase,'thinking')
 signal = api.reduceLiveSignal(signal,change(live('text-delta','a',{text:'secret'})),now)
 assert.deepEqual(signal,{phase:'streaming',at:now,attempt:'a'})
 assert.equal(api.reduceLiveSignal(signal,change(live('tool-call-delta')),now).phase,'thinking')
 assert.equal(api.reduceLiveSignal(signal,change(live('finish')),now),undefined)
})
test('settlement, cancellation, reconnect and history cannot resurrect stale reactions',()=>{
 const signal = api.reduceLiveSignal(undefined,change(live('text-delta')),now)
 assert.equal(api.reduceLiveSignal(signal,{kind:'settle-assistant',attemptId:'old'},now),signal)
 assert.equal(api.reduceLiveSignal(signal,{kind:'settle-assistant',attemptId:'a'},now),undefined)
 for(const type of ['assistant/attempt','assistant/message','step/end','turn/end','tool/call','compaction/start']) assert.equal(api.reduceLiveSignal(signal,change(entry(type)),now),undefined)
 assert.equal(api.reduceLiveSignal(signal,{kind:'prepend',entries:[entry('user/message')]},now),signal)
 assert.equal(api.reduceLiveSignal(signal,{kind:'replace',entries:[entry('user/message')]},now),undefined)
 assert.equal(api.reduceLiveSignal(undefined,{kind:'replace',entries:[live('text-delta')]},now).phase,'streaming')
 assert.equal(api.reduceLiveSignal(undefined,change(live('text-delta')),now+31000),undefined)
 assert.equal(api.effectiveLivePhase(signal,now+31000),undefined)
 assert.equal(api.effectiveLivePhase(api.reduceLiveSignal(undefined,change(entry('user/message')),now),now+1500),undefined)
})
test('10000 chunks publish once per phase; feed replacement and disposal release listeners',()=>{
 let time=now, pubs=0
 const make=()=>{let snapshot={entries:[],change:{kind:'replace',entries:[]}};const listeners=new Set();return {getSnapshot:()=>snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},set(c){snapshot={entries:c.entries??[],change:c};for(const fn of listeners)fn()},listeners}}
 let source=make(); const old=source
 const w=api.watchLiveSignals(()=>({binding:id=>id==='s'?{eventSource:source}:undefined}),['s'],()=>pubs++,()=>time)
 for(let i=0;i<10000;i++)source.set(change(live('text-delta','a',{text:'not retained'})))
 assert.equal(pubs,1);assert.equal(source.listeners.size,1)
 source.set(change(live('reasoning-delta')));assert.equal(pubs,2)
 time+=31000;w.reconcile();assert.equal(pubs,3)
 source=make();w.reconcile();assert.equal(old.listeners.size,0);assert.equal(source.listeners.size,1)
 w.dispose();assert.equal(source.listeners.size,0)
})
test('activity priority protects error, approval, tools, and a new running turn',()=>{
 const input={row:{id:'s',updatedAt:now},now,sleepMinutes:30,status:{running:true,completionUnread:true},livePhase:'streaming'}
 assert.equal(api.deriveActivity(input),'streaming')
 assert.equal(api.deriveActivity({...input,status:{running:false,completionUnread:true}}),'done')
 assert.equal(api.deriveActivity({...input,status:{running:true,pendingInteraction:{}}}),'waiting')
 assert.equal(api.deriveActivity({...input,teamPhase:'failed'}),'error')
 const proj={tool:'read',tools:1,bg:0,compacting:false,errorAt:0}
 assert.equal(api.deriveActivity({...input,proj}),'reading')
 assert.equal(api.deriveActivity({...input,proj:{...proj,errorAt:now}}),'error')
 assert.equal(api.activityOfTool('send_message'),'sending')
 assert.equal(api.activityOfTool('wait_agent'),'awaiting')
 assert.equal(api.activityOfTool('unknown_plugin_tool'),'working')
})
test('urgent activities bypass cosmetic dwell; drag and wake never override them',()=>{
 for(const state of ['error','warning','waiting'])assert.equal(api.pickDisplayed({shown:'reading',until:now+5000},state,now,3000).shown,state)
 assert.equal(api.selectVisualState('alerting','dragging',true),'alerting')
 assert.equal(api.selectVisualState('failed','dragging',true),'failed')
 assert.equal(api.selectVisualState('blocked','dragging',true),'blocked')
 assert.equal(api.selectVisualState('thinking','dragging'),'dragging')
 assert.equal(api.shouldWake('sleeping','streaming'),true)
 assert.equal(api.shouldWake('sleeping','failed'),false)
 assert.equal(api.shouldWake(null,'thinking'),false)
})
test('all added activities cross the strict bridge with no session content',()=>{
 assert.deepEqual(new Set(ACTIVITY),new Set(api.ACTIVITY_ORDER))
 for(const activity of ACTIVITY){
  const snapshot=api.snapshotForChild({shownIds:['private-session'],agentById:new Map([['private-session',{activity,name:'secret',changedAt:now,isChild:false}]]),kidsCount:new Map(),tokenFor:()=> 'a'.repeat(32),lookFor:()=>api.DEFAULT_LOOK,botSize:96,customizer:false,fps:60,dwellMs:1600,rotation:api.DEFAULT_ROTATION,cols:1,rows:1})
  assert.ok(validateSnapshot({...snapshot,v:1,kind:'SNAPSHOT',nonce:'b'.repeat(32),epoch:'c'.repeat(32),seq:1,sentAt:now},now),activity)
  assert.equal(snapshot.ui.rotation[activity][0].state,api.officialStateForActivity(activity))
  assert.doesNotMatch(JSON.stringify(snapshot),/private-session|secret/)
 }
})

test('structured HTTP terminal errors warn; provider and Team failures retain failed semantics',async()=>{
 const hostBuild=await build({define:{'import.meta.url':JSON.stringify(new URL('../src/host/index.ts',import.meta.url).href)},absWorkingDir:root,entryPoints:['plugin/src/host/index.ts'],bundle:true,write:false,format:'esm',platform:'node'});
 const {agentsBotProjection:d}=await import('data:text/javascript;base64,'+Buffer.from(hostBuild.outputFiles[0].text).toString('base64'));
 assert.equal(d.stateVersion,3);
 const input={now,sleepMinutes:30};
 for(const status of [400,401,403,404,429,439,500,503,599]){
 const state=d.apply(d.init(),{type:'turn/end',time:now,data:{reason:{kind:'error',error:{status}}}});
 d.stateSchema.parse(state); const proj=d.wire.viewSchema.parse(d.wire.view(state));
 assert.equal(proj.errorKind,'http');assert.equal(api.deriveActivity({...input,proj}),'warning');
 assert.equal(api.officialStateForActivity('warning'),'alerting');
 const cleared=d.apply(state,{type:'turn/end',time:now+1,data:{reason:{kind:'completed'}}});assert.equal(cleared.errorKind,null);assert.equal(cleared.errorAt,0);
 }
 const failed=d.apply(d.init(),{type:'turn/end',time:now,data:{reason:{kind:'error',error:{code:'NETWORK_ERROR'}}}});
 assert.equal(api.deriveActivity({...input,proj:d.wire.view(failed)}),'error');
 assert.equal(api.deriveActivity({...input,teamPhase:'failed'}),'error');
 assert.equal(api.deriveActivity({...input,proj:{...d.wire.view(failed),errorKind:'http'},now:now+15001}),'idle');
 assert.equal(d.apply(d.init(),{type:'assistant/attempt',time:now,data:{error:{status:500}}}).errorAt,0);
});



test('never sleep bypasses only inactivity sleep, retaining timed sleep and active work',()=>{const input={row:{id:'s',updatedAt:100000},now:100000+24*60*60*1000,sleepMinutes:0};assert.equal(api.deriveActivity(input),'idle');assert.equal(api.deriveActivity({...input,sleepMinutes:5}),'sleep');assert.equal(api.deriveActivity({...input,status:{running:true}}),'thinking');assert.equal(api.deriveActivity({...input,teamPhase:'failed'}),'error')});

