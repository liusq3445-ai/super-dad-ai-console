// 真实后端与 Postgres 连接配置（可用环境变量覆盖）
// 环境变量来源：项目根目录 .env（见 .env.example，已被 .gitignore 忽略）
import './load-env.mjs'

export const REAL_API = (process.env.REAL_API || 'http://127.0.0.1:8001').replace(/\/$/, '')

export const REAL_DB = {
  host: process.env.REAL_DB_HOST || '127.0.0.1',
  port: Number(process.env.REAL_DB_PORT || 5432),
  database: process.env.REAL_DB_NAME || 'superdad',
  user: process.env.REAL_DB_USER || 'insurance',
  // 不提供明文默认密码：未配置时 pg 会认证失败，这里给出明确提示
  password: process.env.REAL_DB_PASSWORD || '',
}

if (!REAL_DB.password) {
  console.warn(
    '[super-dad-ai-console] 缺少 REAL_DB_PASSWORD：请复制 .env.example 为 .env 并填写数据库密码' +
      `（当前连接 ${REAL_DB.host}:${REAL_DB.port}/${REAL_DB.database}）`,
  )
}

// 家长端演示账号（真实后端 seed 自动创建的 demo 用户：demo / demo123）
export const DEMO_USER = process.env.DEMO_USER || 'demo'
export const DEMO_PASS = process.env.DEMO_PASS || 'demo123'
