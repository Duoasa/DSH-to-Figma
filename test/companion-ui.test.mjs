import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('metadata and results accept Figma outer-window and parent messages, rejecting foreign senders', async () => {
  const html = await readFile(new URL('../companion/ui.html', import.meta.url), 'utf8')
  const elements = new Map()
  const parent = { postMessage() {} }, top = {}
  const window = {}
  const context = vm.createContext({ window, parent, top, crypto, setInterval() {}, setTimeout(){}, clearTimeout(){}, document: {
    body: {dataset:{}},
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, {})
      return elements.get(selector)
    },
  } })
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context)
  const message = { data: { pluginMessage: { type: 'document', name: 'Canvas', editorType: 'figma' } } }
  window.onmessage({ ...message, source: top, origin: 'https://evil.example' })
  assert.equal(elements.get('#document'), undefined)
  window.onmessage({ ...message, source: {}, origin: 'https://www.figma.com' })
  assert.equal(elements.get('#document'), undefined)
  window.onmessage({ ...message, source: top, origin: 'https://www.figma.com' })
  assert.equal(elements.get('#document').textContent, 'Canvas · figma')
  for (const sender of [
    { source: top, origin: 'https://www.figma.com' },
    { source: top, origin: 'https://figma.com' },
    { source: parent, origin: 'null' },
  ]) {
    let received
    context.resolveResult = value => { received = value }
    vm.runInContext("pending.set('job-1', resolveResult)", context)
    const result = { type: 'result', id: 'job-1', ok: true, result: { value: 'readback' } }
    window.onmessage({ source: {}, origin: 'https://www.figma.com', data: { pluginMessage: result } })
    window.onmessage({ source: top, origin: 'https://www.figma.com.evil.example', data: { pluginMessage: result } })
    assert.equal(received, undefined)
    window.onmessage({ ...sender, data: { pluginMessage: result } })
    assert.equal(received, result)
    assert.equal(vm.runInContext("pending.has('job-1')", context), false)
  }
})

test('companion endpoint uses localhost and matches the manifest development allowlist', async () => {
  const html = await readFile(new URL('../companion/ui.html', import.meta.url), 'utf8')
  const manifest = JSON.parse(await readFile(new URL('../companion/manifest.json', import.meta.url), 'utf8'))
  const endpoint = html.match(/const base='([^']+)'/)[1]
  assert.equal(endpoint, 'http://localhost:3055')
  assert.deepEqual(manifest.networkAccess.devAllowedDomains, [endpoint])
  assert.deepEqual(manifest.networkAccess.allowedDomains, ['none'])
})

