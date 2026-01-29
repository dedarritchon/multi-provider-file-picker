import { useState, useEffect } from 'react';
import { ProviderAdapter, ResourceNode, ResourceSelection } from '../types';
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
  const [error, setError] = useState<string | null>(null);
  const [currentNodes, setCurrentNodes] = useState<ResourceNode[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedNodes, setSelectedNodes] = useState<Map<string, ResourceNode>>(new Map());
  const [navigationStack, setNavigationStack] = useState<ResourceNode[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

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
      const nodes = await adapter.getRootNodes();
      setCurrentNodes(nodes);
      setNavigationStack([]);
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
      const children = await (adapter as any).getChildren(node.id, node.kind);
      setCurrentNodes(children);
      setNavigationStack([...navigationStack, node]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load children');
    } finally {
      setLoading(false);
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
        const children = await (adapter as any).getChildren(parent.id, parent.kind);
        setCurrentNodes(children);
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
      const children = await (adapter as any).getChildren(targetNode.id, targetNode.kind);
      setCurrentNodes(children);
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
      const results = await adapter.search(query);
      setCurrentNodes(results);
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
        )}
      </div>
    </div>
  );
}
