import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Search } from 'lucide-react';
import { IndexedObject, ObjectDetails } from '../types';
import { IconCategory, IconFormNode, IconModuleNode } from './MetaIcons';

interface QuickSearchModalProps {
  open: boolean;
  initialQuery?: string;
  objects: IndexedObject[];
  onClose: () => void;
  onSelectObject: (obj: IndexedObject) => Promise<ObjectDetails>;
  onOpenBsl: (filePath: string, title: string, subtitle: string, isLocked: boolean) => void;
  onOpenForm: (
    formXmlPath: string,
    modulePath: string,
    title: string,
    subtitle: string,
    isLocked: boolean
  ) => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  open,
  initialQuery = '',
  objects,
  onClose,
  onSelectObject,
  onOpenBsl,
  onOpenForm,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [activeIdx, setActiveIdx] = useState(0);
  const [pickedObj, setPickedObj] = useState<IndexedObject | null>(null);
  const [pickedDetails, setPickedDetails] = useState<ObjectDetails | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setActiveIdx(0);
      setPickedObj(null);
      setPickedDetails(null);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, initialQuery]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return objects.slice(0, 60);
    const scored: { obj: IndexedObject; score: number }[] = [];
    for (const obj of objects) {
      const n = obj.name.toLowerCase();
      const s = obj.synonym.toLowerCase();
      const c = obj.categoryLabel.toLowerCase();
      if (n === q) {
        scored.push({ obj, score: 0 });
      } else if (n.startsWith(q)) {
        scored.push({ obj, score: 1 });
      } else if (n.includes(q)) {
        scored.push({ obj, score: 2 });
      } else if (s.includes(q)) {
        scored.push({ obj, score: 3 });
      } else if (c.includes(q)) {
        scored.push({ obj, score: 4 });
      }
    }
    scored.sort((a, b) => a.score - b.score || a.obj.name.localeCompare(b.obj.name, 'ru'));
    return scored.slice(0, 80).map((x) => x.obj);
  }, [objects, query]);

  const handleChoose = async (obj: IndexedObject) => {
    setPickedObj(obj);
    const det = await onSelectObject(obj);
    setPickedDetails(det);
    // If only 1 module and 0 forms, open directly
    if (det.modules.length === 1 && det.forms.length === 0) {
      const m = det.modules[0];
      onOpenBsl(m.filePath, `${obj.name}: ${m.label}`, `${obj.categoryLabel} • ${obj.synonym}`, obj.isLocked);
      onClose();
    } else if (det.modules.length === 0 && det.forms.length === 1) {
      const f = det.forms[0];
      onOpenForm(f.formXmlPath, f.modulePath, `${obj.name}.Форма ${f.name}`, `${obj.categoryLabel} • ${f.synonym}`, obj.isLocked);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="quick-search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="qs-input-row">
          <Search size={15} className="muted-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
              setPickedObj(null);
              setPickedDetails(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                handleChoose(results[activeIdx]);
              }
            }}
            placeholder="Введите имя или синоним объекта метаданных (например: ЗаказПокупателя, АвансовыйОтчет)..."
          />
          <span className="qs-count">{results.length}</span>
        </div>

        <div className="qs-body">
          <div className="qs-list">
            {results.map((obj, idx) => (
              <div
                key={obj.id}
                className={`qs-item ${idx === activeIdx ? 'active' : ''} ${pickedObj?.id === obj.id ? 'picked' : ''}`}
                onClick={() => {
                  setActiveIdx(idx);
                  handleChoose(obj);
                }}
              >
                <IconCategory category={obj.category} isExtension={obj.sourceSetName !== 'main'} />
                <div className="qs-item-text">
                  <div className="qs-item-title">
                    {obj.name}
                    {obj.isLocked && <Lock size={11} className="lock-icon" />}
                  </div>
                  <div className="qs-item-sub">
                    {obj.categoryLabel} • {obj.synonym}
                  </div>
                </div>
                <span className="badge-mini">{obj.sourceSetName}</span>
              </div>
            ))}
            {results.length === 0 && (
              <div className="panel-empty muted">Объекты не найдены.</div>
            )}
          </div>

          {pickedObj && pickedDetails && (
            <div className="qs-actions-pane">
              <div className="qs-actions-title">
                {pickedObj.name}
                <div className="qs-item-sub">{pickedObj.synonym}</div>
              </div>
              {pickedDetails.modules.map((m) => (
                <button
                  key={m.filePath}
                  className="qs-action-btn"
                  onClick={() => {
                    onOpenBsl(
                      m.filePath,
                      `${pickedObj.name}: ${m.label}`,
                      `${pickedObj.categoryLabel} • ${pickedObj.synonym}`,
                      pickedObj.isLocked
                    );
                    onClose();
                  }}
                >
                  <IconModuleNode /> {m.label}
                </button>
              ))}
              {pickedDetails.forms.map((f) => (
                <button
                  key={f.formXmlPath}
                  className="qs-action-btn"
                  onClick={() => {
                    onOpenForm(
                      f.formXmlPath,
                      f.modulePath,
                      `${pickedObj.name}.Форма ${f.name}`,
                      `${pickedObj.categoryLabel} • ${f.synonym}`,
                      pickedObj.isLocked
                    );
                    onClose();
                  }}
                >
                  <IconFormNode /> Форма: {f.name}
                </button>
              ))}
              {pickedDetails.modules.length === 0 && pickedDetails.forms.length === 0 && (
                <div className="muted-inline">У объекта нет модулей и форм.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