async function uiHarness(fetcher){
 const html=await readFile(new URL('../companion/ui.html',import.meta.url),'utf8'),elements=new Map(),timers=[],messages=[]
 const element=()=>({value:'',textContent:'',dataset:{},children:[],setAttribute(){},getBoundingClientRect(){return {height:400}},replaceChildren(){this.children=[];this.value=''},appendChild(child){this.children.push(child);if(!this.value)this.value=child.value}})
 const parent={postMessage(message){messages.push(message)}},window={},document={body:{dataset:{}},createElement:element,querySelector(selector){if(!elements.has(selector))elements.set(selector,element());return elements.get(selector)}}
 const ctx=vm.createContext({window,parent,top:{},document,crypto:{getRandomValues:values=>crypto.getRandomValues(values)},URL,AbortSignal,fetch:fetcher,setInterval(){},setTimeout(fn){timers.push(fn);return timers.length},clearTimeout(){}})
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx)
 const send=message=>window.onmessage({source:parent,origin:'null',data:{pluginMessage:message}})
 const flush=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve))}
 return {ctx,elements,timers,messages,send,flush,boot:(extra={})=>send({type:'document',name:'Auto Canvas',editorType:'figma',connection:{token:'a'.repeat(64),port:3055,version:'test'},...extra})}
}
const ok=value=>({ok:true,status:200,json:async()=>value})
test('native file key survives reconnect and cannot be replaced by a stale manual file link',async()=>{
 const keys=[]
 const h=await uiHarness(async(url,options)=>{
  if(url.endsWith('/connect')){keys.push(JSON.parse(options.body).fileKey);return ok({connectionId:'connection-'+keys.length})}
  if(url.endsWith('/disconnect'))return ok({disconnected:true})
  return new Promise(()=>{})
 })
 vm.runInContext("document.querySelector('#file').value='https://www.figma.com/design/WrongFile123'",h.ctx)
 h.boot({fileKey:'NativeFile123'});await h.flush()
 await h.elements.get('#connect').onclick();await h.flush()
 await h.elements.get('#connect').onclick();await h.flush()
 assert.deepEqual(keys,['NativeFile123','NativeFile123'])
})
test('manual file link remains a fallback only when the native file key is unavailable',async()=>{
 let key
 const h=await uiHarness(async(url,options)=>{
  if(url.endsWith('/connect')){key=JSON.parse(options.body).fileKey;return ok({connectionId:'connected'})}
  return new Promise(()=>{})
 })
 vm.runInContext("document.querySelector('#file').value='https://www.figma.com/design/ManualFile123'",h.ctx)
 h.boot();await h.flush();assert.equal(key,'ManualFile123')
})
test('placeholder progress is visible with node names, bounded, and cleared when finished',async()=>{
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'connected'}):ok({id:'job-progress',method:'use_figma',args:{code:'return 1'}}))
 h.boot();await h.flush()
 h.send({type:'progress',id:'job-progress',nodes:[{id:'1:1',name:'Test card'},{id:'1:2',name:'Button'},{id:'1:3',name:'X'.repeat(1000)}]})
 assert.equal(vm.runInContext('document.body.dataset.notice',h.ctx),'true')
 assert.match(h.elements.get('#status').textContent,/Test card.*Button.*3 项/)
 assert.ok(h.elements.get('#status').textContent.length<150)
 h.send({type:'progress',id:'job-progress',nodes:[]})
 assert.equal(vm.runInContext('document.body.dataset.notice',h.ctx),'false')
})
test('paired companion auto-connects and retries idle startup failure without manual token entry',async()=>{
 let attempts=0
 const h=await uiHarness(async(url,options)=>{
  assert.equal(options.headers.authorization,'Bearer '+'a'.repeat(64))
  if(url.endsWith('/connect')){assert.match(JSON.parse(options.body).clientId,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);attempts++;if(attempts===1)throw new Error('offline');return ok({connectionId:'connected'})}
  if(url.endsWith('/poll'))return new Promise(()=>{})
  throw new Error('unexpected request')
 })
 h.boot();await h.flush();assert.equal(attempts,1);assert.equal(h.timers.length,1)
 h.timers[0]();await h.flush();assert.equal(attempts,2);assert.equal(vm.runInContext('active',h.ctx),true)
 assert.equal(h.elements.get('#token')?.value??'','')
 assert.match(h.elements.get('#status').textContent,/可以回到 DSH/)
})
test('companion never reconnects or replays after losing an operation result',async()=>{
 let connects=0,results=0
 const h=await uiHarness(async url=>{
  if(url.endsWith('/connect')){connects++;return ok({connectionId:'connected'})}
  if(url.endsWith('/poll'))return ok({id:'job-1',method:'use_figma',args:{code:'return 1'}})
  if(url.endsWith('/result')){results++;throw new Error('lost result acknowledgement')}
  throw new Error('unexpected request')
 })
 h.boot();await h.flush();assert.equal(h.messages.filter(m=>m.pluginMessage.type==='execute').length,1)
 h.send({type:'result',id:'job-1',ok:true,result:{value:1}});await h.flush()
 assert.equal(results,1);assert.equal(connects,1);assert.equal(h.timers.length,0);assert.equal(vm.runInContext('blocked',h.ctx),true)
 await h.elements.get('#connect').onclick();await h.flush();assert.equal(connects,1)
 assert.match(h.elements.get('#status').textContent,/不会重放/)
})



test('companion connects without a spec panel or legacy storage requests',async()=>{
 const requests=[]
 const h=await uiHarness(async url=>{requests.push(url);return url.endsWith('/connect')?ok({connectionId:'connected'}):new Promise(()=>{})})
 h.boot();await h.flush()
 assert.equal(vm.runInContext('active',h.ctx),true)
 assert.ok(requests.some(url=>url.endsWith('/poll')))
 assert.ok(requests.every(url=>!url.includes('/specs/')))
 const html=await readFile(new URL('../companion/ui.html',import.meta.url),'utf8')
 assert.doesNotMatch(html,/local-specs|spec-import|spec-set-default|spec-export|本地设计规范/)
})
test('unpaired companion displays its own version before a manual pairing is available',async()=>{
 const h=await uiHarness(async()=>{throw Error('No network expected before pairing')})
 h.send({type:'document',name:'Version fixture',editorType:'figma',companionVersion:'0.4.1',connection:null})
 assert.equal(h.elements.get('#version').textContent,'0.4.1')
 assert.equal(vm.runInContext('active',h.ctx),false)
})

