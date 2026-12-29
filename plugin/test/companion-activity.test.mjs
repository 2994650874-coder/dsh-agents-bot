import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../src/client/companionActivity.ts', import.meta.url))
const result = await build({ entryPoints: [source], bundle: true, format: 'esm', write: false })
const { settlement, chooseActivity } = await import('data:text/javascript;base64,' +
  Buffer.from(result.outputFiles[0].contents).toString('base64'))

test('settlement expires at eight seconds and clears on a new turn or replacement', () => {
  const append = (type, time) => ({kind:'append', entries:[{event:{type,time,data:{reason:{kind:'completed'}}}}]})
  const end = settlement(undefined, append('turn/end', 1000), 8999)
  assert.deepEqual(end, {at:1000, result:'done'})
  assert.equal(settlement(end, append('turn/end', 1000), 9000), undefined)
  assert.equal(settlement(end, append('turn/start', 2000), 2000), undefined)
  assert.equal(settlement(end, {kind:'replace'}, 2000), undefined)
  assert.equal(settlement(end, {kind:'prepend'}, 2000), end)
})

test('companion priorities under competing signals', () => {
  const state = {running:true, pendingInteraction:true}
  const proj = {errorAt:1000, errorKind:'http', compacting:true, tools:1, tool:'web_fetch', bg:1}
  const pick = (phase, now=2000) => chooseActivity(state, proj, phase, {at:8000,result:'done'}, now, true)
  assert.equal(pick('system-error'), 'waiting')
  state.pendingInteraction = false
  assert.equal(pick('system-error'), 'system_error')
  assert.equal(pick('streaming'), 'warning')
  assert.equal(pick('streaming',9000), 'streaming')
  assert.equal(pick(undefined,9000), 'compacting')
  proj.compacting = false
  assert.equal(pick(undefined,9000), 'reading')
  proj.tools = 0
  assert.equal(pick(undefined,9000), 'working')
  state.running = false
  assert.equal(pick(undefined,9000), 'background')
  proj.bg = 0
  assert.equal(pick(undefined,9000), 'done')
  assert.equal(pick(undefined,16000), 'sleep')
})
