import test from 'node:test'
import assert from 'node:assert/strict'
import { fixtureRuntime, PNG } from './fixtures.mjs'
import { decode } from '../lib/assets.mjs'

test('post-write batch keeps same-name attachments and later successes after one failed export', async () => {
  const {figma,runtime,page} = await fixtureRuntime()
  const nodes = Array.from({length:4}, () => figma.createFrame())
  const calls = []
  let fail = true
  for (const [index,node] of nodes.entries()) {
    node.name = 'Button'
    node.exportAsync = async () => {
      calls.push(index)
      if (index===2 && fail) throw Error('transient export failure')
      return new Uint8Array(PNG)
    }
  }
  const ids = nodes.map(node=>node.id)
  const out = await runtime.run('use_figma',{code:'return '+JSON.stringify({ids}),verify:{resultPath:'ids',multiple:true,scale:2}})
  assert.equal(out.verification.state,'partial')
  assert.equal(out.verification.writeState,'completed')
  assert.deepEqual(Array.from(out.verification.items, item=>item.imageIndex),[0,1,undefined,2])
  assert.deepEqual(Array.from(out.verification.items, item=>item.nodeId),ids)
  assert.equal(new Set(out.images.map(image=>image.name)).size,3)
  assert.equal(out.verification.items[2].error,'transient export failure')
  fail = false
  const {tool,args} = out.verification.reconcile
  const recovered = await runtime.run(tool,args)
  assert.deepEqual(calls,[0,1,2,3,2])
  assert.equal(recovered.value.items[0].width,1)
  assert.equal(recovered.value.items[0].nodeId,ids[2])
  assert.equal(page.selection.length,0)
})

test('selection delivery budget leaves unexported IDs for a read-only continuation', async () => {
  const {figma,runtime,page} = await fixtureRuntime()
  page.selection = Array.from({length:9},()=>figma.createFrame())
  const first = await runtime.run('get_screenshot',{selection:'all'})
  assert.equal(first.images.length,8)
  assert.equal(first.value.items[8].state,'pending')
  assert.equal(first.metrics.images.length,8)
  const last = await runtime.run('get_screenshot',first.value.reconcile.args)
  assert.equal(last.value.items[0].nodeId,page.selection[8].id)
  assert.equal(last.images.length,1)
  const single = await runtime.run('get_screenshot',{})
  assert.equal(single.value.id,page.selection[0].id)
  page.selection = []
  assert.equal((await runtime.run('get_screenshot',{selection:'all'})).value.state,'empty')
})

test('full-size image blocks decode without a regular-expression stack limit', () => {
 const bytes=Buffer.alloc(8*1024*1024,171)
 assert.deepEqual(decode(bytes.toString('base64'),bytes.length),bytes)
 assert.throws(()=>decode('YQ$='));assert.throws(()=>decode('YR=='))
})
