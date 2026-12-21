import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Loader2,
  Pencil,
  X,
} from 'lucide-react';
import { DebugCalcPathStep, DebugVariable } from '../types';

interface DebugVariableTreeProps {
  variables: DebugVariable[];
  targetId?: string;
  stackLevel?: number;
  onAddWatch?: (expression: string) => void;
  onModified?: () => void;
  emptyText?: string;
}

function formatPathToBslExpr(steps: DebugCalcPathStep[]): string {
  let out = '';
  for (const s of steps) {
    if (s.itemType === 'expression') {
      out = s.expression ?? '';
    } else if (s.itemType === 'property') {
      out = out ? `${out}.${s.property ?? ''}` : (s.property ?? '');
    } else if (s.itemType === 'index') {
      out = `${out}[${s.index ?? 0}]`;
    }
  }
  return out;
}

function valueKindClass(v: DebugVariable): string {
  if (v.isError) return 'dbg-val-error';
  const t = (v.typeName || '').toLowerCase();
  if (t === 'булево' || t === 'boolean') return 'dbg-val-bool';
  if (t === 'число' || t === 'number') return 'dbg-val-num';
  if (t === 'строка' || t === 'string') return 'dbg-val-str';
  if (t === 'неопределено' || t === 'undefined' || t === 'null') return 'dbg-val-null';
  if (t === 'дата' || t === 'date') return 'dbg-val-date';
  return 'dbg-val-obj';
}

const NON_EDITABLE_TYPES = new Set([
  'общиймодуль',
  'commonmodule',
  'глобальныйконтекст',
  'globalcontext',
  'формаклиентскогоприложения',
  'clientapplicationform',
  'таблицаформы',
  'группаформы',
  'полеформы',
  'кнопкаформы',
  'декорацияформы',
  'командаформы',
  'элементыформы',
  'данныеформыструктура',
  'данныеформыколлекция',
  'данныеформыдерево',
  'данныеформыэлементколлекции',
  'данныеформысписокзначений',
]);

function canEditVariable(v: DebugVariable): boolean {
  if (v.path.length === 0 || v.isError) return false;
  if (v.isWritable === false) return false;
  const t = (v.typeName || '').trim().toLowerCase();
  if (NON_EDITABLE_TYPES.has(t)) return false;
  // Don't offer inline text editing for expandable objects unless 1C explicitly marks them writable.
  if (v.expandable && v.isWritable !== true) return false;
  return true;
}

interface VariableRowProps {
  variable: DebugVariable;
  depth: number;
  targetId?: string;
  stackLevel?: number;
  onAddWatch?: (expression: string) => void;
  onModified?: () => void;
}

