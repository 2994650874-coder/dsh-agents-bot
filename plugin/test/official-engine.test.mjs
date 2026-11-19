import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { createMotion, createStateDriver, renderSvgString, appearance, stateRecipes, motionClips, pickerBodies } from '../src/official/vendor/grok-bot-1.0.1.js'
import { OFFICIAL_STATES, OFFICIAL_SHAPES, OFFICIAL_EXPRESSIONS, officialStateForActivity, resolveOfficialShape, resolveOfficialExpression, officialInk } from '../src/official/catalog.ts'
import { ACTIVITY, ANIMATION } from '../src/isolation/protocol.mjs'

test('official catalogs and engine recipes agree exactly',()=>{
 assert.equal(OFFICIAL_STATES.length,53);assert.equal(OFFICIAL_SHAPES.length,25);assert.equal(OFFICIAL_EXPRESSIONS.length,9);assert.equal(motionClips.length,28)
 assert.deepEqual(new Set(OFFICIAL_STATES.map(x=>x.id)),new Set(Object.keys(stateRecipes)))
 assert.deepEqual(new Set(OFFICIAL_SHAPES.map(x=>x.id)),new Set(pickerBodies));assert.deepEqual(new Set(ANIMATION),new Set(Object.keys(stateRecipes)))
 for(const a of ACTIVITY)assert.ok(stateRecipes[officialStateForActivity(a)],a)
 assert.equal(officialStateForActivity('done'),'finished');assert.equal(officialStateForActivity('waiting'),'blocked')
})
test('legacy appearance migration retains recognized shapes, expressions and official colors',()=>{
 assert.equal(resolveOfficialShape('nuage'),'cloud');assert.equal(resolveOfficialShape('oeuf'),'egg');assert.equal(resolveOfficialExpression('curieux'),'inspecting');assert.equal(officialInk('bleu'),'#1084FE');assert.equal(officialInk('red'),'#FF263C')
})
test('every official state renders through upstream motion, driver and SVG renderer',()=>{
 for(const {id} of OFFICIAL_STATES){const motion=createMotion({body:'bean'}),driver=createStateDriver(motion,id,{seed:31,firstPhase:0});for(let i=0;i<240;i++){driver.advance(1/60);motion.advance(1/60)}const svg=renderSvgString(motion.frame(),appearance('#111','#fff'),192,'test-'+id);assert.match(svg,/<svg/);assert.doesNotMatch(svg,/NaN|Infinity|undefined/)}
})
test('persisted legacy presets migrate into selectable official IDs',async()=>{
 const result=await build({stdin:{contents:"export {sanitizePreset,PRESET_DEFAULT} from './plugin/src/client/look.ts'",resolveDir:fileURLToPath(new URL('../../',import.meta.url)),loader:'ts'},bundle:true,write:false,format:'esm',platform:'node'})
 const {sanitizePreset,PRESET_DEFAULT}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
 const rows=sanitizePreset([{shape:'nuage',color:'bleu',expression:'curieux'},{shape:'bean',color:'magenta',expression:'calm'}]);assert.deepEqual(rows[0],{shape:'cloud',color:'blue',expression:'inspecting'});assert.equal(rows[1].shape,'bean');assert.ok(PRESET_DEFAULT.every(x=>OFFICIAL_SHAPES.some(s=>s.id===x.shape)))
})

test('transparent surfaces use upstream eye cutouts instead of transparent eye paint',async()=>{
 const result=await build({stdin:{contents:"export {appearance,frozenOfficialSvg} from './plugin/src/official/runtime.ts'",resolveDir:fileURLToPath(new URL('../../',import.meta.url)),loader:'ts'},bundle:true,write:false,format:'esm',platform:'node'})
 const api=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
 assert.equal(api.appearance('#FF263C','transparent').cutout,true)
 assert.equal(api.appearance('#FF263C','#fff').cutout,false)
 const svg=api.frozenOfficialSvg({id:'eyes',state:'idle',body:'bean',expression:'neutral',ink:'#FF263C',paper:'transparent',size:192},1)
 assert.match(svg,/<mask/);assert.doesNotMatch(svg,/fill="transparent"/)
})
