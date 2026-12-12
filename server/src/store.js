import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const localStorePath = path.join(projectRoot, 'data/gallery.json')
const localUsersPath = path.join(projectRoot, 'data/users.json')
const photoSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 90 },
  location: { type: String, required: true, trim: true, maxlength: 90 },
  category: { type: String, required: true, enum: ['Nature', 'Animals', 'Travel', 'People', 'Places'] },
  imageUrl: { type: String, required: true },
  imagePath: { type: String, default: '' },
}, { timestamps: true })
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  favorites: { type: [String], default: [] },
}, { timestamps: true })
const Photo = mongoose.models.Photo || mongoose.model('Photo', photoSchema)
const User = mongoose.models.GalleryUser || mongoose.model('GalleryUser', userSchema)
let useMongo = false
let localWrite = Promise.resolve()
let localUserWrite = Promise.resolve()

const starterPhotos = [
  { title: 'The quiet between peaks', location: 'Swiss Alps', category: 'Nature', imageUrl: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1100&q=85' },
  { title: 'A slower kind of blue', location: 'North Shore', category: 'Places', imageUrl: 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1100&q=85' },
  { title: 'Where the day begins', location: 'Dolomites, Italy', category: 'Nature', imageUrl: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1100&q=85' },
  { title: 'A little room for wonder', location: 'The countryside', category: 'Places', imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1100&q=85' },
  { title: 'After the rain', location: 'Pacific Northwest', category: 'Nature', imageUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1100&q=85' },
  { title: 'In good company', location: 'Sunday afternoon', category: 'People', imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1100&q=85' },
  { title: 'The last warm light', location: 'Alpine foothills', category: 'Nature', imageUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1100&q=85' },
  { title: 'A place to return to', location: 'On the road', category: 'Places', imageUrl: 'https://images.unsplash.com/photo-1490730141103-6cac27aaab94?auto=format&fit=crop&w=1100&q=85' },
  { title: 'Eyes in the tall grass', location: 'Maasai Mara, Kenya', category: 'Animals', imageUrl: 'https://images.unsplash.com/photo-1549366021-9f761d450615?auto=format&fit=crop&w=1100&q=85' },
  { title: 'A curious visitor', location: 'South Africa', category: 'Animals', imageUrl: 'https://images.unsplash.com/photo-1535338454770-8be927b5a00b?auto=format&fit=crop&w=1100&q=85' },
  { title: 'The long way around', location: 'Kyoto, Japan', category: 'Travel', imageUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1100&q=85' },
  { title: 'A city after the rain', location: 'Lisbon, Portugal', category: 'Travel', imageUrl: 'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1100&q=85' },
]
const legacyStarterTitles = new Set(starterPhotos.slice(0, 8).map((photo) => photo.title))

async function readLocalPhotos() {
  try {
    return JSON.parse(await readFile(localStorePath, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    const photos = starterPhotos.map((photo) => ({ ...photo, _id: randomUUID(), imagePath: '' }))
    await writeLocalPhotos(photos)
    return photos
  }
}

async function writeLocalPhotos(photos) {
  localWrite = localWrite.then(async () => {
    await mkdir(path.dirname(localStorePath), { recursive: true })
    const temporaryPath = `${localStorePath}.tmp`
    await writeFile(temporaryPath, JSON.stringify(photos, null, 2))
    await rename(temporaryPath, localStorePath)
  })
  await localWrite
}

async function readLocalUsers() {
  try {
    await localUserWrite
    return JSON.parse(await readFile(localUsersPath, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return []
  }
}

function updateLocalUsers(update) {
  const operation = localUserWrite.then(async () => {
    let users
    try {
      users = JSON.parse(await readFile(localUsersPath, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      users = []
    }
    const result = await update(users)
    await mkdir(path.dirname(localUsersPath), { recursive: true })
    const temporaryPath = `${localUsersPath}.tmp`
    await writeFile(temporaryPath, JSON.stringify(users, null, 2))
    await rename(temporaryPath, localUsersPath)
    return result
  })
  localUserWrite = operation.catch(() => {})
  return operation
}

function normalizePhoto(photo) {
  return { ...photo, _id: String(photo._id) }
}

function normalizeUser(user) {
  return { email: user.email, passwordHash: user.passwordHash, favorites: user.favorites || [] }
}

export async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    await readLocalPhotos()
    console.info('Gallery metadata is using the local JSON store.')
    return
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 3000 })
    useMongo = true
  } catch (error) {
    await readLocalPhotos()
    console.warn(`MongoDB is unavailable; using the local JSON store. ${error.message}`)
    return
  }

  const existingPhotos = await Photo.find({}, { title: 1, _id: 0 }).lean()
  const existingTitles = new Set(existingPhotos.map((photo) => photo.title))
  const isLegacyStarterCollection = existingPhotos.length === legacyStarterTitles.size
    && [...legacyStarterTitles].every((title) => existingTitles.has(title))
  if (isLegacyStarterCollection) await Photo.insertMany(starterPhotos.slice(8))
  console.info('Gallery metadata is connected to MongoDB.')
}

export async function listPhotos() {
  if (useMongo) {
    const photos = await Photo.find().sort({ createdAt: -1 }).lean()
    return photos.map(normalizePhoto)
  }
  return (await readLocalPhotos()).reverse()
}

export async function addPhoto(photo) {
  if (useMongo) return normalizePhoto(await Photo.create(photo))
  const photos = await readLocalPhotos()
  const created = { ...photo, _id: randomUUID(), createdAt: new Date().toISOString() }
  photos.push(created)
  await writeLocalPhotos(photos)
  return created
}

export async function removePhoto(id) {
  if (useMongo) {
    if (!mongoose.isValidObjectId(id)) return null
    const deleted = await Photo.findByIdAndDelete(id).lean()
    return deleted ? normalizePhoto(deleted) : null
  }
  const photos = await readLocalPhotos()
  const index = photos.findIndex((photo) => photo._id === id)
  if (index < 0) return null
  const [deleted] = photos.splice(index, 1)
  await writeLocalPhotos(photos)
  return deleted
}

export async function findUserByEmail(email) {
  if (useMongo) {
    const user = await User.findOne({ email }).lean()
    return user ? normalizeUser(user) : null
  }
  const users = await readLocalUsers()
  const user = users.find((item) => item.email === email)
  return user ? normalizeUser(user) : null
}

export async function createUser(user) {
  if (useMongo) return normalizeUser(await User.create(user))
  return updateLocalUsers((users) => {
    if (users.some((item) => item.email === user.email)) {
      const error = new Error('An account with this email already exists.')
      error.code = 'ACCOUNT_EXISTS'
      throw error
    }
    users.push({ ...user, favorites: [] })
    return normalizeUser(users[users.length - 1])
  })
}

export async function updateUserFavorite(email, photoId, favorite) {
  if (useMongo) {
    const update = favorite ? { $addToSet: { favorites: photoId } } : { $pull: { favorites: photoId } }
    const user = await User.findOneAndUpdate({ email }, update, { new: true }).lean()
    return user ? user.favorites : null
  }
  return updateLocalUsers((users) => {
    const user = users.find((item) => item.email === email)
    if (!user) return null
    user.favorites = user.favorites || []
    if (favorite && !user.favorites.includes(photoId)) user.favorites.push(photoId)
    if (!favorite) user.favorites = user.favorites.filter((id) => id !== photoId)
    return [...user.favorites]
  })
}
