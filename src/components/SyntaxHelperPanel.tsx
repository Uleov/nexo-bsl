import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Code2, Copy, Search } from 'lucide-react';
import {
  findSyntaxEntryByWord,
  SYNTAX_CATEGORIES,
  SYNTAX_ENTRIES,
  SyntaxEntry,
} from '../bsl/syntaxHelperData';

interface SyntaxHelperPanelProps {
  lookupWord?: { word: string; seq: number } | null;
  canInsert: boolean;
  onInsertSnippet: (snippet: string) => void;
}

const KIND_LABELS: Record<SyntaxEntry['kind'], string> = {
  function: 'Функция',
  procedure: 'Процедура',
  method: 'Метод',
  type: 'Тип / Объект',
  directive: 'Директива',
  query: 'Язык запросов',
};

export const SyntaxHelperPanel: React.FC<SyntaxHelperPanelProps> = ({
  lookupWord,
  canInsert,
  onInsertSnippet,
}) => {
  const [query, setQuery] = useState('');
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({
    'Глобальный контекст: Строки': true,
    'Универсальные коллекции': true,
  });
  const [selectedId, setSelectedId] = useState<string>(SYNTAX_ENTRIES[0].id);

  useEffect(() => {
    if (!lookupWord) return;
    if (!lookupWord.word) return;
    setQuery(lookupWord.word);
    const match = findSyntaxEntryByWord(lookupWord.word);
    if (match) {
      setSelectedId(match.id);
      setExpandedCats((p) => ({ ...p, [match.category]: true }));
    }
  }, [lookupWord]);

  const q = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    return SYNTAX_CATEGORIES.map((cat) => {
      const items = SYNTAX_ENTRIES.filter(
        (e) =>
          e.category === cat &&
          (!q ||
            e.title.toLowerCase().includes(q) ||
            e.summary.toLowerCase().includes(q) ||
            e.syntax.toLowerCase().includes(q))
      );
      return { cat, items };
    }).filter((g) => g.items.length > 0);
  }, [q]);

  const selected = useMemo(() => {
    return SYNTAX_ENTRIES.find((e) => e.id === selectedId) ?? grouped[0]?.items[0] ?? SYNTAX_ENTRIES[0];
  }, [selectedId, grouped]);

  return (
    <div className="sidebar-column syntax-helper-root">
      <div className="sidebar-header">
        <span>СИНТАКСИС-ПОМОЩНИК (F1)</span>
      </div>

      <div className="sidebar-search">
        <Search size={13} className="muted-icon" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск метода, типа, запроса..."
        />
        {query && (
          <button className="clear-btn" onClick={() => setQuery('')}>
            ×
          </button>
        )}
      </div>

      {/* Upper tree */}
      <div className="syntax-tree-box">
        {grouped.map((g) => {
          const isOpen = Boolean(expandedCats[g.cat] || q);
          return (
            <div key={g.cat}>
              <div
                className="tree-row"
                onClick={() => setExpandedCats((p) => ({ ...p, [g.cat]: !p[g.cat] }))}
              >
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <BookOpen size={13} className="accent-blue" />
                <span className="tree-label">
                  {g.cat} <span className="count-muted">({g.items.length})</span>
                </span>
              </div>
              {isOpen &&
                g.items.map((item) => (
                  <div
                    key={item.id}
                    className={`tree-row indent-1 syntax-item-row ${selected?.id === item.id ? 'active-row' : ''}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span className={`syntax-pill kind-${item.kind}`}>
                      {item.kind === 'function'
                        ? 'Ф'
                        : item.kind === 'procedure'
                          ? 'П'
                          : item.kind === 'type'
                            ? 'Т'
                            : item.kind === 'directive'
                              ? '&'
                              : 'З'}
                    </span>
                    <span className="tree-label">{item.title}</span>
                  </div>
                ))}
            </div>
          );
        })}
        {grouped.length === 0 && (
          <div className="panel-empty muted">Ничего не найдено по запросу «{query}».</div>
        )}
      </div>

      {/* Lower article detail */}
      {selected && (
        <div className="syntax-detail-box">
          <div className="syntax-detail-title">
            <span>{selected.title}</span>
            <span className="badge-mini">{KIND_LABELS[selected.kind]}</span>
          </div>

          <div className="syntax-code-sig">{selected.syntax}</div>

          <div className="syntax-summary">{selected.summary}</div>

          {selected.params && selected.params.length > 0 && (
            <div className="syntax-sec">
              <div className="syntax-sec-head">Параметры:</div>
              {selected.params.map((p) => (
                <div key={p.name} className="syntax-param-row">
                  <b>{p.name}</b> <span className="syntax-param-type">({p.type})</span>
                  {!p.required && <span className="muted-inline"> [необяз.]</span>}
                  <div>{p.description}</div>
                </div>
              ))}
            </div>
          )}

          {selected.returns && (
            <div className="syntax-sec">
              <span className="syntax-sec-head">Возвращаемое значение: </span>
              <span className="syntax-param-type">{selected.returns}</span>
            </div>
          )}

          <div className="syntax-sec">
            <span className="syntax-sec-head">Доступность: </span>
            <span>{selected.availability}</span>
          </div>

          {selected.example && (
            <div className="syntax-sec">
              <div className="syntax-sec-head">Пример:</div>
              <pre className="syntax-example">{selected.example}</pre>
              <div className="syntax-btn-row">
                <button
                  className="btn-primary-xs"
                  disabled={!canInsert}
                  onClick={() => onInsertSnippet(selected.example!)}
                  title={canInsert ? 'Вставить пример в текущий модуль' : 'Откройте редактируемый модуль BSL'}
                >
                  <Code2 size={11} /> Вставить в модуль
                </button>
                <button
                  className="btn-secondary-sm"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  onClick={() => navigator.clipboard?.writeText(selected.example!)}
                >
                  <Copy size={11} /> Копировать
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
