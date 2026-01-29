import { useState } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';
import { ResourceNode } from '../types';
import { ResourceIcon } from './ResourceIcon';
import './ResourceItem.css';

interface ResourceItemProps {
  node: ResourceNode;
  selected: boolean;
  onSelect: (node: ResourceNode, selected: boolean) => void;
  onNavigate?: (node: ResourceNode) => void;
  depth?: number;
}

export function ResourceItem({
  node,
  selected,
  onSelect,
  onNavigate,
  depth = 0,
}: ResourceItemProps) {
  const [expanded, setExpanded] = useState(false);

  const handleClick = () => {
    if (node.isContainer && onNavigate) {
      onNavigate(node);
      setExpanded(!expanded);
    }
  };

  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    onSelect(node, e.target.checked);
  };

  return (
    <div className="resource-item" style={{ paddingLeft: `${depth * 20}px` }}>
      <div className="resource-item-content" onClick={handleClick}>
        {node.isContainer && (
          <button
            className="expand-button"
            onClick={(e) => {
              e.stopPropagation();
              handleClick();
            }}
          >
            {expanded ? (
              <ChevronDown size={16} />
            ) : (
              <ChevronRight size={16} />
            )}
          </button>
        )}
        
        {!node.isContainer && <div className="expand-placeholder" />}
        
        <div className="resource-icon">
          <ResourceIcon node={node} />
        </div>
        
        <span className="resource-name">{node.name}</span>
        
        {node.metadata?.description && (
          <span className="resource-description">{node.metadata.description}</span>
        )}
        
        {node.isSelectable && (
          <input
            type="checkbox"
            checked={selected}
            onChange={handleCheckboxChange}
            onClick={(e) => e.stopPropagation()}
            className="resource-checkbox"
          />
        )}
      </div>
    </div>
  );
}
