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
 * Generic provider adapter interface
 */
export interface ProviderAdapter {
  getRootNodes(): Promise<ResourceNode[]>;
  getChildren(nodeId: string): Promise<ResourceNode[]>;
  search?(query: string): Promise<ResourceNode[]>;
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
