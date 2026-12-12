import { randomUUID } from 'node:crypto'
import { mkdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import { addPhoto, connectDatabase, createUser, findUserByEmail, listPhotos, removePhoto, updateUserFavorite } from './store.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
dotenv.config({ path: path.join(projectRoot, '.env') })

const app = express()
const port = Number(process.env.PORT || 5000)
const production = process.env.NODE_ENV === 'production'
const uploadDirectory = path.join(projectRoot, 'server/uploads')
const allowedCategories = new Set(['Nature', 'Animals', 'Travel', 'People', 'Places'])
const adminEmail = process.env.ADMIN_EMAIL || 'admin@stillroom.local'
const adminPassword = process.env.ADMIN_PASSWORD || 'Stillroom2026!'
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-before-deploying'
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
const adminPasswordHash = await bcrypt.hash(adminPassword, 10)

if (production && (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || !process.env.JWT_SECRET)) {
  throw new Error('Production requires ADMIN_EMAIL, ADMIN_PASSWORD, and JWT_SECRET in the environment.')
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, uploadDirectory),
    filename: (_request, file, callback) => callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
    callback(allowedTypes.has(file.mimetype) ? null : new Error('Upload a JPG, PNG, WEBP, GIF, or AVIF image.'), allowedTypes.has(file.mimetype))
  },
})

const cookieOptions = {
  httpOnly: true,
  secure: production,
  sameSite: 'lax',
  path: '/',
}

function authenticate(request, response, next) {
  const token = request.cookies.gallery_session
  if (!token) return response.status(401).json({ message: 'Please sign in to continue.' })
  try {
    request.auth = jwt.verify(token, jwtSecret)
    if (!['admin', 'user'].includes(request.auth.role) || typeof request.auth.email !== 'string') {
      return response.status(401).json({ message: 'Your session is invalid. Please sign in again.' })
    }
    return next()
  } catch {
    return response.status(401).json({ message: 'Your session has expired. Please sign in again.' })
  }
}

function requireAdmin(request, response, next) {
  return authenticate(request, response, () => {
    if (request.auth.role !== 'admin') return response.status(403).json({ message: 'Studio admin access is required.' })
    return next()
  })
}

function requireUser(request, response, next) {
  return authenticate(request, response, () => {
    if (request.auth.role !== 'user') return response.status(403).json({ message: 'A member account is required.' })
    return next()
  })
}

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      upgradeInsecureRequests: production ? [] : null,
    },
  },
}))
app.use(cors({ origin: clientOrigin, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/uploads', express.static(uploadDirectory, { maxAge: production ? '7d' : 0, immutable: production }))
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }))
app.use('/api/auth/user', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }))

app.get('/api/health', (_request, response) => response.json({ status: 'ok' }))
app.get('/api/photos', async (_request, response, next) => {
  try {
    response.json(await listPhotos())
  } catch (error) {
    next(error)
  }
})

app.post('/api/auth/login', async (request, response, next) => {
  const email = String(request.body?.email || '').trim().toLowerCase()
  const password = String(request.body?.password || '')
  const emailMatches = email === adminEmail.toLowerCase()
  try {
    const passwordMatches = await bcrypt.compare(password, adminPasswordHash)
    if (!emailMatches || !passwordMatches) return response.status(401).json({ message: 'Email or password is not correct.' })
    const user = { email: adminEmail, role: 'admin' }
    const token = jwt.sign({ sub: 'studio-admin', ...user }, jwtSecret, { expiresIn: '1d' })
    response.cookie('gallery_session', token, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 })
    return response.json({ user })
  } catch (error) {
    return next(error)
  }
})

app.post('/api/auth/user/register', async (request, response, next) => {
  const email = String(request.body?.email || '').trim().toLowerCase()
  const password = String(request.body?.password || '')
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ message: 'Enter a valid email address.' })
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return response.status(400).json({ message: 'Password must be at least 8 characters and no more than 72 bytes.' })
  }
  if (email === adminEmail.toLowerCase()) {
    return response.status(409).json({ message: 'This email is reserved for the studio admin.' })
  }
  try {
    const passwordHash = await bcrypt.hash(password, 10)
    await createUser({ email, passwordHash })
    const user = { email, role: 'user' }
    const token = jwt.sign({ sub: email, ...user }, jwtSecret, { expiresIn: '1d' })
    response.cookie('gallery_session', token, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 })
    return response.status(201).json({ user })
  } catch (error) {
    if (error.code === 'ACCOUNT_EXISTS' || error.code === 11000) {
      return response.status(409).json({ message: 'An account with this email already exists.' })
    }
    return next(error)
  }
})