test('reference accordion is collapsed, exports only on demand and shares bind/unbind state with DSH',async()=>{
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'connected'}):new Promise(()=>{}))
 h.boot({designReference:{kind:'frame',nodeId:'1:5',name:'<unsafe name>',state:'bound'}});await h.flush()
 assert.equal(h.messages.filter(m=>m.pluginMessage.type==='reference').length,0)
 assert.equal(h.elements.get('#reference-name').textContent,'<unsafe name>')
 const panel=h.elements.get('#design-reference');panel.open=true;panel.ontoggle()
 const first=h.messages.at(-2)?.pluginMessage.type==='reference'?h.messages.at(-2).pluginMessage:h.messages.find(m=>m.pluginMessage.type==='reference').pluginMessage
 assert.equal(first.action,'get');assert.equal(first.includePreview,true)
 h.send({type:'reference-result',id:first.id,ok:true,result:{value:{reference:{kind:'frame',nodeId:'1:5',name:'新名称',state:'bound'}},images:[{mimeType:'image/png',data:'YWJj'}]}})
 assert.equal(h.elements.get('#reference-image').hidden,false)
 h.elements.get('#reference-clear').onclick()
 const clear=h.messages.filter(m=>m.pluginMessage.type==='reference').at(-1).pluginMessage;assert.equal(clear.action,'clear')
 h.send({type:'reference-result',id:clear.id,ok:true,result:{value:{reference:null},images:[]}})
 assert.equal(h.elements.get('#reference-bind').hidden,false);assert.equal(h.elements.get('#reference-image').src,'')
 h.send({type:'reference-changed',reference:{kind:'spec',name:'品牌规范',state:'bound'}})
 assert.equal(h.elements.get('#reference-name').textContent,'品牌规范');assert.equal(h.elements.get('#reference-image').hidden,true)
 panel.open=false;panel.ontoggle();assert.equal(h.elements.get('#reference-image').src,'')
})


test('panel captures the selected nodes and retries only the missing ID, preserving prior previews',async()=>{
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'panel'}):new Promise(()=>{}))
 h.boot();await h.flush()
 h.elements.get('#capture-selection').onclick()
 const first=h.messages.at(-1).pluginMessage
 assert.equal(first.type,'panel-capture');assert.equal(first.nodeIds,undefined)
 h.send({type:'capture-progress',id:'stale',index:99,total:99})
 assert.equal(h.elements.get('#activity-label').textContent,'正在截取选区')
 h.send({type:'capture-progress',id:first.id,index:2,total:2})
 assert.equal(h.elements.get('#activity-label').textContent,'正在截图 2 / 2')
 const shot=(id,i=0)=>({nodeId:id,name:'Button',state:'image-returned',width:144,height:48,imageIndex:i})
 h.send({type:'panel-capture-result',id:first.id,ok:true,result:{value:{items:[shot('1:2'),{nodeId:'1:3',state:'failed',error:'export failed'}],reconcile:{args:{nodeIds:['1:3'],scale:1}}},images:[{data:'YQ=='}]}})
 assert.equal(h.elements.get('#capture-summary').textContent,'批量截图 · 1/2')
 h.elements.get('#retry-capture').onclick()
 const retry=h.messages.at(-1).pluginMessage
 assert.deepEqual(Array.from(retry.nodeIds),['1:3']);assert.equal(retry.options.scale,1)
 assert.notEqual(retry.id,first.id)
 h.send({type:'panel-capture-result',id:retry.id,ok:true,result:{value:{items:[shot('1:3')]},images:[{data:'Yg=='}]}})
 assert.equal(h.elements.get('#capture-summary').textContent,'批量截图 · 2/2')
 assert.equal(h.elements.get('#retry-capture').hidden,true)
 assert.equal(h.elements.get('#capture-items').children.length,2)
})

test('a write-capable script displays actual write and screenshot phases only for the active job',async()=>{
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'running'}):ok({id:'active-script',method:'use_figma',args:{code:'return 1'}}))
 h.boot();await h.flush()
 assert.equal(h.elements.get('#activity-label').textContent,'正在执行画板脚本')
 h.send({type:'canvas-write',id:'other'})
 assert.equal(h.elements.get('#activity-label').textContent,'正在执行画板脚本')
 h.send({type:'canvas-write',id:'active-script'})
 assert.equal(h.elements.get('#activity-label').textContent,'正在写入画板')
 h.send({type:'capture-progress',id:'active-script',index:1,total:4})
 assert.equal(h.elements.get('#activity-label').textContent,'正在截图 1 / 4')
 assert.equal(vm.runInContext("jobLabel({method:'get_metadata'})",h.ctx),'正在读取画板')
})

