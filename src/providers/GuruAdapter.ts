import { ProviderAdapter, ResourceNode } from '../types';

const API_BASE = '/api/guru';

export class GuruAdapter implements ProviderAdapter {
  /**
   * Get root nodes
   */
  async getRootNodes(): Promise<ResourceNode[]> {
    const response = await fetch(`${API_BASE}/root`, {
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch root nodes: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get children of a node
   */
  async getChildren(nodeId: string, nodeKind?: string): Promise<ResourceNode[]> {
    // We need to pass the parent kind to determine what children to fetch
    const kind = nodeKind || 'collection'; // Default to collection if not provided
    
    const response = await fetch(
      `${API_BASE}/nodes/${nodeId}/children?kind=${kind}`,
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
  async search(query: string): Promise<ResourceNode[]> {
    const response = await fetch(
      `${API_BASE}/search?q=${encodeURIComponent(query)}`,
      { credentials: 'include' }
    );

    if (!response.ok) {
      throw new Error(`Search failed: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }
}
