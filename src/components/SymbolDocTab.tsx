import React from 'react';
import { ArrowUpRight, BookOpen, Code2, Copy, FileCode2, Info, Layers } from 'lucide-react';
import { SymbolDocPayload } from '../types';

interface SymbolDocTabProps {
  doc: SymbolDocPayload;
  onJumpToSource?: (filePath: string, line: number, sourceTabId?: string) => void;
  onOpenRelatedSymbol?: (symbolName: string) => void;
}

export const SymbolDocTab: React.FC<SymbolDocTabProps> = ({
  doc,
  onJumpToSource,
  onOpenRelatedSymbol,
}) => {
  return (
    <div className="doc-tab-root">
      <div className="doc-tab-container">
        <div className="doc-tab-header">
          <div className="doc-tab-title-row">
            <BookOpen size={18} className="accent-blue" />
            <h2 className="doc-tab-title">
              {doc.ownerName ? `${doc.ownerName}.${doc.symbolName}` : doc.symbolName}
            </h2>
            <span className="doc-kind-badge">{doc.kindLabel}</span>
            <span className="doc-cat-badge">{doc.categoryLabel}</span>
          </div>

          {doc.sourceFilePath && doc.sourceLine && onJumpToSource && (
            <button
              className="btn-primary-sm"
              onClick={() => onJumpToSource(doc.sourceFilePath!, doc.sourceLine!, doc.sourceTabId)}
              title="Открыть модуль и перейти на строку определения"
            >
              <ArrowUpRight size={13} /> Перейти к коду (строка {doc.sourceLine})
            </button>
          )}
        </div>

        {doc.directives && doc.directives.length > 0 && (
          <div className="doc-directives-row">
            {doc.directives.map((d, i) => (
              <span key={i} className="doc-directive-pill">
                {d}
              </span>
            ))}
          </div>
        )}

        <div className="doc-section">
          <div className="doc-section-title">
            <Code2 size={13} /> Синтаксис
            <button
              className="doc-copy-btn"
              onClick={() => navigator.clipboard?.writeText(doc.syntax)}
              title="Скопировать сигнатуру"
            >
              <Copy size={11} /> Копировать
            </button>
          </div>
          <pre className="doc-code-block">{doc.syntax}</pre>
        </div>

        <div className="doc-section">
          <div className="doc-section-title">
            <Info size={13} /> Что делает
          </div>
          <div className="doc-summary-box">{doc.summary}</div>
        </div>

        <div className="doc-section">
          <div className="doc-section-title">
            <Layers size={13} /> Принимаемые параметры ({doc.params.length})
          </div>
          {doc.params.length === 0 ? (
            <div className="doc-muted-note">Параметры не требуются.</div>
          ) : (
            <table className="doc-params-table">
              <thead>
                <tr>
                  <th>Параметр</th>
                  <th>Тип / Передача</th>
                  <th>Обязательность / По умолчанию</th>
                  <th>Описание</th>
                </tr>
              </thead>
              <tbody>
                {doc.params.map((p, idx) => (
                  <tr key={`${p.name}_${idx}`}>
                    <td className="doc-param-name">{p.name}</td>
                    <td className="doc-param-type">
                      {p.type || 'Произвольный'}
                      {p.byVal ? ' (Знач)' : ''}
                    </td>
                    <td>
                      {p.defaultValue !== undefined
                        ? `Необяз. (= ${p.defaultValue})`
                        : p.required === false
                          ? 'Необязательный'
                          : 'Обязательный'}
                    </td>
                    <td>{p.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {doc.returns && (
          <div className="doc-section">
            <div className="doc-section-title">Возвращаемое значение</div>
            <div className="doc-kv-box">{doc.returns}</div>
          </div>
        )}

        {doc.availability && (
          <div className="doc-section">
            <div className="doc-section-title">Доступность / Контекст выполнения</div>
            <div className="doc-kv-box">{doc.availability}</div>
          </div>
        )}

        {doc.example && (
          <div className="doc-section">
            <div className="doc-section-title">
              Пример использования
              <button
                className="doc-copy-btn"
                onClick={() => navigator.clipboard?.writeText(doc.example!)}
              >
                <Copy size={11} /> Копировать
              </button>
            </div>
            <pre className="doc-code-block">{doc.example}</pre>
          </div>
        )}

        {doc.calledMethods && doc.calledMethods.length > 0 && (
          <div className="doc-section">
            <div className="doc-section-title">Вызываемые внутри методы ({doc.calledMethods.length})</div>
            <div className="doc-chips">
              {doc.calledMethods.map((m) => (
                <button
                  key={m}
                  className="doc-chip"
                  onClick={() => onOpenRelatedSymbol?.(m)}
                  title={`Открыть справку по ${m}`}
                >
                  {m}()
                </button>
              ))}
            </div>
          </div>
        )}

        {doc.sourceCode && (
          <div className="doc-section">
            <div className="doc-section-title">
              <FileCode2 size={13} /> Исходный код
              {doc.sourceFilePath && <span className="doc-file-path">{doc.sourceFilePath}</span>}
            </div>
            <pre className="doc-code-block doc-source-block">{doc.sourceCode}</pre>
          </div>
        )}
      </div>
    </div>
  );
};
