# 本地构建、截图与补截

连接到 featureVersion 8 后，按节点 ID 同次请求多个目标。用 `figma_status({compact:true})` 确认文件。单目标仍可传 `nodeId`，无参数沿用选区的第一项。多选必须显式传 `selection:"all"`。相同名字和尺寸的图按节点 ID 和从零开始的 imageIndex 区分。

```js
get_screenshot({nodeIds:["12:3","12:4"],scale:1})
use_figma({code:"/* edit known targets */ return {ids}",verify:{resultPath:"ids",multiple:true,layout:true,scale:1}})
```

一次可指定 200 个 ID，一次返回最多 8 张 PNG，总计 16 MiB，每张最多 8 MiB。逐项读取 items，按 reconcile.args 只补缺图。单项超过限制时调低 scale 或 maxDimension。隐藏图层不能提供外观证据。已完成写入后只处理验证。返回图片后还须查看实际像素。面板提供本地选区预览和按 ID 补截，DSH 要接收附件时用 get_screenshot。

`items[].state` 为 `image-returned` 时，用 `imageIndex` 找对应的图片附件。遇到 `failed` 先看该项的 `error`；`pending` 且 `reason` 为 `delivery-budget` 时按返回的补截参数继续。面板的「仅补截缺少的 N 项」在本地合并预览；对话需要补图时，让 DSH 调用返回的只读 `get_screenshot`。

在 `use_figma({builder:true,code})` 中使用下列写法。计划对象先登记，显式 done 后可读 node 和真实 id。正常返回时会提交尚未执行的计划。异常或部分执行后先检查画布。每次调用有独立计划，下一次用真实 ID 重新定位。

```js
const label=$fig.text({characters:'Save',fontName:{family:'Inter',style:'Medium'}}).textProp('Label')
const button=$fig.component({name:'Action',layoutMode:'HORIZONTAL',paddingLeft:16,paddingRight:16},[label])
const normal=$fig.instance(button,{name:'Normal'})
const busy=$fig.instance(button,{name:'Busy',props:{Label:'Saving'}})
await $fig.done()
return {main:button.id,ids:[normal.id,busy.id]}
```

frame、autoLayout、rectangle、ellipse、text、section、component 等支持子计划。组合图形用 group / union / subtract / intersect / exclude；variants 组合后自行排布可见网格。svgComponent 在原生转换可用时将 SVG 外层直接转换为主组件。计划节点支持 set、addAt、moveTo、clone、replace、remove、gradient 和 image。用 get(id)、query(selector,scope) 限定目标。未提交的作用域先 done，再执行字符串选择器。原生脚本 query 仍返回可索引的数组；slice、filter 之后可继续批量操作。对多个目标替换时提供生成不同替代节点的函数。优先用已知 ID，避免按名称搜索同名层。

```js
const panel=$fig.get('12:3')
await $fig.done()
$fig.query('INSTANCE',panel).slice(0,4).screenshot({scale:1})
await $fig.done()
```

链式截图默认最多匹配 5 项。可显式传 max 到 200，附件仍按每批预算交付。计划内图片在本次提交的更改完成后取得。原生 query 返回结果的 screenshot 是异步方法，须 await。需要前后对比时分两次提交并保留两个阶段的证据。

组件依赖先在最小复用单元上建立主组件，再创建外层主组件和实例。通过 getMainComponentAsync 与实例 ID 核对身份。组件内部可用 textProp、booleanProp、instanceSwapProp 和 slotProp。slotProp 放在组件直接子 frame 上。实例的原生 SLOT 和带 componentPropertyReferences.slotContentId 的 frame 都应识别；改内容前定位该实例的槽，回读每个实例自己的子节点。实例替换属性通过组件公开的属性名传入 props。

```js
const tokens=$fig.varCollection({name:'Surface',modes:['Light','Dark']})
const bg=tokens.colorVar({name:'Background',values:{Light:'#FFFFFF',Dark:'#202124'}})
const gap=tokens.numVar({name:'Gap',values:{Light:12,Dark:12}})
const card=$fig.autoLayout({itemSpacing:gap,cornerRadius:gap,fills:[{type:'SOLID',color:bg}]})
await $fig.done()
return {card:card.id,token:bg.id,collection:tokens.id}
```

团队库先用 get_libraries、search_design_system 在指定范围发现。采用已发布资源时才通过 getVar(key)、getStyle(key)、instance(key) 执行原生导入。核对主组件 key、绑定变量 ID、显式与解析模式，分别验证亮暗图。模式配额、库访问和原生方法错误应按实际反馈处理。画布脚本保留当前页和选区。读单个对象不需要遍历全文件。
