import { useState, useEffect } from 'react';
import { ProviderAdapter, ResourceNode, ResourceSelection, PaginatedResponse } from '../types';
import { ResourceItem } from './ResourceItem';
import { Search, ArrowLeft, Loader } from 'lucide-react';
import './ResourcePicker.css';

interface ResourcePickerProps {
  adapter: ProviderAdapter;
  onSelectionChange: (selections: ResourceSelection[]) => void;
  multiSelect?: boolean;
}

export function ResourcePicker({
  adapter,
  onSelectionChange,
  multiSelect = true,
}: ResourcePickerProps) {
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentNodes, setCurrentNodes] = useState<ResourceNode[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedNodes, setSelectedNodes] = useState<Map<string, ResourceNode>>(new Map());
  const [navigationStack, setNavigationStack] = useState<ResourceNode[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [nextPageToken, setNextPageToken] = useState<string | undefined>();
  const [hasMore, setHasMore] = useState(false);
  const [currentContext, setCurrentContext] = useState<{
    type: 'root' | 'navigation' | 'search';
    nodeId?: string;
    nodeKind?: string;
    query?: string;
  }>({ type: 'root' });

  // Load root nodes on mount
  useEffect(() => {
    loadRootNodes();
  }, []);

  // Notify parent of selection changes
  useEffect(() => {
    const selections: ResourceSelection[] = Array.from(selectedNodes.values()).map(
      node => ({
        provider: node.provider,
        resourceId: node.id,
        kind: node.kind,
        name: node.name,
        metadata: node.metadata,
      })
    );
    onSelectionChange(selections);
  }, [selectedNodes, onSelectionChange]);

  const loadRootNodes = async () => {
    setLoading(true);
    setError(null);
    try {
      const response: PaginatedResponse<ResourceNode> = await adapter.getRootNodes();
      setCurrentNodes(response.items);
      setNextPageToken(response.nextPageToken);
      setHasMore(response.hasMore);
      setNavigationStack([]);
      setCurrentContext({ type: 'root' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resources');
    } finally {
      setLoading(false);
    }
  };

  const handleNavigate = async (node: ResourceNode) => {
    if (!node.isContainer) return;

    setLoading(true);
    setError(null);
    try {
      // Pass node kind to adapter so backend knows what type of children to fetch
      const response: PaginatedResponse<ResourceNode> = await adapter.getChildren(node.id, node.kind);
      setCurrentNodes(response.items);
      setNextPageToken(response.nextPageToken);
      setHasMore(response.hasMore);
      setNavigationStack([...navigationStack, node]);
      setCurrentContext({ type: 'navigation', nodeId: node.id, nodeKind: node.kind });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load children');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || !nextPageToken || loadingMore) return;

    setLoadingMore(true);
    setError(null);

    try {
      let response: PaginatedResponse<ResourceNode>;

      if (currentContext.type === 'root') {
        response = await adapter.getRootNodes(nextPageToken);
      } else if (currentContext.type === 'navigation' && currentContext.nodeId && currentContext.nodeKind) {
        response = await adapter.getChildren(currentContext.nodeId, currentContext.nodeKind, nextPageToken);
      } else if (currentContext.type === 'search' && currentContext.query) {
        if (!adapter.search) {
          throw new Error('Search not supported');
        }
        response = await adapter.search(currentContext.query, nextPageToken);
      } else {
        throw new Error('Invalid context for loading more');
      }

      // Append new items to existing ones
      setCurrentNodes([...currentNodes, ...response.items]);
      setNextPageToken(response.nextPageToken);
      setHasMore(response.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more items');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleGoBack = async () => {
    if (navigationStack.length === 0) return;

    const newStack = [...navigationStack];
    newStack.pop();
    
    setNavigationStack(newStack);
    
    if (newStack.length === 0) {
      loadRootNodes();
    } else {
      // Load the parent's children WITHOUT navigating (which would add it back to stack)
      const parent = newStack[newStack.length - 1];
      setLoading(true);
      setError(null);
      try {
        const response: PaginatedResponse<ResourceNode> = await adapter.getChildren(parent.id, parent.kind);
        setCurrentNodes(response.items);
        setNextPageToken(response.nextPageToken);
        setHasMore(response.hasMore);
        setCurrentContext({ type: 'navigation', nodeId: parent.id, nodeKind: parent.kind });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load children');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleBreadcrumbClick = async (index: number) => {
    if (index === -1) {
      // Clicked root
      loadRootNodes();
      return;
    }

    // Navigate to a specific breadcrumb
    const targetNode = navigationStack[index];
    const newStack = navigationStack.slice(0, index + 1);
    
    setNavigationStack(newStack);
    setLoading(true);
    setError(null);
    
    try {
      const response: PaginatedResponse<ResourceNode> = await adapter.getChildren(targetNode.id, targetNode.kind);
      setCurrentNodes(response.items);
      setNextPageToken(response.nextPageToken);
      setHasMore(response.hasMore);
      setCurrentContext({ type: 'navigation', nodeId: targetNode.id, nodeKind: targetNode.kind });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load children');
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (node: ResourceNode, selected: boolean) => {
    const newSelectedIds = new Set(selectedIds);
    const newSelectedNodes = new Map(selectedNodes);

    if (selected) {
      if (!multiSelect) {
        newSelectedIds.clear();
        newSelectedNodes.clear();
      }
      newSelectedIds.add(node.id);
      newSelectedNodes.set(node.id, node);
    } else {
      newSelectedIds.delete(node.id);
      newSelectedNodes.delete(node.id);
    }

    setSelectedIds(newSelectedIds);
    setSelectedNodes(newSelectedNodes);
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    
    if (!query.trim()) {
      loadRootNodes();
      return;
    }

    if (!adapter.search) {
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      const response: PaginatedResponse<ResourceNode> = await adapter.search(query);
      setCurrentNodes(response.items);
      setNextPageToken(response.nextPageToken);
      setHasMore(response.hasMore);
      setCurrentContext({ type: 'search', query });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="resource-picker">
      <div className="picker-header">
        <div className="breadcrumb">
          {navigationStack.length > 0 && (
            <button className="back-button" onClick={handleGoBack}>
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="breadcrumb-path">
            <button 
              className="breadcrumb-item breadcrumb-root"
              onClick={() => handleBreadcrumbClick(-1)}
            >
              All Resources
            </button>
            {navigationStack.map((node, index) => (
              <span key={node.id} className="breadcrumb-segment">
                <span className="breadcrumb-separator">/</span>
                <button
                  className={`breadcrumb-item ${index === navigationStack.length - 1 ? 'breadcrumb-current' : ''}`}
                  onClick={() => handleBreadcrumbClick(index)}
                >
                  {node.name}
                </button>
              </span>
            ))}
          </div>
        </div>

        {adapter.search && (
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="search-input"
            />
          </div>
        )}
      </div>

      {selectedIds.size > 0 && (
        <div className="selection-summary">
          {selectedIds.size} item{selectedIds.size !== 1 ? 's' : ''} selected
        </div>
      )}

      <div className="picker-content">
        {loading && (
          <div className="loading-state">
            <Loader className="spinner" size={32} />
            <span>Loading...</span>
          </div>
        )}

        {error && (
          <div className="error-state">
            <p>{error}</p>
            <button onClick={loadRootNodes}>Retry</button>
          </div>
        )}

        {!loading && !error && currentNodes.length === 0 && (
          <div className="empty-state">
            <p>No resources found</p>
          </div>
        )}

        {!loading && !error && currentNodes.length > 0 && (
          <>
            <div className="resource-list">
              {currentNodes.map(node => (
                <ResourceItem
                  key={node.id}
                  node={node}
                  selected={selectedIds.has(node.id)}
                  onSelect={handleSelect}
                  onNavigate={handleNavigate}
                />
              ))}
            </div>
            
            {hasMore && (
              <div className="load-more-container">
                <button 
                  onClick={handleLoadMore} 
                  disabled={loadingMore}
                  className="load-more-button"
                >
                  {loadingMore ? (
                    <>
                      <Loader className="spinner" size={16} />
                      <span>Loading more...</span>
                    </>
                  ) : (
                    <span>Load More</span>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
