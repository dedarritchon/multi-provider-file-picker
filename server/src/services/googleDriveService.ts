import { config } from '../config.js';
import { tokenService } from './tokenService.js';
import { ResourceNode, ContentProvider, PaginatedResponse } from '../types/index.js';

interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  description?: string;
  iconLink?: string;
  webViewLink?: string;
}

class GoogleDriveService implements ContentProvider {
  /**
   * Make authenticated request to Google Drive API
   */
  private async driveFetch(endpoint: string): Promise<Response> {
    const token = await tokenService.getValidToken('google');
    const url = `${config.google.apiBase}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Google Drive API error: ${response.status} ${response.statusText} - ${error}`);
    }

    return response;
  }

  /**
   * Check if a MIME type is a folder
   */
  private isFolder(mimeType: string): boolean {
    return mimeType === 'application/vnd.google-apps.folder';
  }

  /**
   * Convert Google Drive file to ResourceNode
   */
  private toResourceNode(file: GoogleDriveFile): ResourceNode {
    const isContainer = this.isFolder(file.mimeType);
    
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
        description: file.description,
        webViewLink: file.webViewLink,
        iconLink: file.iconLink,
      },
    };
  }

  /**
   * Get root nodes (My Drive + Shared Drives)
   */
  async getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const nodes: ResourceNode[] = [];

    // Add "My Drive" as a special root node
    nodes.push({
      id: 'root',
      provider: 'google',
      kind: 'drive',
      name: 'My Drive',
      isContainer: true,
      isSelectable: false,
      childrenHint: 'lazy',
      metadata: {},
    });

    // Try to fetch Shared Drives if user has access
    try {
      const params = new URLSearchParams({
        pageSize: '100',
      });
      
      if (pageToken) {
        params.append('pageToken', pageToken);
      }
      
      const response = await this.driveFetch(`/drives?${params.toString()}`);
      const data = await response.json();
      
      if (data.drives && Array.isArray(data.drives)) {
        for (const drive of data.drives) {
          nodes.push({
            id: drive.id,
            provider: 'google',
            kind: 'shared_drive',
            name: drive.name,
            isContainer: true,
            isSelectable: false,
            childrenHint: 'lazy',
            metadata: {
              ...drive,
            },
          });
        }
      }
      
      // Return paginated response with shared drives pagination
      return {
        items: nodes,
        nextPageToken: data.nextPageToken,
        hasMore: !!data.nextPageToken,
      };
    } catch (error) {
      console.log('No shared drives or insufficient permissions:', error);
      // Return just My Drive without pagination
      return {
        items: nodes,
        hasMore: false,
      };
    }
  }

  /**
   * Get children of a node
   */
  async getChildren(nodeId: string, nodeKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    let query: string;
    
    if (nodeKind === 'drive' || nodeId === 'root') {
      // My Drive root - get files in root
      query = `'root' in parents and trashed=false`;
    } else if (nodeKind === 'shared_drive') {
      // Shared drive root
      query = `'${nodeId}' in parents and trashed=false`;
    } else if (nodeKind === 'folder') {
      // Folder
      query = `'${nodeId}' in parents and trashed=false`;
    } else {
      return {
        items: [],
        hasMore: false,
      };
    }

    const params = new URLSearchParams({
      q: query,
      fields: 'nextPageToken,files(id,name,mimeType,parents,description,iconLink,webViewLink)',
      pageSize: '100',
      orderBy: 'folder,name',
    });

    if (pageToken) {
      params.append('pageToken', pageToken);
    }

    // For shared drives, add corpora and driveId parameters
    if (nodeKind === 'shared_drive') {
      params.append('corpora', 'drive');
      params.append('driveId', nodeId);
      params.append('includeItemsFromAllDrives', 'true');
      params.append('supportsAllDrives', 'true');
    }

    const response = await this.driveFetch(`/files?${params.toString()}`);
    const data = await response.json();

    if (!data.files || !Array.isArray(data.files)) {
      return {
        items: [],
        hasMore: false,
      };
    }

    return {
      items: data.files.map(file => this.toResourceNode(file)),
      nextPageToken: data.nextPageToken,
      hasMore: !!data.nextPageToken,
    };
  }

  /**
   * Search for files
   */
  async search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const searchQuery = `name contains '${query.replace(/'/g, "\\'")}' and trashed=false`;
    
    const params = new URLSearchParams({
      q: searchQuery,
      fields: 'nextPageToken,files(id,name,mimeType,parents,description,iconLink,webViewLink)',
      pageSize: '50',
      orderBy: 'folder,name',
    });

    if (pageToken) {
      params.append('pageToken', pageToken);
    }

    const response = await this.driveFetch(`/files?${params.toString()}`);
    const data = await response.json();

    if (!data.files || !Array.isArray(data.files)) {
      return {
        items: [],
        hasMore: false,
      };
    }

    return {
      items: data.files.map(file => this.toResourceNode(file)),
      nextPageToken: data.nextPageToken,
      hasMore: !!data.nextPageToken,
    };
  }
}

export const googleDriveService = new GoogleDriveService();
