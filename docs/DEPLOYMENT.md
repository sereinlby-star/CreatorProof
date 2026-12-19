# 本地部署说明

## 一键启动

环境需要 Node.js 22.12+、Python 3.12 和 uv。进入项目目录，执行：

```sh
npm ci
uv sync --locked
npm start
```

打开 [本地工作台](http://127.0.0.1:5173/)。运行窗口保留打开。启动脚本占用两个本机端口，Hardhat RPC 在 8545，Vite 在 5173。退出后链状态随 Hardhat 进程结束。编译产物生成于 `artifacts/`，实际部署文件生成于 `frontend/public/chain/deployment.json`。

## 分步运行

```sh
npm run compile
npm run chain
```

保持链窗口运行，在另一个窗口进入同一目录：

```sh
npm run deploy
npm run dev
```

重新部署会创建独立的登记实例。更新合约源码时需重新编译和部署，再刷新浏览器。运行 `npm run build` 可生成 `frontend/dist/`，前端部署仍需要生成的链配置及同一台机器上的本地 RPC。静态服务使用 SPA 路由回退。

## MetaMask

在装有 MetaMask 的浏览器打开应用，在右上角选择 **连接钱包 → MetaMask**。扩展会提示连接账户，以及添加或切换网络。也可提前手动添加以下网络：

| 字段 | 值 |
| --- | --- |
| 网络名称 | CreatorProof Local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | 31337 |
| 货币符号 | ETH |

使用测试专用钱包。可以通过本地 Hardhat RPC 给 MetaMask 的测试账户地址转少量测试 ETH。运行下列命令时，用实际测试地址替换 `0xYOUR_TEST_ADDRESS`：

```sh
node --input-type=module -e "import {JsonRpcProvider, parseEther} from 'ethers'; const provider=new JsonRpcProvider('http://127.0.0.1:8545'); const from=await provider.getSigner(0); const receipt=await (await from.sendTransaction({to:process.argv[1],value:parseEther('1')})).wait(); console.log(receipt.hash); provider.destroy()" 0xYOUR_TEST_ADDRESS
```

也可在隔离的测试钱包中使用 Hardhat 控制台给出的模拟账户，顺序 0、1、2 对应 Alice、Bob、Charlie。比赛现场优先使用网页内置模拟账户，三个账户均有测试余额。MetaMask 自行保管钱包密钥，网页只请求地址和签名操作。

## 定位问题

| 现象 | 操作 |
| --- | --- |
| 启动报端口已占用 | 关闭同一项目既有的启动窗口，或继续使用已运行的项目 |
| 显示 NOT CONNECTED | 检查 Hardhat 与前端进程，重新部署后点击重试 |
| MetaMask 看到不同实例 | 核对扩展里的 RPC、Chain ID 和本地进程，清理过期测试网络配置后切回 |
| MetaMask 无测试 ETH | 通过上面的本地转账补充测试账户资金 |
| 下载慢或 Chromium 未安装 | 依赖先准备，E2E 可按测试报告使用本机 Edge |
| Bob 更新失败 | 内置账户的回执状态为 0。MetaMask 可在估算阶段报告回退，具体以钱包和链上回执为准 |

参考 [Vyper 编译文档](https://docs.vyperlang.org/en/latest/compiling-a-contract.html)、[ethers v6 接入说明](https://docs.ethers.org/v6/getting-started/)、[MetaMask 添加网络接口](https://docs.metamask.com/metamask-connect/evm/reference/json-rpc-api/wallet_addEthereumChain/)。
