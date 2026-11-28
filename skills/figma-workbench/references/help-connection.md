# 安装、连接与升级

适用于 DSH to Figma 0.5.0-beta.1。具体菜单文字可能随宿主版本变化；安装时使用当前宿主的 CLI、profile 和 DSH_HOME，不套用开发机器的路径。

当前 npm 稳定版为 0.4.1。下面的 `@latest` 安装命令面向稳定版。已安装本地 0.5 beta 时，要更新配套面板，可直接让当前 DSH 运行 `figma_setup`，然后关闭并重新运行 Figma 中同一目录的插件。

## 提示词安装

把下面这段话发给 DSH：

```text
帮我安装或升级 DSH to Figma：https://github.com/Duoasa/DSH-to-Figma
按仓库 docs/setup.md，使用当前宿主的 CLI、profile 和 DSH_HOME，
安装 dsh-to-figma@latest，保留现有配置，使用 local 模式。
安装后调用 figma_setup，给我本机 manifest.json 路径并指导导入 Figma。
若已安装，更新原目录并提醒我重新运行 Figma 插件，最后用 figma_status 确认连接。
```

## npm 安装

macOS Desktop 的 `desktop` profile 由桌面应用管理。请使用应用内置 CLI 的完整路径，例如：

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add dsh-to-figma@latest
```

其他宿主使用对应 CLI：`dsh plugin --profile <你的-profile> add dsh-to-figma@latest`。固定 npm 稳定版可用 `dsh-to-figma@0.4.1`；安装无需 npm 账号。普通 `npm install` 只下载包，不会在 DSH 中启用。

应用位置以本机为准。若全局 `dsh` 报 `managed exclusively by the Electron application`，改用内置 CLI；不要删除或重建 desktop profile。

## 第一次使用本地模式

1. 在 DSH 安装插件并启用其 **DSH to Figma** 组件。确认组件状态为运行中。
2. 打开关联了工作区的 DSH 会话。普通无工作区会话不能执行本地画布工具。
3. 对 DSH 说：“帮我连接 Figma。”DSH 通过 `figma_setup` 准备本机配对插件并返回 manifest 路径。
4. 在 Figma 桌面端打开目标文件，通过 Plugins → Development → Import plugin from manifest 选择该 manifest。首次导入一次即可。
5. 在目标文件运行 **DSH to Figma · Local**，看到“已连接”后保持窗口打开，回到 DSH 提需求。

没有必要让用户复制密钥。不要让用户上传配对 code.js 或 ZIP 排查问题。通用 ZIP 不含凭证，直接运行时可能显示等待配对，优先用 DSH 生成的本机版替换。

## 窗口上各项含义

- **本地连接 / 已连接**：当前配套窗口已连接到本机 DSH 桥接。文件行显示该窗口所处文件和编辑器类型。
- **当前操作** 显示读取、写入、截图或导出。面板补截期间收到的 DSH 命令会等待本次面板操作完成。
- **批量截图** 可展开查看逐项结果。「截图选区」生成本地预览，有缺项时会出现补截按钮。
- **暂停按钮**：暂停本地连接；再次点击恢复。执行中的操作需要先结束，暂停不是强制回滚。
- **设置按钮**：展开高级设置，包含版本、手动配对密钥和可选 Figma 文件链接。正常配对流程通常不用填写。
- **文件链接**：仅在编辑器未返回真实文件 key 时补充文件身份；不能覆盖编辑器提供的真实 key。填写链接不会打开文件、授予编辑权限或切换操作目标。
- **设计参考**：展开后可绑定当前选区、查看名称和小缩略图、点击「解绑」。规范引用显示名称；DSH 也能绑定、换绑、解绑，变更在下一次模型请求前同步，不重复注入完整画板或规范。
- **关闭窗口**：停止该窗口的配套执行。重新打开可连接；关闭并不撤销已完成的画布修改。
- 名称前的 `</>` 是 Figma 本地 Development 插件的宿主标识。当前 manifest 不提供自定义图标字段；插件内容区的配图和 DSH 的插件图标是不同位置。不要为修改它擅自发布插件。

## 三种连接方式

| 方式 | 适合什么 | 注意 |
| --- | --- | --- |
| local（默认） | 在当前 Figma 文件中读取和编辑原生图层 | 同机运行配套插件 |
| desktop | 使用官方桌面 MCP 读取设计上下文与截图 | 在 Figma 开启官方桌面 MCP；不使用本地配套桥接，不能承诺画布写入 |
| remote | 使用实际获准的官方远程工具 | 单独 OAuth 与账号/客户端准入；Codex 能访问不代表 DSH 自动获准 |

改变配置中的 backend 后要重载/重启 DSH 插件。`figma_reconnect` 在当前官方模式刷新工具发现，不会代替配置切换。只有 local 使用默认本地端口 3055；不要混淆官方桌面服务端口 3845。

## 多文件与工作区

一个文件连接时，新 Work 会话可自动绑定它；多个文件同时连接时，应让 DSH 列出文件并明确选择。绑定过的文件断开后，插件不会悄悄改为另一个文件。工作区改变也需要重新确认目标。

断线重连后 `connectionId` 可能变化。先调用 `figma_status({compact:true})`：

- `documentBinding.lastSelected` 保留当前 Work 上次选择的文件信息；`state` 表示仍连接、已断开或工作区已改变。
- `documents[].bindingMatch = same-file-key` 表示与上次记录的文件 key 和编辑器相同，即使文件改名也可识别。
- `same-name-unverified` 仅表示名称和编辑器相同，文件身份尚未确认；同名文件可能有多个。缺少 key 时，可结合插件窗口中的文件、可选文件链接确认目标。
- 确认后调用 `figma_select_document` 传入新的连接 ID，再继续工作。状态查询不会自动重绑，也不会重放中断的操作。

记录只属于当前 Work 和本次插件运行；重启宿主或插件后不承诺保留。没有 Work 的状态查询不会展示其他会话的绑定信息。

本地开发配套插件已在 manifest 启用 Figma 官方 `enablePrivatePluginApi`，用于读取真实 `figma.fileKey`。更新后需关闭并重新运行 Figma 配套窗口；旧绑定若只记录了空 key，首次仍需选择一次以建立真实文件身份。以后重连由真实 key 匹配，DSH 可据此调用选择工具恢复，无需用户抄连接 ID。遇到多个相同 key 的连接或实际编辑器仍未提供 key 时，应确认目标，不按名称自动猜测。此配置适用于本地开发配套插件，不代表公开发布的 Community 插件自动获得同等 API 能力。

示例：“列出当前连接的 Figma 文件，只操作名为‘官网改版’的文件，其他文件不要改。”名称重复时要进一步确认。模型一旦取得节点 ID，应保留并复用，不要只按重名图层判断。

## 升级与旧版清理

1. 更新稳定版时在当前宿主/profile 执行 `add dsh-to-figma@latest`。更新本地 beta 时，在同一 profile 安装对应的 beta 包。
2. 重载 DSH 的插件组件，必要时重启宿主。仅磁盘包版本变新，不代表正在运行的代码已更新。
3. 让 DSH 调用 `figma_setup` 更新当前配对目录；在 Figma 关闭并重新运行 Local 插件。通常原 manifest 路径不变，不必重复注册。
4. 核对 DSH 运行版本和 Figma companionVersion。若仍旧，检查是否启动了旧的 Test/Workbench/其他 home 的 manifest。
5. 确定失效后再移除旧开发插件入口。保留当前配对目录和用户规范；不要为了升级删除整个 DSH home。

原有本地安装不会随 GitHub Release 自动更新，可用上述命令切换到 npm。npm 同一版本不能覆盖发布，`@latest` 也不会取得仅在 GitHub 修订的同版本文档；同版本排查应核对实际文件内容。不要把缺少宿主注入的 peer 提示直接当成需要向 profile 安装整套 DSH 内核。

## 兼容性

插件要求 Node.js `>=22`，不锁定 DSH engine；Cordis `^4.0.0`、Schemastery `^3.18.0`，相关 DSH 包采用 `^0.2.0-0 || ^0.2.1-0 || ^0.2.2-0`。这接纳 0.2.x 稳定版及所列 patch 元组的预发布版，未列出的 0.2.3-rc 等不会自动包含。开发测试的固定依赖不等于产品仅支持该版本。

版本声明被接纳不等于所有组合都已实测。编辑器是否开放 Motion、Specs 等 API，还要查询实际能力。

宿主可能要求更高的 Node.js 版本：独立运行 DSH 0.2.2-rc.1 CLI 需要 `>=24.9.0`；桌面用户使用应用自带 CLI 和运行时。
