# 智能合约说明

源码为 [CreatorProof.vy](../contracts/CreatorProof.vy)，编译目标 Vyper 0.4.3 / Cancun。没有管理员修改历史、删除作品或转移作者的入口。

| 函数 | 行为 |
| --- | --- |
| `register_work(bytes32 content_hash)` | 检查非空和全局唯一，分配从 1 开始的 ID，由调用者创建 V1 |
| `update_version(uint256 work_id, bytes32 new_hash)` | 检查作品、作者和新指纹，向版本序列追加一条记录 |
| `verify_work(bytes32 content_hash)` | 返回 `(work_id, version_number)`。未命中返回 `(0, 0)` |
| `get_work(uint256 work_id)` | 返回作者、当前版本和最新内容 Hash |
| `get_version(uint256 work_id, uint256 version_number)` | 返回内容 Hash、前序 Hash、区块时间。V1 前序 Hash 为 32 字节全零 |
| `work_count()` | 返回本合约累计登记作品数 |

`VersionRecorded` 记录创建与更新，索引字段为作品 ID、作者地址与内容 Hash。版本号、前序 Hash 和区块时间随事件写出。交易 Hash 与区块号由 RPC 日志及回执提供。

三张映射分别保存作品、作品下的各版记录、指纹到作品和版本的定位。每次登记或追加只写固定数量的字段。查询从键直接定位，随历史增长无需在合约遍历。更新选择严格递增的版本号。合约调用发生回退时，版本、计数和 Hash 索引都保留原状态。

全局唯一意味着一份完全相同的文件字节在该合约只能登记一次。抢先提交已知指纹的地址能占用该指纹的登记位置。系统可提供登记顺序和内容匹配证据，现实所有权、创作资格和内容授权需独立验证。
