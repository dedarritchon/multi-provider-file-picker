import { config } from '../config.js';
import { tokenService } from './tokenService.js';
import { ResourceNode, ContentProvider, PaginatedResponse } from '../types/index.js';

interface SharePointSite {
  id: string;
  displayName: string;
  description?: string;
  webUrl: string;
}

interface SharePointDrive {
  id: string;
  name: string;
  description?: string;
  driveType: string;
  webUrl: string;
}

interface SharePointDriveItem {
  id: string;
  name: string;
  folder?: {
    childCount: number;
  };
  file?: {
    mimeType: string;
  };
  parentReference?: {
    driveId: string;
    id: string;
  };
  webUrl?: string;
  description?: string;
}

class SharePointService implements ContentProvider {
  /**
   * Make authenticated request to Microsoft Graph API
   */
  private async graphFetch(endpoint: string): Promise<Response> {
    const token = await tokenService.getValidToken('sharepoint');
    const url = `${config.sharepoint.apiBase}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Microsoft Graph API error: ${response.status} ${response.statusText} - ${error}`);
    }

    return response;
  }

  /**
   * Convert SharePoint item to ResourceNode
   */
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
        description: item.description,
        mimeType: item.file?.mimeType,
        childCount: item.folder?.childCount,
      },
    };
  }

  /**
   * Get root nodes (Sites)
   */
  async getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const nodes: ResourceNode[] = [];

    // Get user's OneDrive
    try {
      const response = await this.graphFetch('/me/drive');
      const drive: SharePointDrive = await response.json();
      
      nodes.push({
        id: drive.id,
        provider: 'sharepoint',
        kind: 'onedrive',
        name: 'My OneDrive',
        isContainer: true,
        isSelectable: false,
        childrenHint: 'lazy',
        metadata: {
          driveType: drive.driveType,
          webUrl: drive.webUrl,
        },
      });
    } catch (error) {
      console.log('Could not fetch OneDrive:', error);
    }

    // Get SharePoint sites the user has access to
    try {
      // Use pageToken (which is the full @odata.nextLink URL for SharePoint)
      const endpoint = pageToken || '/sites?search=*';
      const response = await this.graphFetch(endpoint);
      const data = await response.json();
      
      if (data.value && Array.isArray(data.value)) {
        for (const site of data.value as SharePointSite[]) {
          nodes.push({
            id: site.id,
            provider: 'sharepoint',
            kind: 'site',
            name: site.displayName,
            isContainer: true,
            isSelectable: false,
            childrenHint: 'lazy',
            metadata: {
              description: site.description,
              webUrl: site.webUrl,
            },
          });
        }
      }
      
      // SharePoint uses @odata.nextLink for pagination
      const nextLink = data['@odata.nextLink'];
      // Extract just the path portion if it's a full URL
      const nextPageToken = nextLink ? nextLink.replace(config.sharepoint.apiBase, '') : undefined;
      
      return {
        items: nodes,
        nextPageToken,
        hasMore: !!nextPageToken,
      };
    } catch (error) {
      console.log('Could not fetch SharePoint sites:', error);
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
    if (nodeKind === 'site') {
      // Get document libraries (drives) for a site
      const endpoint = pageToken || `/sites/${nodeId}/drives`;
      const response = await this.graphFetch(endpoint);
      const data = await response.json();
      
      if (!data.value || !Array.isArray(data.value)) {
        return {
          items: [],
          hasMore: false,
        };
      }

      const nextLink = data['@odata.nextLink'];
      const nextPageToken = nextLink ? nextLink.replace(config.sharepoint.apiBase, '') : undefined;

      return {
        items: (data.value as SharePointDrive[]).map(drive => ({
          id: drive.id,
          provider: 'sharepoint',
          kind: 'library',
          name: drive.name,
          isContainer: true,
          isSelectable: false,
          childrenHint: 'lazy',
          metadata: {
            driveType: drive.driveType,
            description: drive.description,
            webUrl: drive.webUrl,
          },
        })),
        nextPageToken,
        hasMore: !!nextPageToken,
      };
    } else if (nodeKind === 'library' || nodeKind === 'onedrive') {
      // Get root items of a document library or OneDrive
      const endpoint = pageToken || `/drives/${nodeId}/root/children`;
      const response = await this.graphFetch(endpoint);
      const data = await response.json();
      
      if (!data.value || !Array.isArray(data.value)) {
        return {
          items: [],
          hasMore: false,
        };
      }

      const nextLink = data['@odata.nextLink'];
      const nextPageToken = nextLink ? nextLink.replace(config.sharepoint.apiBase, '') : undefined;

      return {
        items: (data.value as SharePointDriveItem[]).map(item => this.toResourceNode(item, nodeId)),
        nextPageToken,
        hasMore: !!nextPageToken,
      };
    } else if (nodeKind === 'folder') {
      // Get children of a folder - need driveId from metadata
      // For now, we'll parse it from the node structure
      // In a real implementation, you'd pass metadata through the API
      const endpoint = pageToken || `/drives/${nodeId}/items/${nodeId}/children`;
      const response = await this.graphFetch(endpoint);
      const data = await response.json();
      
      if (!data.value || !Array.isArray(data.value)) {
        return {
          items: [],
          hasMore: false,
        };
      }

      const nextLink = data['@odata.nextLink'];
      const nextPageToken = nextLink ? nextLink.replace(config.sharepoint.apiBase, '') : undefined;

      return {
        items: (data.value as SharePointDriveItem[]).map(item => this.toResourceNode(item)),
        nextPageToken,
        hasMore: !!nextPageToken,
      };
    }

    return {
      items: [],
      hasMore: false,
    };
  }

  /**
   * Search for files
   */
  async search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    try {
      const endpoint = pageToken || `/me/drive/root/search(q='${encodeURIComponent(query)}')?$top=50`;
      const response = await this.graphFetch(endpoint);
      const data = await response.json();

      if (!data.value || !Array.isArray(data.value)) {
        return {
          items: [],
          hasMore: false,
        };
      }

      const nextLink = data['@odata.nextLink'];
      const nextPageToken = nextLink ? nextLink.replace(config.sharepoint.apiBase, '') : undefined;

      return {
        items: (data.value as SharePointDriveItem[]).map(item => this.toResourceNode(item)),
        nextPageToken,
        hasMore: !!nextPageToken,
      };
    } catch (error) {
      console.error('SharePoint search error:', error);
      return {
        items: [],
        hasMore: false,
      };
    }
  }
}

export const sharePointService = new SharePointService();
