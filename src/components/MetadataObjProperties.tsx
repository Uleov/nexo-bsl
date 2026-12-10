import React, { useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { MetadataObjectModel } from '../types';
import { getPropertySchemaForCategory, PropFieldDef } from '../metadata/propertySchemas';

function xmlTagHasValue(raw: Record<string, string | boolean | string[]>, tag: string): boolean {
  return Object.prototype.hasOwnProperty.call(raw, tag);
}

const CategoryBlock: React.FC<{
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, open, onToggle, children }) => (
  <div className="pg-category">
    <div className="pg-cat-head" onClick={onToggle}>
      {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      <span>{title}</span>
    </div>
    {open && <div className="pg-cat-body">{children}</div>}
  </div>
);

const RowItem: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="pg-row">
    <div className="pg-label" title={label}>
      {label}
    </div>
    <div className="pg-val">{children}</div>
  </div>
);

export const MetadataObjProperties: React.FC<{
  model: MetadataObjectModel;
  groupByCategory: boolean;
  openGroups: Record<string, boolean>;
  toggleGroup: (k: string) => void;
  matchesSearch: (s: string) => boolean;
  onHoverHint: (text: string) => void;
  onChange: (next: MetadataObjectModel) => void;
  onOpenModule: (filePath: string, label: string, exists: boolean, kind: string) => void;
  onOpenEditor: () => void;
}> = ({
  model,
  groupByCategory,
  openGroups,
  toggleGroup,
  matchesSearch,
  onHoverHint,
  onChange,
  onOpenModule,
  onOpenEditor,
}) => {
  const ro = model.isLocked;
  const raw = model.rawProps ?? {};
  const groups = useMemo(() => getPropertySchemaForCategory(model.category), [model.category]);

  const patchTop = (p: Partial<MetadataObjectModel>) => {
    if (ro) return;
    onChange({ ...model, ...p });
  };

  const patchRaw = (xmlTag: string, val: string | boolean | string[]) => {
    if (ro) return;
    onChange({
      ...model,
      rawProps: {
        ...raw,
        [xmlTag]: val,
      },
    });
  };

  const getVal = (f: PropFieldDef): string | boolean | string[] => {
    if (xmlTagHasValue(raw, f.xmlTag)) return raw[f.xmlTag];
    if (f.defaultValue !== undefined) return f.defaultValue;
    return f.kind === 'checkbox' ? false : f.kind === 'list' ? [] : '';
  };

  const formRefOptions = useMemo(
    () =>
      model.forms.map((fm) => ({
        value: `${model.xmlTag}.${model.name}.Form.${fm.name}`,
        label: fm.name,
      })),
    [model.forms, model.xmlTag, model.name]
  );

  const renderField = (f: PropFieldDef) => {
    if (!matchesSearch(f.label) && !matchesSearch(f.xmlTag)) return null;
    const val = getVal(f);
    const desc = f.description || f.label;

    if (f.kind === 'checkbox') {
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <input
              type="checkbox"
              checked={Boolean(val)}
              disabled={ro}
              onChange={(e) => patchRaw(f.xmlTag, e.target.checked)}
            />
          </RowItem>
        </div>
      );
    }

    if (f.kind === 'select') {
      const strVal = String(val ?? '');
      const hasOpt = (f.options ?? []).some((o) => o.value === strVal);
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <select
              value={strVal}
              disabled={ro}
              onChange={(e) => patchRaw(f.xmlTag, e.target.value)}
            >
              {!hasOpt && strVal && <option value={strVal}>{strVal}</option>}
              {(f.options ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </RowItem>
        </div>
      );
    }

    if (f.kind === 'formRef') {
      const strVal = String(val ?? '');
      const hasInList = formRefOptions.some((o) => o.value === strVal);
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <select
              value={strVal}
              disabled={ro}
              onChange={(e) => patchRaw(f.xmlTag, e.target.value)}
            >
              <option value="">(не задана)</option>
              {!hasInList && strVal && (
                <option value={strVal}>{strVal.split('.').pop() || strVal}</option>
              )}
              {formRefOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </RowItem>
        </div>
      );
    }

    if (f.kind === 'number') {
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <input
              type="number"
              min={0}
              value={String(val ?? '0')}
              disabled={ro}
              onChange={(e) => patchRaw(f.xmlTag, e.target.value)}
            />
          </RowItem>
        </div>
      );
    }

    if (f.kind === 'list') {
      const strVal = Array.isArray(val) ? val.join(', ') : String(val ?? '');
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <input
              type="text"
              value={strVal}
              disabled={ro}
              placeholder="через запятую..."
              onChange={(e) =>
                patchRaw(
                  f.xmlTag,
                  e.target.value
                    .split(/[,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                )
              }
            />
          </RowItem>
        </div>
      );
    }

    if (f.kind === 'textarea') {
      return (
        <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
          <RowItem label={f.label}>
            <textarea
              className="pg-textarea"
              rows={2}
              value={String(val ?? '')}
              disabled={ro}
              onChange={(e) => patchRaw(f.xmlTag, e.target.value)}
            />
          </RowItem>
        </div>
      );
    }

    return (
      <div key={f.xmlTag} onMouseEnter={() => onHoverHint(desc)} onFocus={() => onHoverHint(desc)}>
        <RowItem label={f.label}>
          <input
            type="text"
            value={String(val ?? '')}
            disabled={ro}
            onChange={(e) => patchRaw(f.xmlTag, e.target.value)}
          />
        </RowItem>
      </div>
    );
  };

  const c = model.category;
  const flatSortedFields = useMemo(
    () => groups.flatMap((g) => g.fields).sort((a, b) => a.label.localeCompare(b.label, 'ru')),
    [groups]
  );

  return (
    <>
      <CategoryBlock title="Основные:" open={openGroups.main ?? true} onToggle={() => toggleGroup('main')}>
        {matchesSearch('Имя') && (
          <div onMouseEnter={() => onHoverHint('Имя объекта метаданных')}>
            <RowItem label="Имя">
              <input type="text" value={model.name} disabled={ro} onChange={(e) => patchTop({ name: e.target.value })} />
            </RowItem>
          </div>
        )}
        {matchesSearch('Синоним') && (
          <div onMouseEnter={() => onHoverHint('Представление объекта для пользователя')}>
            <RowItem label="Синоним">
              <input type="text" value={model.synonym} disabled={ro} onChange={(e) => patchTop({ synonym: e.target.value })} />
            </RowItem>
          </div>
        )}
        {matchesSearch('Комментарий') && (
          <div onMouseEnter={() => onHoverHint('Служебный комментарий разработчика')}>
            <RowItem label="Комментарий">
              <input type="text" value={model.comment} disabled={ro} onChange={(e) => patchTop({ comment: e.target.value })} />
            </RowItem>
          </div>
        )}

        {model.modules.length > 0 && <div className="pg-sep" />}

        {model.modules.map((m) =>
          matchesSearch(m.label) ? (
            <div key={m.kind} onMouseEnter={() => onHoverHint(`Открыть ${m.label.toLowerCase()} (BSL)`)}>
              <RowItem label={m.label}>
                <button
                  type="button"
                  className="pg-link-btn"
                  onClick={() => onOpenModule(m.filePath, m.label, m.exists, m.kind)}
                >
                  {m.exists ? 'Открыть' : ro ? 'Отсутствует' : 'Создать и открыть'}
                </button>
              </RowItem>
            </div>
          ) : null
        )}

        {c === 'HTTPServices' && matchesSearch('Шаблоны URL') && (
          <RowItem label="Шаблоны URL">
            <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
              Открыть ({model.urlTemplates?.length ?? 0})
            </button>
          </RowItem>
        )}
        {c === 'WebServices' && matchesSearch('Операции') && (
          <RowItem label="Операции">
            <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
              Открыть ({model.wsOperations?.length ?? 0})
            </button>
          </RowItem>
        )}
        {c === 'IntegrationServices' && matchesSearch('Каналы') && (
          <RowItem label="Каналы">
            <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
              Открыть ({model.integrationChannels?.length ?? 0})
            </button>
          </RowItem>
        )}
        {(c === 'Constants' ||
          c === 'SessionParameters' ||
          c === 'DefinedTypes' ||
          c === 'CommonAttributes' ||
          c === 'FilterCriteria' ||
          c === 'ChartsOfCharacteristicTypes') &&
          matchesSearch('Тип') && (
            <RowItem label="Тип">
              <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                {(model.valueTypes ?? []).slice(0, 2).join(', ') || 'Настроить...'}
              </button>
            </RowItem>
          )}

        {matchesSearch('Окно редактирования') && (
          <div onMouseEnter={() => onHoverHint('Открыть полноценное окно редактирования объекта метаданных')}>
            <RowItem label="Окно редактирования">
              <button type="button" className="pg-link-btn" onClick={onOpenEditor}>
                Открыть
              </button>
            </RowItem>
          </div>
        )}
      </CategoryBlock>

      {groupByCategory ? (
        groups.map((grp) => {
          const rendered = grp.fields.map(renderField).filter(Boolean);
          if (rendered.length === 0) return null;
          return (
            <CategoryBlock
              key={grp.id}
              title={grp.title}
              open={openGroups[grp.id] ?? true}
              onToggle={() => toggleGroup(grp.id)}
            >
              {rendered}
            </CategoryBlock>
          );
        })
      ) : (
        <CategoryBlock title="Все свойства (А-Я):" open={true} onToggle={() => undefined}>
          {flatSortedFields.map(renderField)}
        </CategoryBlock>
      )}
    </>
  );
};
