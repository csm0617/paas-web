/**
 * 批量巡页取证：SPA 内部切换路由，等待渲染后调用 capture-and-save 保存 metrics。
 * 用法（Playwright MCP evaluate）：
 *   (async()=>{const routes=[...];const s=await(await fetch('http://127.0.0.1:7777/tool/crawl-routes.js')).text();return await (eval(s))(routes)})()
 * 建议每次 6-8 个路由，避免单次执行超时。
 */
async (routes) => {
  const results = []
  for (const route of routes) {
    try {
      history.pushState({}, '', `/gaop${route}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
      await new Promise((resolve) => setTimeout(resolve, 3000))
      // 关闭全局提示弹窗（如日志存储到期），避免遮挡截图；该弹窗已在 access-users 的 metrics 中单独记录
      const okButton = [...document.querySelectorAll('.ant-modal button')].find(
        (button) => button.innerText.replace(/\s/g, '') === '确定',
      )
      if (okButton) {
        okButton.click()
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
      const src = await (await fetch('http://127.0.0.1:7777/tool/capture-and-save.js')).text()
      const out = await eval(src)
      results.push({ requested: route, ...out })
    } catch (error) {
      results.push({ requested: route, error: String(error) })
    }
  }
  return results
}
