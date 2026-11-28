// Generate the parserless Code Connect template beside a verified workspace source.
import {link,open,unlink} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {randomUUID} from 'node:crypto'

export async function codeConnectTemplate(root,{sourcePath,exportName,componentUrl,properties=[]},source){
  const url=new URL(componentUrl)
  if(url.protocol!=='https:'||!['www.figma.com','figma.com'].includes(url.hostname)||!/^\/(design|file)\/[a-z0-9]+\//i.test(url.pathname)||!/^\d+[:-]\d+$/.test(url.searchParams.get('node-id')||''))throw Error('Provide the Figma component URL including node-id')
  if(!/^[A-Z][a-zA-Z0-9]*$/.test(exportName)||!new RegExp('\\b'+exportName+'\\b').test(source))throw Error('Component name must appear in the selected source')
  if(/[\r\n]/.test(sourcePath)||!Array.isArray(properties)||properties.length>100)throw Error('Invalid template input')
  const lines=['// url='+url.href,'// source='+sourcePath,'// component='+exportName,"import figma from 'figma'","const instance = figma.selectedInstance"]
  const attrs=[],children=[],seen=new Set()
  for(const [i,{name,type,prop,values}] of properties.entries()){
    if(typeof name!=='string'||!name.trim()||!/^[$A-Z_a-z][$\w]*$/.test(prop)||seen.has(prop))throw Error('Use unique code property names and exact Figma property names')
    if(!source.match(/[A-Za-z_$][A-Za-z0-9_$]*/g)?.includes(prop))throw Error('Property absent from component source: '+prop)
    seen.add(prop)
    const variable='p'+i,key=JSON.stringify(name)
    const method={TEXT:'getString',BOOLEAN:'getBoolean',VARIANT:'getEnum',INSTANCE_SWAP:'getInstanceSwap',SLOT:'getSlot'}[type]
    if(!method)throw Error('Unsupported component property type')
    if(type==='VARIANT'&&(!values||typeof values!=='object'||Array.isArray(values)||!Object.keys(values).length||Object.values(values).some(v=>typeof v!=='string')))throw Error('Provide all variant values')
    lines.push('const '+variable+' = instance.'+method+'('+key+(type==='VARIANT'?', '+JSON.stringify(values):'')+')')
    if(type==='SLOT'){
      if(prop!=='children')throw Error('Slot templates require a children mapping')
      children.push('${'+variable+'}')
    }else if(type==='BOOLEAN')attrs.push('${'+variable+' ? '+JSON.stringify(prop)+" : ''}")
    else if(type==='INSTANCE_SWAP'){
      lines.push('const '+variable+'Code = '+variable+'?.hasCodeConnect() ? '+variable+'.executeTemplate().example : undefined')
      attrs.push(prop+'={${'+variable+'Code}}')
    }else attrs.push(prop+'="${'+variable+'}"')
  }
  const tag='<'+exportName+(attrs.length?' '+attrs.join(' '):'')
  const snippet=children.length?tag+'>'+children.join('')+'</'+exportName+'>':tag+' />'
  lines.push('export default {','  id: '+JSON.stringify(exportName+'-'+url.searchParams.get('node-id'))+',','  example: figma.code`'+snippet+'`,','}')
  const dir=join(root,dirname(sourcePath)),file=exportName+'.figma.ts',path=join(dir,file),tmp=join(dir,'.dsh-'+randomUUID()+'.tmp')
  const fd=await open(tmp,'wx',0o600)
  try{
    try{await fd.writeFile(lines.join('\n')+'\n')}finally{await fd.close()}
    await link(tmp,path)
  }finally{await unlink(tmp)}
  return {path,sourcePath,componentUrl:url.href,propertyCount:properties.length,publication:'local-file-only'}
}
