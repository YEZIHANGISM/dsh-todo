# dsh-todo

[![CI](https://github.com/YEZIHANGISM/dsh-todo/actions/workflows/ci.yml/badge.svg)](https://github.com/YEZIHANGISM/dsh-todo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) | 中文

DeepSeek Harness（DSH）的个人 TODO 清单插件，跨会话、跨工作区共享。

和内置的 `todo_write` 不同——那是智能体当前会话的执行计划——`dsh-todo` 保存的是**你自己的**清单：随手记一条，下个会话它还在。

## 功能

- **左侧栏 TODO 页**：每条有标题和可选的多行描述，支持添加、勾选完成/重新打开、删除、按进行中/已完成筛选、清空已完成。**开始处理**会打开新会话，并把这条 TODO 预填进草稿。
- **输入框 TODO 选择器**：位于权限控制同一行，选中一条 TODO 后把标题和描述填进当前会话草稿。当前会话工作区的 TODO 排在前面，其他工作区的项带标签排在后面。
- **`todo` 智能体工具**：任意会话说“记一下：把合同发给 Alice”“我有哪些 TODO”“刚才那事做完了”即可增删改查。从会话添加的 TODO 会自动关联该会话的工作区；手动添加的 TODO 不关联工作区。
- **本地优先**：数据只存本机一个 JSON 文件，原子写入，无遥测，无运行时依赖。
- **中英双语**：界面、插件图标和插件展示元数据都支持中英文。

## 安装

在 DSH 中打开 **Plugins → Add plugin**，输入 GitHub 仓库：

```
YEZIHANGISM/dsh-todo
```

或完整地址：

```
https://github.com/YEZIHANGISM/dsh-todo.git
```

启用后如果侧栏入口或输入框选择器没有出现，刷新页面即可。开发时也可以把 **Add plugin** 指向本仓库目录。

npm 包名为 `@yezihangism/dsh-todo`；从 GitHub 安装不依赖 npm 发布。

### 要求

- DSH **0.2.2-rc.5** 或更新版本。插件使用了与版本相关的 Host/Client 契约，只在上述版本测试过。
- TODO 页和输入框选择器需要 **Web UI**；`todo` 智能体工具在没有浏览器的 profile 中也可用。
- Node.js 22.19+ 或 24+（与 DSH 要求一致）。
- 无构建步骤、无运行时依赖。

### 兼容性

| DSH 版本 | 状态 |
|---|---|
| 0.2.2-rc.5 | 兼容（已在 macOS 测试） |

Linux 和 Windows 尚未测试。

## 使用

- **添加**：在 TODO 页输入标题（可选多行描述），标题里按 Enter、描述里按 `Cmd/Ctrl+Enter`，或点「添加」。也可以对智能体说“记一下：把合同发给 Alice”。
- **查看**：问“我有哪些 TODO？”，或打开 TODO 页。
- **完成**：勾选复选框，或对智能体说“刚才那事做完了”。
- **开始处理**：点 TODO 行的「开始处理」打开新会话，或在输入框选择器里选一条填入当前草稿。

## 工作区行为

- 手动添加的 TODO 是全局的，不关联工作区。
- 通过 `todo` 工具添加的 TODO 会继承发起会话的工作区；不在任何工作区的会话（或没有工作区能力的 profile）则保持未关联。
- **开始处理**：TODO 有工作区时，在对应工作区打开新会话；手动添加、未关联的 TODO 则按普通新会话的方式，在应用当前/最近的工作区打开。
- 输入框选择器展示所有未完成的 TODO，但当前会话工作区的项排在最前，未关联的排在最后。

## 数据与隐私

清单保存在本机：

```
~/.dsh/dsh-todo/todos.json
```

（设置了 `$DSH_HOME` 时位于其下；测试可用 `DSH_TODO_FILE` 覆盖。）

文件以原子方式写入，只由本机 Host 进程读写。插件不发起网络请求、不收集遥测，注册的两个本地 `/api/dsh-todo/*` 路由通过 DSH 的浏览器连接鉴权。支持的平台上文件权限为 `0600`。

## 开发

```sh
npm test        # Host 冒烟测试
npm run check   # JavaScript 语法检查
```

无依赖需要安装，无构建步骤：

- `index.js` — Host 半边：JSON 存储、`todo` 工具、鉴权 Fetch 路由。
- `client.js` — 浏览器半边：TODO 页、输入框选择器、字典、样式。
- `locale/` — Plugin Manager 读取的插件展示元数据。
- `test/smoke.mjs` — 用假上下文驱动的 Host 冒烟测试。

安装或修改客户端代码后需要刷新页面；Host 代码修改后需要重启插件，和其他 DSH bundle 一样。

## 限制

- 一份全局清单：没有标签、优先级、截止日期或提醒。提醒可以交给 Automation tasks（Schedule）插件。
- 只有从会话里添加的 TODO 才带工作区；手动 TODO 按设计是全局的。
- 单机单用户：多个窗口同时编辑时以最后一次写入为准，各窗口在可见时轮询刷新。
- 尚未在所有 DSH 主题/视口下做视觉验证；欢迎反馈和截图。

## 许可证

[MIT](LICENSE) © 2026 YEZIHANGISM

这是社区插件，不是 DeepSeek 官方项目。
