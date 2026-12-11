import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'production') {
    throw new Error('缺少运行环境变量，请使用pnpm run dev/start运行')
}

if (
    !process.env.PORT ||
    !process.env.JWT_SECRET ||
    !process.env.CORS_ORIGIN ||
    !process.env.MAIL_HOST ||
    !process.env.MAIL_PORT ||
    !process.env.MAIL_USER ||
    !process.env.MAIL_PASS ||
    (process.env.MAIL_SECURE !== 'true' && process.env.MAIL_SECURE !== 'false')
) {
    throw new Error('.env缺少配置')
}

export const RUN_ENV = process.env.NODE_ENV

export const PORT = Number(process.env.PORT)
export const SECRET = process.env.JWT_SECRET
export const CORS_ORIGIN = process.env.CORS_ORIGIN
export const TRUST_PROXY = Number(process.env.TRUST_PROXY || 0)
export const DB_PATH =
    process.env.DB_PATH ||
    path.join(path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))), 'data.db')

export const MAIL_SENDER = process.env.MAIL_SENDER || 'simple-chatroom'

export const MAIL_HOST = process.env.MAIL_HOST
export const MAIL_PORT = Number(process.env.MAIL_PORT)
export const MAIL_USER = process.env.MAIL_USER
export const MAIL_PASS = process.env.MAIL_PASS
export const MAIL_SECURE = process.env.MAIL_SECURE === 'true'

export const AVATAR_DIR =
    process.env.AVATAR_DIR ||
    path.join(
        path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))),
        'storage/',
        'avatar/'
    )
