# Stillroom Photo Gallery

A complete MERN photo gallery with a responsive public archive, member accounts and saved photographs, admin sign-in, image uploads, and photo management.

## Start locally

Requirements: Node.js 20 or newer. MongoDB and Docker are optional.

```powershell
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The API starts on port 5000. The first run creates a starter collection in `data/gallery.json`; uploaded images are stored in `server/uploads/` and remain on disk between restarts.

Local studio sign-in:

- Email: `admin@stillroom.local`
- Password: `Stillroom2026!`

Visitors can create a member account from **Sign in → Member → New here? Create an account**. Members can save photographs and filter the collection to their saved images. Accounts and favorites are stored in MongoDB when configured, or in `data/users.json` when using the local store. Passwords are stored as bcrypt hashes.

The public site includes Home, Gallery, and Favorites pages with searchable category filters for Nature, Animals, Travel, People, and Places. Favorites are saved to a member account and are available from the Favorites page after signing in.

## MongoDB

Without a MongoDB URI, the app uses the persistent local JSON metadata store so it works immediately. To use MongoDB instead, copy `.env.example` to `.env`, set `MONGODB_URI`, then restart the app. You can use the included `docker-compose.yml` with Docker, or provide an existing MongoDB connection string. If the configured database cannot be reached at startup, the app logs a warning and keeps working with the local store.

## Production notes

Set `NODE_ENV=production`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET`, `MONGODB_URI`, and `CLIENT_ORIGIN` in the deployment environment. Production startup intentionally fails if the admin credentials or JWT secret are missing. Use HTTPS and persistent storage for `server/uploads/`; back up that directory along with the MongoDB database (or `data/gallery.json` and `data/users.json` when using local mode). Route `/api` and `/uploads` to the Express server on the same origin as the built Vite app.

Available commands:

- `npm run dev` starts the API and frontend together.
- `npm run build` builds the frontend.
- `npm start` starts the API for production.
