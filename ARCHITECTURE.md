# Multi-Provider File Picker Architecture

## Overview

This project is a **provider-agnostic file picker** that allows users to browse and select files from multiple cloud storage providers (Google Drive, SharePoint, Guru) using a unified interface. The key innovation is that the frontend UI and interaction patterns remain identical regardless of which provider you're browsing—the magic happens through a clever abstraction layer.

## Table of Contents

1. [Why is This Provider-Agnostic?](#why-is-this-provider-agnostic)
2. [Core Interfaces](#core-interfaces)
3. [Architecture Layers](#architecture-layers)
4. [API Endpoints](#api-endpoints)
5. [The Magic: Provider Adapters](#the-magic-provider-adapters)
6. [Data Flow](#data-flow)
7. [Adding a New Provider](#adding-a-new-provider)

---

## Why is This Provider-Agnostic?

The system is provider-agnostic because it abstracts away provider-specific details through **two key interfaces**:

1. **`ResourceNode`** - A generic data structure that can represent ANY resource from ANY provider
2. **`ProviderAdapter` / `ContentProvider`** - A contract that every provider must implement

### The ResourceNode Abstraction

Every file, folder, collection, card, site, or drive from any provider is normalized into a `ResourceNode`:

```typescript
interface ResourceNode {
  id: string;                    // Unique ID from the provider
  provider: string;              // 'google', 'guru', 'sharepoint'
  kind: string;                  // Provider-defined: 'folder', 'collection', 'card', 'site', etc.
  name: string;                  // Display name
  isContainer: boolean;          // Can you navigate into it?
  isSelectable: boolean;         // Can the user pick it?
  parentId?: string;             // For breadcrumb navigation
  childrenHint?: 'lazy' | 'none'; // Does it have children?
  metadata?: Record<string, any>; // Provider-specific extras
}
```

**Key insight**: The frontend doesn't care if it's displaying a Google Drive folder, a SharePoint site, or a Guru collection—they're all just `ResourceNode` objects with `isContainer: true`.

---

## Core Interfaces

### Frontend Interface: `ProviderAdapter`

Every frontend adapter must implement these three methods:

```typescript
interface ProviderAdapter {
  getRootNodes(): Promise<ResourceNode[]>;
  getChildren(nodeId: string): Promise<ResourceNode[]>;
  search?(query: string): Promise<ResourceNode[]>;
}
```

### Backend Interface: `ContentProvider`

Every backend service must implement:

```typescript
interface ContentProvider {
  getRootNodes(): Promise<ResourceNode[]>;
  getChildren(nodeId: string, nodeKind: string): Promise<ResourceNode[]>;
  search(query: string): Promise<ResourceNode[]>;
}
```

### Selection Result

When the user selects resources, the picker returns:

```typescript
interface ResourceSelection {
  provider: string;    // Which provider this came from
  resourceId: string;  // Provider's native ID
  kind: string;        // What type of resource
  name: string;        // Display name
  metadata?: Record<string, any>; // Extra data
}
```

---

## Architecture Layers

### Layer 1: Frontend UI Components (Provider-Agnostic)

**`ResourcePicker` Component** (`src/components/ResourcePicker.tsx`)

The picker is completely generic—it has no knowledge of providers:

- **Accepts**: A `ProviderAdapter` interface
- **Displays**: A list of `ResourceNode` objects
- **Handles**: Navigation, selection, search, breadcrumbs
- **Returns**: `ResourceSelection[]` when user picks items

**Key Methods:**
- `loadRootNodes()` - Calls `adapter.getRootNodes()`
- `handleNavigate(node)` - Calls `adapter.getChildren(node.id, node.kind)`
- `handleSearch(query)` - Calls `adapter.search(query)`

The picker treats all nodes uniformly based on their properties:
- If `isContainer: true` → show folder icon, allow navigation
- If `isSelectable: true` → show checkbox
- `kind` → used for icon rendering and passed to backend

### Layer 2: Frontend Adapters (Thin HTTP Clients)

**Location**: `src/providers/`

Each adapter is a lightweight HTTP client that translates the `ProviderAdapter` interface into API calls:

```
GoogleDriveAdapter → /api/google/root
                  → /api/google/nodes/:id/children
                  → /api/google/search

GuruAdapter      → /api/guru/root
                  → /api/guru/nodes/:id/children
                  → /api/guru/search

SharePointAdapter → /api/sharepoint/root
                   → /api/sharepoint/nodes/:id/children
                   → /api/sharepoint/search
```

**Important**: All three adapters implement the exact same interface and make identical HTTP calls—only the base URL changes!

```typescript
// All adapters look like this:
export class GoogleDriveAdapter implements ProviderAdapter {
  async getRootNodes(): Promise<ResourceNode[]> {
    const response = await fetch('/api/google/root', { credentials: 'include' });
    return response.json(); // Already ResourceNode[]
  }

  async getChildren(nodeId: string, nodeKind?: string): Promise<ResourceNode[]> {
    const kind = nodeKind || 'folder';
    const response = await fetch(`/api/google/nodes/${nodeId}/children?kind=${kind}`, 
      { credentials: 'include' }
    );
    return response.json(); // Already ResourceNode[]
  }
  
  async search(query: string): Promise<ResourceNode[]> {
    const response = await fetch(`/api/google/search?q=${encodeURIComponent(query)}`, 
      { credentials: 'include' }
    );
    return response.json(); // Already ResourceNode[]
  }
}
```

### Layer 3: Backend Routes (Standardized API)

**Location**: `server/src/routes/`

All provider routes expose the **same three endpoints**:

```typescript
// google.routes.ts, guru.routes.ts, sharepoint.routes.ts
// They all look identical!

router.get('/root', asyncHandler(async (req, res) => {
  const rootNodes = await providerService.getRootNodes();
  res.json(rootNodes);
}));

router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind } = req.query;
  const children = await providerService.getChildren(nodeId, kind);
  res.json(children);
}));

router.get('/search', asyncHandler(async (req, res) => {
  const { q } = req.query;
  const results = await providerService.search(q);
  res.json(results);
}));
```

### Layer 4: Backend Services (Where the Magic Happens!)

**Location**: `server/src/services/`

This is **where provider-specific logic lives**. Each service:

1. **Authenticates** with the provider's API (Google Drive API, Microsoft Graph, Guru API)
2. **Fetches** provider-native data structures
3. **Transforms** them into generic `ResourceNode[]` objects

---

## API Endpoints

All providers expose the same REST API structure:

### Authentication Endpoints

```
GET  /api/auth/providers              # List available providers and auth status
GET  /api/auth/:provider/login        # Initiate OAuth flow
GET  /api/auth/:provider/callback     # OAuth callback
GET  /api/auth/:provider/status       # Check authentication status
POST /api/auth/:provider/logout       # Clear credentials
```

### Resource Endpoints (Provider-Agnostic)

```
GET /api/:provider/root                          # Get root-level resources
GET /api/:provider/nodes/:nodeId/children?kind=X # Get children of a resource
GET /api/:provider/search?q=query                # Search for resources
```

**Examples:**

```bash
# Google Drive - Get root nodes (My Drive + Shared Drives)
GET /api/google/root

# Get children of a Google Drive folder
GET /api/google/nodes/abc123/children?kind=folder

# Guru - Get root nodes (Collections)
GET /api/guru/root

# Get children of a Guru collection (Folders)
GET /api/guru/nodes/xyz789/children?kind=collection

# SharePoint - Get root nodes (OneDrive + Sites)
GET /api/sharepoint/root

# Get document libraries in a SharePoint site
GET /api/sharepoint/nodes/site123/children?kind=site
```

---

## The Magic: Provider Adapters

### Google Drive Service (`googleDriveService.ts`)

**Provider-Specific Concepts:**
- **My Drive** - User's personal drive
- **Shared Drives** - Team drives
- **Folders** - Hierarchical structure
- **Files** - Documents, spreadsheets, etc.
- **MIME types** - Determines if something is a folder

**The Transformation:**

```typescript
private toResourceNode(file: GoogleDriveFile): ResourceNode {
  const isContainer = file.mimeType === 'application/vnd.google-apps.folder';
  
  return {
    id: file.id,
    provider: 'google',
    kind: isContainer ? 'folder' : 'file',
    name: file.name,
    isContainer,
    isSelectable: true,
    parentId: file.parents?.[0],
    childrenHint: isContainer ? 'lazy' : 'none',
    metadata: {
      mimeType: file.mimeType,
      webViewLink: file.webViewLink,
      iconLink: file.iconLink,
    },
  };
}
```

**Root Nodes Logic:**
```typescript
async getRootNodes(): Promise<ResourceNode[]> {
  return [
    {
      id: 'root',
      provider: 'google',
      kind: 'drive',           // Special kind for My Drive
      name: 'My Drive',
      isContainer: true,
      isSelectable: false,     // Can't select the drive itself
    },
    // ... plus any Shared Drives from /drives API
  ];
}
```

**Children Logic:**
```typescript
async getChildren(nodeId: string, nodeKind: string): Promise<ResourceNode[]> {
  let query: string;
  
  if (nodeKind === 'drive' || nodeId === 'root') {
    query = `'root' in parents and trashed=false`;
  } else if (nodeKind === 'shared_drive') {
    query = `'${nodeId}' in parents and trashed=false`;
    // + special parameters for shared drives
  } else if (nodeKind === 'folder') {
    query = `'${nodeId}' in parents and trashed=false`;
  }
  
  // Fetch from Google Drive API and transform
  const files = await this.driveFetch(`/files?q=${query}`);
  return files.map(f => this.toResourceNode(f));
}
```

### Guru Service (`guruService.ts`)

**Provider-Specific Concepts:**
- **Collections** - Top-level organizational units
- **Folders** - Within collections, can be nested
- **Cards** - The actual content (knowledge articles)
- Special API endpoint `/folders/:id/items` for mixed results

**The Transformation:**

```typescript
async getCollections(): Promise<ResourceNode[]> {
  const collections: GuruCollection[] = await this.guruFetch('/collections');
  
  return collections.map(collection => ({
    id: collection.id,
    provider: 'guru',
    kind: 'collection',
    name: collection.name,
    isContainer: true,
    isSelectable: true,    // You CAN select a whole collection
    childrenHint: 'lazy',
    metadata: {
      description: collection.description,
      color: collection.color,
    },
  }));
}
```

**Children Logic (Handles Multiple Types):**

```typescript
async getChildren(parentId: string, parentKind: string): Promise<ResourceNode[]> {
  if (parentKind === 'collection') {
    // First try to get folders, otherwise get cards directly
    const folders = await this.getFolders();
    return folders.length > 0 ? folders : await this.getCards(parentId);
  } 
  else if (parentKind === 'folder') {
    // Use special endpoint that returns mixed folder + card results
    return await this.getFolderItems(parentId);
  }
  
  return [];
}
```

**Detecting Card vs Folder in Mixed Results:**

```typescript
async getFolderItems(folderId: string): Promise<ResourceNode[]> {
  const items = await this.guruFetch(`/folders/${folderId}/items`);
  
  return items.map(item => {
    const isFolder = 'title' in item;  // Folders have 'title', cards have 'preferredPhrase'
    
    if (isFolder) {
      return {
        provider: 'guru',
        kind: 'folder',
        name: item.title,
        isContainer: true,
        isSelectable: true,
        // ...
      };
    } else {
      return {
        provider: 'guru',
        kind: 'card',
        name: item.preferredPhrase,
        isContainer: false,
        isSelectable: true,
        // ...
      };
    }
  });
}
```

### SharePoint Service (`sharePointService.ts`)

**Provider-Specific Concepts:**
- **OneDrive** - User's personal storage
- **Sites** - SharePoint sites
- **Document Libraries** (Drives) - Within sites
- **Folders and Files** - Standard hierarchy
- Uses Microsoft Graph API

**The Transformation:**

```typescript
private toResourceNode(item: SharePointDriveItem, driveId?: string): ResourceNode {
  const isContainer = !!item.folder;
  
  return {
    id: item.id,
    provider: 'sharepoint',
    kind: isContainer ? 'folder' : 'file',
    name: item.name,
    isContainer,
    isSelectable: true,
    parentId: item.parentReference?.id,
    childrenHint: isContainer ? 'lazy' : 'none',
    metadata: {
      driveId: driveId || item.parentReference?.driveId,
      webUrl: item.webUrl,
      mimeType: item.file?.mimeType,
      childCount: item.folder?.childCount,
    },
  };
}
```

**Root Nodes Logic (Multi-level Structure):**

```typescript
async getRootNodes(): Promise<ResourceNode[]> {
  return [
    {
      id: driveId,
      provider: 'sharepoint',
      kind: 'onedrive',        // Special kind
      name: 'My OneDrive',
      isContainer: true,
      isSelectable: false,
    },
    // ... plus SharePoint sites from /sites API
    {
      provider: 'sharepoint',
      kind: 'site',            // Another special kind
      name: site.displayName,
      isContainer: true,
      isSelectable: false,
    }
  ];
}
```

**Children Logic (Handles Hierarchy):**

```typescript
async getChildren(nodeId: string, nodeKind: string): Promise<ResourceNode[]> {
  if (nodeKind === 'site') {
    // Sites contain document libraries
    const drives = await this.graphFetch(`/sites/${nodeId}/drives`);
    return drives.map(drive => ({
      kind: 'library',
      name: drive.name,
      isContainer: true,
      isSelectable: false,  // Can't select the library itself
    }));
  } 
  else if (nodeKind === 'library' || nodeKind === 'onedrive') {
    // Get root items of the drive
    const items = await this.graphFetch(`/drives/${nodeId}/root/children`);
    return items.map(item => this.toResourceNode(item, nodeId));
  } 
  else if (nodeKind === 'folder') {
    // Get folder contents
    const items = await this.graphFetch(`/drives/${nodeId}/items/${nodeId}/children`);
    return items.map(item => this.toResourceNode(item));
  }
  
  return [];
}
```

---

## Data Flow

### Browsing Flow (Example: Google Drive)

```
1. USER: Opens app, selects "Google Drive"
   ↓
2. FRONTEND (App.tsx): 
   - Creates GoogleDriveAdapter
   - Passes it to <ResourcePicker adapter={adapter} />
   ↓
3. PICKER (ResourcePicker.tsx):
   - Calls adapter.getRootNodes()
   ↓
4. ADAPTER (GoogleDriveAdapter.ts):
   - Fetches GET /api/google/root
   ↓
5. BACKEND ROUTE (google.routes.ts):
   - Calls googleDriveService.getRootNodes()
   ↓
6. SERVICE (googleDriveService.ts):
   - Calls Google Drive API: GET https://www.googleapis.com/drive/v3/files?q=...
   - Transforms GoogleDriveFile[] → ResourceNode[]
   - Returns [
       { id: 'root', kind: 'drive', name: 'My Drive', isContainer: true, ... },
       { id: 'abc', kind: 'shared_drive', name: 'Team Drive', isContainer: true, ... }
     ]
   ↓
7. PICKER: Renders generic list of ResourceNode objects
   ↓
8. USER: Clicks "My Drive" (isContainer: true)
   ↓
9. PICKER: Calls adapter.getChildren('root', 'drive')
   ↓
10. ADAPTER: Fetches GET /api/google/nodes/root/children?kind=drive
   ↓
11. SERVICE: 
   - Query: "'root' in parents and trashed=false"
   - Transforms results → ResourceNode[]
   - Returns [
       { id: '123', kind: 'folder', name: 'Documents', isContainer: true, ... },
       { id: '456', kind: 'file', name: 'Report.pdf', isContainer: false, ... }
     ]
   ↓
12. PICKER: Renders children
```

### The Same Flow Works for Guru and SharePoint!

The **only difference** is:
- Different adapter instance (`GuruAdapter` vs `GoogleDriveAdapter`)
- Different API endpoints (`/api/guru/...` vs `/api/google/...`)
- Different backend service logic (Guru API vs Google Drive API)
- Different `kind` values (`'collection'`, `'card'` vs `'drive'`, `'folder'`)

But the picker doesn't care—it just sees `ResourceNode[]` objects!

---

## Adding a New Provider

To add support for Dropbox, Box, etc., you need to implement **four components**:

### 1. Frontend Adapter

```typescript
// src/providers/DropboxAdapter.ts
export class DropboxAdapter implements ProviderAdapter {
  async getRootNodes(): Promise<ResourceNode[]> {
    const response = await fetch('/api/dropbox/root');
    return response.json();
  }
  
  async getChildren(nodeId: string, nodeKind?: string): Promise<ResourceNode[]> {
    const response = await fetch(`/api/dropbox/nodes/${nodeId}/children?kind=${nodeKind}`);
    return response.json();
  }
  
  async search(query: string): Promise<ResourceNode[]> {
    const response = await fetch(`/api/dropbox/search?q=${encodeURIComponent(query)}`);
    return response.json();
  }
}
```

### 2. Backend Route

```typescript
// server/src/routes/dropbox.routes.ts
router.get('/root', asyncHandler(async (req, res) => {
  const rootNodes = await dropboxService.getRootNodes();
  res.json(rootNodes);
}));

router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind } = req.query;
  const children = await dropboxService.getChildren(nodeId, kind);
  res.json(children);
}));

router.get('/search', asyncHandler(async (req, res) => {
  const { q } = req.query;
  const results = await dropboxService.search(q);
  res.json(results);
}));
```

### 3. Backend Service (The Real Work!)

```typescript
// server/src/services/dropboxService.ts
class DropboxService implements ContentProvider {
  async getRootNodes(): Promise<ResourceNode[]> {
    // Call Dropbox API
    const folders = await dropboxAPI.listFolder('');
    
    // Transform to ResourceNode
    return folders.map(folder => ({
      id: folder.id,
      provider: 'dropbox',
      kind: folder['.tag'] === 'folder' ? 'folder' : 'file',
      name: folder.name,
      isContainer: folder['.tag'] === 'folder',
      isSelectable: true,
      childrenHint: folder['.tag'] === 'folder' ? 'lazy' : 'none',
      metadata: { ... }
    }));
  }
  
  async getChildren(nodeId: string, nodeKind: string): Promise<ResourceNode[]> {
    // Call Dropbox API for folder contents
    const contents = await dropboxAPI.listFolder(nodeId);
    return contents.map(item => this.toResourceNode(item));
  }
  
  async search(query: string): Promise<ResourceNode[]> {
    const results = await dropboxAPI.search(query);
    return results.map(item => this.toResourceNode(item));
  }
}
```

### 4. Register in App

```typescript
// src/App.tsx
const getAdapter = (provider: ProviderName): ProviderAdapter => {
  switch (provider) {
    case 'dropbox':
      return new DropboxAdapter();
    case 'google':
      return new GoogleDriveAdapter();
    // ...
  }
};
```

That's it! No changes needed to `ResourcePicker` or any UI components.

---

## Key Design Principles

### 1. **Single Responsibility**

- **UI Components**: Only handle rendering and user interaction
- **Adapters**: Only handle HTTP communication
- **Services**: Only handle provider API logic and transformation

### 2. **Dependency Inversion**

The `ResourcePicker` depends on the `ProviderAdapter` **interface**, not concrete implementations. You can swap adapters at runtime without the picker knowing.

### 3. **Data Normalization**

All provider-specific data is transformed into `ResourceNode` before leaving the backend. The frontend never sees Google Drive files, SharePoint items, or Guru cards—only `ResourceNode` objects.

### 4. **Consistent API Surface**

Every provider exposes:
- `/root` - Starting point
- `/nodes/:id/children` - Navigation
- `/search` - Finding resources

This makes the backend easily extensible.

### 5. **Metadata Escape Hatch**

The `metadata` field allows providers to include custom data without breaking the abstraction:

```typescript
{
  id: 'abc',
  kind: 'file',
  name: 'Document.pdf',
  metadata: {
    // Google Drive specific
    mimeType: 'application/pdf',
    webViewLink: 'https://...',
    
    // OR SharePoint specific
    driveId: 'xyz',
    childCount: 5,
    
    // OR Guru specific
    slug: 'how-to-guide',
    collection: { ... }
  }
}
```

---

## Summary: Where the Magic Happens

> **"Where does the magic happen? I guess in each provider adapter"** — YES, exactly!

The **magic** happens in the **backend services** (`googleDriveService.ts`, `guruService.ts`, `sharePointService.ts`):

1. They understand the **provider's native API** and data structures
2. They handle **authentication** and token management
3. They perform the **critical transformation** from provider-specific models to generic `ResourceNode` objects
4. They implement **provider-specific navigation logic** (e.g., Google's folder queries, Guru's nested folders, SharePoint's site hierarchy)

The frontend adapters are just thin HTTP clients. The UI components are completely generic. The routes are standardized templates. 

But the **backend services** are where provider expertise lives—they're the bridge between the provider's unique world and our unified `ResourceNode` abstraction. That's where the magic happens! ✨

---

## Known Limitations & Future Improvements

### Pagination Not Implemented

**Current State**: The implementation currently takes pagination for granted and has significant limitations:

- **Google Drive**: Sets `pageSize: 100` but never checks `nextPageToken`, meaning folders with >100 items are silently truncated
- **SharePoint**: Uses `$top: 50` for search but ignores `@odata.nextLink` pagination
- **Guru**: No pagination handling at all
- **Frontend**: Assumes all results come in a single response with no "Load More" functionality

**Impact**: 
- Large folders only show the first page of results
- Users cannot access items beyond the initial page size
- Poor UX for folders with hundreds or thousands of items

### Solution: Provider-Agnostic Pagination

To properly handle pagination while maintaining the provider-agnostic architecture:

#### 1. Extend the Core Interfaces

```typescript
/**
 * Paginated response wrapper
 */
interface PaginatedResponse<T> {
  items: T[];
  nextPageToken?: string;  // Opaque cursor/token for next page
  hasMore: boolean;        // Whether more results exist
  totalCount?: number;     // Optional total (not all APIs provide this)
}

/**
 * Updated provider interfaces with pagination support
 */
interface ProviderAdapter {
  getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  getChildren(nodeId: string, nodeKind?: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
}

interface ContentProvider {
  getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  getChildren(nodeId: string, nodeKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
}
```

#### 2. Backend Services Handle Provider-Specific Pagination

Each provider's API has different pagination mechanisms:

**Google Drive** (token-based):
```typescript
async getChildren(nodeId: string, nodeKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
  const params = new URLSearchParams({
    q: query,
    pageSize: '100',
    ...(pageToken && { pageToken })  // Google's pagination parameter
  });
  
  const response = await this.driveFetch(`/files?${params}`);
  const data = await response.json();
  
  return {
    items: data.files.map(f => this.toResourceNode(f)),
    nextPageToken: data.nextPageToken,
    hasMore: !!data.nextPageToken,
  };
}
```

**SharePoint** (URL-based with `@odata.nextLink`):
```typescript
async getChildren(nodeId: string, nodeKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
  // pageToken contains the full next URL for SharePoint
  const url = pageToken || `/drives/${nodeId}/root/children`;
  const response = await this.graphFetch(url);
  const data = await response.json();
  
  return {
    items: data.value.map(item => this.toResourceNode(item)),
    nextPageToken: data['@odata.nextLink'],  // Full URL to next page
    hasMore: !!data['@odata.nextLink'],
  };
}
```

**Guru** (offset/limit based):
```typescript
async getCards(collectionId: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
  const params = new URLSearchParams({
    collection: collectionId,
    // Guru might use token-based or offset-based pagination
    ...(pageToken && { token: pageToken })
  });
  
  const response = await this.guruFetch(`/cards?${params}`);
  const data = await response.json();
  
  return {
    items: data.map(card => this.toResourceNode(card)),
    nextPageToken: data.nextToken,
    hasMore: !!data.nextToken,
  };
}
```

**Key Insight**: The `nextPageToken` is an **opaque string** that means different things to each provider:
- Google: A pagination token
- SharePoint: A full URL with continuation parameters
- Guru: Could be a token or an offset

The backend service understands what it means; the frontend just passes it back.

#### 3. Update Backend Routes

```typescript
router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind, pageToken } = req.query;
  
  const result = await providerService.getChildren(nodeId, kind, pageToken);
  res.json(result);  // Now returns { items, nextPageToken, hasMore }
}));
```

#### 4. Frontend Adapters Pass Pagination Parameters

```typescript
export class GoogleDriveAdapter implements ProviderAdapter {
  async getChildren(nodeId: string, nodeKind?: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const kind = nodeKind || 'folder';
    const params = new URLSearchParams({ kind });
    if (pageToken) params.append('pageToken', pageToken);
    
    const response = await fetch(
      `/api/google/nodes/${nodeId}/children?${params}`,
      { credentials: 'include' }
    );
    
    return response.json();  // Returns PaginatedResponse
  }
}
```

#### 5. Frontend UI Handles "Load More"

```typescript
// ResourcePicker.tsx
const [currentNodes, setCurrentNodes] = useState<ResourceNode[]>([]);
const [nextPageToken, setNextPageToken] = useState<string | undefined>();
const [hasMore, setHasMore] = useState(false);
const [loadingMore, setLoadingMore] = useState(false);

const loadChildren = async (nodeId: string, nodeKind: string, append: boolean = false) => {
  setLoading(true);
  try {
    const pageToken = append ? nextPageToken : undefined;
    const result = await adapter.getChildren(nodeId, nodeKind, pageToken);
    
    if (append) {
      setCurrentNodes([...currentNodes, ...result.items]);
    } else {
      setCurrentNodes(result.items);
    }
    
    setNextPageToken(result.nextPageToken);
    setHasMore(result.hasMore);
  } finally {
    setLoading(false);
  }
};

const handleLoadMore = () => {
  loadChildren(currentNode.id, currentNode.kind, true);
};

// In render:
{hasMore && (
  <button onClick={handleLoadMore} className="load-more-button" disabled={loadingMore}>
    {loadingMore ? 'Loading...' : 'Load More'}
  </button>
)}
```

#### Alternative: Infinite Scroll

Instead of a "Load More" button, implement infinite scroll:

```typescript
// Using IntersectionObserver
const observerTarget = useRef<HTMLDivElement>(null);

useEffect(() => {
  const observer = new IntersectionObserver(
    entries => {
      if (entries[0].isIntersecting && hasMore && !loading) {
        loadChildren(currentNode.id, currentNode.kind, true);
      }
    },
    { threshold: 0.1 }
  );
  
  if (observerTarget.current) {
    observer.observe(observerTarget.current);
  }
  
  return () => observer.disconnect();
}, [hasMore, loading, currentNode]);

// In render at the bottom of the list:
<div ref={observerTarget} className="scroll-observer" />
```

### Benefits of This Approach

1. **Provider-Agnostic**: The frontend doesn't need to know about Google's `pageToken` vs SharePoint's `@odata.nextLink`
2. **Efficient**: Only fetches data as needed
3. **Scalable**: Can handle folders with thousands of items
4. **Consistent UX**: Same pagination behavior across all providers
5. **Backward Compatible**: Can return `{ items: [...], hasMore: false }` for providers without pagination

### Other Potential Improvements

- **Virtual Scrolling**: For extremely large lists (10,000+ items), use `react-window` or `react-virtualized`
- **Caching**: Cache previously loaded pages to improve back navigation
- **Optimistic Updates**: Show loading states while fetching next page
- **Error Recovery**: Handle pagination errors gracefully
- **Search Pagination**: Currently search is also not paginated
