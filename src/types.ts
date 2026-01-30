/**
 * Core abstraction for any browsable resource across providers
 */
export interface ResourceNode {
  id: string;
  provider: string;
  kind: string; // provider-defined, e.g. "drive", "site", "collection", "card"
  name: string;
  isContainer: boolean; // can you navigate into it?
  isSelectable: boolean; // can the user pick it?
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

/**
 * Generic provider adapter interface
 */
export interface ProviderAdapter {
  getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  getChildren(nodeId: string, nodeKind?: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
  search?(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>>;
}

/**
 * Selection result that the picker returns
 */
export interface ResourceSelection {
  provider: string;
  resourceId: string;
  kind: string;
  name: string;
  metadata?: Record<string, any>;
}

/**
 * Authentication state
 */
export interface AuthState {
  isAuthenticated: boolean;
  accessToken?: string;
  error?: string;
}
