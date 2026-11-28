/* Local screenshot delivery. Each item refers to a separate DSH image block. */
;(function(scope) {
  const maxImages = 8
  const maxBytes = 16 * 1024 * 1024
  function bytes(image) {
    const data = image.data
    return data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)
  }
  function exportOptions(args) {
    const options = {}
    for (const key of ['scale','maxDimension','quality','contentsOnly']) {
      if (args[key] !== undefined) options[key] = args[key]
    }
    return options
  }
  async function capture(runtime, ids, args, images, options = {}) {
    if (!Array.isArray(ids) || ids.length > 200 || ids.some(id => typeof id !== 'string' || !id.trim())) {
      throw Error('Provide up to 200 nonempty node IDs; narrow larger selections first')
    }
    const items = []
    let size = images.reduce((total,image) => total + bytes(image), 0)
    const budget = Math.min(maxBytes, options.byteBudget ?? maxBytes)
    const settings = exportOptions(args)
    const targets = [...new Set(ids.map(id => id.trim().replace(/^(\d+)-(\d+)$/, '$1:$2')))]
    for (const nodeId of targets) {
      runtime.onCapture({index:items.length+1,total:targets.length,nodeId})
      const item = {nodeId}
      items.push(item)
      if (images.length >= maxImages || size >= budget) {
        item.state = 'pending'
        item.reason = 'delivery-budget'
        continue
      }
      try {
        const node = await runtime.node(nodeId)
        item.name = node.name
        if (args.layout) {
          try { item.layout = scope.DshFigmaQuality.readLayout(node) }
          catch (error) { item.layout = {state:'failed',error:String(error.message || error)} }
        }
        if(node.visible===false)throw Error('Target is hidden; its exported PNG cannot verify its appearance')
        const image = await runtime.screenshot(node, settings, options.inline === true)
        const length = bytes(image)
        if (size + length > budget) {
          item.state = 'pending'
          item.reason = 'delivery-budget'
          continue
        }
        const metric = runtime.metrics.images.at(-1)
        Object.assign(item, {state:'image-returned', imageIndex:images.length, width:metric.width, height:metric.height, bytes:length})
        image.name = node.name + ' [' + nodeId + ']'
        images.push(image)
        size += length
      } catch (error) {
        item.state = 'failed'
        item.error = String(error.message || error)
      }
    }
    const missing = items.filter(item => item.state !== 'image-returned').map(item => item.nodeId)
    const state = !items.length ? 'empty' : !missing.length ? 'image-returned' : missing.length < items.length ? 'partial' : items.some(item => item.state === 'failed') ? 'failed' : 'pending'
    return {state,items,visualAcceptance:'not-established',...(missing.length ? {reconcile:{tool:'get_screenshot',args:{nodeIds:missing,...settings,...(args.layout ? {layout:true} : {})}}} : {})}
  }
  scope.DshFigmaScreenshots = {capture,bytes,exportOptions}
})(globalThis)
