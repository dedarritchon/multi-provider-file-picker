# Multi-Provider Import Tool - Full Stack Architecture

A professional full-stack application for importing content from multiple providers (Guru, Google Drive, SharePoint). Features a React frontend with Express backend for secure OAuth and API proxy.

## 🌐 Supported Providers

- ✅ **Guru** - Collections, Boards, and Cards
- ✅ **Google Drive** - My Drive, Shared Drives, Files, and Folders
- ✅ **SharePoint/Microsoft 365** - OneDrive, SharePoint Sites, Document Libraries

The architecture is **provider-agnostic**, making it easy to add more providers in the future.

## 🏗️ Architecture

```
┌─────────────┐         ┌─────────────┐         ┌──────────────────┐
│   Frontend  │ ◄─────► │   Backend   │ ◄─────► │  Provider APIs   │
│  (React)    │         │  (Express)  │         │  - Guru          │
│  Port 3000  │         │  Port 3001  │         │  - Google Drive  │
│             │         │             │         │  - SharePoint    │
└─────────────┘         └─────────────┘         └──────────────────┘
```

### Why Backend?

- **Security**: Client secrets never exposed to frontend
- **Token Management**: Automatic refresh, persisted storage per provider
- **CORS**: Backend acts as secure proxy
- **Scalability**: Easy to add more providers

### Generic Provider Interface

The picker UI is **completely provider-agnostic**. It works with any backend that implements:

```typescript
interface ContentProvider {
  getRootNodes(): Promise<ResourceNode[]>
  getChildren(nodeId: string, nodeKind: string): Promise<ResourceNode[]>
  search(query: string): Promise<ResourceNode[]>
}
```

All provider-specific logic is isolated in service layers. The UI only knows about generic `ResourceNode` objects.

## 🚀 Quick Start

### 1. Install Dependencies

```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd server && npm install && cd ..
```

### 2. Configure Backend

Create `server/.env` from the example:

```bash
cp server/.env.example server/.env
```

Edit `server/.env` with your OAuth credentials:

```env
PORT=3001
FRONTEND_URL=http://localhost:3000

# Guru (Required)
GURU_CLIENT_ID=your_guru_client_id
GURU_CLIENT_SECRET=your_guru_client_secret
GURU_REDIRECT_URI=http://localhost:3001/api/auth/guru/callback

# Google Drive (Optional)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3001/api/auth/google/callback

# SharePoint (Optional)
SHAREPOINT_CLIENT_ID=your_microsoft_client_id
SHAREPOINT_CLIENT_SECRET=your_microsoft_client_secret
SHAREPOINT_REDIRECT_URI=http://localhost:3001/api/auth/sharepoint/callback
```

📖 **For detailed setup instructions for Google Drive and SharePoint, see [MULTI_PROVIDER_SETUP.md](./MULTI_PROVIDER_SETUP.md)**
```

**Get Guru credentials:**
1. Visit https://developer.getguru.com/
2. Create OAuth application
3. Set redirect URI to: `http://localhost:3001/api/auth/callback`
4. Copy Client ID and Secret

### 3. Run the Application

```bash
npm run dev
```

This starts both servers:
- Frontend: http://localhost:3000
- Backend: http://localhost:3001

### 4. Use the Application

1. Open http://localhost:3000
2. Click "Connect to Guru"
3. Authorize the application
4. Browse and select collections/cards
5. Click "Import"

## 📁 Project Structure

```
guru-import-example/
├── src/                          # Frontend React app
│   ├── components/
│   │   ├── ResourcePicker.tsx   # Generic picker UI
│   │   ├── ResourceItem.tsx
│   │   └── ResourceIcon.tsx
│   ├── services/
│   │   └── GuruAuth.ts          # Frontend auth service (calls backend)
│   ├── providers/
│   │   └── GuruAdapter.ts       # Adapter (calls backend API)
│   ├── App.tsx
│   └── main.tsx
├── server/                       # Backend Express app
│   ├── src/
│   │   ├── index.ts             # Express app entry
│   │   ├── config.ts            # Configuration
│   │   ├── middleware/
│   │   │   ├── auth.ts          # Auth middleware
│   │   │   └── errorHandler.ts
│   │   ├── routes/
│   │   │   ├── auth.routes.ts   # OAuth endpoints
│   │   │   └── guru.routes.ts   # Guru API proxy
│   │   ├── services/
│   │   │   ├── tokenService.ts  # Token storage & refresh
│   │   │   └── guruService.ts   # Guru API client
│   │   └── types/
│   │       └── index.ts
│   ├── tokens.json              # Token storage (auto-created)
│   └── package.json
├── package.json
├── vite.config.ts               # Vite with API proxy
└── README.md
```

