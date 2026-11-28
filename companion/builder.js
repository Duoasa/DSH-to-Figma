/* Deferred scene construction within one local use_figma operation. */
;(function(scope){
  function checkIndependent(nodes){
    const ids=new Set(nodes.map(n=>n?.id))
    if(ids.has(undefined)||ids.size!==nodes.length)throw Error('Each target must be a distinct live node')
    for(const node of nodes){
      if(node.removed||['PAGE','DOCUMENT'].includes(node.type))throw Error('Expected a live scene node')
      for(let parent=node.parent;parent;parent=parent.parent)if(ids.has(parent.id))throw Error('Overlapping parent and child targets')
    }
  }
  function checkMove(nodes,parent,index){
    checkIndependent(nodes)
    if(!parent||typeof parent.appendChild!=='function'||parent.removed)throw Error('Target parent cannot contain children')
    if(index!==undefined&&(!Number.isInteger(index)||index<0||index>parent.children.length))throw Error('Invalid insertion index')
    const ids=new Set(nodes.map(node=>node.id))
    for(let n=parent;n;n=n.parent)if(ids.has(n.id))throw Error('Cannot move a node into itself or a descendant')
  }
  function checkCount(count,max=5){
    if(!Number.isInteger(max)||max<1||max>200)throw Error('Screenshot max must be 1–200')
    if(count>max)throw Error('Screenshot query matched '+count+' nodes, exceeding the cap of '+max+'; narrow the query or set max')
  }
  const createNames={frame:'Frame',rectangle:'Rectangle',ellipse:'Ellipse',polygon:'Polygon',star:'Star',line:'Line',vector:'Vector',text:'Text',section:'Section',slice:'Slice',component:'Component',page:'Page',autoLayout:'Frame',sticky:'Sticky',connector:'Connector',shapeWithText:'ShapeWithText',codeBlock:'CodeBlock',table:'Table',slide:'Slide',slideRow:'SlideRow'}
  const combinations={group:'group',union:'union',subtract:'subtract',intersect:'intersect',exclude:'exclude',variants:'combineAsVariants'}
  function create(figma,capture,resources){
    let sequence=0,flushing=false,failed=false
    const plans=new Set(),ops=[],shots=[],fonts=new Map(),byId=new Map()
    const api={}
    const createdIds=[]
    let changes
    const record=(list,node)=>{if(!list.some(item=>item.id===node.id))list.push({id:node.id,name:node.name})}
    function handle(kind,props={},source=null){
      const planId='plan:'+ ++sequence
      let h={kind,options:{...props},children:[],parent:null,source,definitions:[],live:null,built:false,
        get id(){return this.live?.id??planId},get node(){return this.live&&!this.live.removed?this.live:null},
        set(values){if(!this.built&&typeof values!=='function')Object.assign(this.options,values);else ops.push(async()=>{await apply(this.live,values);record(changes.updated,this.live)});return this},
        remove(){ops.push(()=>{record(changes.deleted,this.live);this.live.remove()});return this},clone(values){return handle('clone',values,this)},
        moveTo(parent,index){attach(ref(parent),this,index);return this},add(child){attach(this,ref(child));return this},
        append(child){return this.add(child)},addAt(index,child){attach(this,ref(child),index);return this},
        reorderChildren(children){ops.push(()=>{const nodes=children.map(child=>ref(child).live);if(nodes.some(n=>n?.parent?.id!==this.id)||new Set(nodes.map(n=>n.id)).size!==nodes.length)throw Error('Invalid reorder children');nodes.forEach((node,i)=>this.live.insertChild(i,node));record(changes.updated,this.live)});return this},
        replace(other){const replacement=ref(other);ops.push(()=>{checkIndependent([this.live,replacement.live]);const parent=this.live.parent;checkMove([replacement.live],parent);parent.insertChild(parent.children.findIndex(n=>n.id===this.id),replacement.live);record(changes.deleted,this.live);this.live.remove();record(changes.updated,replacement.live)});return this},
        screenshot(options={}){shots.push({handles:[this],options});return this},
        gradient(type,stops,transform=[[1,0,0],[0,1,0]]){return this.set({fills:[{type:'GRADIENT_'+type,gradientStops:stops,gradientTransform:transform}]})},
        image(hash,scaleMode='FILL'){return this.set({fills:[{type:'IMAGE',imageHash:hash,scaleMode}]})},
        query(selector){if(!this.node){if(typeof selector!=='function')throw Error('Flush the scoped plan before using a string selector');const walk=h=>h.children.flatMap(c=>[c,...walk(c)]);return collection(walk(this).filter(selector))}return api.query(selector,this)},
      }
      for(const [method,type,field] of [['textProp','TEXT','characters'],['booleanProp','BOOLEAN','visible'],['instanceSwapProp','INSTANCE_SWAP','mainComponent'],['slotProp','SLOT','slotContentId']]){
        h[method]=name=>{const d={type,field,name};if(h.built)ops.push(()=>define(h,d));else h.definitions.push(d);return h}
      }
      for(const name of Object.keys(factories))h[name]=(...args)=>{const child=factories[name](...args);h.add(child);return child}
      h=new Proxy(h,{get(target,key,receiver){
        if(key in target)return Reflect.get(target,key,receiver)
        if(key==='then')return undefined
        return target.live?target.live[key]:target.options[key]
      }})
      plans.add(h);return h
    }
    function ref(value){
      if(plans.has(value))return value
      if(typeof value==='string'){if(!byId.has(value))byId.set(value,handle('get',{},value));return byId.get(value)}
      if(!value?.id)throw Error('Expected a plan node, native node or node ID')
      if(byId.has(value.id))return byId.get(value.id)
      const h=handle('native');h.live=value;h.built=true;byId.set(value.id,h);return h
    }
    function attach(parent,child,index){
      for(let p=parent;p;p=p.parent)if(p===child)throw Error('Cyclic planned hierarchy')
      if(index!==undefined&&(!Number.isInteger(index)||index<0||index>(parent.built?parent.live.children.length:parent.children.length)))throw Error('Invalid insertion index')
      if(child.parent){const a=child.parent.children;a.splice(a.indexOf(child),1)}
      child.parent=parent
      parent.children.splice(index??parent.children.length,0,child)
      if(parent.built||child.built||child.kind==='get')ops.push(()=>{checkMove([child.live],parent.live,index);if(index===undefined)parent.live.appendChild(child.live);else parent.live.insertChild(index,child.live);record(changes.updated,child.live)})
    }
    async function apply(node,values){
      const obj=typeof values==='function'?await values(node):values
      if(!obj||!Object.keys(obj).length)return
      const props={...obj}
      if(node.type==='TEXT'&&(props.fontName||props.characters!==undefined||props.fontSize!==undefined)){
        const font=props.fontName||node.fontName
        if(!font?.family)throw Error('Provide a fontName for mixed-font text')
        const key=JSON.stringify(font)
        if(!fonts.has(key))fonts.set(key,figma.loadFontAsync(font))
        await fonts.get(key)
        if(props.fontName){node.fontName=props.fontName;delete props.fontName}
      }
      if(props.props){
        const defs=node.componentProperties||{}
        const entries=Object.entries(props.props).map(([name,value])=>[Object.keys(defs).find(k=>k===name||k.split('#')[0]===name)||name,value])
        node.setProperties(Object.fromEntries(entries));delete props.props
      }
      await resources.bind(node,props)
      if(props.connectorLineType!==undefined){node.connectorLineType=props.connectorLineType;delete props.connectorLineType}
      node.set(props)
    }
    async function define(h,d){
      let main=h.live.parent
      while(main&&main.type!=='COMPONENT')main=main.parent
      if(!main)throw Error('Component property requires a component ancestor')
      const owner=main.parent?.type==='COMPONENT_SET'?main.parent:main
      const defs=owner.componentPropertyDefinitions
      const existing=Object.keys(defs).find(k=>(k===d.name||k.split('#')[0]===d.name)&&defs[k].type===d.type)
      const value=d.type==='INSTANCE_SWAP'?(await h.live.getMainComponentAsync())?.id:d.type==='SLOT'?'':h.live[d.field]
      const key=existing||owner.addComponentProperty(d.name,d.type,value)
      h.live.componentPropertyReferences={...h.live.componentPropertyReferences,[d.field]:key}
    }
    async function resolveNode(value){
      if(/^[a-f0-9]{40}$/i.test(value)){
        try{return await figma.importComponentByKeyAsync(value)}catch(first){try{return await figma.importComponentSetByKeyAsync(value)}catch{throw first}}}
      const node=await figma.getNodeByIdAsync(value)
      if(!node)throw Error('Node not found: '+value)
      return node
    }
    async function build(h,parent,visiting){
      if(h.built)return h.live
      if(visiting.has(h))throw Error('Cyclic builder dependency')
      visiting.add(h)
      const opts={...h.options}
      let n
      if(h.kind==='get')n=await resolveNode(h.source)
      else if(h.kind==='clone'||h.kind==='instance'){
        const src=ref(h.source)
        const source=src.built?src.live:await build(src,src.parent?.live,visiting)
        n=h.kind==='clone'?source.clone():(source.type==='COMPONENT_SET'?source.defaultVariant:source).createInstance()
      }else if(h.kind==='svg'||h.kind==='svgComponent'){
        if(h.kind==='svgComponent'&&typeof figma.createComponentFromNode!=='function')throw Error('Native SVG component conversion unavailable')
        n=figma.createNodeFromSvg(h.source)
        if(h.kind==='svgComponent')n=figma.createComponentFromNode(n)
      }else if(combinations[h.kind]){
        if(!h.children.length)throw Error(h.kind+' requires children')
        const targets=[]
        for(const child of h.children)targets.push(await build(child,parent,visiting))
        n=figma[combinations[h.kind]](targets,parent||figma.currentPage)
      }else{
        const maker=figma['create'+createNames[h.kind]]
        if(typeof maker!=='function')throw Error('Current editor does not expose '+h.kind)
        n=h.kind==='table'?maker(opts.rows??2,opts.columns??2):maker()
        if(h.kind==='table'){delete opts.rows;delete opts.columns}
      }
      h.live=n
      if(h.kind!=='get')createdIds.push(n.id)
      if(parent&&n.parent?.id!==parent.id&&h.kind!=='get')parent.appendChild(n)
      if(h.kind==='autoLayout'){
        n.layoutMode=opts.layoutMode||'HORIZONTAL';n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='AUTO'
      }
      await apply(n,opts)
      if(!combinations[h.kind])for(const child of h.children)await build(child,n,visiting)
      for(const d of h.definitions)await define(h,d)
      visiting.delete(h);h.built=true;byId.set(n.id,h);return n
    }
    function collection(handles){
      const result=Array.from(new Set(handles))
      const methods={first:()=>result[0]??null,last:()=>result.at(-1)??null,toArray:()=>Array.from(result),
        filter:fn=>collection(Array.prototype.filter.call(result,fn)),slice:(a,b)=>collection(Array.prototype.slice.call(result,a,b)),
        each:fn=>{result.forEach(fn);return result},set:props=>{result.forEach(h=>h.set(props));return result},
        values:keys=>result.map(h=>Object.fromEntries(keys.map(k=>[k,h.node?.[k]??h.options[k]]))),
        screenshot:(options={})=>{checkCount(result.length,options.max);shots.push({handles:result,options});return result},
        remove:()=>{if(result.every(h=>h.node))checkIndependent(result.map(h=>h.node));result.forEach(h=>h.remove());return result},
        moveTo:(dest,index)=>{if(result.every(h=>h.node)&&ref(dest).node)checkMove(result.map(h=>h.node),ref(dest).node,index);result.forEach((h,i)=>h.moveTo(dest,index===undefined?undefined:index+i));return result},
        replace:fn=>{if(result.length>1&&typeof fn!=='function')throw Error('Supply a replacement factory');result.forEach((h,i)=>h.replace(typeof fn==='function'?fn(h,i):fn));return result},
        query:selector=>collection(result.flatMap(h=>Array.from(h.query(selector))))}
      for(const [key,value] of Object.entries(methods))Object.defineProperty(result,key,{value})
      return result
    }
    const factories={}
    for(const kind of [...Object.keys(createNames),...Object.keys(combinations)])factories[kind]=(...args)=>{
      const name=typeof args[0]==='string'?args.shift():null
      const opts=args[0]&&!Array.isArray(args[0])?args.shift():{}
      const h=handle(kind,name?{...opts,name}:opts)
      for(const child of args[0]||[])attach(h,ref(child))
      return h
    }
    for(const kind of ['svg','svgComponent','instance'])factories[kind]=(source,opts)=>handle(kind,opts,source)
    Object.assign(api,factories,resources.api,{get:ref,query(selector,scopeNode){
      const node=scopeNode?ref(scopeNode).node:figma.currentPage
      if(!node)throw Error('Flush the scope before querying')
      return collection(node.query(selector).map(ref))
    },set:(target,props)=>ref(target).set(props),delete:(...targets)=>targets.forEach(h=>ref(h).remove()),
    move:(node,parent,index)=>ref(node).moveTo(parent,index),clone:(node,props)=>ref(node).clone(props),
    add:(p,c)=>ref(p).add(c),append:(p,c)=>ref(p).add(c),addAt:(p,i,c)=>ref(p).addAt(i,c),
    replace:(a,b)=>ref(a).replace(b),reorder:(p,children)=>ref(p).reorderChildren(children),
    gradient:(n,...args)=>ref(n).gradient(...args),image:(n,...args)=>ref(n).image(...args),
    async done(){
      if(flushing||failed)throw Error('This builder is already flushing or failed; inspect previous results')
      flushing=true
      const created=[],updated=[],deleted=[]
      changes={created,updated,deleted}
      try{
        const pending=[...plans].filter(h=>!h.built)
        // Explicit font names are known before resources or nodes are created.
        for(const h of pending){
          const font=h.options.fontName
          if(font&&!fonts.has(JSON.stringify(font)))fonts.set(JSON.stringify(font),figma.loadFontAsync(font))
        }
        await Promise.all([...fonts.values()])
        await resources.flush()
        for(const h of pending)if(!h.parent||h.parent.built)await build(h,h.parent?.live,new Set())
        for(const h of pending){if(!h.built)throw Error('Unresolved planned node');if(h.kind!=='get')record(created,h.live);else if(Object.keys(h.options).length)record(updated,h.live)}
        for(const op of ops.splice(0))await op()
        for(const shot of shots.splice(0))await capture(shot.handles.map(h=>h.id),shot.options)
        return {created,updated,deleted}
      }catch(cause){
        failed=true
        // The Figma desktop font loader can reject with a plain string.
        const error=new Error(String(cause?.message??cause))
        error.batchResult={kind:'builder',state:'failed',createdNodeIds:[...createdIds],pendingCreates:[...plans].filter(h=>!h.live&&h.kind!=='get').length,pendingCaptures:shots.length,scope:'Observed builder nodes only; inspect existing nodes, resources and raw script writes separately.'}
        throw error
      }finally{flushing=false}
    }})
    return api
  }
  scope.DshFigmaBuilder={create,checkMove,checkIndependent,checkCount}
})(globalThis)
