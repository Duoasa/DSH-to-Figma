;(function(scope){
  function create(figma) {
    const steps=[],handles=new WeakSet(),api={}
    let serial=0
    const styleFields={fills:'Fill',strokes:'Stroke',textStyle:'Text',effects:'Effect',layoutGrids:'Grid'}
    function resource(kind,load){
      const provisional='resource:'+ ++serial
      const h={kind,live:null,get id(){return this.live?.id??provisional},get style(){return kind==='style'?this.live:null},get variable(){return kind==='variable'?this.live:null},get collection(){return kind==='collection'?this.live:null},
        set(values){steps.push(async()=>assign(h.live,typeof values==='function'?await values(h.live):values));return h},
        remove(){steps.push(()=>h.live.remove());return h}}
      handles.add(h)
      steps.push(async()=>{h.live=await load();if(!h.live)throw Error('Requested '+kind+' could not be resolved')})
      return h
    }
    async function assign(target,options){
      if(!options)return
      if(options.fontName)await figma.loadFontAsync(options.fontName)
      for(const [key,value] of Object.entries(options)){
        if(key==='codeSyntax'){for(const [platform,syntax] of Object.entries(value))target.setVariableCodeSyntax(platform,syntax)}
        else target[key]=value
      }
    }
    function rgba(value){
      if(typeof value!=='string')return value
      const hex=value.replace(/^#/,'')
      if(!/^(?:[a-f0-9]{6}|[a-f0-9]{8})$/i.test(hex))throw Error('Expected a six- or eight-digit hex color')
      const [r,g,b,a=255]=hex.match(/../g).map(c=>parseInt(c,16))
      return {r:r/255,g:g/255,b:b/255,a:a/255}
    }
    function variable(load,collection){
      const h=resource('variable',load)
      h.setValues=values=>{
        steps.push(async()=>{
          const v=h.live,c=collection?.live||await figma.variables.getVariableCollectionByIdAsync(v.variableCollectionId)
          const map=typeof values==='function'?await values(v):values
          for(const [name,input] of Object.entries(map)){
            const mode=c.modes.find(m=>m.name===name||m.modeId===name)
            if(!mode)throw Error('Unknown variable mode: '+name)
            const value=handles.has(input)?figma.variables.createVariableAlias(input.live):v.resolvedType==='COLOR'?rgba(input):input
            v.setValueForMode(mode.modeId,value)
          }
        })
        return h
      }
      h.value=(mode,value)=>h.setValues({[mode]:value})
      return h
    }
    function collection(load){
      const c=resource('collection',load)
      for(const [method,type] of [['colorVar','COLOR'],['numVar','FLOAT'],['boolVar','BOOLEAN'],['stringVar','STRING']]){
        c[method]=({name,values={},...rest})=>variable(()=>figma.variables.createVariable(name,c.live,type),c).set(rest).setValues(values)
      }
      c.getVar=key=>variable(async()=>{
        if(c.live.variableIds.includes(key))return figma.variables.getVariableByIdAsync(key)
        for(const id of c.live.variableIds){const v=await figma.variables.getVariableByIdAsync(id);if(v?.name===key)return v}
      },c)
      return c
    }
    api.varCollection=({name,modes})=>{
      if(!name||!Array.isArray(modes)||!modes.length||modes.some(m=>typeof m!=='string'||!m)||new Set(modes).size!==modes.length)throw Error('Provide a collection name and unique mode names')
      return collection(()=>{
        const c=figma.variables.createVariableCollection(name)
        try{c.renameMode(c.defaultModeId,modes[0]);for(const mode of modes.slice(1))c.addMode(mode)}
        catch(cause){throw Error(String(cause.message||cause)+'; collection '+c.id+' already exists. Inspect its modes with get_variable_defs({collectionIds:["'+c.id+'"]}) before adding missing variables.')}
        return c
      })
    }
    api.getVar=id=>variable(()=>/^[a-f0-9]{40}$/i.test(id)?figma.variables.importVariableByKeyAsync(id):figma.variables.getVariableByIdAsync(id))
    api.getVarCollection=id=>collection(async()=>id.startsWith('VariableCollectionId:')?figma.variables.getVariableCollectionByIdAsync(id):(await figma.variables.getLocalVariableCollectionsAsync()).find(c=>c.id===id||c.name===id))
    for(const type of ['Paint','Text','Effect','Grid']){
      api[type.toLowerCase()+'Style']=opts=>resource('style',()=>figma['create'+type+'Style']()).set(opts)
    }
    api.getStyle=key=>resource('style',async()=>{
      if(/^[a-f0-9]{40}$/i.test(key))return figma.importStyleByKeyAsync(key)
      if(key.startsWith('S:'))return figma.getStyleByIdAsync(key)
      for(const type of ['Paint','Text','Effect','Grid']){
        const found=(await figma['getLocal'+type+'StylesAsync']()).find(s=>s.name===key||s.id===key)
        if(found)return found
      }
    })
    async function bind(node,props){
      for(const [key,value] of Object.entries(props)){
        if(handles.has(value)){
          if(!value.live)throw Error('Resource has not been materialized')
          if(value.kind==='style'){
            const field=styleFields[key]
            if(!field)throw Error('Unsupported style property '+key)
            await node['set'+field+'StyleIdAsync'](value.id)
          }else{
            const fields=key==='cornerRadius'?['topLeftRadius','topRightRadius','bottomLeftRadius','bottomRightRadius']:[key]
            for(const field of fields)node.setBoundVariable(field,value.live)
          }
          delete props[key]
        }else if(Array.isArray(value)&&['fills','strokes','effects','layoutGrids'].includes(key)){
          const type=key==='effects'?'Effect':key==='layoutGrids'?'LayoutGrid':'Paint'
          props[key]=value.map(item=>{
            let result={...item}
            for(const [field,v] of Object.entries(item))if(handles.has(v)){
              result[field]=field==='color'?(type==='Effect'?{r:0,g:0,b:0,a:1}:{r:0,g:0,b:0}):0
              result=figma.variables['setBoundVariableFor'+type](result,field,v.live)
            }
            return result
          })
        }
      }
    }
    return {api,bind,async flush(){for(const step of steps.splice(0))await step()}}
  }
  scope.DshFigmaBuilderResources={create}
})(globalThis)
