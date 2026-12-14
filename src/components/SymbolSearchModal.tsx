import React, { useEffect, useRef, useState } from 'react';
import { Columns2, FunctionSquare, Loader2, Search } from 'lucide-react';
import { ProjectSymbolEntry } from '../types';

interface SymbolSearchModalProps {
  open: boolean;
  rootPath: string | null;
  onClose: () => void;
  onSelectSymbol: (entry: ProjectSymbolEntry, inSplit?: boolean) => void;
}

export const SymbolSearchModal: React.FC<SymbolSearchModalProps> = ({
  open,
  rootPath,
  onClose,
  onSelectSymbol,
}) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ProjectSymbolEntry[]>([]);
  const [totalIndexed, setTotalIndexed] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveIdx(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || !rootPath) return;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await window.ideApi.searchProjectSymbols(rootPath, query);
        if (!cancelled) {
          setItems(res.items);
          setTotalIndexed(res.totalIndexed);
          setActiveIdx(0);
        }
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query ? 80 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, rootPath, query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.children[activeIdx] as HTMLElement | undefined;
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(Math.max(0, items.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      onSelectSymbol(items[activeIdx], e.ctrlKey || e.metaKey);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="quick-search-modal symbol-search-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="qs-input-row">
          <Search size={15} className="muted-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск процедур и функций по проекту (например: Заполнить, Провести)..."
          />
          {loading ? (
            <Loader2 size={14} className="spin muted-icon" />
          ) : (
            <span className="qs-count">{items.length}</span>
          )}
        </div>

        <div className="qs-body">
          <div className="qs-list" ref={listRef} style={{ borderRight: 'none' }}>
            {!rootPath ? (
              <div className="panel-empty muted">Сначала откройте папку проекта.</div>
            ) : loading && items.length === 0 ? (
              <div className="panel-empty muted">Индексирую BSL-модули проекта...</div>
            ) : items.length === 0 ? (
              <div className="panel-empty muted">
                {query ? `Методы по запросу «${query}» не найдены.` : 'BSL-методы не найдены.'}
              </div>
            ) : (
              items.map((item, idx) => (
                <div
                  key={`${item.filePath}:${item.line}:${item.name}`}
                  className={`symbol-search-row ${idx === activeIdx ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onSelectSymbol(item, false);
                    onClose();
                  }}
                >
                  <span className={`symbol-kind-badge ${item.kind}`}>
                    {item.kind === 'function' ? 'Ф' : 'П'}
                  </span>
                  <div className="symbol-row-main">
                    <div className="symbol-row-top">
                      <span className="symbol-row-name">{item.name}</span>
                      <span className="symbol-row-params">({item.params})</span>
                      {item.isExport && <span className="symbol-export-tag">Экспорт</span>}
                    </div>
                    <div className="symbol-row-sub">
                      <span>{item.ownerTitle}</span>
                      <span className="symbol-row-line">:{item.line}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-mini-btn symbol-split-btn"
                    title="Открыть справа в разделённом экране (Ctrl+Enter)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSymbol(item, true);
                      onClose();
                    }}
                  >
                    <Columns2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="symbol-search-footer">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <FunctionSquare size={12} /> Методов в индексе: {totalIndexed}
          </span>
          <span>Enter — открыть · Ctrl+Enter — справа (Split) · Esc — закрыть</span>
        </div>
      </div>
    </div>
  );
};
