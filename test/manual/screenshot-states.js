const spot = figma.currentPage.findPlacement({width:850,height:180})
const root = figma.createFrame()
root.name = 'DSH · 批量截图验收 20261128'
root.resize(850,180)
root.x = spot.x
root.y = spot.y
const main = figma.createComponent()
root.appendChild(main)
main.name = '按钮主组件'
main.resize(144,48)
main.cornerRadius = 12
main.x = 16
main.y = 12
await figma.loadFontAsync({family:'Inter',style:'Medium'})
const text = figma.createText()
main.appendChild(text)
text.fontName = {family:'Inter',style:'Medium'}
text.fontSize = 16
text.characters = 'Continue'
text.x = 36
text.y = 14
text.fills = [{type:'SOLID',color:{r:1,g:1,b:1}}]
main.fills = [{type:'SOLID',color:dsh.color('375AE8')}]
const ids = []
for (const [i,color] of ['375AE8','2447D7','1532AC','666F84'].entries()) {
  const n = main.createInstance()
  root.appendChild(n)
  n.x = 16+i*180
  n.y = 100
  n.name = ['按钮','按钮','按下','禁用'][i]
  n.fills = [{type:'SOLID',color:dsh.color(color)}]
  ids.push(n.id)
}
return {root:root.id,ids}
