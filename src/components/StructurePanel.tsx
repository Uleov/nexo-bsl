import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FolderKanban, Hash, Search } from 'lucide-react';
import { BslStructureNode } from '../types';

interface StructurePanelProps {
  nodes: BslStructureNode[];
  onNavigateLine: (line: number) => void;
}

export const StructurePanel: React.FC<StructurePanelProps> = ({ nodes, onNavigateLine }) => {
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const q = filter.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!q) return nodes;
    const matchNode = (node: BslStructureNode): BslStructureNode | null => {
      const selfMatches = node.name.toLowerCase().includes(q);
      const matchedChildren = node.children
        .map(matchNode)
        .filter((x): x is BslStructureNode => x !== null);
      if (selfMatches || matchedChildren.length > 0) {
        return {
          ...node,
          children: selfMatches && matchedChildren.length === 0 ? node.children : matchedChildren,
        };
      }
      return null;
    };
    return nodes.map(matchNode).filter((x): x is BslStructureNode => x !== null);
  }, [nodes, q]);

  const toggle = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNode = (node: BslStructureNode, depth = 0) => {
    const isCollapsed = Boolean(collapsed[node.id]) && !q;
    const hasChildren = node.children.length > 0;

    return (
      <div key={node.id}>
        <div
          className="structure-row"
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          onClick={() => onNavigateLine(node.line)}
          title={`Строка ${node.line}${node.params ? ` (${node.params})` : ''}`}
        >
          {node.kind === 'region' ? (
            <span
              className="struct-caret"
              onClick={(e) => {
                e.stopPropagation();
                toggle(node.id);
              }}
            >
              {hasChildren ? (
                isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />
              ) : (
                <span style={{ width: 12, display: 'inline-block' }} />
              )}
            </span>
          ) : (
            <span style={{ width: 14, display: 'inline-block' }} />
          )}

          {node.kind === 'region' && <FolderKanban size={13} className="accent-purple" />}
          {node.kind === 'procedure' && <span className="pill-proc">П</span>}
          {node.kind === 'function' && <span className="pill-func">Ф</span>}
          {node.kind === 'var' && <Hash size={12} className="accent-teal" />}

          <span className="struct-name">{node.name}</span>

          {node.isExport && <span className="struct-exp">Экспорт</span>}
          {node.directive && (
            <span className="struct-dir" title={node.directive}>
              {node.directive.replace('&', '')}
            </span>
          )}
          <span className="struct-line">{node.line}</span>
        </div>

        {hasChildren && !isCollapsed && node.children.map((ch) => renderNode(ch, depth + 1))}
      </div>
    );
  };

  return (
    <div className="sidebar-column">
      <div className="sidebar-header">
        <span>СТРУКТУРА</span>
      </div>
      <div className="sidebar-search">
        <Search size={13} className="muted-icon" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Поиск метода..."
        />
      </div>
      <div className="tree-scroll">
        {filtered.length === 0 ? (
          <div className="panel-empty muted">
            {nodes.length === 0 ? 'Откройте модуль BSL для просмотра структуры.' : 'Ничего не найдено.'}
          </div>
        ) : (
          filtered.map((n) => renderNode(n, 0))
        )}
      </div>
    </div>
  );
};