## 🔐 Authentication Flow

```
1. User clicks "Connect to Guru"
   ↓
2. Frontend → GET /api/auth/login
   ↓
3. Backend redirects to Guru OAuth
   ↓
4. User authorizes on Guru
   ↓
5. Guru → Backend callback with code
   ↓
6. Backend exchanges code for tokens
   ↓
7. Backend saves tokens to tokens.json
   ↓
8. Backend redirects to frontend
   ↓
9. Frontend checks auth status
   ↓
10. ✅ User authenticated!
```

## 🔄 Token Management

The backend automatically handles token refresh:

1. **Token Storage**: Saved to `server/tokens.json`
2. **Automatic Refresh**: Backend refreshes before expiry
3. **Persistent**: Survives server restarts
4. **Secure**: Never exposed to frontend

## 📡 API Endpoints

### Authentication

- `GET /api/auth/login` - Initiate OAuth flow
- `GET /api/auth/callback` - OAuth callback handler
- `GET /api/auth/status` - Check authentication status
- `POST /api/auth/logout` - Logout (delete tokens)

### Guru API Proxy

- `GET /api/guru/collections` - Get all collections
- `GET /api/guru/children/:id?kind=collection` - Get boards/cards
- `GET /api/guru/search?q=query` - Search cards

All Guru endpoints require authentication.

## 🛠️ Development

### Run Frontend Only

```bash
npm run dev:frontend
```

### Run Backend Only

```bash
npm run dev:backend
```

### Run Both

```bash
npm run dev
```

### Build

```bash
# Build frontend
npm run build

# Build backend
npm run build:backend
```

## 🔧 Configuration

### Frontend Proxy

Vite proxies `/api/*` requests to backend (configured in `vite.config.ts`):

```typescript
proxy: {
  '/api': {
    target: 'http://localhost:3001',
    changeOrigin: true,
  },
}
```

### Backend CORS

Backend allows requests from frontend URL:

```typescript
cors({
  origin: 'http://localhost:3000',
  credentials: true,
})
```

## 🚀 Deployment

### Production Considerations

1. **Environment Variables**: Use production URLs
2. **HTTPS**: Required for OAuth in production
3. **Token Storage**: Consider database instead of file
4. **Secrets**: Never commit `.env` files
5. **CORS**: Update allowed origins

### Example Production Setup

**Backend `.env`:**
```env
PORT=3001
FRONTEND_URL=https://app.example.com
GURU_CLIENT_ID=prod_client_id
GURU_CLIENT_SECRET=prod_client_secret
GURU_REDIRECT_URI=https://api.example.com/api/auth/callback
```

## 🔒 Security Features

- ✅ Client secret on backend only
- ✅ Token stored server-side
- ✅ Automatic token refresh
- ✅ CSRF protection with state parameter
- ✅ HTTP-only cookies for OAuth state
- ✅ CORS properly configured

## 📚 Adding More Providers

The architecture is provider-agnostic. To add Google Drive, SharePoint, etc.:

1. Create auth routes in `server/src/routes/`
2. Create service in `server/src/services/`
3. Create adapter in `src/providers/`
4. Plug into the same UI!

See `ADDING_PROVIDERS.md` for detailed guide.

## 🐛 Troubleshooting

### "Not authenticated" error

- Check if backend is running
- Check `server/tokens.json` exists
- Try logging out and back in

### CORS errors

- Ensure backend is running on port 3001
- Check Vite proxy configuration
- Verify CORS settings in backend

### OAuth redirect fails

- Verify redirect URI in Guru developer portal matches `server/.env`
- Must include protocol: `http://localhost:3001/api/auth/callback`

### Backend won't start

- Check `server/.env` exists and has all required variables
- Run `cd server && npm install`
- Check port 3001 is not already in use

## 📝 Notes

- Tokens persist in `server/tokens.json` (survives restarts)
- Backend automatically refreshes tokens
- Frontend never sees client secret or tokens
- All API calls go through backend proxy

## 🎯 Benefits Over Client-Only

| Feature | Client-Only | With Backend |
|---------|-------------|--------------|
| Security | ❌ Secrets exposed | ✅ Secrets secure |
| Token Refresh | ❌ Manual | ✅ Automatic |
| CORS | ❌ Issues | ✅ No issues |
| Token Storage | ❌ localStorage | ✅ File/DB |
| Scalability | ❌ Limited | ✅ Easy to extend |

## 📄 License

MIT
# multi-provider-file-picker
