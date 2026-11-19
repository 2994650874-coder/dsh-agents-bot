import test from 'node:test'
import assert from 'node:assert/strict'
import { ACTIVITY, ParentBridge, ChildBridge, validateSnapshot } from '../src/isolation/protocol.mjs'
const row={id:'a'.repeat(32),name:'当前会话',activity:'idle',changedAt:0,isChild:false,childCount:0,pose:false,look:{shape:'blob',color:'orange',expression:'neutral',size:96}}
const item={id:row.id,x:10.5,y:40,state:'idle',useActivity:true,dragging:false,follow:true,frozen:false}
const ui={fps:60,dwellMs:0,cols:1,rows:1,rotation:Object.fromEntries(ACTIVITY.map(a=>[a,[{state:'idle',plays:1}]])),layer:{items:[item]}}
const snap={v:1,kind:'SNAPSHOT',nonce:'b'.repeat(32),epoch:'c'.repeat(32),seq:1,sentAt:1000,rows:[row],ui}
test('transparent layer validates geometry and exact row pairing without weakening the grid schema',()=>{
 assert.ok(validateSnapshot(snap,1000))
 for(const patch of [{x:NaN},{x:Infinity},{y:65537},{id:'d'.repeat(32)},{state:'invented'},{follow:'yes'},{sessionId:'private'}])assert.equal(validateSnapshot({...snap,ui:{...ui,layer:{items:[{...item,...patch}]}}},1000),null)
 assert.equal(validateSnapshot({...snap,ui:{...ui,layer:{items:[item,item]}}},1000),null)
 assert.equal(validateSnapshot({...snap,ui:{...ui,private:'secret'}},1000),null)
 assert.equal(validateSnapshot({...snap,rows:[{...row,title:'private'}]},1000),null)
})
test('pointer relay requires live authenticated layer, finite coordinates, freshness and monotonic sequence',()=>{
 let now=1000;const parentSource={},childSource={},out=[]
 const parent=new ParentBridge({childSource,childOrigin:'http://127.0.0.1:49383',send:(to,data)=>out.push(data),now:()=>now})
 const child=new ChildBridge({parentSource,parentOrigin:'http://localhost:49384',send:()=>{},now:()=>now})
 parent.publish([row],ui);parent.receive({source:childSource,origin:parent.childOrigin,data:{v:1,kind:'HELLO'}})
 child.receive({source:parentSource,origin:child.parentOrigin,data:out.shift()})
 parent.receive({source:childSource,origin:parent.childOrigin,data:{v:1,kind:'READY',nonce:parent.nonce,epoch:parent.epoch}})
 child.receive({source:parentSource,origin:child.parentOrigin,data:out.shift()})
 assert.equal(parent.publishPointer(123,234),true)
 const data=out.shift(),event={source:parentSource,origin:child.parentOrigin,data}
 assert.equal(child.receivePointer({...event,source:{}}),null)
 assert.equal(child.receivePointer({...event,origin:'http://localhost:1'}),null)
 assert.equal(child.receivePointer({...event,data:{...data,nonce:'f'.repeat(32)}}),null)
 assert.deepEqual(child.receivePointer(event),{x:123,y:234})
 assert.equal(child.receivePointer(event),null)
 for(const patch of [{x:NaN},{y:Infinity},{x:65537},{extra:'private'},{sentAt:now+1001}])assert.equal(child.receivePointer({...event,data:{...data,seq:2,...patch}}),null)
 now+=1001;assert.equal(child.receivePointer({...event,data:{...data,seq:2}}),null)
 assert.equal(parent.publishPointer(NaN,0),false)
 now+=12000;assert.equal(child.receivePointer({...event,data:{...data,seq:3,sentAt:now}}),null)
})
