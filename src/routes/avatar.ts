import { Router } from 'express'
import multer from 'multer'
import { fileTypeFromBuffer } from 'file-type'
import sharp from 'sharp'
import { v4 as uuidv4 } from 'uuid'
import type { Request } from 'express'
import type { FileFilterCallback } from 'multer'
import { AVATAR_DIR } from '../config/env.js'
import path from 'node:path'
import fs from 'node:fs/promises'
import { findUser, findUserById, setAvatarId } from '../db/index.js'
import { verifyUser } from '../middleware/auth.js'
import type { User } from '../types/index.js'

const avatarRouter: ReturnType<typeof Router> = Router()

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
const fileFilter = async (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true)
    } else {
        cb(new Error('只允许上传 JPG、PNG 或 WebP 文件'))
    }
}

const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
    },
})

avatarRouter.post('/setAvater', upload.single('avatar'), async (req, res) => {
    const userInfo = verifyUser(req.cookies.token)
    if (!userInfo.verified) {
        return res.status(400).json({
            code: 400,
            message: '未认证',
        })
    }
    if (!req.file) {
        return res.status(400).json({
            code: 400,
            message: '未上传文件',
        })
    }
    const inputBuff = req.file.buffer
    if (!Buffer.isBuffer(inputBuff) || inputBuff.length === 0) {
        return res.status(400).json({
            code: 400,
            message: '文件格式异常',
        })
    }
    const result = await fileTypeFromBuffer(inputBuff)
    if (!result) {
        return res.status(400).json({
            code: 400,
            message: '文件格式异常',
        })
    }
    if (!allowedTypes.includes(result.mime)) {
        return res.status(400).json({
            code: 400,
            message: '只允许上传 JPG、PNG 或 WebP 文件',
        })
    }
    const metadata = await sharp(inputBuff, { failOn: 'error', limitInputPixels: true }).metadata()
    if (metadata.width < 64 || metadata.height < 64) {
        return res.status(400).json({
            code: 400,
            message: '文件像素过小',
        })
    }
    if (metadata.width * metadata.height > 25000000) {
        return res.status(400).json({
            code: 400,
            message: '文件像素过大',
        })
    }
    const outputBuffer = await sharp(inputBuff, { failOn: 'error', limitInputPixels: true })
        .rotate()
        .resize(512, 512, {
            fit: 'cover',
            position: 'centre',
        })
        .webp({ quality: 85 })
        .toBuffer()
    const id = uuidv4()
    const filename = `${id}.webp`
    const filePath = path.join(AVATAR_DIR, filename)
    setAvatarId.run(id, userInfo.user.email)
    await fs.writeFile(filePath, outputBuffer, { flag: 'wx' })
    return res.status(200).json({
        code: 200,
        message: '上传成功',
        path: `/avatar/${id}.webp`,
    })
})

avatarRouter.get('/avatar/:id', async (req, res) => {
    const userInfo = verifyUser(req.cookies.token)
    if (!userInfo.verified) {
        return res.status(400).json({
            code: 400,
            message: '未认证',
        })
    }
    const targetUser = findUserById.get(req.params.id) as User | undefined

    if (!targetUser) {
        return res.status(404).json({
            code: 404,
            message: '找不到用户或头像',
        })
    }
    if (!targetUser.avatarId) {
        return res.status(404).json({
            code: 404,
            message: '找不到用户或头像',
        })
    }
    const filePath = AVATAR_DIR + targetUser.avatarId + '.webp'
    res.sendFile(filePath)
})

export default avatarRouter
