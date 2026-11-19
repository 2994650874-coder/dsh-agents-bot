import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { resolveBrowserExecutable } from './browser-executable.mjs'

test('sidebar expressions and real settings balance rows with equal compact widths and optional end whitespace as width changes',async()=>{
 const root=resolve(import.meta.dirname,'../..')
 const result=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{BalancedChips}from'./BalancedChips';import{SettingsPage}from'./Settings';import{EXPRESSION_OPTIONS}from'./look';import{STYLE}from'./style';const style=document.createElement('style');style.textContent=STYLE;document.head.append(style);createRoot(document.getElementById('root')).render(<><div id="sidebar" style={{width:420}}><div className="davf-expressions"><BalancedChips count={9} className="davf-expression-options">{Object.entries(EXPRESSION_OPTIONS).map(([id,label])=><button key={id} className="davf-chip">{label}</button>)}</BalancedChips></div></div><SettingsPage/></>);`,resolveDir:resolve(root,'plugin/src/client'),loader:'jsx'},bundle:true,write:false,jsx:'automatic',format:'iife',platform:'browser'})
 const {chromium}=await import('../../node_modules/playwright-core/index.mjs')
 const browser=await chromium.launch({executablePath:resolveBrowserExecutable(chromium),headless:true})
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.fulfill({contentType:route.request().url().endsWith('/app.js')?'text/javascript':'text/html',body:route.request().url().endsWith('/app.js')?result.outputFiles[0].text:'<!doctype html><meta charset="utf-8"><style>body{margin:8px}</style><div id="root"></div><script src="/app.js"></script>'}))
  await page.goto('http://localhost:49384/')
  for(const width of [580,420,220,115]){
   await page.locator('#sidebar').evaluate((node,width)=>node.style.width=width+'px',width)
   await page.waitForTimeout(80)
   const rows=await page.locator('#sidebar .dav-balanced-row').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect(),buttons=[...node.children].map(b=>b.getBoundingClientRect());return{count:buttons.length,left:buttons[0].left-r.left,right:r.right-buttons.at(-1).right,widths:buttons.map(b=>b.width),overflow:buttons.some(b=>b.width<25)}}))
   assert.equal(rows.reduce((sum,row)=>sum+row.count,0),9)
   assert.ok(Math.max(...rows.map(row=>row.count))-Math.min(...rows.map(row=>row.count))<=1)
   assert.ok(rows.every(row=>Math.abs(row.left)<1&&row.right>=-1&&!row.overflow),'each sidebar row stays left aligned at '+width)
   const buttonWidths=rows.flatMap(row=>row.widths);assert.ok(Math.max(...buttonWidths)<=64.5&&Math.max(...buttonWidths)-Math.min(...buttonWidths)<1,'buttons stay equal across shorter and longer rows')
  }
  for(const width of [1100,600,340]){
   await page.setViewportSize({width,height:1000});await page.waitForTimeout(100)
   const groups=await page.locator('.davs-balanced-chips').evaluateAll(groups=>groups.map(group=>[...group.children].map(row=>{const r=row.getBoundingClientRect(),buttons=[...row.children].map(b=>b.getBoundingClientRect());return{count:buttons.length,left:buttons[0].left-r.left,right:r.right-buttons.at(-1).right,widths:buttons.map(b=>b.width)}})))
   assert.ok(groups.length>=7)
   assert.ok(groups.every(rows=>Math.max(...rows.map(r=>r.count))-Math.min(...rows.map(r=>r.count))<=1&&rows.every(r=>Math.abs(r.left)<1&&r.right>=-1)&&Math.max(...rows.flatMap(r=>r.widths))-Math.min(...rows.flatMap(r=>r.widths))<1&&Math.max(...rows.flatMap(r=>r.widths))<=64.5),'settings rows are balanced, left aligned and equally compact at '+width)
  }
  await page.locator('#sidebar').evaluate(node=>node.style.width='420px')
  await page.screenshot({path:resolve(root,'核验记录/按钮等宽留白-20261116/宽窄布局.png'),fullPage:true})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
