# CreatorProof

**Digital Provenance for the AI Era.** 为每一份数字作品建立可验证的链上履历。

CreatorProof 面向视频、图像、音频、文字和设计等数字创作者。它在浏览器计算文件 SHA-256，由 Vyper 合约记录登记地址、版本号、前序指纹与区块时间。链上记录提供地址、时间和指纹之间的证据。现实创作者身份和版权归属仍需要独立证据。

## 在本机运行

需要 Node.js 22.12+（建议 22 或 24 LTS）、Python 3.12 和 uv。打开终端进入本目录，执行：

```sh
npm ci
uv sync --locked
npm start
```

打开 [CreatorProof 本地工作台](http://127.0.0.1:5173/)。右上角连接钱包后选择 **Alice**，可以立即使用 Hardhat 的有余额模拟账户。也可连接 MetaMask 扩展，在钱包里确认本地链交易。端口、网络参数和账户资金准备见[部署说明](docs/DEPLOYMENT.md)。

`npm start` 编译合约、启动 loopback RPC、部署并核验合约，再启动 Vite。页面标记为 **DEMO · 本地链**；连接失败显示 **NOT CONNECTED**。停止一体化进程会结束这条内存链。浏览器保存的名称等元数据按部署隔离。

## 操作和数据范围

| 入口 | 行为 |
| --- | --- |
| 总览 | 读取合约作品数、链上登记和更新事件，可点击记录进入作品 |
| 登记作品 | 选本地文件计算指纹，用当前账户发送 V1 登记交易 |
| 作品详情 | 查看地址、最新 Hash、版本和确认状态，可重新选择文件并提交新版本 |
| 版本历史 | 展示每版的内容 Hash、前序 Hash、区块时间与可用交易日志，支持按版本号定位 |
| 验证作品 | 用文件字节找精确版本，分别显示已匹配、未找到和查询失败 |

原始文件字节留在浏览器，单文件上限为 256 MiB。上传区实际只选择本地文件。作品名称、类型、简介及用户自填创作来源声明保存在当前浏览器。链上参数是指纹以及更新时的作品 ID。查询和交易通过本机 JSON-RPC 完成。

## 验证

```sh
npm run test:contract
npm run build
npx playwright install chromium
npm run test:e2e
```

默认浏览器测试自行启动一条本地链，需要 8545 和 5173 空闲。若已运行一体化进程，或使用本机 Edge，请按[测试报告](docs/TEST_REPORT.md)设置环境变量。测试通过模拟链执行真实 EVM 调用，测试后恢复快照。

## 比赛资料

| 文件 | 内容 |
| --- | --- |
| [部署说明](docs/DEPLOYMENT.md) | 一键启动、分步部署、MetaMask 网络配置 |
| [技术架构](docs/ARCHITECTURE.md) | 数据流、存储边界、页面和异常分支 |
| [智能合约说明](docs/CONTRACT.md) | 接口、状态、权限和复杂度 |
| [测试报告](docs/TEST_REPORT.md) | 实跑结果、覆盖范围、回执证据 |
| [演示操作手册](docs/DEMO.md) | Alice、Bob、Charlie 与三个样本文件 |
| [5 分钟路演讲稿](docs/PITCH.md) | 投影操作、关键代码和问答 |
| [创新点说明](docs/INNOVATION.md) | 文件级匹配、版本溯源和 AI 来源声明 |
| [团队分工建议](docs/TEAM.md) | 4–6 人职责、交叉核验和提交检查 |

合约源码在 `contracts/CreatorProof.vy`，浏览器代码在 `frontend/`，自动化测试在 `tests/`，原创演示素材在 `demo/`。Node 和 Python 依赖分别由 `package-lock.json` 和 `uv.lock` 锁定。实现使用标准库和官方接口，Workshop 用作活动参考。AI 协助编写实现、测试和文档，并实际运行编译与测试。现场提交时补充队名、成员分工和实际提交的 commit。