const VariableRow: React.FC<VariableRowProps> = ({
  variable,
  depth,
  targetId,
  stackLevel,
  onAddWatch,
  onModified,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [children, setChildren] = useState<DebugVariable[] | null>(variable.children ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleExpand = async () => {
    if (!variable.expandable) return;
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (children !== null) return;
    setLoading(true);
    setLoadError(null);
    try {
      const ifaces: ('context' | 'collection' | 'enum')[] = [];
      if (variable.isContext) ifaces.push('context');
      if (variable.isCollection) ifaces.push('collection');
      if (variable.isEnum) ifaces.push('enum');
      if (ifaces.length === 0) ifaces.push('context', 'collection', 'enum');
      const res = await window.ideApi.debugEvalExpr({
        pathSteps: variable.path,
        targetId,
        stackLevel,
        interfaces: ifaces,
      });
      if (res.ok) {
        setChildren(res.children ?? []);
      } else {
        setLoadError(res.error || 'Не удалось раскрыть значение');
        setChildren([]);
      }
    } catch (err) {
      setLoadError(String(err));
      setChildren([]);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    const t = (variable.typeName || '').toLowerCase();
    const initial = t === 'строка' || t === 'string'
      ? `"${variable.value.replace(/^"|"$/g, '')}"`
      : variable.value;
    setEditError(null);
    setEditDraft(initial);
    setEditing(true);
  };

  const cancelEdit = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSaving(false);
    setEditing(false);
    setEditError(null);
  };

  const commitEdit = async () => {
    if (saving) return;
    if (!editDraft.trim()) {
      cancelEdit();
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const res = await window.ideApi.debugModifyVariable({
        pathSteps: variable.path,
        valueExpression: editDraft.trim(),
        targetId,
        stackLevel,
      });
      if (res.ok) {
        setEditing(false);
        setEditError(null);
        onModified?.();
      } else {
        setEditing(false);
        setEditError(res.error || 'Не удалось изменить значение');
      }
    } catch (err) {
      setEditing(false);
      setEditError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const exprText = formatPathToBslExpr(variable.path);
  const editable = canEditVariable(variable);
  const showType =
    Boolean(variable.typeName) &&
    variable.typeName.toLowerCase() !== (variable.value || '').toLowerCase();

  return (
    <>
      <div
        className={`dbg-var-row ${variable.expandable ? 'expandable' : ''}`}
        style={{ paddingLeft: 4 + depth * 12 }}
        onClick={() => {
          if (!editing && variable.expandable) void toggleExpand();
        }}
        title={`${variable.name}: ${variable.value} (${variable.typeName})`}
      >
        <span className="dbg-var-caret">
          {variable.expandable ? (
            loading ? (
              <Loader2 size={13} className="spin" />
            ) : expanded ? (
              <ChevronDown size={13} />
            ) : (
              <ChevronRight size={13} />
            )
          ) : (
            <span className="dbg-var-dot" />
          )}
        </span>
        <span className="dbg-var-name">{variable.name}</span>
        <span className="dbg-var-sep">=</span>
        {editing ? (
          <div className="dbg-var-edit-box" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              value={editDraft}
              autoFocus
              disabled={saving}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                  void commitEdit();
                }
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  cancelEdit();
                }
              }}
            />
            <button
              type="button"
              className="dbg-mini-btn"
              disabled={saving}
              onClick={(e) => {
                e.stopPropagation();
                void commitEdit();
              }}
              title="Применить"
            >
              {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
            </button>
            <button
              type="button"
              className="dbg-mini-btn"
              onClick={cancelEdit}
              title="Отмена"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <>
            <span className={`dbg-var-val ${valueKindClass(variable)}`}>
              {variable.value}
            </span>
            {showType && <span className="dbg-var-type">{variable.typeName}</span>}
            <span className="dbg-var-actions" onClick={(e) => e.stopPropagation()}>
              {editable && (
                <button
                  type="button"
                  className="dbg-mini-btn"
                  title="Изменить значение"
                  onClick={startEdit}
                >
                  <Pencil size={13} />
                </button>
              )}
              <button
                type="button"
                className="dbg-mini-btn"
                title="Копировать значение"
                onClick={() => navigator.clipboard?.writeText(variable.value).catch(() => {})}
              >
                <Copy size={13} />
              </button>
              {onAddWatch && exprText && (
                <button
                  type="button"
                  className="dbg-mini-btn"
                  title="Добавить в Табло"
                  onClick={() => onAddWatch(exprText)}
                >
                  <Eye size={13} />
                </button>
              )}
            </span>
          </>
        )}
      </div>
      {editError && (
        <div
          className="dbg-var-empty dbg-val-error"
          style={{ paddingLeft: 22 + depth * 12, display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>{editError}</span>
          <button
            type="button"
            className="dbg-mini-btn"
            title="Скрыть ошибку"
            onClick={(e) => {
              e.stopPropagation();
              setEditError(null);
            }}
          >
            <X size={12} />
          </button>
        </div>
      )}
      {expanded && (
        <div className="dbg-var-children">
          {loading && (
            <div className="dbg-var-empty" style={{ paddingLeft: 22 + depth * 14 }}>
              Загрузка...
            </div>
          )}
          {!loading && loadError && (
            <div className="dbg-var-empty dbg-val-error" style={{ paddingLeft: 22 + depth * 14 }}>
              {loadError}
            </div>
          )}
          {!loading && !loadError && children && children.length === 0 && (
            <div className="dbg-var-empty" style={{ paddingLeft: 22 + depth * 14 }}>
              Нет вложенных свойств
            </div>
          )}
          {!loading &&
            children &&
            children.map((ch, idx) => (
              <VariableRow
                key={`${ch.name}_${idx}`}
                variable={ch}
                depth={depth + 1}
                targetId={targetId}
                stackLevel={stackLevel}
                onAddWatch={onAddWatch}
                onModified={onModified}
              />
            ))}
        </div>
      )}
    </>
  );
};

export const DebugVariableTree: React.FC<DebugVariableTreeProps> = ({
  variables,
  targetId,
  stackLevel,
  onAddWatch,
  onModified,
  emptyText = 'Нет данных',
}) => {
  if (variables.length === 0) {
    return <div className="dbg-section-empty">{emptyText}</div>;
  }
  return (
    <div className="dbg-var-tree">
      {variables.map((v, idx) => (
        <VariableRow
          key={`${v.name}_${idx}`}
          variable={v}
          depth={0}
          targetId={targetId}
          stackLevel={stackLevel}
          onAddWatch={onAddWatch}
          onModified={onModified}
        />
      ))}
    </div>
  );
};
