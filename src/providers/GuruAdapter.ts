import { ProviderAdapter, ResourceNode, PaginatedResponse } from '../types';

const API_BASE = '/api/guru';

export class GuruAdapter implements ProviderAdapter {
  /**
   * Get root nodes
   */
  async getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const params = new URLSearchParams();
    if (pageToken) {
      params.append('pageToken', pageToken);
    }

    const url = params.toString() ? `${API_BASE}/root?${params}` : `${API_BASE}/root`;
    const response = await fetch(url, { credentials: 'include' });

    if (!response.ok) {
      throw new Error(`Failed to fetch root nodes: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get children of a node
   */
  async getChildren(nodeId: string, nodeKind?: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    // We need to pass the parent kind to determine what children to fetch
    const kind = nodeKind || 'collection'; // Default to collection if not provided
    const params = new URLSearchParams({ kind });
    
    if (pageToken) {
      params.append('pageToken', pageToken);
    }
    
    const response = await fetch(
      `${API_BASE}/nodes/${nodeId}/children?${params}`,
      { credentials: 'include' }
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch children: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Search for resources
   */
  async search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const params = new URLSearchParams({ q: query });
    if (pageToken) {
      params.append('pageToken', pageToken);
    }

    const response = await fetch(
      `${API_BASE}/search?${params}`,
      { credentials: 'include' }
    );

    if (!response.ok) {
      throw new Error(`Search failed: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }
}
