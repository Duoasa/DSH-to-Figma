const spot=figma.currentPage.findPlacement({width:400,height:220})
const stage=$fig.frame({name:'DSH · 3D 透视验收',width:400,height:220,x:spot.x,y:spot.y,clipsContent:true,fills:[{type:'SOLID',color:dsh.color('E9F1FC')}]})
const scene=stage.frame({name:'Shared perspective',x:0,y:0,width:400,height:220,fills:[]})
const card=scene.rectangle({name:'Rotating card',x:50,y:45,width:150,height:128,cornerRadius:14,fills:[{type:'SOLID',color:dsh.color('2B54AF')}]})
const other=scene.rectangle({name:'Reference depth',x:210,y:65,width:110,height:95,cornerRadius:12,fills:[{type:'SOLID',color:dsh.color('1C9E82')}]})
await $fig.done()
scene.node.scene3d={perspective:560,preserve3d:true}
dsh.setPose(card.node,{rotateY:-25,rotateZ:-6,translateZ:35})
dsh.setPose(other.node,{rotateY:28,rotateX:-9,translateZ:12})
card.node.applyManualKeyframeTrack({type:'PROPERTY',name:'TRANSFORM_3D_ROTATION_Y'},{keyframes:[
  {timelinePosition:0,value:{type:'FLOAT',value:-25}},
  {timelinePosition:0.5,value:{type:'FLOAT',value:50},easing:{type:'EASE_IN_AND_OUT'}},
  {timelinePosition:1,value:{type:'FLOAT',value:155},easing:{type:'EASE_IN_AND_OUT'}}
]})
return {stage:stage.id,scene:scene.id,card:card.id,pose:card.node.transform3d,tracks:Object.keys(card.node.manualKeyframeTracks)}
