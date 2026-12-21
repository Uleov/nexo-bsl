import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  Eye,
  EyeOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DebugBreakpoint } from '../types';

interface BreakpointsModalProps {
  open: boolean;
  breakpoints: DebugBreakpoint[];
  onClose: () => void;
  onJump: (bp: DebugBreakpoint) => void;
  onToggleEnabledMany: (ids: string[], enable: boolean) => void;
  onRemoveMany: (ids: string[]) => void;
  onEditBreakpoint: (bp: DebugBreakpoint) => void;
}

export const BreakpointsModal: React.FC<BreakpointsModalProps> = ({
  open,
  breakpoints,
  onClose,
  onJump,
  onToggleEnabledMany,
  onRemoveMany,
  onEditBreakpoint,
}) => {
  const [filter, setFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) {
      setSelectedIds(new Set());
      setFilter('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? breakpoints.filter(
          (b) =>
            b.moduleTitle.toLowerCase().includes(q) ||
            b.filePath.toLowerCase().includes(q) ||
            String(b.line).includes(q) ||
            (b.condition || '').toLowerCase().includes(q) ||
            (b.codePreview || '').toLowerCase().includes(q)
        )
      : breakpoints;
    return [...list].sort((a, b) => {
      const cmp = a.moduleTitle.localeCompare(b.moduleTitle, 'ru');
      return cmp !== 0 ? cmp : a.line - b.line;
    });
  }, [breakpoints, filter]);

  if (!open) return null;

  const selectedArray = filtered.filter((b) => selectedIds.has(b.id)).map((b) => b.id);
  const allSelected = filtered.length > 0 && selectedArray.length === filtered.length;
  const allFilteredIds = filtered.map((b) => b.id);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allFilteredIds));
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dbg-bp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <span>Список точек останова ({breakpoints.length})</span>
          <button type="button" onClick={onClose} className="tab-close">
            <X size={15} />
          </button>
        </div>

        <div className="dbg-bp-modal-bar">
          <div className="dbg-bp-search">
            <Search size={13} />
            <input
              type="text"
              value={filter}
              autoFocus
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Фильтр по модулю, строке, коду или условию..."
            />
          </div>
          <div className="dbg-bp-batch-actions">
            <button
              type="button"
              className="btn-secondary-sm"
              disabled={selectedArray.length === 0}
              onClick={() => onToggleEnabledMany(selectedArray, true)}
              title="Включить отмеченные точки"
            >
              <Eye size={12} /> Включить ({selectedArray.length})
            </button>
            <button
              type="button"
              className="btn-secondary-sm"
              disabled={selectedArray.length === 0}
              onClick={() => onToggleEnabledMany(selectedArray, false)}
              title="Отключить отмеченные точки"
            >
              <EyeOff size={12} /> Отключить ({selectedArray.length})
            </button>
            <button
              type="button"
              className="btn-secondary-sm dbg-btn-danger"
              disabled={selectedArray.length === 0}
              onClick={() => {
                onRemoveMany(selectedArray);
                setSelectedIds(new Set());
              }}
              title="Удалить отмеченные точки"
            >
              <Trash2 size={12} /> Удалить ({selectedArray.length})
            </button>
          </div>
        </div>

        <div className="dbg-bp-table-wrap">
          {filtered.length === 0 ? (
            <div className="dbg-bp-modal-empty">
              {breakpoints.length === 0
                ? 'Точек останова пока нет. Поставьте точку кликом слева от номера строки или клавишей F9.'
                : 'По фильтру точек останова не найдено.'}
            </div>
          ) : (
            <table className="dbg-bp-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      className="dbg-check"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      title="Выбрать все"
                    />
                  </th>
                  <th style={{ width: 64 }}>Вкл.</th>
                  <th>Модуль</th>
                  <th style={{ width: 70 }}>Строка</th>
                  <th>Код / Условие</th>
                  <th style={{ width: 74 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((bp) => {
                  const isSel = selectedIds.has(bp.id);
                  const hasCond = Boolean(bp.condition?.trim() || (bp.hitCount && bp.hitCount > 0));
                  return (
                    <tr
                      key={bp.id}
                      className={`${bp.enabled ? '' : 'disabled'} ${isSel ? 'selected' : ''}`}
                    >
                      <td>
                        <input
                          type="checkbox"
                          className="dbg-check"
                          checked={isSel}
                          onChange={() => toggleSelect(bp.id)}
                          aria-label="Выбрать точку"
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`dbg-active-pill ${bp.enabled ? 'on' : 'off'}`}
                          onClick={() => onToggleEnabledMany([bp.id], !bp.enabled)}
                          title={bp.enabled ? 'Отключить точку останова' : 'Включить точку останова'}
                        >
                          <span className={`dbg-bp-dot ${!bp.enabled ? 'off' : hasCond ? 'cond' : 'on'}`} />
                          <span>{bp.enabled ? 'Вкл' : 'Выкл'}</span>
                        </button>
                      </td>
                      <td
                        className="dbg-bp-cell-link"
                        title={bp.filePath}
                        onClick={() => {
                          onJump(bp);
                          onClose();
                        }}
                      >
                        {bp.moduleTitle}
                      </td>
                      <td
                        className="dbg-bp-cell-line"
                        onClick={() => {
                          onJump(bp);
                          onClose();
                        }}
                      >
                        :{bp.line}
                      </td>
                      <td className="dbg-bp-cell-code">
                        {bp.codePreview && <div className="dbg-bp-code-line">{bp.codePreview}</div>}
                        {(bp.condition?.trim() || (bp.hitCount && bp.hitCount > 0)) && (
                          <div className="dbg-bp-cond-meta">
                            {bp.condition?.trim() && (
                              <span className="dbg-bp-cond-tag">Условие: {bp.condition.trim()}</span>
                            )}
                            {bp.hitCount && bp.hitCount > 0 ? (
                              <span className="dbg-bp-cond-tag">Проходов: {bp.hitCount}</span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="dbg-bp-row-btns">
                          <button
                            type="button"
                            className="dbg-mini-btn"
                            title="Изменить условие / параметры"
                            onClick={() => onEditBreakpoint(bp)}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="dbg-mini-btn danger"
                            title="Удалить точку"
                            onClick={() => onRemoveMany([bp.id])}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="settings-foot dbg-bp-modal-foot">
          <div className="dbg-bp-foot-left">
            <button
              type="button"
              className="btn-secondary-sm"
              disabled={breakpoints.length === 0}
              onClick={() => onToggleEnabledMany(breakpoints.map((b) => b.id), true)}
            >
              <CheckSquare size={12} /> Включить все
            </button>
            <button
              type="button"
              className="btn-secondary-sm"
              disabled={breakpoints.length === 0}
              onClick={() => onToggleEnabledMany(breakpoints.map((b) => b.id), false)}
            >
              <EyeOff size={12} /> Отключить все
            </button>
            <button
              type="button"
              className="btn-secondary-sm dbg-btn-danger"
              disabled={breakpoints.length === 0}
              onClick={() => {
                onRemoveMany(breakpoints.map((b) => b.id));
                setSelectedIds(new Set());
              }}
            >
              <Trash2 size={12} /> Удалить все
            </button>
          </div>
          <button type="button" className="btn-primary-sm" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};

interface BreakpointConditionModalProps {
  breakpoint: DebugBreakpoint | null;
  onClose: () => void;
  onSave: (updated: DebugBreakpoint) => void;
}

export const BreakpointConditionModal: React.FC<BreakpointConditionModalProps> = ({
  breakpoint,
  onClose,
  onSave,
}) => {
  const [enabled, setEnabled] = useState(true);
  const [condition, setCondition] = useState('');
  const [hitCount, setHitCount] = useState('');
  const [hitCountVariant, setHitCountVariant] = useState<number>(0);

  useEffect(() => {
    if (breakpoint) {
      setEnabled(breakpoint.enabled);
      setCondition(breakpoint.condition ?? '');
      setHitCount(breakpoint.hitCount && breakpoint.hitCount > 0 ? String(breakpoint.hitCount) : '');
      setHitCountVariant(breakpoint.hitCountVariant ?? 0);
    }
  }, [breakpoint]);

  if (!breakpoint) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hc = Number(hitCount.trim());
    onSave({
      ...breakpoint,
      enabled,
      condition: condition.trim() || undefined,
      hitCount: Number.isFinite(hc) && hc > 0 ? Math.floor(hc) : undefined,
      hitCountVariant,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-card dbg-cond-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="settings-head">
          <span>Точка останова — {breakpoint.moduleTitle}:{breakpoint.line}</span>
          <button type="button" onClick={onClose} className="tab-close">
            <X size={15} />
          </button>
        </div>
        <div className="settings-body">
          <div className="settings-row">
            <label>Условие остановки (BSL-выражение)</label>
            <input
              type="text"
              value={condition}
              autoFocus
              onChange={(e) => setCondition(e.target.value)}
              placeholder='Например: Отказ = Истина или Счетчик > 10'
            />
          </div>
          <div className="settings-two-col">
            <div className="settings-row">
              <label>Количество проходов (опционально)</label>
              <input
                type="number"
                min={0}
                value={hitCount}
                onChange={(e) => setHitCount(e.target.value)}
                placeholder="Не ограничено"
              />
            </div>
            <div className="settings-row">
              <label>Режим счётчика проходов</label>
              <select
                value={hitCountVariant}
                onChange={(e) => setHitCountVariant(Number(e.target.value))}
              >
                <option value={0}>Равно (=)</option>
                <option value={1}>Больше или равно (&gt;=)</option>
                <option value={2}>Кратно (%)</option>
              </select>
            </div>
          </div>
          <label className="settings-check">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>Точка останова активна</span>
          </label>
        </div>
        <div className="settings-foot">
          <button type="button" className="btn-secondary-sm" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn-primary-sm">
            Сохранить
          </button>
        </div>
      </form>
    </div>
  );
};
