import { config } from '../config.js';
import { tokenService } from './tokenService.js';
import { GuruCollection, GuruFolder, GuruCard, ResourceNode, ContentProvider, PaginatedResponse } from '../types/index.js';

class GuruService implements ContentProvider {
  /**
   * Make authenticated request to Guru API
   */
  private async guruFetch(endpoint: string): Promise<Response> {
    const token = await tokenService.getValidToken('guru');
    const url = `${config.guru.apiBase}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Guru API error: ${response.status} ${response.statusText} - ${error}`);
    }

    return response;
  }

  /**
   * Parse JSON response, handling empty responses
   */
  private async parseJsonResponse<T>(response: Response): Promise<T> {
    const text = await response.text();
    
    // Handle empty responses
    if (!text || text.trim() === '') {
      return [] as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch (error) {
      console.error('Failed to parse JSON response:', text);
      throw new Error(`Invalid JSON response: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get all collections
   */
  async getCollections(): Promise<ResourceNode[]> {
    const response = await this.guruFetch('/collections');
    const collections: GuruCollection[] = await this.parseJsonResponse(response);

    return collections.map(collection => ({
      id: collection.id,
      provider: 'guru',
      kind: 'collection',
      name: collection.name,
      isContainer: true,
      isSelectable: true,
      childrenHint: 'lazy' as const,
      metadata: {
        description: collection.description,
        color: collection.color,
      },
    }));
  }

  /**
   * Get folders (all folders user has access to)
   */
  async getFolders(): Promise<ResourceNode[]> {
    const response = await this.guruFetch('/folders');
    const folders: GuruFolder[] = await this.parseJsonResponse(response);

    return folders.map(folder => ({
      id: folder.id,
      provider: 'guru',
      kind: 'folder',
      name: folder.title,
      isContainer: true,
      isSelectable: true,
      childrenHint: 'lazy' as const,
      metadata: {
        description: folder.description,
        itemCount: folder.itemCount,
      },
    }));
  }

  /**
   * Get cards for a collection or folder
   */
  async getCards(collectionId?: string, folderId?: string): Promise<ResourceNode[]> {
    let endpoint = '/cards';
    const params = new URLSearchParams();
    
    if (collectionId) {
      params.append('collection', collectionId);
    }
    if (folderId) {
      params.append('folder', folderId);
    }
    
    if (params.toString()) {
      endpoint += `?${params.toString()}`;
    }

    console.log(`📡 Fetching cards: ${endpoint}`);
    
    const response = await this.guruFetch(endpoint);
    const text = await response.text();
    
    console.log(`📦 Raw response (first 500 chars):`, text.substring(0, 500));
    
    // Handle empty responses
    if (!text || text.trim() === '') {
      console.log('⚠️ Empty response from Guru API');
      return [];
    }

    let cards: GuruCard[];
    try {
      cards = JSON.parse(text) as GuruCard[];
    } catch (error) {
      console.error('❌ Failed to parse JSON:', error);
      console.error('Response text:', text);
      return [];
    }
    
    console.log(`✅ Found ${cards.length} cards`);

    return cards.map(card => ({
      id: card.id,
      provider: 'guru',
      kind: 'card',
      name: card.preferredPhrase,
      isContainer: false,
      isSelectable: true,
      parentId: folderId || collectionId,
      childrenHint: 'none' as const,
      metadata: {
        slug: card.slug,
        collection: card.collection,
        folders: card.folders,
      },
    }));
  }

  /**
   * Get items (cards and folders) directly within a folder
   */
  async getFolderItems(folderId: string, pageToken?: string, cardDetail: 'BASIC' | 'FULL' = 'BASIC'): Promise<PaginatedResponse<ResourceNode>> {
    let endpoint = `/folders/${folderId}/items`;
    const params = new URLSearchParams();
    
    if (pageToken) {
      params.append('token', pageToken);
    }
    if (cardDetail) {
      params.append('cardDetail', cardDetail);
    }
    
    if (params.toString()) {
      endpoint += `?${params.toString()}`;
    }

    console.log(`📡 Fetching folder items: ${endpoint}`);
    
    const response = await this.guruFetch(endpoint);
    const data = await this.parseJsonResponse<any>(response);
    
    // Guru API may return paginated response with items and nextToken
    const items: Array<GuruCard | GuruFolder> = Array.isArray(data) ? data : (data.items || []);
    const nextToken = data.nextToken || data.token;
    
    console.log(`✅ Found ${items.length} items in folder`);

    // Map items to ResourceNodes, detecting type based on properties
    const nodes = items.map(item => {
      // Folders have 'title' property, cards have 'preferredPhrase'
      const isFolder = 'title' in item;
      
      if (isFolder) {
        const folder = item as GuruFolder;
        return {
          id: folder.id,
          provider: 'guru',
          kind: 'folder',
          name: folder.title,
          isContainer: true,
          isSelectable: true,
          parentId: folderId,
          childrenHint: 'lazy' as const,
          metadata: {
            description: folder.description,
            itemCount: folder.itemCount,
          },
        };
      } else {
        const card = item as GuruCard;
        return {
          id: card.id,
          provider: 'guru',
          kind: 'card',
          name: card.preferredPhrase,
          isContainer: false,
          isSelectable: true,
          parentId: folderId,
          childrenHint: 'none' as const,
          metadata: {
            slug: card.slug,
            collection: card.collection,
            folders: card.folders,
          },
        };
      }
    });
    
    return {
      items: nodes,
      nextPageToken: nextToken,
      hasMore: !!nextToken,
    };
  }

  /**
   * Get children of a node (folders or cards depending on parent type)
   */
  async getChildren(parentId: string, parentKind: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    if (parentKind === 'collection') {
      // For collections, we can show folders or cards
      // Let's try to get folders first, if none, get cards
      try {
        const folders = await this.getFolders();
        // Filter folders that belong to this collection (if API provides that)
        // For now, return all folders without pagination
        if (folders.length > 0) {
          return {
            items: folders,
            hasMore: false,
          };
        }
      } catch (error) {
        console.log('No folders found or error fetching folders');
      }
      // If no folders, get cards directly for this collection
      const cards = await this.getCards(parentId);
      return {
        items: cards,
        hasMore: false,
      };
    } else if (parentKind === 'folder') {
      // Use the new folder items endpoint with pagination
      return this.getFolderItems(parentId, pageToken);
    }

    return {
      items: [],
      hasMore: false,
    };
  }

  /**
   * Get root nodes - return collections
   */
  async getRootNodes(pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    const collections = await this.getCollections();
    // Collections endpoint doesn't seem to support pagination
    return {
      items: collections,
      hasMore: false,
    };
  }

  /**
   * Search for cards
   */
  async search(query: string, pageToken?: string): Promise<PaginatedResponse<ResourceNode>> {
    // Add pagination parameter if Guru search supports it
    let endpoint = `/search/cardmgr?q=${encodeURIComponent(query)}`;
    if (pageToken) {
      endpoint += `&token=${pageToken}`;
    }
    
    const response = await this.guruFetch(endpoint);
    const data = await this.parseJsonResponse<any>(response);
    
    // Handle both array and paginated response formats
    const cards: GuruCard[] = Array.isArray(data) ? data : (data.results || data.items || []);
    const nextToken = data.nextToken || data.token;

    return {
      items: cards.map(card => ({
        id: card.id,
        provider: 'guru',
        kind: 'card',
        name: card.preferredPhrase,
        isContainer: false,
        isSelectable: true,
        parentId: card.collection?.id,
        childrenHint: 'none' as const,
        metadata: {
          slug: card.slug,
          collection: card.collection,
          folders: card.folders,
        },
      })),
      nextPageToken: nextToken,
      hasMore: !!nextToken,
    };
  }
}

export const guruService = new GuruService();
