import test from 'node:test'
import assert from 'node:assert/strict'
import {fixtureRuntime} from './fixtures.mjs'
const plain=value=>JSON.parse(JSON.stringify(value))

test('planned children materialize once under their actual parent and screenshot after updates',async()=>{
 const f=await fixtureRuntime()
 const out=await f.runtime.run('use_figma',{builder:true,code:`
   const child=$fig.rectangle({name:'Child',width:42,height:24})
   const parent=$fig.autoLayout({name:'Parent',layoutMode:'VERTICAL'},[child])
   await $fig.done()
   parent.query('RECTANGLE').filter(n=>n.name==='Child').slice(0,1).set({name:'Edited'}).screenshot()
   const done=await $fig.done()
   return {child:child.id,parent:parent.id,done}
 `})
 const {child,parent,done}=out.value
 assert.equal(f.nodes.get(child).parent.id,parent)
 assert.equal(f.nodes.get(parent).children.length,1)
 assert.equal(f.nodes.get(child).name,'Edited')
 assert.deepEqual(plain(done.updated),[{id:child,name:'Edited'}])
 assert.equal(out.verification.items[0].nodeId,child)
 assert.equal(out.images.length,1)
})
test('builder auto-flushes a normal return, and discards queued work when the script throws',async()=>{
 const f=await fixtureRuntime(),n=f.nodes.size
 const result=await f.runtime.run('use_figma',{code:"$fig.rectangle({name:'Queued'})"})
 assert.equal(result.value.created.length,1)
 await assert.rejects(f.runtime.run('use_figma',{code:"$fig.rectangle({name:'Never created'});throw Error('stop')"}),/stop/)
 assert.equal(f.nodes.size,n+1)
})
test('raw query selection keeps array semantics and preflights the capture cap and parent cycle',async()=>{
 const f=await fixtureRuntime(),parent=f.figma.createFrame()
 f.page.appendChild(parent)
 for(let i=0;i<6;i++)parent.appendChild(f.figma.createRectangle())
 await assert.rejects(f.runtime.run('use_figma',{code:"await figma.currentPage.query('RECTANGLE').screenshot()"}),/cap/)
 const out=await f.runtime.run('use_figma',{code:"return (await figma.currentPage.query('RECTANGLE').slice(1,4).screenshot()).state"})
 assert.equal(out.value,'image-returned');assert.equal(out.images.length,3)
 await assert.rejects(f.runtime.run('use_figma',{code:"figma.currentPage.query('FRAME').moveTo(figma.currentPage.query('RECTANGLE').first())"}),/descendant/)
 assert.equal(parent.children.length,6)
})


test('an unavailable explicit font stops the plan before creating its first scene node',async()=>{
 const f=await fixtureRuntime(),count=f.nodes.size
 f.figma.loadFontAsync=async()=>{throw Error('Unavailable font')}
 await assert.rejects(f.runtime.run('use_figma',{code:"$fig.frame({name:'A'},[$fig.text({characters:'X',fontName:{family:'Missing',style:'Regular'}})])"}),error=>{
  assert.match(error.message,/Unavailable font/);assert.equal(error.batchResult.pendingCreates,2)
  assert.equal(error.batchResult.createdNodeIds.length,0);return true
 })
 assert.equal(f.nodes.size,count)
})
