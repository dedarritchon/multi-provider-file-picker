import { ResourceNode } from '../types';
import { 
  HardDrive, 
  Globe, 
  Layers, 
  Columns, 
  Folder, 
  File, 
  FileText,
  LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  drive: HardDrive,
  site: Globe,
  collection: Layers,
  folder: Folder,
  file: File,
  card: FileText,
};

interface IconProps {
  node: ResourceNode;
  size?: number;
}

export function ResourceIcon({ node, size = 20 }: IconProps) {
  const IconComponent = ICON_MAP[node.kind] || File;
  
  return <IconComponent size={size} />;
}
