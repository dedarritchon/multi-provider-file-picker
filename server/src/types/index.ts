// Generic OAuth token structure
export interface OAuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number; // Timestamp when token expires
  scope?: string;
}

// Provider-specific type aliases
export type GuruTokens = OAuthTokens;
export type GoogleTokens = OAuthTokens;
export type SharePointTokens = OAuthTokens;

export interface GuruCollection {
  id: string;
  name: string;
  description?: string;
  color?: string;
}

export interface GuruFolder {
  id: string;
  title: string;
  description?: string;
  itemCount?: number;
}

export interface GuruCard {
  id: string;
  preferredPhrase: string;
  slug: string;
  collection?: {
    id: string;
    name?: string;
  };
  folders?: Array<{
    id: string;
    title?: string;
  }>;
}

export interface ResourceNode {
  id: string;
  provider: string;
  kind: string;
  name: string;
  isContainer: boolean;
  isSelectable: boolean;
  parentId?: string;
  childrenHint?: 'lazy' | 'none';
  metadata?: Record<string, any>;
}

/**
 * Paginated response wrapper for resource nodes
 */
export interface PaginatedResponse<T> {
  items: T[];
  nextPageToken?: string;  // Opaque token for next page (provider-specific)
  hasMore: boolean;        // Whether more results exist
  totalCount?: number;     // Optional total count (not all providers support this)
}

// Backend provider interface - all providers must implement this
export interface ContentProvider {
  getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  getChildren(nodeId: string, nodeKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
}