test('design reference badge, capture row placeholder state and status tone update cleanly',async()=>{
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'connected'}):new Promise(()=>{}))
 h.boot();await h.flush()
 assert.equal(h.elements.get('#reference-badge').textContent,'未绑定')
 assert.equal(h.elements.get('#reference-badge').dataset.refState,'empty')
 h.send({type:'reference-changed',reference:{kind:'frame',nodeId:'1:5',name:'Hero',state:'bound'}})
 assert.equal(h.elements.get('#reference-badge').textContent,'已绑定')
 assert.equal(h.elements.get('#reference-badge').dataset.refState,'bound')
 h.send({type:'reference-changed',reference:{kind:'spec',name:'Tokens',state:'bound'}})
 assert.equal(h.elements.get('#reference-badge').textContent,'规范')
 h.send({type:'reference-changed',reference:{kind:'frame',nodeId:'1:5',name:'Hero',state:'missing'}})
 assert.equal(h.elements.get('#reference-badge').textContent,'已失效')
 assert.equal(h.elements.get('#reference-badge').dataset.refState,'warn')
 vm.runInContext("inFlight='job-1';show('正在构建：Card / Building','connected','working')",h.ctx)
 assert.equal(vm.runInContext('document.body.dataset.tone',h.ctx),'working')
 vm.runInContext("show('操作失败，请在 DSH 查看详情。','connected','error')",h.ctx)
 assert.equal(vm.runInContext('document.body.dataset.tone',h.ctx),'error')
 vm.runInContext("inFlight=null",h.ctx)
 h.elements.get('#capture-selection').onclick()
 const req=h.messages.at(-1).pluginMessage
 h.send({type:'panel-capture-result',id:req.id,ok:true,result:{value:{items:[{nodeId:'1:2',name:'Ok',state:'image-returned',imageIndex:0},{nodeId:'1:3',name:'Bad',state:'failed'},{nodeId:'1:4',name:'Wait',state:'pending'}]},images:[{data:'YQ=='}]}})
 assert.deepEqual(h.elements.get('#capture-items').children.map(li=>li.dataset.capState),['image-returned','failed','pending'])
})

test('operation notices and delayed progress belong only to the job that produced them',async()=>{
 let deliver
 const h=await uiHarness(async url=>{
  if(url.endsWith('/connect'))return ok({connectionId:'activity'})
  if(url.endsWith('/poll'))return new Promise(resolve=>{deliver=job=>resolve(ok(job))})
  return ok({accepted:true})
 })
 h.boot();await h.flush()
 const label=()=>h.elements.get('#activity-label').textContent
 const notice=()=>vm.runInContext('document.body.dataset.notice',h.ctx)
 deliver({id:'first',method:'batch_edit',access:'write'});await h.flush()
 h.send({type:'result',id:'first',ok:false,error:'edit failed'});await h.flush()
 assert.equal(notice(),'true')
 deliver({id:'library',method:'get_libraries',access:'read'});await h.flush()
 assert.equal(notice(),'false');assert.equal(label(),'正在读取画板')
 h.send({type:'progress',id:'first',nodes:[{name:'obsolete'}]})
 h.send({type:'result',id:'library',ok:false,failureClass:'read-timeout',executionState:'read-only'});await h.flush()
 assert.equal(notice(),'false');assert.equal(label(),'团队库读取超时')
 deliver({id:'next',method:'use_figma',access:'write',args:{code:'return 1'}});await h.flush()
 h.send({type:'canvas-write',id:'next'})
 h.send({type:'progress',nodes:[{name:'unowned'}]})
 h.send({type:'capture-progress',id:'library',index:1,total:1})
 assert.equal(notice(),'false');assert.equal(label(),'正在写入画板')
})

test('a DSH job arriving during a local capture starts after its result and owns subsequent progress',async()=>{
 let deliver
 const h=await uiHarness(async url=>url.endsWith('/connect')?ok({connectionId:'race'}):new Promise(resolve=>{deliver=job=>resolve(ok(job))}))
 h.boot();await h.flush()
 h.elements.get('#capture-selection').onclick()
 const local=h.messages.at(-1).pluginMessage
 deliver({id:'remote',method:'get_metadata',access:'read'});await h.flush()
 assert.equal(h.messages.some(m=>m.pluginMessage.type==='execute'),false)
 h.send({type:'capture-progress',id:local.id,index:1,total:1})
 assert.equal(h.elements.get('#activity-label').textContent,'正在截图 1 / 1')
 h.send({type:'panel-capture-result',id:local.id,ok:true,result:{value:{items:[]},images:[]}});await h.flush()
 assert.equal(h.messages.filter(m=>m.pluginMessage.type==='execute').length,1)
 h.send({type:'capture-progress',id:local.id,index:9,total:9})
 assert.equal(h.elements.get('#activity-label').textContent,'正在读取画板')
})
