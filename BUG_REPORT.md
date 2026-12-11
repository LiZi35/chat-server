# chat-server 代码检查报告

> 检查日期:2026-09-05
> 检查范围:`src/` 全部源码、构建脚本、配置文件、依赖版本与 git 跟踪状态

## 总体评价

项目结构清晰,鉴权流程完整:JWT + httpOnly cookie、argon2 密码哈希、修改密码后旧 token 失效(`token_invalid_before`)、zod 入参校验、helmet、全局限流均已具备。`.env` 和 `data.db` 已正确加入 `.gitignore`,未泄露到仓库。

以下问题按严重程度排列。

---

## 🔴 较严重

### 1. 验证码可被暴力破解

- 位置:`src/routes/auth.ts:125`(注册)、`src/routes/auth.ts:295`(忘记密码)
- 问题:验证码比对失败后既不删除也不计数,5 分钟有效期内可无限次重试。6 位数字码共 90 万种组合,目前只有全局 IP 限流(100 次/15 分钟)在防护,攻击者更换 IP 即可绕过。
- 建议:校验失败时累计失败次数,超过 5 次即删除验证码,要求用户重新申请;顺带可考虑为登录接口增加针对单账户的防爆破措施。

### 2. Socket 事件校验失败时静默无响应

- 位置:`src/socket/index.ts:32-93`(`sendMessage` / `getAfterMessage` / `getBeforeMessage`)
- 问题:所有事件处理器在 zod 校验失败(如客户端传参类型错误)时不做任何处理,客户端将一直等待,没有任何错误反馈。
- 建议:校验失败时 emit 明确的错误消息,或改用 socket.io 的 ack 回调模式让客户端能拿到结果。

### 3. `getLatestMessageId` 返回值形状不一致

- 位置:`src/socket/index.ts:95-109`
- 问题:消息表非空时 emit 裸数字(如 `42`),空表时 emit `{ status: 200, LatestMessageId: 0 }` 对象,前端需要同时兼容两种形状。
- 建议:统一为一种返回形状(与前端配合确认后修改)。

---

## 🟡 中等

### 4. 数据库路径依赖当前工作目录

- 位置:`src/db/index.ts:3`
- 问题:`new Database('data.db')` 使用相对路径。若不在项目根目录启动服务(如 systemd 未设置 `WorkingDirectory`、手动在其他目录运行),会在错误位置静默新建空库,表现为"用户全部丢失、消息全部消失"。
- 建议:基于项目根目录解析绝对路径,或支持 `DB_PATH` 环境变量。

### 5. SMTP `secure: true` 写死

- 位置:`src/services/mail.ts:12`
- 问题:加密方式写死为隐式 TLS。若用户将 `MAIL_PORT` 配置为常见的 587(STARTTLS),发信会直接失败。
- 建议:根据端口自动判断(465 → `true`,587 → `false`),或新增 `MAIL_SECURE` 环境变量。

### 6. 邮箱枚举

- 位置:`src/routes/auth.ts:207-221`
- 问题:`/sendVerifyCode` 明确返回"用户已存在/用户不存在",攻击者可批量探测哪些邮箱已注册。
- 说明:属于安全与产品体验的权衡,至少应意识到该风险;可考虑统一响应话术。

### 7. Socket 消息完全不限流

- 位置:`src/socket/index.ts:30`
- 问题:express 层限流(100 次/15 分钟)不作用于 socket.io,已登录用户可用脚本高频刷消息刷屏。
- 建议:在 `sendMessage` 处理器内增加每用户简单节流(如每 500ms 一条)。

### 8. 注册时验证码提前删除

- 位置:`src/routes/auth.ts:133`
- 问题:验证码校验通过后立即删除,若后续 `argon2.hash` 或入库抛异常返回 500,验证码已被消费,用户需再等 1 分钟重新申请。
- 建议:移到用户创建成功之后再删除。

---

## 🟢 轻微 / 代码质量

### 9. `jwt.verify` 未显式指定算法

- 位置:`src/middleware/auth.ts:14`
- 建议:增加 `algorithms: ['HS256']`,避免算法混淆类风险。

### 10. 每次发邮件重新读模板 + 遗留调试日志

- 位置:`src/services/mail.ts:24-30`(调试 `console.log` 每次发信都会打印模板路径)、`src/services/mail.ts:31-38`(每次发信都读磁盘)
- 建议:模板启动时读取一次并缓存;删除调试日志。

### 11. `messageId` 缺 `.int()` 校验

- 位置:`src/schema/index.ts:45`
- 问题:`z.number().min(0)` 允许 `1.5` 等浮点数通过校验。
- 建议:补充 `.int()`。

### 12. 死代码

- `src/db/index.ts:30-32`:`getMessages` 预编译语句从未被使用。
- `src/routes/auth.ts:238-246`:IIFE 的 else 分支(`'验证邮箱'`)因 zod `z.enum` 限定而不可达。

### 13. 无优雅停机

- 位置:`src/app.ts:68-70`
- 问题:未处理 SIGTERM/SIGINT,不会调用 `db.close()`。WAL 模式下强杀一般可恢复,但建议补上优雅关闭。

### 14. cookie `secure` 依赖 TRUST_PROXY 配置正确

- 位置:`src/routes/auth.ts:78`、`src/routes/auth.ts:162`
- 问题:反向代理终止 TLS 但未配置 `TRUST_PROXY` 时,`req.secure` 为 `false`,cookie 不带 Secure 标志。`.env.example` 已有注释说明,属于配置陷阱,可在启动时检测并打印提醒。

---

## 已核实无问题的点

- git 未跟踪 `.env`、`data.db` 及 WAL 文件,无敏感信息泄露。
- 邮件模板(`src/template/mail_code.html`)每个占位符只出现一次,`String.replace` 首次替换语义够用;占位符替换值均来自白名单/数字,无注入风险。
- `cookie@1.1.1` 的 `parseCookie` API 用法正确(`node_modules` 内已确认导出存在)。
- 注册/登录对同一邮箱的并发竞争在 better-sqlite3 单线程同步模型下不成立。
- 消息表的 `messageId` 为主键自增,分页查询有索引支撑。
- Express 5 下 async 路由抛错会进入统一错误中间件,不会挂起请求。

## 建议修复顺序

1. 验证码防暴力破解(问题 1)
2. Socket 错误反馈与返回形状统一(问题 2、3)
3. 数据库绝对路径(问题 4)
4. 邮件服务修正与节流(问题 5、7、10)
5. 其余硬化项与代码清理(问题 6、8、9、11-14)
