import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Camera, Check, ChevronDown, Heart, ImagePlus, LogOut, Search, Trash2, Upload, X } from 'lucide-react'
import api from './api'
import './App.css'

const categories = ['All frames', 'Nature', 'Animals', 'Travel', 'People', 'Places']

function Navbar({ dark = false, user = null, onSignOut }) {
  const { pathname } = useLocation()

  return (
    <header className={`site-header ${dark ? 'site-header-dark' : ''}`}>
      <Link to="/" className="wordmark" aria-label="Stillroom home">
        <span className="wordmark-mark"><Camera size={17} strokeWidth={1.8} /></span>
        <span>stillroom<span className="wordmark-period">.</span></span>
      </Link>
      <nav className="header-links" aria-label="Main navigation">
        <Link className={pathname === '/' ? 'header-link-active' : ''} to="/">Home</Link>
        <Link className={pathname === '/gallery' ? 'header-link-active' : ''} to="/gallery">Gallery</Link>
        <Link className={pathname === '/favorites' ? 'header-link-active' : ''} to="/favorites">Favorites</Link>
      </nav>
      {user ? (
        <div className="header-account">
          {user.role === 'admin' && <Link className="admin-link" to="/admin">Studio <ArrowUpRight size={15} /></Link>}
          <button className="header-signout" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      ) : <Link className="admin-link" to="/login"><span>Sign in</span><ArrowUpRight size={15} /></Link>}
    </header>
  )
}

function ImageCard({ photo, index, favorite, canFavorite, onToggleFavorite, onOpen }) {
  return (
    <article className={`photo-card photo-card-${index % 5}`} style={{ '--card-order': index % 8 }}>
      <button className="photo-card-open" type="button" onClick={() => onOpen(photo)} aria-label={`Open ${photo.title}`}>
        <span className="photo-image-wrap">
          <img src={photo.imageUrl} alt={photo.title} loading={index < 3 ? 'eager' : 'lazy'} />
          <span className="photo-open"><ArrowUpRight size={18} /></span>
        </span>
        <span className="photo-caption"><span><strong>{photo.title}</strong><small>{photo.location}</small></span><span className="photo-category">{photo.category}</span></span>
      </button>
      {canFavorite && <button className={`favorite-button ${favorite ? 'favorite-active' : ''}`} type="button" onClick={() => onToggleFavorite(photo)} aria-label={`${favorite ? 'Remove' : 'Save'} ${photo.title} ${favorite ? 'from' : 'to'} favorites`} aria-pressed={favorite}><Heart size={16} fill={favorite ? 'currentColor' : 'none'} /></button>}
    </article>
  )
}

function Header({ eyebrow, title, description }) {
  return (
    <header className="archive-page-heading">
      <p className="eyebrow"><span className="eyebrow-line" />{eyebrow}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  )
}

function CollectionHeader({ count, favorites }) {
  return (
    <div className="section-heading">
      <div>
        <p className="eyebrow"><span className="eyebrow-line" />The collection</p>
        <h2>Collected <em>light.</em></h2>
      </div>
      <p className="collection-count"><strong>{count.toString().padStart(2, '0')}</strong><span>{favorites ? <>saved<br />photographs</> : <>frames<br />and counting</>}</span></p>
    </div>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <Link to="/" className="wordmark"><span className="wordmark-mark"><Camera size={16} /></span><span>stillroom<span className="wordmark-period">.</span></span></Link>
      <span>AN OPEN PHOTO JOURNAL</span>
      <Link to="/gallery">EXPLORE THE GALLERY ↑</Link>
    </footer>
  )
}

