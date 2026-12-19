# 测试报告

## 实跑结果

2026-12-19，Windows，Node.js 24.6.0，Python 3.12.4，Vyper 0.4.3，Titanoboa 0.2.8，pytest 8.4.2，Hardhat 3.1.9，Playwright 1.66.1，Edge 131。

| 命令 | 实跑结果 |
| --- | --- |
| `npm run compile` | Vyper 0.4.3 生成 ABI、部署字节码与运行字节码 |
| `npm run test:contract` | 15 项通过 |
| `npm run build` | TypeScript 检查与 Vite 构建成功 |
| `npm run test:e2e -- --reporter=list,json` | 4 项通过，无跳过 |

另外从 ZIP 解压至独立目录，执行 `npm ci --prefer-offline --no-audit`、`uv sync --locked`，再运行 `npm run test:e2e`。Playwright 自行编译、启动本地链和前端，4 项再次通过。

## 合约覆盖

Alice 登记事件与作品计数、读取作品、作者更新、Bob 更新拒绝及状态保护、重复登记拒绝、跨作品重复更新拒绝、非法作品 ID、非法版本号、旧版仍可读取、未登记索引返回值、三版前序关联、零 Hash 拒绝、历史指纹唯一性。部分场景使用 pytest 参数化，合计 15 项。

## 浏览器覆盖

| 测试 | 已验证 |
| --- | --- |
| 视频存证流程 | 浏览器对两段真实 MP4 计算 SHA-256，与 Node SHA-256 对照。Alice 发真实登记与更新交易；Bob 更新在同链以状态 0 回退；V2 与原指纹关联，V1 可验；未登记样本未命中 |
| RPC 故障 | 注入一条 `eth_call` 错误，只用于验证错误分支。界面显示原始 RPC 消息并保持未找到结果为空 |
| 注入式钱包接口 | 从其他网络连接，处理 4902 并添加本地网络，登记交易由真实 Hardhat 执行。随后切离本地网络，界面清除当前钱包。自动化用例用标记为测试的 EIP-1193 provider 驱动 |
| 离线及移动端 | 部署请求故障正确显示 NOT CONNECTED，数量显示横线，恢复后重新读取；390 px 下总览和表单无横向滚动 |

第一次浏览器运行发现 Hardhat 的 `eth_call` 会隐藏 Vyper 的回退数据、连接按钮的测试定位过宽、移动端隐藏文件输入造成 27 px 溢出。修复后从实际失败交易的执行追踪解析回退正文，缩小测试定位范围，隐藏原生文件控件并保留可操作的上传按钮。复跑四项通过。

另在 Chrome for Testing 的隔离配置中加载官方 MetaMask 13.61.1，确认实际扩展注入了 provider，应用能打开扩展欢迎页，在授权前仍显示未连接。实际扩展停在首次账户设置，未继续签名。现场账户授权与签名的操作路径见[部署说明](DEPLOYMENT.md)。

## 回执和截图

作品 #1 的三个本地回执依次为 `1`、`1`、`0`。拒绝原因 `only original author`，此后 `get_work(1)` 仍返回 V2。三个交易的 Hash、地址、文件指纹与状态保存在 [实跑回执记录](evidence/live-receipts.json)。测试使用 Hardhat 快照，结束后恢复链状态，这批 Hash 可用作测试记录，重新演示会生成当前链上的回执。

[登记后的总览](evidence/dashboard.png) · [V1 与 V2 时间线](evidence/history.png) · [移动端总览](evidence/mobile.png)

## 本机复跑

端口 8545、5173 空闲时运行：

```sh
npm ci
uv sync --locked
npm run test:contract
npm run build
npx playwright install chromium
npm run test:e2e
```

若已运行本项目的 `npm start`，可复用现有实例。使用复用选项时，请对干净的演示部署运行测试，避免样本指纹此前已经登记。复用期间不要手动发送交易，测试恢复快照也会回滚同期的手动交易。

```powershell
$env:CREATORPROOF_REUSE_LOCAL = '1'
$env:CREATORPROOF_BROWSER = 'msedge'
npm run test:e2e
```

未安装 Edge 时省略 `CREATORPROOF_BROWSER`，Playwright 将使用已安装的 Chromium。测试与运行步骤均针对本地模拟链。
