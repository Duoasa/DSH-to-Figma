// Run in the dedicated Design acceptance file. All creations share one test frame.
const spot=figma.currentPage.findPlacement({width:960,height:560})
const board=$fig.frame({name:'DSH · 组件与插槽验收',width:960,height:560,x:spot.x,y:spot.y})
const icon=board.svgComponent('<svg width="24" height="24" viewBox="0 0 24 24"><path fill="#006CB4" d="M11 2h2v9h9v2h-9v9h-2v-9H2v-2h9z"/></svg>',{name:'Add icon',x:24,y:16})
const modal=board.autoLayout({name:'Dialog component layout',layoutMode:'VERTICAL',x:20,y:65,itemSpacing:12,paddingLeft:16,paddingRight:16,paddingTop:16,paddingBottom:16})
const title=$fig.text({characters:'Choose an account',fontName:{family:'Inter',style:'Medium'},fontSize:18}).textProp('Title')
const content=$fig.frame({name:'Content',width:240,height:76}).slotProp('Content')
const main=modal.component({name:'Account dialog',fills:[{type:'SOLID',color:{r:1,g:1,b:1}}],width:280,height:190,layoutMode:'VERTICAL',itemSpacing:10,paddingLeft:16,paddingTop:16},[title,$fig.instance(icon),content])
await $fig.done()
const a=board.instance(main,{name:'Personal',x:330,y:65,props:{Title:'Personal account'}})
const b=board.instance(main,{name:'Work',x:640,y:65,props:{Title:'Work account'}})
await $fig.done()
for(const [i,h] of [a,b].entries()){
 const slot=h.node.findOne(n=>n.type==='SLOT'||!!n.componentPropertyReferences?.slotContentId)
 if(!slot)throw Error('Missing instance slot')
 const shape=figma.createRectangle()
 slot.appendChild(shape)
 shape.name=['Personal content','Work content'][i]
 shape.resize(180,36)
 shape.cornerRadius=7
 shape.fills=[{type:'SOLID',color:dsh.color(i?'B3E8CE':'BDD9FF')}]
}
main.node.itemSpacing=14
return {board:board.id,main:main.id,icon:icon.id,ids:[a.id,b.id],mainIds:[(await a.node.getMainComponentAsync()).id,(await b.node.getMainComponentAsync()).id]}