function Gallery() {
  const { pathname } = useLocation()
  const isHomePage = pathname === '/'
  const isFavoritesPage = pathname === '/favorites'
  const [photos, setPhotos] = useState([])
  const [activeCategory, setActiveCategory] = useState('All frames')
  const [query, setQuery] = useState('')
  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [user, setUser] = useState(null)
  const [favorites, setFavorites] = useState(new Set())
  const [showFavorites, setShowFavorites] = useState(false)
  const [loading, setLoading] = useState(true)
  const [accountLoading, setAccountLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/photos')
      .then(({ data }) => setPhotos(data))
      .catch(() => setError('The collection could not be reached. Start the local app with npm run dev and try again.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    api.get('/auth/me')
      .then(({ data }) => {
        setUser(data.user)
        if (data.user.role === 'user') {
          return api.get('/favorites')
            .then(({ data: favoriteData }) => setFavorites(new Set(favoriteData.favorites)))
            .catch((requestError) => setError(requestError.response?.data?.message || 'Could not load your saved photographs.'))
        }
      })
      .catch(() => setUser(null))
      .finally(() => setAccountLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedPhoto) return undefined
    const closeOnEscape = (event) => event.key === 'Escape' && setSelectedPhoto(null)
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedPhoto])

  const filteredPhotos = photos.filter((photo) => {
    const matchesCategory = activeCategory === 'All frames' || photo.category === activeCategory
    const matchesQuery = `${photo.title} ${photo.location} ${photo.category}`.toLowerCase().includes(query.toLowerCase())
    const matchesFavorites = !(showFavorites || isFavoritesPage) || favorites.has(photo._id)
    return matchesCategory && matchesQuery && matchesFavorites
  })
  const favoritePhotos = photos.filter((photo) => favorites.has(photo._id))

  async function toggleFavorite(photo) {
    const isFavorite = favorites.has(photo._id)
    try {
      const { data } = await api.request({
        method: isFavorite ? 'delete' : 'put',
        url: `/favorites/${photo._id}`,
      })
      setFavorites(new Set(data.favorites))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update your saved photographs.')
    }
  }

  async function handleSignOut() {
    try {
      await api.post('/auth/logout')
      setUser(null)
      setFavorites(new Set())
      setShowFavorites(false)
    } catch {
      setError('Could not sign out. Please try again.')
    }
  }

  return (
    <div className="gallery-page">
      <Navbar user={user} onSignOut={handleSignOut} />
      <main>
        {isHomePage && <section className="intro-wrap">
          <div className="intro-copy">
            <p className="eyebrow"><span className="eyebrow-line" />Independent photo journal · Est. 2021</p>
            <h1>Moments worth<br /><em>keeping.</em></h1>
            <p className="intro-description">A curated visual archive of places, people and quiet discoveries—captured naturally and shared thoughtfully.</p>
            <a className="text-link" href="#collection">Explore the collection <ArrowDown size={15} /></a>
            <div className="intro-index"><span>01</span><span className="index-rule" /><span>THE OPEN ARCHIVE</span></div>
          </div>
          <div className="intro-image-wrap">
            <img className="intro-image" src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1400&q=85" alt="Mountain reflected in a quiet alpine lake" />
            <div className="image-note"><span>FIELD NOTES / 018</span><span>46° 51' N — 09° 31' E</span></div>
            <span className="image-stamp">A moment<br />to keep.</span>
          </div>
          <div className="intro-bottomline"><span>PHOTOGRAPHY, GATHERED SLOWLY</span><span>SCROLL TO WANDER ↓</span></div>
        </section>}

        <section className="collection-section" id="collection">
          {!isHomePage && <Header
            eyebrow={isFavoritesPage ? 'Your personal collection' : 'The open archive'}
            title={isFavoritesPage ? <>Kept close, <em>always.</em></> : <>A world in <em>frames.</em></>}
            description={isFavoritesPage ? 'The photographs you have chosen to keep.' : 'Wander through places, wildlife, and people captured with care.'}
          />}
          <CollectionHeader count={isFavoritesPage ? favoritePhotos.length : photos.length} favorites={isFavoritesPage} />
          {(!isFavoritesPage || user?.role === 'user') && <div className="collection-toolbar">
            <div className="filter-list" role="group" aria-label="Filter photographs">
              {categories.map((category) => (
                <button key={category} className={`filter-button ${activeCategory === category ? 'filter-active' : ''}`} onClick={() => setActiveCategory(category)} type="button">
                  {category}
                </button>
              ))}
              {!isFavoritesPage && user?.role === 'user' && <button className={`filter-button ${showFavorites ? 'filter-active' : ''}`} onClick={() => setShowFavorites((current) => !current)} type="button">Saved</button>}
            </div>
            <label className="search-box">
              <Search size={16} aria-hidden="true" />
              <input aria-label="Search the collection" placeholder="Find a moment" value={query} onChange={(event) => setQuery(event.target.value)} />
              <span className="search-shortcut">⌕</span>
            </label>
          </div>}

          {error && <p className="notice notice-error" role="status">{error}</p>}
          {loading && <div className="gallery-loading"><span className="loader" />Gathering the frames...</div>}
          {!loading && isFavoritesPage && accountLoading && <div className="gallery-loading"><span className="loader" />Checking your saved photographs...</div>}
          {!loading && !accountLoading && isFavoritesPage && user?.role !== 'user' && <div className="favorites-prompt">
            <Heart size={22} />
            <h2>{user ? 'Favorites are for members.' : 'Keep the moments you love.'}</h2>
            <p>{user ? 'Sign in with a member account to create your personal collection.' : 'Create a free member account to save photographs and find them here again.'}</p>
            <Link className="primary-button favorites-action" to="/login?mode=member">{user ? 'Sign in as a member' : 'Join the collection'}<ArrowRight size={17} /></Link>
          </div>}
          {!loading && !error && (!isFavoritesPage || user?.role === 'user') && filteredPhotos.length === 0 && (isFavoritesPage
            ? favoritePhotos.length === 0
              ? <p className="empty-state">Nothing saved just yet. <Link to="/gallery">Explore the gallery</Link> and tap a heart to keep a photograph here.</p>
              : <div className="empty-state"><p>No saved photographs match these filters.</p><button className="filter-reset" type="button" onClick={() => { setActiveCategory('All frames'); setQuery(''); setShowFavorites(false) }}>Clear filters</button></div>
            : <p className="empty-state">No frames found. Try another search or category.</p>)}
          <div className="photo-grid">
            {(!isFavoritesPage || user?.role === 'user') && filteredPhotos.map((photo, index) => <ImageCard key={photo._id} photo={photo} index={index} favorite={favorites.has(photo._id)} canFavorite={user?.role === 'user'} onToggleFavorite={toggleFavorite} onOpen={setSelectedPhoto} />)}
          </div>
          <div className="collection-end"><span />END OF THIS ROLL<span /></div>
        </section>

        <section className="about-section" id="about">
          <div className="about-index">A NOTE FROM THE STUDIO <span>02 / 02</span></div>
          <p>“A photograph is a small pause you can return to.”</p>
          <span className="about-signoff">Made with care, wherever we find ourselves.</span>
        </section>
      </main>
      <Footer />

      {selectedPhoto && <PhotoLightbox photo={selectedPhoto} onClose={() => setSelectedPhoto(null)} />}
    </div>
  )
}

function PhotoLightbox({ photo, onClose }) {
  return (
    <div className="lightbox" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <button className="icon-button lightbox-close" type="button" onClick={onClose} aria-label="Close photo"><X size={21} /></button>
      <figure className="lightbox-figure">
        <img src={photo.imageUrl} alt={photo.title} />
        <figcaption><span><strong>{photo.title}</strong><small>{photo.location}</small></span><span>{photo.category}</span></figcaption>
      </figure>
    </div>
  )
}

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const memberMode = new URLSearchParams(location.search).get('mode') === 'member'
  const [mode, setMode] = useState(memberMode ? 'user' : 'admin')
  const [isRegistering, setIsRegistering] = useState(false)
  const [email, setEmail] = useState(memberMode ? '' : 'admin@stillroom.local')
  const [password, setPassword] = useState(memberMode ? '' : 'Stillroom2026!')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const endpoint = mode === 'admin' ? '/auth/login' : `/auth/user/${isRegistering ? 'register' : 'login'}`
      await api.post(endpoint, { email, password })
      navigate(mode === 'admin' ? '/admin' : '/')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not reach the gallery server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <Navbar dark />
      <section className="login-content">
        <div className="login-visual">
          <img src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=85" alt="Soft afternoon light over a hillside" />
          <div className="login-visual-note"><span>STILLROOM STUDIO</span><span>PRIVATE ARCHIVE</span></div>
        </div>
        <div className="login-form-wrap">
          <p className="eyebrow"><span className="eyebrow-line" />The studio</p>
          <div className="login-mode-switch" role="group" aria-label="Choose account type">
            <button type="button" className={mode === 'admin' ? 'login-mode-active' : ''} onClick={() => { setMode('admin'); setIsRegistering(false); setEmail('admin@stillroom.local'); setPassword('Stillroom2026!'); setError('') }}>Studio admin</button>
            <button type="button" className={mode === 'user' ? 'login-mode-active' : ''} onClick={() => { setMode('user'); setIsRegistering(false); setEmail(''); setPassword(''); setError('') }}>Member</button>
          </div>
          <h1>{mode === 'admin' ? <>Good to<br /><em>have you back.</em></> : isRegistering ? <>Join the<br /><em>collection.</em></> : <>Welcome<br /><em>back.</em></>}</h1>
          <p className="login-subtitle">{mode === 'admin' ? 'Sign in to tend to the collection.' : isRegistering ? 'Create an account to save your favorite photographs.' : 'Sign in to revisit your saved photographs.'}</p>
          <form className="login-form" onSubmit={handleSubmit}>
            <label>Email address<input autoComplete="username" type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label>Password<input autoComplete={isRegistering ? 'new-password' : 'current-password'} type="password" minLength={mode === 'user' ? 8 : undefined} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button" type="submit" disabled={submitting}>{submitting ? (isRegistering ? 'Creating account…' : 'Signing in…') : mode === 'admin' ? 'Enter the studio' : isRegistering ? 'Create account' : 'Sign in'}<ArrowRight size={17} /></button>
          </form>
          {mode === 'user' ? <button className="login-toggle" type="button" onClick={() => { setIsRegistering((current) => !current); setError('') }}>{isRegistering ? 'Already a member? Sign in' : 'New here? Create an account'}</button> : <p className="login-footnote">Local preview credentials are filled in for you. Update them in the root <code>.env</code> before deploying.</p>}
          <Link className="back-link" to="/"><ArrowLeft size={15} /> Back to the open archive</Link>
        </div>
      </section>
      <footer className="login-footer"><span>STILLROOM / PRIVATE SPACE</span><span>© 2026</span></footer>
    </main>
  )
}

