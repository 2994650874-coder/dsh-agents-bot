import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { resolveBrowserExecutable } from './browser-executable.mjs'
const root=resolve(fileURLToPath(new URL('../../',import.meta.url)))
const {build}=createRequire(import.meta.url)('../../node_modules/esbuild')
const parentOrigin='http://localhost:49384',childOrigin='http://127.0.0.1:49383'
const harness=`
import React,{useCallback,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Closet as AvatarPanel} from './Closet.tsx'
import {PET_STYLE} from './petStyle'
import {Companion as MainOverlayG2} from './Companion.tsx'
import {switchToSidebar,setSidebarNavigator} from './mainOverlayMode.ts'
import {STYLE} from './style.ts'
import {togglePicked,setLook,getUi,patchUi} from './store.ts'
import {SettingsPage} from './Settings.tsx'
import {bindSystemErrorRemote} from './liveSignals.ts'
bindSystemErrorRemote({$on:(_,listener)=>{window.__systemError=listener;return()=>{}}})
const style=document.createElement('style');style.textContent=STYLE+PET_STYLE;document.head.append(style)
const id='FAKE_G2',other='FAKE_G2_OTHER',third='FAKE_G2_THIRD';let list={phase:'ready',ids:[id,other,third],byId:{[id]:{id,retainedBy:{mainView:1},running:true,updatedAt:Date.now()},[other]:{id:other,retainedBy:{mainView:0},running:false,updatedAt:Date.now()},[third]:{id:third,retainedBy:{mainView:0},running:false,updatedAt:Date.now()}},projectionsBySession:{[id]:{values:{agentsBot:{tool:'read',tools:1,bg:0,compacting:false,errorAt:0}}}}}
let status=new Map([[id,{running:true}]])
const useSessions=selector=>selector(list),useSessionStatus=selector=>selector(status),useWorkspaces=selector=>selector({archivedSessionIds:[]})
window.__g2={patchUi,switchToSidebar,setSidebarNavigator,togglePicked,setLook,getUi,mountSettings:()=>{const target=document.createElement('div');target.id='settings';document.body.append(target);createRoot(target).render(<SettingsPage/>)}}
function App(){const [key,setKey]=React.useState(0);window.__g2.remount=()=>setKey(n=>n+1);window.__g2.addMonitors=()=>{togglePicked(other);togglePicked(third)};window.__g2.showPanel=(value)=>{document.getElementById('sidebar').style.display=value?'flex':'none'};window.__g2.signal=(kind)=>{list={...list,byId:{...list.byId,[id]:{...list.byId[id],updatedAt:kind==='sleep'?Date.now()-86400000:Date.now()}},projectionsBySession:{[id]:{values:{agentsBot:{tool:null,tools:0,bg:0,compacting:false,errorAt:['http','provider'].includes(kind)?Date.now():0,errorKind:kind==='http'?'http':kind==='provider'?'provider':null}}}}};status=new Map(status);status.set(id,{running:kind==='thinking',pendingInteraction:kind==='blocked'?{id:'approval'}:undefined});if(kind==='notify'){if(!getUi().picked.includes(other))togglePicked(other);status.set(other,{pendingInteraction:{id:'other-approval'}})}setKey(n=>n+1)};return <><div id='sidebar' style={{position:'absolute',right:0,top:0,width:'300px',height:'100vh',display:'flex'}}><AvatarPanel key={key} useSessions={useSessions} useSessionStatus={useSessionStatus} useWorkspaces={useWorkspaces} useTabInfo={()=>({panel:{id:'pane-g2'},tab:{actions:{openTab:()=>{}}}})}/></div><MainOverlayG2 useSessions={useSessions} useSessionStatus={useSessionStatus} useWorkspaces={useWorkspaces}/></>}

import {bindSignalSessions} from './useLiveSignals'
import {setDock} from './dockPreferences'
import {settlement,chooseActivity} from './Companion'
let change;const listeners=new Set()
const feed={getSnapshot:()=>({entries:[],change}),subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)}}
bindSignalSessions({binding:key=>key===id?{eventSource:feed}:undefined})
setSidebarNavigator(kind=>{window.opened=kind})
Object.assign(window,{setDock,settlement,chooseActivity,send:(kind,reason)=>{change={kind,entries:[{event:{type:'turn/end',time:Date.now(),data:{reason:{kind:reason}}}}]};for(const f of listeners)f()}})
window.__root=createRoot(document.getElementById('root'));window.__root.render(<App/>)
`
function beacon(capability){return `(()=>{const cap=`+JSON.stringify(capability)+`,origin=`+JSON.stringify(parentOrigin)+`;if(window.parent===window)return;let n=0;const send=()=>{if(n++>=40){clearInterval(timer);return}window.parent.postMessage({v:1,kind:'G2_OWNER',capability:cap},origin)};const timer=setInterval(send,250);send()})();`}
async function until(check){const end=Date.now()+6000;while(Date.now()<end){if(await check())return;await new Promise(r=>setTimeout(r,40))}throw Error('condition timeout')}
test('companion follows a single session, interaction and native settlement',async()=>{
 const capability=randomBytes(32).toString('hex')
 const [parent,child]=await Promise.all([
  build({stdin:{contents:harness,resolveDir:resolve(root,'plugin/src/client'),sourcefile:'unified-harness.jsx',loader:'jsx'},bundle:true,write:false,platform:'browser',format:'iife',target:'chrome120',jsx:'automatic',define:{__BOT_ISOLATION_PARENT_ORIGIN__:JSON.stringify(parentOrigin),__BOT_ISOLATION_CAPABILITY__:JSON.stringify(capability)}}),
  build({entryPoints:[resolve(root,'plugin/src/isolation/main.jsx')],bundle:true,write:false,platform:'browser',format:'iife',target:'chrome120',jsx:'automatic',define:{__CHILD_ORIGIN__:JSON.stringify(childOrigin),__PARENT_ORIGIN__:JSON.stringify(parentOrigin)},plugins:[{name:'test-only-snapshot-loss',setup(build){build.onLoad({filter:/[\\/]isolation[\\/]main\.jsx$/},args=>({contents:readFileSync(args.path,'utf8').replace('const onMessage=e=>{','const onMessage=e=>{if(window.__dropSnapshots && e.data?.kind==="SNAPSHOT")return;'),loader:'jsx'}))}}]})
 ])
 const html='<!doctype html><html><meta charset="utf-8"><style>html,body,#root{margin:0;width:100%;height:100%}body{background:#f1ede5}</style><button id="chat-action" style="position:absolute;left:10px;top:90px" onclick="window.chatClicks=(window.chatClicks||0)+1">聊天按钮</button><input id="chat-input" style="position:absolute;left:10px;top:140px"><div data-conversation-content data-conversation-variant="main" data-conversation-session="FAKE_G2"><div data-composer-seat><div data-composer-card style="position:absolute;bottom:20px;left:100px;width:640px;height:100px"><input type="file" multiple hidden><button aria-haspopup="listbox" style="margin-left:16px;width:32px">+</button></div></div><button aria-label="回到底部" style="position:absolute;left:700px;bottom:130px;width:32px;height:32px"></button></div><div id="root"></div><script src="/parent.js"></script></html>'
 const routes=new Map([[parentOrigin+'/',[html,'text/html']],[parentOrigin+'/parent.js',[parent.outputFiles[0].text,'text/javascript']],[childOrigin+'/',[readFileSync(resolve(root,'plugin/src/isolation/index.html'),'utf8'),'text/html']],[childOrigin+'/owner.js',[beacon(capability),'text/javascript']],[childOrigin+'/app.js',[child.outputFiles[0].text,'text/javascript']]])
 const {chromium}=await import('../../node_modules/playwright-core/index.mjs')
 const browser=await chromium.launch({executablePath:resolveBrowserExecutable(chromium),headless:true})
 try{
  const page=await browser.newPage({viewport:{width:1100,height:800}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{window.animationTicks=0;const raf=requestAnimationFrame;window.requestAnimationFrame=callback=>raf(time=>{window.animationTicks++;callback(time)});window.pointerRelays=0;window.addEventListener('pointermove',()=>{window.pointerRelays++});window.visualMessages=[];window.addEventListener('message',e=>{if(e.data?.kind==='SNAPSHOT')window.visualMessages.push(JSON.stringify(e.data))})})
  await page.route('**/*',route=>{const asset=routes.get(route.request().url());return asset?route.fulfill({status:200,body:asset[0],contentType:asset[1],headers:route.request().url()===childOrigin+'/'?{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-ancestors http://localhost:49384"}:{}}):route.abort()})
  await page.goto(parentOrigin+'/')

  page.setDefaultTimeout(4500)
  const hit=page.locator('[data-testid=companion] button').first()
  const frame=page.frameLocator('iframe[title="隔离主窗口动画"]')
  const state=name=>frame.locator('[data-state="'+name+'"]').waitFor()
  await state('reading')
  assert.equal(await frame.locator('[data-engine]').count(),1)
  assert.equal((await hit.boundingBox()).x,92)
  const reactions=['happy','excited','laughing','proud','playful','shy','surprised','approving','humming','celebrate']
  const animated=frame.locator(reactions.map(x=>'[data-state="'+x+'"]').join(','))
  const shell=page.locator('.grok-companion')
  async function checkVisit(home){
    await page.waitForTimeout(370)
    const box=await hit.boundingBox()
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
    await until(async()=>Number(await shell.getAttribute('data-height'))!==home)
    await state('reading')
    await animated.waitFor()
    assert.notEqual(Number(await shell.getAttribute('data-height')),home)
    await state('reading')
    await page.locator('.grok-companion[data-height="'+home+'"]').waitFor()
    const travel=await shell.locator('.pet-motion').evaluateAll(nodes=>nodes.map(n=>n.getAnimations().find(a=>a.transitionProperty==='translate')?.effect.getComputedTiming().duration))
    assert.deepEqual(travel,[680,680])
    await page.waitForTimeout(760)
  }
  await checkVisit(0)
  await hit.click();await animated.waitFor()
  const first=await animated.getAttribute('data-state')
  await state('reading')
  await hit.click();await animated.waitFor()
  assert.notEqual(await animated.getAttribute('data-state'),first)
  await state('reading')
  await page.evaluate(()=>document.documentElement.style.setProperty('--dsw-alias-bg-layer-1','rgb(211, 202, 193)'))
  const bubble=page.locator('.grok-invite')
  await hit.dblclick()
  assert.equal(await bubble.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(211, 202, 193)')
  await page.mouse.move(2,2)
  await bubble.waitFor({state:'hidden',timeout:8000})
  await hit.dblclick();await page.getByText('不是',{exact:true}).click()
  await frame.locator('[data-state="reading"]').waitFor({state:'hidden'})
  await hit.dblclick();await page.getByText('是',{exact:true}).click()
  await page.locator('.grok-closet').waitFor();assert.equal(await page.getByText('我的衣橱').count(),0)
  assert.equal(await page.evaluate(()=>window.opened),'agentsBot')
  assert.equal(await page.locator('[data-preview-state]').count(),53)
  await page.getByText('下沉',{exact:true}).click()
  await page.locator('[data-height="2"]').waitFor()
  await checkVisit(2)
  await page.getByText('悬浮',{exact:true}).click()
  await checkVisit(1)
  await page.getByText('停靠',{exact:true}).click()
  await page.getByText('靠右',{exact:true}).click()
  await until(async()=> (await hit.boundingBox()).x===622)
  await page.evaluate(()=>window.__g2.signal('blocked'));await state('blocked')
  await page.evaluate(()=>window.__g2.signal('idle'));await state('idle')
  await page.evaluate(()=>window.send('replace','completed'));await state('idle')
  await page.evaluate(()=>window.send('append','completed'));await state('finished')
  await page.evaluate(()=>window.send('append','cancelled'));await state('idle')
  await page.evaluate(()=>window.send('append','error'));await state('failed')
  await page.evaluate(()=>window.__g2.signal('http'));await state('alerting')
  assert.deepEqual(await page.evaluate(()=>{
    const check=(running,live,t)=>window.chooseActivity({running},null,live,{result:'done',at:1},t,false)
    return [check(false,null,8000),check(false,null,8001),check(true,null,50),check(true,'thinking',50)]
  }),['done','idle','working','thinking'])
  await page.evaluate(()=>document.querySelector('[data-conversation-session]').dataset.conversationSession='elsewhere')
  await page.locator('[data-testid=companion]').waitFor({state:'detached'})
  await page.evaluate(()=>window.__root.unmount())
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})