app.post('/api/auth/user/login', async (request, response, next) => {
  const email = String(request.body?.email || '').trim().toLowerCase()
  const password = String(request.body?.password || '')
  try {
    const account = await findUserByEmail(email)
    const passwordMatches = account ? await bcrypt.compare(password, account.passwordHash) : false
    if (!account || !passwordMatches) return response.status(401).json({ message: 'Email or password is not correct.' })
    const user = { email: account.email, role: 'user' }
    const token = jwt.sign({ sub: email, ...user }, jwtSecret, { expiresIn: '1d' })
    response.cookie('gallery_session', token, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 })
    return response.json({ user })
  } catch (error) {
    return next(error)
  }
})

app.get('/api/auth/me', (request, response) => {
  const token = request.cookies.gallery_session
  if (!token) return response.json({ user: null })
  try {
    const user = jwt.verify(token, jwtSecret)
    if (!['admin', 'user'].includes(user.role) || typeof user.email !== 'string') {
      response.clearCookie('gallery_session', cookieOptions)
      return response.json({ user: null })
    }
    return response.json({ user: { email: user.email, role: user.role } })
  } catch {
    response.clearCookie('gallery_session', cookieOptions)
    return response.json({ user: null })
  }
})

app.post('/api/auth/logout', (_request, response) => {
  response.clearCookie('gallery_session', cookieOptions)
  response.status(204).end()
})

app.get('/api/favorites', requireUser, async (request, response, next) => {
  try {
    const account = await findUserByEmail(request.auth.email)
    if (!account) return response.status(401).json({ message: 'This account is no longer available. Please sign in again.' })
    return response.json({ favorites: account.favorites })
  } catch (error) {
    return next(error)
  }
})

app.put('/api/favorites/:photoId', requireUser, async (request, response, next) => {
  try {
    const exists = (await listPhotos()).some((photo) => photo._id === request.params.photoId)
    if (!exists) return response.status(404).json({ message: 'Photograph not found.' })
    const favorites = await updateUserFavorite(request.auth.email, request.params.photoId, true)
    if (!favorites) return response.status(401).json({ message: 'This account is no longer available. Please sign in again.' })
    return response.json({ favorites })
  } catch (error) {
    return next(error)
  }
})

app.delete('/api/favorites/:photoId', requireUser, async (request, response, next) => {
  try {
    const favorites = await updateUserFavorite(request.auth.email, request.params.photoId, false)
    if (!favorites) return response.status(401).json({ message: 'This account is no longer available. Please sign in again.' })
    return response.json({ favorites })
  } catch (error) {
    return next(error)
  }
})

app.post('/api/photos', requireAdmin, upload.single('image'), async (request, response, next) => {
  const title = String(request.body?.title || '').trim()
  const location = String(request.body?.location || '').trim()
  const category = String(request.body?.category || '')
  if (!request.file) return response.status(400).json({ message: 'Choose a photograph to upload.' })
  if (!title || !location || title.length > 90 || location.length > 90 || !allowedCategories.has(category)) {
    await unlink(request.file.path).catch(() => {})
    return response.status(400).json({ message: 'Enter a title, location, and valid collection.' })
  }

  try {
    const photo = await addPhoto({
      title,
      location,
      category,
      imageUrl: `/uploads/${request.file.filename}`,
      imagePath: request.file.filename,
    })
    return response.status(201).json(photo)
  } catch (error) {
    await unlink(request.file.path).catch(() => {})
    return next(error)
  }
})

app.delete('/api/photos/:id', requireAdmin, async (request, response, next) => {
  try {
    const photo = await removePhoto(request.params.id)
    if (!photo) return response.status(404).json({ message: 'Photograph not found.' })
    if (photo.imagePath) {
      const imagePath = path.resolve(uploadDirectory, path.basename(photo.imagePath))
      await unlink(imagePath).catch((error) => {
        if (error.code !== 'ENOENT') throw error
      })
    }
    return response.status(204).end()
  } catch (error) {
    return next(error)
  }
})

if (production) {
  const clientDirectory = path.join(projectRoot, 'client/dist')
  app.use(express.static(clientDirectory))
  app.get('*', (_request, response) => response.sendFile(path.join(clientDirectory, 'index.html')))
}

app.use((error, _request, response, _next) => {
  if (response.headersSent) return
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return response.status(413).json({ message: 'Images must be 15 MB or smaller.' })
  }
  const status = error.message.startsWith('Upload a ') ? 400 : 500
  if (status === 500) console.error(error)
  return response.status(status).json({ message: status === 400 ? error.message : 'Something went wrong. Please try again.' })
})

await mkdir(uploadDirectory, { recursive: true })
await connectDatabase()
app.listen(port, () => console.info(`Stillroom API is ready at http://localhost:${port}`))