function AdminPage() {
  const navigate = useNavigate()
  const fileInput = useRef(null)
  const [photos, setPhotos] = useState([])
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState('')
  const [form, setForm] = useState({ title: '', location: '', category: 'Nature', image: null })

  useEffect(() => {
    Promise.all([api.get('/auth/me'), api.get('/photos')])
      .then(([authResult, photoResult]) => {
        if (authResult.data.user?.role !== 'admin') {
          navigate(authResult.data.user ? '/' : '/login', { replace: true })
          return
        }
        setUser(authResult.data.user)
        setPhotos(photoResult.data)
      })
      .catch(() => navigate('/login', { replace: true }))
      .finally(() => setLoading(false))
  }, [navigate])

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  function chooseFile(file) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file to continue.')
      return
    }
    setError('')
    setForm((current) => ({ ...current, image: file }))
    setPreview(URL.createObjectURL(file))
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (!form.image) {
      setError('Add a photograph before publishing.')
      return
    }
    setUploading(true)
    setError('')
    setMessage('')
    const body = new FormData()
    body.append('image', form.image)
    body.append('title', form.title)
    body.append('location', form.location)
    body.append('category', form.category)
    try {
      const { data } = await api.post('/photos', body)
      setPhotos((current) => [data, ...current])
      setForm({ title: '', location: '', category: 'Nature', image: null })
      setPreview('')
      if (fileInput.current) fileInput.current.value = ''
      setMessage('Your photograph is now in the collection.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(photo) {
    if (!window.confirm(`Remove “${photo.title}” from the collection?`)) return
    setError('')
    try {
      await api.delete(`/photos/${photo._id}`)
      setPhotos((current) => current.filter((item) => item._id !== photo._id))
      setMessage('Photograph removed from the collection.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not remove this photograph.')
    }
  }

  async function handleLogout() {
    setError('')
    try {
      await api.post('/auth/logout')
      navigate('/')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not sign out. Please try again.')
    }
  }

  if (loading) return <div className="admin-loading"><span className="loader" />Opening the studio…</div>
  if (!user) return null

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <Link to="/" className="wordmark"><span className="wordmark-mark"><Camera size={17} /></span><span>stillroom<span className="wordmark-period">.</span></span></Link>
        <div className="sidebar-label">WORKSPACE</div>
        <a className="sidebar-item sidebar-item-active" href="#dashboard"><ImagePlus size={17} /> Collection <span>{photos.length}</span></a>
        <div className="sidebar-bottom"><span className="user-avatar">{user.email.slice(0, 1).toUpperCase()}</span><div className="user-details"><strong>Studio admin</strong><small>{user.email}</small></div><button className="icon-button logout-button" type="button" onClick={handleLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
      </aside>
      <main className="admin-main" id="dashboard">
        <header className="admin-topbar"><span>STUDIO / COLLECTION</span><Link to="/" target="_blank">View public gallery <ArrowUpRight size={15} /></Link></header>
        <section className="admin-heading"><div><p className="eyebrow"><span className="eyebrow-line" />Your archive</p><h1>Good things,<br /><em>gathered.</em></h1></div><div className="admin-stat"><strong>{photos.length.toString().padStart(2, '0')}</strong><span>PHOTOGRAPHS<br />IN THE ARCHIVE</span></div></section>

        <div className="admin-workspace">
          <section className="upload-panel">
            <div className="panel-heading"><span className="step-number">01</span><div><h2>Add a photograph</h2><p>Bring another moment into the collection.</p></div></div>
            <form className="upload-form" onSubmit={handleUpload}>
              <button className={`drop-zone ${preview ? 'drop-zone-filled' : ''}`} type="button" onClick={() => fileInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]) }}>
                {preview ? <><img src={preview} alt="Selected upload preview" /><span className="drop-overlay"><Check size={18} /> Change photograph</span></> : <><span className="upload-icon"><Upload size={19} /></span><strong>Choose a photograph</strong><small>or drop it here · JPG, PNG, WEBP · max 15 MB</small></>}
              </button>
              <input ref={fileInput} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => chooseFile(event.target.files[0])} />
              <label>Photograph title<input maxLength="90" placeholder="A quiet morning" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required /></label>
              <label>Location<input maxLength="90" placeholder="Where was this taken?" value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} required /></label>
              <label>Collection<select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}><option>Nature</option><option>Animals</option><option>Travel</option><option>People</option><option>Places</option></select><ChevronDown className="select-chevron" size={15} /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {message && <p className="form-success" role="status">{message}</p>}
              <button className="primary-button upload-submit" type="submit" disabled={uploading}>{uploading ? 'Adding to the collection…' : 'Add to collection'}<ArrowRight size={17} /></button>
            </form>
          </section>

          <section className="manage-panel">
            <div className="panel-heading"><span className="step-number">02</span><div><h2>In the archive</h2><p>Manage the photographs on your public page.</p></div></div>
            {photos.length === 0 ? <div className="admin-empty"><ImagePlus size={22} /><span>Your archive is waiting for its first frame.</span></div> : <div className="admin-photo-list">{photos.map((photo) => <article className="admin-photo-row" key={photo._id}><img src={photo.imageUrl} alt="" /><div className="admin-photo-info"><strong>{photo.title}</strong><span>{photo.location} · {photo.category}</span></div><button className="icon-button delete-button" type="button" aria-label={`Remove ${photo.title}`} title="Remove photograph" onClick={() => handleDelete(photo)}><Trash2 size={17} /></button></article>)}</div>}
          </section>
        </div>
      </main>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Gallery />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/favorites" element={<Gallery />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
