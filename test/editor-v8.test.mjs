import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fixtureRuntime} from './fixtures.mjs'
import {projectMappings} from '../lib/project-index.mjs'

test('FigJam clone remaps attached connector ends in the copy while preserving its source page',async()=>{
 const f=await fixtureRuntime()
 f.figma.editorType='figjam'
 function box(parent){const n=f.figma.createFrame();parent.appendChild(n);return n}
 const left=box(f.page),right=box(f.page),line=box(f.page)
 line.type='CONNECTOR';line.connectorStart={endpointNodeId:left.id,magnet:'AUTO'};line.connectorEnd={endpointNodeId:right.id,magnet:'AUTO'}
 f.page.clone=()=>{
   const p=f.figma.createFrame();p.type='PAGE';f.figma.root.appendChild(p)
   for(const child of f.page.children){const duplicate=box(p);duplicate.type=child.type;if(child===line){duplicate.connectorStart={...line.connectorStart};duplicate.connectorEnd={...line.connectorEnd}}}
   return p
 }
 const out=await f.runtime.run('use_figma',{code:"return dsh.cloneBoardPage(figma.currentPage.id,'Copy')"})
 const p=f.nodes.get(out.value.pageId)
 assert.equal(out.value.verifiedAttachedEnds,2);assert.equal(f.figma.currentPage,f.page)
 assert.equal(p.children[2].connectorStart.endpointNodeId,p.children[0].id)
 assert.equal(p.children[2].connectorEnd.endpointNodeId,p.children[1].id)
 assert.equal(line.connectorStart.endpointNodeId,left.id)
})

test('targeted Slides edit preserves other slides and reports unavailable notes before writing',async()=>{
 const f=await fixtureRuntime();f.figma.editorType='slides'
 const a=f.figma.createFrame(),b=f.figma.createFrame()
 for(const n of [a,b]){n.type='SLIDE';f.page.appendChild(n)}
 a.speakerNotes='Before'
 const out=await f.runtime.run('use_figma',{code:"return dsh.editSlide('"+a.id+"',{name:'Target',notes:'Updated notes'})"})
 assert.equal(out.value.notes,'Updated notes');assert.equal(b.name,'FRAME')
 await assert.rejects(f.runtime.run('use_figma',{code:"return dsh.editSlide('"+b.id+"',{name:'Unchanged',notes:'Unavailable'})"}),/unavailable/)
 assert.equal(b.name,'FRAME')
})

test('local Code Connect template preserves existing output and validates source prop names',async t=>{
 const root=await mkdtemp(join(tmpdir(),'dsh-code-connect-'));t.after(()=>rm(root,{recursive:true,force:true}))
 await writeFile(join(root,'Dialog.tsx'),'export function Dialog({title,children}){return <div>{title}{children}</div>}')
 const args={action:'code_connect_template',sourcePath:'Dialog.tsx',exportName:'Dialog',componentUrl:'https://www.figma.com/design/FileKey/Test?node-id=1-9',properties:[{name:'Title',type:'TEXT',prop:'title'},{name:'Content',type:'SLOT',prop:'children'}]}
 const out=await projectMappings(root,args),text=await readFile(out.path,'utf8')
 assert.match(text,/getSlot\("Content"\)/);assert.match(text,/getString\("Title"\)/)
 await assert.rejects(projectMappings(root,args),/EEXIST/)
 await assert.rejects(projectMappings(root,{...args,properties:[{name:'X',type:'TEXT',prop:'unmapped'}]}),/absent/)
 assert.equal(await readFile(out.path,'utf8'),text)
})


test('shader previews render only on a positive scoped shader read and identify each scale',async()=>{
 const f=await fixtureRuntime(),n=f.figma.createFrame()
 const empty=await f.runtime.run('list_file_shaders',{nodeId:n.id,previewScales:[1,2]})
 assert.equal(empty.images.length,0);assert.equal(empty.value.previewState,'no-applied-shader')
 n.fills=[{type:'SHADER',id:'test-shader',properties:{radius:3}}]
 const calls=[],original=n.exportAsync.bind(n)
 n.exportAsync=async options=>{calls.push(options.constraint.value);return original(options)}
 const out=await f.runtime.run('list_file_shaders',{nodeId:n.id,previewScales:[1,2]})
 assert.deepEqual(calls,[1,2]);assert.equal(out.images.length,2)
 assert.deepEqual(Array.from(out.value.previews,p=>[p.scale,p.imageIndex]),[[1,0],[2,1]])
 assert.equal(out.value.uses[0].properties.radius,3)
})
