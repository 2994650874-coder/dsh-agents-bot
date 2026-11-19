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
import {AvatarPanel} from './AvatarPanel.tsx'
import {MainOverlayG2} from './MainOverlayG2.tsx'
import {switchToSidebar,setSidebarNavigator} from './mainOverlayMode.ts'
import {STYLE} from './style.ts'
import {togglePicked,setLook,getUi,patchUi} from './store.ts'
import {SettingsPage} from './Settings.tsx'
import {bindSystemErrorRemote} from './liveSignals.ts'
bindSystemErrorRemote({$on:(_,listener)=>{window.__systemError=listener;return()=>{}}})
const style=document.createElement('style');style.textContent=STYLE;document.head.append(style)
const id='FAKE_G2',other='FAKE_G2_OTHER',third='FAKE_G2_THIRD';let list={phase:'ready',ids:[id,other,third],byId:{[id]:{id,retainedBy:{mainView:1},running:true,updatedAt:Date.now()},[other]:{id:other,retainedBy:{mainView:0},running:false,updatedAt:Date.now()},[third]:{id:third,retainedBy:{mainView:0},running:false,updatedAt:Date.now()}},projectionsBySession:{[id]:{values:{agentsBot:{tool:'read',tools:1,bg:0,compacting:false,errorAt:0}}}}}
let status=new Map([[id,{running:true}]])
const useSessions=selector=>selector(list),useSessionStatus=selector=>selector(status),useWorkspaces=selector=>selector({archivedSessionIds:[]})
window.__g2={patchUi,switchToSidebar,setSidebarNavigator,togglePicked,setLook,getUi,mountSettings:()=>{const target=document.createElement('div');target.id='settings';document.body.append(target);createRoot(target).render(<SettingsPage/>)}}
function App(){const [key,setKey]=React.useState(0);window.__g2.remount=()=>setKey(n=>n+1);window.__g2.addMonitors=()=>{togglePicked(other);togglePicked(third)};window.__g2.showPanel=(value)=>{document.getElementById('sidebar').style.display=value?'flex':'none'};window.__g2.signal=(kind)=>{list={...list,byId:{...list.byId,[id]:{...list.byId[id],updatedAt:kind==='sleep'?Date.now()-86400000:Date.now()}},projectionsBySession:{[id]:{values:{agentsBot:{tool:null,tools:0,bg:0,compacting:false,errorAt:['http','provider'].includes(kind)?Date.now():0,errorKind:kind==='http'?'http':kind==='provider'?'provider':null}}}}};status=new Map(status);status.set(id,{running:kind==='thinking',pendingInteraction:kind==='blocked'?{id:'approval'}:undefined});if(kind==='notify'){if(!getUi().picked.includes(other))togglePicked(other);status.set(other,{pendingInteraction:{id:'other-approval'}})}setKey(n=>n+1)};return <><div id='sidebar' style={{position:'absolute',right:0,top:0,width:'300px',height:'100vh',display:'flex'}}><AvatarPanel key={key} useSessions={useSessions} useSessionStatus={useSessionStatus} useWorkspaces={useWorkspaces} useTabInfo={()=>({panel:{id:'pane-g2'},tab:{actions:{openTab:()=>{}}}})}/></div><MainOverlayG2 useSessions={useSessions} useSessionStatus={useSessionStatus} useWorkspaces={useWorkspaces}/></>}
window.__root=createRoot(document.getElementById('root'));window.__root.render(<App/>)
`
function beacon(capability){return `(()=>{const cap=`+JSON.stringify(capability)+`,origin=`+JSON.stringify(parentOrigin)+`;if(window.parent===window)return;let n=0;const send=()=>{if(n++>=40){clearInterval(timer);return}window.parent.postMessage({v:1,kind:'G2_OWNER',capability:cap},origin)};const timer=setInterval(send,250);send()})();`}
async function until(check){const end=Date.now()+6000;while(Date.now()<end){if(await check())return;await new Promise(r=>setTimeout(r,40))}throw Error('condition timeout')}
test('one cross-site tree draws all three Bots while input and layout remain in the parent',async()=>{
 const capability=randomBytes(32).toString('hex')
 const [parent,child]=await Promise.all([
  build({stdin:{contents:harness,resolveDir:resolve(root,'plugin/src/client'),sourcefile:'unified-harness.jsx',loader:'jsx'},bundle:true,write:false,platform:'browser',format:'iife',target:'chrome120',jsx:'automatic',define:{__BOT_ISOLATION_PARENT_ORIGIN__:JSON.stringify(parentOrigin),__BOT_ISOLATION_CAPABILITY__:JSON.stringify(capability)}}),
  build({entryPoints:[resolve(root,'plugin/src/isolation/main.jsx')],bundle:true,write:false,platform:'browser',format:'iife',target:'chrome120',jsx:'automatic',define:{__CHILD_ORIGIN__:JSON.stringify(childOrigin),__PARENT_ORIGIN__:JSON.stringify(parentOrigin)},plugins:[{name:'test-only-snapshot-loss',setup(build){build.onLoad({filter:/[\\/]isolation[\\/]main\.jsx$/},args=>({contents:readFileSync(args.path,'utf8').replace('const onMessage=e=>{','const onMessage=e=>{if(window.__dropSnapshots && e.data?.kind==="SNAPSHOT")return;'),loader:'jsx'}))}}]})
 ])
 const html='<!doctype html><html><meta charset="utf-8"><style>html,body,#root{margin:0;width:100%;height:100%}body{background:#f1ede5}</style><button id="chat-action" style="position:absolute;left:10px;top:90px" onclick="window.chatClicks=(window.chatClicks||0)+1">聊天按钮</button><input id="chat-input" style="position:absolute;left:10px;top:140px"><div id="root"></div><script src="/parent.js"></script></html>'
 const routes=new Map([[parentOrigin+'/',[html,'text/html']],[parentOrigin+'/parent.js',[parent.outputFiles[0].text,'text/javascript']],[childOrigin+'/',[readFileSync(resolve(root,'plugin/src/isolation/index.html'),'utf8'),'text/html']],[childOrigin+'/owner.js',[beacon(capability),'text/javascript']],[childOrigin+'/app.js',[child.outputFiles[0].text,'text/javascript']]])
 const {chromium}=await import('../../node_modules/playwright-core/index.mjs')
 const browser=await chromium.launch({executablePath:resolveBrowserExecutable(chromium),headless:true})
 try{
  const page=await browser.newPage({viewport:{width:1100,height:800}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{window.animationTicks=0;const raf=requestAnimationFrame;window.requestAnimationFrame=callback=>raf(time=>{window.animationTicks++;callback(time)});window.pointerRelays=0;window.addEventListener('pointermove',()=>{window.pointerRelays++});window.visualMessages=[];window.addEventListener('message',e=>{if(e.data?.kind==='SNAPSHOT')window.visualMessages.push(JSON.stringify(e.data))})})
  await page.route('**/*',route=>{const asset=routes.get(route.request().url());return asset?route.fulfill({status:200,body:asset[0],contentType:asset[1],headers:route.request().url()===childOrigin+'/'?{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-ancestors http://localhost:49384"}:{}}):route.abort()})
  await page.goto(parentOrigin+'/')
  await page.frameLocator('iframe[title="隔离活动 AI"]').locator('article svg').first().waitFor()
  const sidebar=()=>page.frameLocator('iframe[title="隔离活动 AI"]')
  const sizes=()=>sidebar().locator('article .isolation-bot > [data-engine]').evaluateAll(nodes=>nodes.map(node=>parseFloat(node.style.width)))
  await page.evaluate(()=>window.__g2.addMonitors())
  await until(async()=>await sidebar().locator('article').count()===3)
  await until(async()=>(await sizes()).every(size=>size>150))
  const beforeSwitchSizes=await sizes()
  await page.getByRole('switch',{name:'Bot 展示位置'}).click()
  const drawing=()=>page.frameLocator('iframe[title="隔离主窗口动画"]')
  await drawing().locator('.animation-layer [data-engine]').nth(2).waitFor()
  assert.equal(await page.locator('iframe').count(),1,'all drawings share exactly one child document')
  assert.equal(await page.locator('[data-engine]').count(),0,'the main page runs no Bot renderer')
  assert.equal(await drawing().locator('[data-state="powering-down"]').count(),1)
  assert.equal(await drawing().locator('[data-engine]').count(),3)
  await drawing().locator('[data-state="reading"]').waitFor()
  const childFrame=page.frames().find(frame=>frame.url()===childOrigin+'/')
  assert.equal(await childFrame.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor),'rgba(0, 0, 0, 0)')
  assert.equal(await childFrame.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)')
  assert.doesNotMatch(await childFrame.evaluate(()=>window.visualMessages.join('')),/FAKE_G2|tool|retainedBy|projectionsBySession/,'bridge carries no raw host data')
  await page.locator('#chat-action').click();assert.equal(await page.evaluate(()=>window.chatClicks),1,'transparent frame does not intercept chat clicks')
  await page.locator('#chat-input').fill('聊天输入仍可用');assert.equal(await page.locator('#chat-input').inputValue(),'聊天输入仍可用')
  await page.mouse.move(220,180);await page.mouse.move(240,200)
  await until(()=>childFrame.evaluate(()=>window.pointerRelays>0))
  const primary=drawing().locator('.animation-layer > div').first()
  const before=await primary.boundingBox(),hit=page.getByTestId('main-overlay-g2-hit'),box=await hit.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2-80,box.y+box.height/2+50,{steps:8})
  await drawing().locator('[data-state="dragging"]').waitFor()
  await page.mouse.up()
  await page.waitForFunction(()=>Math.abs(parseFloat(document.querySelector('.davf-g1-entity').style.left)-document.querySelector('iframe').getBoundingClientRect().left)>0)
  const after=await primary.boundingBox(),parentBox=await hit.boundingBox()
  assert.ok(Math.abs(after.x-parentBox.x)<1&&Math.abs(after.y-parentBox.y)<1&&Math.abs(after.x-before.x)>20,'dragged child drawing follows the parent hit area')
  await hit.focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'外观',exact:true}).click()
  await drawing().locator('[data-engine]').nth(1).waitFor()
  await until(()=>childFrame.evaluate(()=>document.querySelectorAll('[data-engine]').length===2))
  assert.equal(await page.locator('.davf-g2-shutdown').count(),0,'appearance removes the shutdown anchor and drawing')
  await page.locator('.davf-colors button[title="红"]').click()
  assert.equal(await page.evaluate(()=>window.__g2.getUi().look.color),'red')
  await page.getByRole('button',{name:'外观',exact:true}).click()
  await drawing().locator('[data-state="powering-down"]').waitFor()
  await page.evaluate(()=>window.__g2.showPanel(false))
  await until(()=>childFrame.evaluate(()=>document.querySelectorAll('[data-engine]').length===2))
  assert.equal(await page.locator('iframe').count(),1,'closing sidebar keeps the shared main frame')
  await page.evaluate(()=>window.__g2.showPanel(true))
  await drawing().locator('[data-state="powering-down"]').waitFor()
  await page.setViewportSize({width:760,height:600})
  await until(()=>childFrame.evaluate(()=>innerWidth===760&&innerHeight===600))
  const anchor=await page.locator('.davf-g2-shutdown').boundingBox(),shutdown=await drawing().locator('[data-state="powering-down"]').boundingBox()
  assert.ok(Math.abs(anchor.x-shutdown.x)<1&&Math.abs(anchor.y-shutdown.y)<1,'fixed sidebar anchor and transparent drawing agree after resize')
  await page.evaluate(()=>window.__g2.signal('notify'))
  await drawing().locator('[data-state="notifying"]').waitFor()
  await page.evaluate(()=>window.__g2.signal('http'))
  await drawing().locator('[data-state="alerting"]').waitFor()
  const errorBox=await hit.boundingBox()
  await page.mouse.move(errorBox.x+errorBox.width/2,errorBox.y+errorBox.height/2);await page.mouse.down();await page.mouse.move(errorBox.x+errorBox.width/2-15,errorBox.y+errorBox.height/2,{steps:3})
  assert.equal(await drawing().locator('[data-state="alerting"]').count(),1,'drag does not hide an HTTP warning')
  await page.mouse.up()
  await page.evaluate(()=>window.__g2.signal('provider'))
  await drawing().locator('[data-state="failed"]').waitFor()
  await page.evaluate(()=>window.__g2.signal('idle'))
  await page.waitForTimeout(100)
  await page.evaluate(()=>window.__systemError('FAKE_G2','test-only positionless error'))
  await drawing().locator('[data-state="turntable"]').waitFor()
  const systemBox=await hit.boundingBox()
  await page.mouse.move(systemBox.x+systemBox.width/2,systemBox.y+systemBox.height/2);await page.mouse.down();await page.mouse.move(systemBox.x+systemBox.width/2-15,systemBox.y+systemBox.height/2,{steps:3})
  assert.equal(await drawing().locator('[data-state="turntable"]').count(),1,'drag cannot hide a positionless system error')
  await page.mouse.up()
  await page.evaluate(()=>window.__g2.signal('blocked'))
  await drawing().locator('[data-state="blocked"]').waitFor()
  await page.waitForTimeout(15100)
  await page.evaluate(()=>window.__g2.signal('sleep'))
  await drawing().locator('[data-state="sleeping"]').waitFor()
  await page.evaluate(()=>window.__g2.signal('thinking'))
  await drawing().locator('[data-state="waking"]').waitFor()
  await drawing().locator('[data-state="thinking"]').waitFor()
  mkdirSync(resolve(root,'核验记录/统一隔离动画层-20261116'),{recursive:true})
  await page.screenshot({path:resolve(root,'核验记录/统一隔离动画层-20261116/透明动画层浏览器检查.png')})
  const relayBefore=await childFrame.evaluate(()=>window.pointerRelays)
  await page.evaluate(()=>{for(let i=0;i<1000;i++)window.dispatchEvent(new PointerEvent('pointermove',{clientX:i%500,clientY:150}))})
  await new Promise(resolve=>setTimeout(resolve,120))
  const relayAfter=await childFrame.evaluate(()=>window.pointerRelays)
  assert.ok(relayAfter>relayBefore&&relayAfter-relayBefore<=3,'a burst of 1000 pointer events is coalesced instead of redrawing the parent')
  await page.emulateMedia({reducedMotion:'reduce'})
  await new Promise(resolve=>setTimeout(resolve,250))
  const tickBefore=await childFrame.evaluate(()=>window.animationTicks)
  const stillBefore=await drawing().locator('.animation-layer').innerHTML()
  await new Promise(resolve=>setTimeout(resolve,200))
  assert.equal(await childFrame.evaluate(()=>window.animationTicks),tickBefore,'reduced motion leaves no child animation loop')
  assert.equal(await drawing().locator('.animation-layer').innerHTML(),stillBefore)
  await childFrame.evaluate(()=>window.__dropSnapshots=true)
  await drawing().locator('.warning').waitFor({state:'attached',timeout:15000})
  assert.equal(await drawing().locator('[data-engine]').count(),0,'expired snapshots do not retain misleading animations')
  assert.equal(await childFrame.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)','loss of synchronization never paints an opaque full-screen fallback')
  await childFrame.goto(childOrigin+'/')
  await drawing().locator('[data-engine]').nth(2).waitFor({timeout:12000})
  routes.set(childOrigin+'/owner.js',[beacon('0'.repeat(64)),'text/javascript'])
  await childFrame.goto(childOrigin+'/')
  await page.locator('.davf-g2-error').filter({hasText:'隔离资源归属标记不匹配'}).waitFor()
  assert.equal(await page.locator('[data-engine]').count(),0,'a failed child never falls back to rendering in the main page')
  routes.set(childOrigin+'/owner.js',[beacon(capability),'text/javascript'])
  await drawing().locator('[data-engine]').nth(2).waitFor({timeout:12000})
  await page.locator('.davf-g2-error').waitFor({state:'hidden'})
  await page.setViewportSize({width:1100,height:800})
  await page.getByRole('switch',{name:'Bot 展示位置'}).click()
  await page.frameLocator('iframe[title="隔离活动 AI"]').locator('article svg').first().waitFor()
  await until(async()=>JSON.stringify(await sizes())===JSON.stringify(beforeSwitchSizes)).catch(async error=>{console.log('SIZE RESTORE',JSON.stringify({expected:beforeSwitchSizes,actual:await sizes()}));throw error})
  assert.deepEqual(await sizes(),beforeSwitchSizes,'returning to the same sidebar dimensions restores every monitored portrait size')
  assert.equal(await page.locator('iframe').count(),1)
  assert.equal(await page.locator('iframe[title="隔离主窗口动画"]').count(),0)
  // Repeat at a wider/taller sidebar, including the 260px portrait cap.
  await page.setViewportSize({width:1600,height:1100})
  await page.locator('#sidebar').evaluate(element=>element.style.width='580px')
  await until(async()=>(await sizes()).every(size=>size===260))
  for(let round=0;round<2;round++){
    await page.getByRole('switch',{name:'Bot 展示位置'}).click()
    await drawing().locator('[data-engine]').nth(2).waitFor()
    await page.getByRole('switch',{name:'Bot 展示位置'}).click()
    await sidebar().locator('article svg').first().waitFor()
    await until(async()=>(await sizes()).length===3&&(await sizes()).every(size=>size===260))
  }
  await page.evaluate(()=>window.__root.unmount())
  await until(()=>page.frames().length===1)
  assert.equal(page.frames().length,1,'unmount destroys all child browsing contexts')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
