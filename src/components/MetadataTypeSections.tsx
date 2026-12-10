import React, { useState } from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import {
  AccountingFlagInfo,
  HttpMethodInfo,
  HttpUrlTemplateInfo,
  IntegrationChannelInfo,
  JournalColumnInfo,
  MetadataObjectModel,
  WebServiceOperationInfo,
  WebServiceParamInfo,
} from '../types';

interface Props {
  section: string;
  model: MetadataObjectModel;
  readOnly: boolean;
  patch: (p: Partial<MetadataObjectModel>) => void;
  onOpenPrimaryModule?: () => void;
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS', 'MERGE', 'CONNECT', 'ANY'];

const EVENT_SUBSCRIPTION_EVENTS = [
  'BeforeWrite',
  'OnWrite',
  'Posting',
  'UndoPosting',
  'BeforeDelete',
  'FillCheckProcessing',
  'Filling',
  'OnCopy',
  'PresentationGetProcessing',
  'ChoiceDataGetProcessing',
  'BeforeWriteAtServer',
  'OnSetNewCode',
  'OnSetNewNumber',
];

const QUICK_1C_TYPES = [
  { id: 'xs:string', label: 'Строка' },
  { id: 'xs:decimal', label: 'Число' },
  { id: 'xs:boolean', label: 'Булево' },
  { id: 'xs:dateTime', label: 'Дата' },
  { id: 'v8:UUID', label: 'УникальныйИдентификатор' },
  { id: 'v8:ValueStorage', label: 'ХранилищеЗначения' },
];

function StringListEditor({
  title,
  placeholder,
  items,
  readOnly,
  onChange,
}: {
  title: string;
  placeholder: string;
  items: string[];
  readOnly: boolean;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v || items.includes(v)) return;
    onChange([...items, v]);
    setDraft('');
  };

  return (
    <div className="md-list-box">
      <div className="md-sub-caption">{title} ({items.length}):</div>
      {!readOnly && (
        <div className="md-inline-add">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="md-btn" onClick={add}>
            <Plus size={12} color="#16a34a" /> Добавить
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <div className="md-empty-note">Список пуст</div>
      ) : (
        <div className="md-chip-list">
          {items.map((it) => (
            <div key={it} className="md-data-row">
              <span className="md-row-name" style={{ fontFamily: 'Consolas, monospace', fontSize: 12 }}>
                {it}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  className="md-row-del"
                  onClick={() => onChange(items.filter((x) => x !== it))}
                  title="Удалить"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const MetadataTypeSections: React.FC<Props> = ({
  section,
  model,
  readOnly,
  patch,
  onOpenPrimaryModule,
}) => {
  // 1. HTTP-сервис: Корневой URL, сеансы, Шаблоны URL и Методы
  if (section === 'httpService') {
    const templates = model.urlTemplates ?? [];
    const updateTemplates = (next: HttpUrlTemplateInfo[]) => patch({ urlTemplates: next });

    const addTemplate = () => {
      const idx = templates.length + 1;
      updateTemplates([
        ...templates,
        {
          uuid: '',
          name: `ШаблонURL${idx}`,
          synonym: `Шаблон URL ${idx}`,
          comment: '',
          template: `/endpoint${idx}`,
          methods: [
            {
              uuid: '',
              name: 'Получить',
              synonym: 'Получить',
              comment: '',
              httpMethod: 'GET',
              handler: `ШаблонURL${idx}Получить`,
            },
          ],
        },
      ]);
    };

    const addMethod = (tIdx: number) => {
      const ut = templates[tIdx];
      const mIdx = ut.methods.length + 1;
      const newM: HttpMethodInfo = {
        uuid: '',
        name: `Метод${mIdx}`,
        synonym: `Метод ${mIdx}`,
        comment: '',
        httpMethod: 'POST',
        handler: `${ut.name}Метод${mIdx}`,
      };
      const next = templates.map((t, i) => (i === tIdx ? { ...t, methods: [...t.methods, newM] } : t));
      updateTemplates(next);
    };

    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Корневой URL:</label>
          <input
            value={model.rootURL ?? ''}
            disabled={readOnly}
            placeholder="например: api или billing"
            onChange={(e) => patch({ rootURL: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Повторное использование сеансов:</label>
          <select
            value={model.reuseSessions ?? 'DontUse'}
            disabled={readOnly}
            onChange={(e) => patch({ reuseSessions: e.target.value as MetadataObjectModel['reuseSessions'] })}
          >
            <option value="DontUse">Не использовать</option>
            <option value="AutoUse">Использовать автоматически</option>
            <option value="Use">Использовать</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Время жизни сеанса (сек):</label>
          <input
            type="number"
            min={0}
            value={model.sessionMaxAge ?? 20}
            disabled={readOnly}
            onChange={(e) => patch({ sessionMaxAge: Number(e.target.value) || 0 })}
          />
        </div>

        <div className="md-section-divider" />
        <div className="md-data-toolbar" style={{ padding: 0 }}>
          <span className="md-sub-caption" style={{ margin: 0 }}>
            Шаблоны URL ({templates.length})
          </span>
          {!readOnly && (
            <button type="button" className="md-btn" onClick={addTemplate}>
              <Plus size={12} color="#16a34a" /> Добавить шаблон URL
            </button>
          )}
          {onOpenPrimaryModule && (
            <button type="button" className="md-btn" onClick={onOpenPrimaryModule}>
              <Code2 size={12} color="#3b82f6" /> Открыть модуль
            </button>
          )}
        </div>

        {templates.length === 0 ? (
          <div className="md-empty-note">Нет шаблонов URL. Нажмите «Добавить шаблон URL».</div>
        ) : (
          templates.map((ut, tIdx) => (
            <div key={ut.uuid || `${ut.name}-${tIdx}`} className="md-nested-card">
              <div className="md-nested-card-head">
                <input
                  value={ut.name}
                  disabled={readOnly}
                  placeholder="Имя шаблона"
                  style={{ width: 170, fontWeight: 600 }}
                  onChange={(e) =>
                    updateTemplates(templates.map((x, i) => (i === tIdx ? { ...x, name: e.target.value } : x)))
                  }
                />
                <input
                  value={ut.template}
                  disabled={readOnly}
                  placeholder="/path/{Параметр}/*"
                  style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                  onChange={(e) =>
                    updateTemplates(templates.map((x, i) => (i === tIdx ? { ...x, template: e.target.value } : x)))
                  }
                />
                {!readOnly && (
                  <>
                    <button type="button" className="md-btn" onClick={() => addMethod(tIdx)}>
                      <Plus size={12} color="#16a34a" /> Метод
                    </button>
                    <button
                      type="button"
                      className="md-row-del"
                      title="Удалить шаблон URL"
                      onClick={() => updateTemplates(templates.filter((_, i) => i !== tIdx))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>

              <div className="md-nested-card-body">
                {ut.methods.length === 0 ? (
                  <div className="md-empty-note" style={{ padding: '4px 0' }}>
                    Нет методов. Нажмите «+ Метод».
                  </div>
                ) : (
                  ut.methods.map((mt, mIdx) => (
                    <div key={mt.uuid || `${mt.name}-${mIdx}`} className="md-nested-row">
                      <select
                        value={mt.httpMethod}
                        disabled={readOnly}
                        style={{ width: 96, fontWeight: 600 }}
                        onChange={(e) =>
                          updateTemplates(
                            templates.map((x, i) =>
                              i === tIdx
                                ? {
                                    ...x,
                                    methods: x.methods.map((m, j) =>
                                      j === mIdx ? { ...m, httpMethod: e.target.value } : m
                                    ),
                                  }
                                : x
                            )
                          )
                        }
                      >
                        {HTTP_METHODS.map((hm) => (
                          <option key={hm} value={hm}>
                            {hm}
                          </option>
                        ))}
                      </select>
                      <input
                        value={mt.name}
                        disabled={readOnly}
                        placeholder="Имя метода"
                        style={{ width: 140 }}
                        onChange={(e) =>
                          updateTemplates(
                            templates.map((x, i) =>
                              i === tIdx
                                ? {
                                    ...x,
                                    methods: x.methods.map((m, j) =>
                                      j === mIdx ? { ...m, name: e.target.value } : m
                                    ),
                                  }
                                : x
                            )
                          )
                        }
                      />
                      <input
                        value={mt.handler}
                        disabled={readOnly}
                        placeholder="Обработчик в модуле (Функция)"
                        style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                        onChange={(e) =>
                          updateTemplates(
                            templates.map((x, i) =>
                              i === tIdx
                                ? {
                                    ...x,
                                    methods: x.methods.map((m, j) =>
                                      j === mIdx ? { ...m, handler: e.target.value } : m
                                    ),
                                  }
                                : x
                            )
                          )
                        }
                      />
                      {!readOnly && (
                        <button
                          type="button"
                          className="md-row-del"
                          title="Удалить метод"
                          onClick={() =>
                            updateTemplates(
                              templates.map((x, i) =>
                                i === tIdx ? { ...x, methods: x.methods.filter((_, j) => j !== mIdx) } : x
                              )
                            )
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))
        )}
        <div className="md-hint-text">
          При сохранении для всех новых обработчиков автоматически создаются заготовки функций в Ext/Module.bsl.
        </div>
      </div>
    );
  }

  // 2. Web-сервис: URI, публикация, Операции и Параметры
  if (section === 'webService') {
    const ops = model.wsOperations ?? [];
    const updateOps = (next: WebServiceOperationInfo[]) => patch({ wsOperations: next });

    const addOp = () => {
      const idx = ops.length + 1;
      updateOps([
        ...ops,
        {
          uuid: '',
          name: `Операция${idx}`,
          synonym: `Операция ${idx}`,
          comment: '',
          returnType: 'xs:string',
          nillable: true,
          transactioned: false,
          procedureName: `Операция${idx}`,
          parameters: [],
        },
      ]);
    };

    const addParam = (oIdx: number) => {
      const pIdx = ops[oIdx].parameters.length + 1;
      const newP: WebServiceParamInfo = {
        uuid: '',
        name: `Параметр${pIdx}`,
        synonym: `Параметр ${pIdx}`,
        comment: '',
        valueType: 'xs:string',
        nillable: false,
        direction: 'In',
      };
      updateOps(ops.map((o, i) => (i === oIdx ? { ...o, parameters: [...o.parameters, newP] } : o)));
    };

    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Пространство имён (URI):</label>
          <input
            value={model.namespace ?? ''}
            disabled={readOnly}
            placeholder="http://example.org/service"
            onChange={(e) => patch({ namespace: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Имя файла публикации (.1cws):</label>
          <input
            value={model.descriptorFileName ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ descriptorFileName: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Повторное использование сеансов:</label>
          <select
            value={model.reuseSessions ?? 'DontUse'}
            disabled={readOnly}
            onChange={(e) => patch({ reuseSessions: e.target.value as MetadataObjectModel['reuseSessions'] })}
          >
            <option value="DontUse">Не использовать</option>
            <option value="AutoUse">Использовать автоматически</option>
            <option value="Use">Использовать</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Время жизни сеанса (сек):</label>
          <input
            type="number"
            min={0}
            value={model.sessionMaxAge ?? 20}
            disabled={readOnly}
            onChange={(e) => patch({ sessionMaxAge: Number(e.target.value) || 0 })}
          />
        </div>

        <div className="md-section-divider" />
        <div className="md-data-toolbar" style={{ padding: 0 }}>
          <span className="md-sub-caption" style={{ margin: 0 }}>
            Операции ({ops.length})
          </span>
          {!readOnly && (
            <button type="button" className="md-btn" onClick={addOp}>
              <Plus size={12} color="#16a34a" /> Добавить операцию
            </button>
          )}
          {onOpenPrimaryModule && (
            <button type="button" className="md-btn" onClick={onOpenPrimaryModule}>
              <Code2 size={12} color="#3b82f6" /> Открыть модуль
            </button>
          )}
        </div>

        {ops.map((op, oIdx) => (
          <div key={op.uuid || `${op.name}-${oIdx}`} className="md-nested-card">
            <div className="md-nested-card-head">
              <input
                value={op.name}
                disabled={readOnly}
                placeholder="Имя операции"
                style={{ width: 150, fontWeight: 600 }}
                onChange={(e) =>
                  updateOps(ops.map((x, i) => (i === oIdx ? { ...x, name: e.target.value } : x)))
                }
              />
              <input
                value={op.returnType}
                disabled={readOnly}
                placeholder="Возвращаемый тип (xs:string)"
                style={{ width: 145, fontFamily: 'Consolas, monospace' }}
                onChange={(e) =>
                  updateOps(ops.map((x, i) => (i === oIdx ? { ...x, returnType: e.target.value } : x)))
                }
              />
              <input
                value={op.procedureName}
                disabled={readOnly}
                placeholder="Имя процедуры"
                style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                onChange={(e) =>
                  updateOps(ops.map((x, i) => (i === oIdx ? { ...x, procedureName: e.target.value } : x)))
                }
              />
              {!readOnly && (
                <>
                  <button type="button" className="md-btn" onClick={() => addParam(oIdx)}>
                    <Plus size={12} color="#16a34a" /> Параметр
                  </button>
                  <button
                    type="button"
                    className="md-row-del"
                    onClick={() => updateOps(ops.filter((_, i) => i !== oIdx))}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
            <div className="md-nested-card-body">
              {op.parameters.map((pm, pIdx) => (
                <div key={pm.uuid || `${pm.name}-${pIdx}`} className="md-nested-row">
                  <select
                    value={pm.direction}
                    disabled={readOnly}
                    style={{ width: 76 }}
                    onChange={(e) =>
                      updateOps(
                        ops.map((x, i) =>
                          i === oIdx
                            ? {
                                ...x,
                                parameters: x.parameters.map((p, j) =>
                                  j === pIdx ? { ...p, direction: e.target.value } : p
                                ),
                              }
                            : x
                        )
                      )
                    }
                  >
                    <option value="In">In</option>
                    <option value="Out">Out</option>
                    <option value="InOut">InOut</option>
                  </select>
                  <input
                    value={pm.name}
                    disabled={readOnly}
                    placeholder="Имя параметра"
                    style={{ width: 150 }}
                    onChange={(e) =>
                      updateOps(
                        ops.map((x, i) =>
                          i === oIdx
                            ? {
                                ...x,
                                parameters: x.parameters.map((p, j) =>
                                  j === pIdx ? { ...p, name: e.target.value } : p
                                ),
                              }
                            : x
                        )
                      )
                    }
                  />
                  <input
                    value={pm.valueType}
                    disabled={readOnly}
                    placeholder="xs:string"
                    style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                    onChange={(e) =>
                      updateOps(
                        ops.map((x, i) =>
                          i === oIdx
                            ? {
                                ...x,
                                parameters: x.parameters.map((p, j) =>
                                  j === pIdx ? { ...p, valueType: e.target.value } : p
                                ),
                              }
                            : x
                        )
                      )
                    }
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      className="md-row-del"
                      onClick={() =>
                        updateOps(
                          ops.map((x, i) =>
                            i === oIdx ? { ...x, parameters: x.parameters.filter((_, j) => j !== pIdx) } : x
                          )
                        )
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 3. Сервис интеграции
  if (section === 'integrationService') {
    const channels = model.integrationChannels ?? [];
    const updateChannels = (next: IntegrationChannelInfo[]) => patch({ integrationChannels: next });
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Адрес внешнего сервиса:</label>
          <input
            value={model.externalIntegrationServiceAddress ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ externalIntegrationServiceAddress: e.target.value })}
          />
        </div>
        <div className="md-section-divider" />
        <div className="md-data-toolbar" style={{ padding: 0 }}>
          <span className="md-sub-caption" style={{ margin: 0 }}>
            Каналы ({channels.length})
          </span>
          {!readOnly && (
            <button
              type="button"
              className="md-btn"
              onClick={() =>
                updateChannels([
                  ...channels,
                  {
                    uuid: '',
                    name: `Канал${channels.length + 1}`,
                    synonym: '',
                    comment: '',
                    externalChannelName: '',
                    direction: 'Receive',
                    receiveHandler: '',
                    transactioned: false,
                  },
                ])
              }
            >
              <Plus size={12} color="#16a34a" /> Добавить канал
            </button>
          )}
        </div>
        {channels.map((ch, idx) => (
          <div key={ch.uuid || idx} className="md-nested-card">
            <div className="md-nested-card-head">
              <input
                value={ch.name}
                disabled={readOnly}
                style={{ width: 160, fontWeight: 600 }}
                onChange={(e) =>
                  updateChannels(channels.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                }
              />
              <select
                value={ch.direction}
                disabled={readOnly}
                style={{ width: 110 }}
                onChange={(e) =>
                  updateChannels(channels.map((x, i) => (i === idx ? { ...x, direction: e.target.value } : x)))
                }
              >
                <option value="Receive">Получение</option>
                <option value="Send">Отправка</option>
              </select>
              <input
                value={ch.receiveHandler}
                disabled={readOnly}
                placeholder="Обработчик получения сообщения"
                style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                onChange={(e) =>
                  updateChannels(
                    channels.map((x, i) => (i === idx ? { ...x, receiveHandler: e.target.value } : x))
                  )
                }
              />
              {!readOnly && (
                <button
                  type="button"
                  className="md-row-del"
                  onClick={() => updateChannels(channels.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
            <div className="md-nested-card-body">
              <input
                value={ch.externalChannelName}
                disabled={readOnly}
                placeholder="Имя канала во внешнем сервисе интеграции"
                style={{ width: '100%', fontFamily: 'Consolas, monospace' }}
                onChange={(e) =>
                  updateChannels(
                    channels.map((x, i) => (i === idx ? { ...x, externalChannelName: e.target.value } : x))
                  )
                }
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 4. Подписка на событие
  if (section === 'eventSubscription') {
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Событие:</label>
          <select
            value={model.eventName ?? 'BeforeWrite'}
            disabled={readOnly}
            onChange={(e) => patch({ eventName: e.target.value })}
          >
            {EVENT_SUBSCRIPTION_EVENTS.map((ev) => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>
        </div>
        <div className="md-field-row">
          <label>Обработчик:</label>
          <input
            value={model.eventHandler ?? ''}
            disabled={readOnly}
            placeholder="CommonModule.ИмяМодуля.ИмяПроцедуры"
            style={{ fontFamily: 'Consolas, monospace' }}
            onChange={(e) => patch({ eventHandler: e.target.value })}
          />
        </div>
        <StringListEditor
          title="Источники события (Source)"
          placeholder="например: cfg:DocumentObject.ЗаказКлиента"
          items={model.eventSourceTypes ?? []}
          readOnly={readOnly}
          onChange={(next) => patch({ eventSourceTypes: next })}
        />
      </div>
    );
  }

  // 5. Регламентное задание
  if (section === 'scheduledJob') {
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Имя метода:</label>
          <input
            value={model.methodName ?? ''}
            disabled={readOnly}
            placeholder="CommonModule.ИмяМодуля.ИмяПроцедуры"
            style={{ fontFamily: 'Consolas, monospace' }}
            onChange={(e) => patch({ methodName: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Ключ:</label>
          <input
            value={model.jobKey ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ jobKey: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Описание:</label>
          <input
            value={model.jobDescription ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ jobDescription: e.target.value })}
          />
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.jobUse)}
            disabled={readOnly}
            onChange={(e) => patch({ jobUse: e.target.checked })}
          />
          <span>Использование (активно)</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.jobPredefined)}
            disabled={readOnly}
            onChange={(e) => patch({ jobPredefined: e.target.checked })}
          />
          <span>Предопределённое задание</span>
        </label>
        <div className="md-field-row">
          <label>Повторов при ошибке:</label>
          <input
            type="number"
            min={0}
            value={model.restartCountOnFailure ?? 3}
            disabled={readOnly}
            onChange={(e) => patch({ restartCountOnFailure: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="md-field-row">
          <label>Интервал повтора (сек):</label>
          <input
            type="number"
            min={0}
            value={model.restartIntervalOnFailure ?? 10}
            disabled={readOnly}
            onChange={(e) => patch({ restartIntervalOnFailure: Number(e.target.value) || 0 })}
          />
        </div>
      </div>
    );
  }

  // 6. Подсистема
  if (section === 'subsystemCfg') {
    return (
      <div className="md-form-grid">
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.includeInCommandInterface !== false}
            disabled={readOnly}
            onChange={(e) => patch({ includeInCommandInterface: e.target.checked })}
          />
          <span>Включать в командный интерфейс</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.useOneCommand)}
            disabled={readOnly}
            onChange={(e) => patch({ useOneCommand: e.target.checked })}
          />
          <span>Использовать одну команду</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.includeHelpInContents !== false}
            disabled={readOnly}
            onChange={(e) => patch({ includeHelpInContents: e.target.checked })}
          />
          <span>Включать справку в содержание</span>
        </label>
        <StringListEditor
          title="Состав подсистемы (Content)"
          placeholder="например: Document.ЗаказКлиента или Catalog.Номенклатура"
          items={model.subsystemContent ?? []}
          readOnly={readOnly}
          onChange={(next) => patch({ subsystemContent: next })}
        />
      </div>
    );
  }

  // 7. Общая команда / Группа команд
  if (section === 'commandCfg') {
    return (
      <div className="md-form-grid">
        {model.category === 'CommonCommands' ? (
          <>
            <div className="md-field-row">
              <label>Группа:</label>
              <input
                value={model.commandGroup ?? 'ActionsPanelTools'}
                disabled={readOnly}
                placeholder="ActionsPanelTools / NavigationPanelOrdinary"
                onChange={(e) => patch({ commandGroup: e.target.value })}
              />
            </div>
            <div className="md-field-row">
              <label>Сочетание клавиш:</label>
              <input
                value={model.shortcut ?? ''}
                disabled={readOnly}
                placeholder="например: Ctrl+Shift+K"
                onChange={(e) => patch({ shortcut: e.target.value })}
              />
            </div>
            <div className="md-field-row">
              <label>Режим параметра:</label>
              <select
                value={model.parameterUseMode ?? 'Single'}
                disabled={readOnly}
                onChange={(e) => patch({ parameterUseMode: e.target.value })}
              >
                <option value="Single">Одиночный</option>
                <option value="Multiple">Множественный</option>
              </select>
            </div>
            <label className="md-check-row">
              <input
                type="checkbox"
                checked={Boolean(model.modifiesData)}
                disabled={readOnly}
                onChange={(e) => patch({ modifiesData: e.target.checked })}
              />
              <span>Изменяет сохраняемые данные</span>
            </label>
          </>
        ) : (
          <div className="md-field-row">
            <label>Категория:</label>
            <select
              value={model.commandCategory ?? 'ActionsPanel'}
              disabled={readOnly}
              onChange={(e) => patch({ commandCategory: e.target.value })}
            >
              <option value="NavigationPanel">Панель навигации</option>
              <option value="ActionsPanel">Панель действий</option>
              <option value="FormNavigationPanel">Панель навигации формы</option>
              <option value="FormCommandBar">Командная панель формы</option>
            </select>
          </div>
        )}
        <div className="md-field-row">
          <label>Представление:</label>
          <select
            value={model.representation ?? 'Auto'}
            disabled={readOnly}
            onChange={(e) => patch({ representation: e.target.value })}
          >
            <option value="Auto">Авто</option>
            <option value="Picture">Картинка</option>
            <option value="Text">Текст</option>
            <option value="PictureAndText">Картинка и текст</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Подсказка:</label>
          <input
            value={model.toolTip ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ toolTip: e.target.value })}
          />
        </div>
      </div>
    );
  }

  // 8. Функциональные опции / Параметры ФО
  if (section === 'functionalOption') {
    if (model.category === 'FunctionalOptionsParameters') {
      return (
        <div className="md-form-grid">
          <StringListEditor
            title="Использование (Use)"
            placeholder="например: Catalog.Организации"
            items={model.fopUse ?? []}
            readOnly={readOnly}
            onChange={(next) => patch({ fopUse: next })}
          />
        </div>
      );
    }
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Хранение (Location):</label>
          <input
            value={model.foLocation ?? ''}
            disabled={readOnly}
            placeholder="Constant.ИмяКонстанты"
            style={{ fontFamily: 'Consolas, monospace' }}
            onChange={(e) => patch({ foLocation: e.target.value })}
          />
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.foPrivilegedGetMode !== false}
            disabled={readOnly}
            onChange={(e) => patch({ foPrivilegedGetMode: e.target.checked })}
          />
          <span>Привилегированный режим при получении</span>
        </label>
        <StringListEditor
          title="Состав (Content)"
          placeholder="например: Document.ЗаказКлиента"
          items={model.foContent ?? []}
          readOnly={readOnly}
          onChange={(next) => patch({ foContent: next })}
        />
      </div>
    );
  }

  // 9. Тип значения (Константа, Параметр сеанса, Определяемый тип, Общий реквизит, Критерий отбора, ПВХ)
  if (section === 'valueType') {
    const types = model.valueTypes ?? ['xs:string'];
    const toggleQuickType = (tid: string) => {
      if (readOnly) return;
      const next = types.includes(tid)
        ? types.filter((t) => t !== tid)
        : [...types, tid];
      patch({ valueTypes: next.length > 0 ? next : ['xs:string'] });
    };

    return (
      <div className="md-form-grid">
        <div className="md-sub-caption">Базовые типы значения:</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {QUICK_1C_TYPES.map((qt) => (
            <label key={qt.id} className="md-check-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={types.includes(qt.id)}
                disabled={readOnly}
                onChange={() => toggleQuickType(qt.id)}
              />
              <span>{qt.label}</span>
            </label>
          ))}
        </div>

        {types.includes('xs:string') && (
          <div className="md-field-row">
            <label>Длина строки (0 = неогр.):</label>
            <input
              type="number"
              min={0}
              value={model.valueStringLength ?? '50'}
              disabled={readOnly}
              onChange={(e) => patch({ valueStringLength: e.target.value })}
            />
          </div>
        )}
        {types.includes('xs:decimal') && (
          <>
            <div className="md-field-row">
              <label>Длина числа (разрядов):</label>
              <input
                type="number"
                min={1}
                max={38}
                value={model.valueNumberDigits ?? '10'}
                disabled={readOnly}
                onChange={(e) => patch({ valueNumberDigits: e.target.value })}
              />
            </div>
            <div className="md-field-row">
              <label>Точность (знаков после запятой):</label>
              <input
                type="number"
                min={0}
                max={10}
                value={model.valueNumberFraction ?? '0'}
                disabled={readOnly}
                onChange={(e) => patch({ valueNumberFraction: e.target.value })}
              />
            </div>
          </>
        )}
        {types.includes('xs:dateTime') && (
          <div className="md-field-row">
            <label>Состав даты:</label>
            <select
              value={model.valueDateFractions ?? 'DateTime'}
              disabled={readOnly}
              onChange={(e) => patch({ valueDateFractions: e.target.value as 'Date' | 'Time' | 'DateTime' })}
            >
              <option value="Date">Дата</option>
              <option value="Time">Время</option>
              <option value="DateTime">Дата и время</option>
            </select>
          </div>
        )}

        <StringListEditor
          title="Все типы (включая ссылочные cfg:*)"
          placeholder="например: cfg:CatalogRef.Организации"
          items={types}
          readOnly={readOnly}
          onChange={(next) => patch({ valueTypes: next })}
        />

        {model.category === 'CommonAttributes' && (
          <>
            <div className="md-section-divider" />
            <div className="md-field-row">
              <label>Автоиспользование:</label>
              <select
                value={model.autoUse ?? 'DontUse'}
                disabled={readOnly}
                onChange={(e) => patch({ autoUse: e.target.value })}
              >
                <option value="DontUse">Не использовать</option>
                <option value="Use">Использовать</option>
              </select>
            </div>
            <div className="md-field-row">
              <label>Разделение данных:</label>
              <select
                value={model.dataSeparation ?? 'DontUse'}
                disabled={readOnly}
                onChange={(e) => patch({ dataSeparation: e.target.value })}
              >
                <option value="DontUse">Не использовать</option>
                <option value="Separate">Разделять</option>
              </select>
            </div>
            <div className="md-field-row">
              <label>Индексирование:</label>
              <select
                value={model.indexing ?? 'DontIndex'}
                disabled={readOnly}
                onChange={(e) => patch({ indexing: e.target.value })}
              >
                <option value="DontIndex">Не индексировать</option>
                <option value="Index">Индексировать</option>
                <option value="IndexWithAdditionalOrder">Индексировать с доп. упорядочиванием</option>
              </select>
            </div>
          </>
        )}

        {model.category === 'FilterCriteria' && (
          <StringListEditor
            title="Состав критерия отбора (Content)"
            placeholder="например: Document.ЗаказКлиента.Attribute.Контрагент"
            items={model.filterContent ?? []}
            readOnly={readOnly}
            onChange={(next) => patch({ filterContent: next })}
          />
        )}
      </div>
    );
  }

  // 10. Документ → Движения
  if (section === 'posting') {
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Проведение:</label>
          <select
            value={model.posting ?? 'Allow'}
            disabled={readOnly}
            onChange={(e) => patch({ posting: e.target.value as 'Allow' | 'Deny' })}
          >
            <option value="Allow">Разрешить</option>
            <option value="Deny">Запретить</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Оперативное проведение:</label>
          <select
            value={model.realTimePosting ?? 'Allow'}
            disabled={readOnly}
            onChange={(e) => patch({ realTimePosting: e.target.value as 'Allow' | 'Deny' })}
          >
            <option value="Allow">Разрешить</option>
            <option value="Deny">Запретить</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Удаление движений:</label>
          <select
            value={model.registerRecordsDeletion ?? 'AutoDeleteOnUnpost'}
            disabled={readOnly}
            onChange={(e) =>
              patch({
                registerRecordsDeletion: e.target.value as MetadataObjectModel['registerRecordsDeletion'],
              })
            }
          >
            <option value="AutoDeleteOnUnpost">Удалять автоматически при отмене проведения</option>
            <option value="AutoDelete">Удалять автоматически</option>
            <option value="AutoDeleteOff">Не удалять автоматически</option>
          </select>
        </div>
        <div className="md-field-row">
          <label>Запись движений при проведении:</label>
          <select
            value={model.registerRecordsWritingOnPost ?? 'WriteModified'}
            disabled={readOnly}
            onChange={(e) =>
              patch({
                registerRecordsWritingOnPost: e.target.value as MetadataObjectModel['registerRecordsWritingOnPost'],
              })
            }
          >
            <option value="WriteModified">Записывать модифицированные</option>
            <option value="WriteSelected">Записывать выбранные</option>
          </select>
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.postInPrivilegedMode !== false}
            disabled={readOnly}
            onChange={(e) => patch({ postInPrivilegedMode: e.target.checked })}
          />
          <span>Привилегированный режим при проведении</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.unpostInPrivilegedMode !== false}
            disabled={readOnly}
            onChange={(e) => patch({ unpostInPrivilegedMode: e.target.checked })}
          />
          <span>Привилегированный режим при отмене проведения</span>
        </label>
        <StringListEditor
          title="Регистры для движений (RegisterRecords)"
          placeholder="например: AccumulationRegister.ТоварыНаСкладах"
          items={model.registerRecords ?? []}
          readOnly={readOnly}
          onChange={(next) => patch({ registerRecords: next })}
        />
      </div>
    );
  }

  // 11. Журнал документов
  if (section === 'journal') {
    const cols = model.journalColumns ?? [];
    const updateCols = (next: JournalColumnInfo[]) => patch({ journalColumns: next });
    return (
      <div className="md-form-grid">
        <StringListEditor
          title="Регистрируемые документы (RegisteredDocuments)"
          placeholder="например: Document.ЗаказКлиента"
          items={model.registeredDocuments ?? []}
          readOnly={readOnly}
          onChange={(next) => patch({ registeredDocuments: next })}
        />
        <div className="md-section-divider" />
        <div className="md-data-toolbar" style={{ padding: 0 }}>
          <span className="md-sub-caption" style={{ margin: 0 }}>
            Графы журнала ({cols.length})
          </span>
          {!readOnly && (
            <button
              type="button"
              className="md-btn"
              onClick={() =>
                updateCols([
                  ...cols,
                  { uuid: '', name: `Графа${cols.length + 1}`, synonym: '', comment: '', references: [] },
                ])
              }
            >
              <Plus size={12} color="#16a34a" /> Добавить графу
            </button>
          )}
        </div>
        {cols.map((col, idx) => (
          <div key={col.uuid || idx} className="md-nested-card">
            <div className="md-nested-card-head">
              <input
                value={col.name}
                disabled={readOnly}
                placeholder="Имя графы"
                style={{ width: 160, fontWeight: 600 }}
                onChange={(e) =>
                  updateCols(cols.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                }
              />
              <input
                value={col.references.join(', ')}
                disabled={readOnly}
                placeholder="Ссылки (через запятую): Document.ЗаказКлиента.Attribute.Организация"
                style={{ flex: 1, fontFamily: 'Consolas, monospace' }}
                onChange={(e) =>
                  updateCols(
                    cols.map((x, i) =>
                      i === idx
                        ? { ...x, references: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }
                        : x
                    )
                  )
                }
              />
              {!readOnly && (
                <button
                  type="button"
                  className="md-row-del"
                  onClick={() => updateCols(cols.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 12. План обмена
  if (section === 'exchangePlan') {
    return (
      <div className="md-form-grid">
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.distributedInfoBase)}
            disabled={readOnly}
            onChange={(e) => patch({ distributedInfoBase: e.target.checked })}
          />
          <span>Распределённая информационная база (РИБ)</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.includeConfigurationExtensions)}
            disabled={readOnly}
            onChange={(e) => patch({ includeConfigurationExtensions: e.target.checked })}
          />
          <span>Включать расширения конфигурации</span>
        </label>
        <div className="md-field-row">
          <label>Длина кода:</label>
          <input
            type="number"
            min={0}
            value={model.codeLength ?? 9}
            disabled={readOnly}
            onChange={(e) => patch({ codeLength: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="md-field-row">
          <label>Длина наименования:</label>
          <input
            type="number"
            min={0}
            value={model.descriptionLength ?? 25}
            disabled={readOnly}
            onChange={(e) => patch({ descriptionLength: Number(e.target.value) || 0 })}
          />
        </div>
      </div>
    );
  }

  // 13. План счетов
  if (section === 'chartOfAccounts') {
    const renderFlags = (
      title: string,
      flags: AccountingFlagInfo[],
      onUpdate: (next: AccountingFlagInfo[]) => void
    ) => (
      <div className="md-list-box">
        <div className="md-data-toolbar" style={{ padding: 0 }}>
          <span className="md-sub-caption" style={{ margin: 0 }}>
            {title} ({flags.length})
          </span>
          {!readOnly && (
            <button
              type="button"
              className="md-btn"
              onClick={() =>
                onUpdate([...flags, { uuid: '', name: `Признак${flags.length + 1}`, synonym: '', comment: '' }])
              }
            >
              <Plus size={12} color="#16a34a" /> Добавить
            </button>
          )}
        </div>
        {flags.map((fl, i) => (
          <div key={fl.uuid || i} className="md-nested-row">
            <input
              value={fl.name}
              disabled={readOnly}
              style={{ width: 180 }}
              onChange={(e) => onUpdate(flags.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
            />
            <input
              value={fl.synonym}
              disabled={readOnly}
              placeholder="Синоним"
              style={{ flex: 1 }}
              onChange={(e) => onUpdate(flags.map((x, j) => (j === i ? { ...x, synonym: e.target.value } : x)))}
            />
            {!readOnly && (
              <button type="button" className="md-row-del" onClick={() => onUpdate(flags.filter((_, j) => j !== i))}>
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
    );

    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Виды субконто (ПВХ):</label>
          <input
            value={model.extDimensionTypes ?? ''}
            disabled={readOnly}
            placeholder="ChartOfCharacteristicTypes.ВидыСубконтоХозрасчетные"
            onChange={(e) => patch({ extDimensionTypes: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Макс. кол-во субконто:</label>
          <input
            type="number"
            min={0}
            max={10}
            value={model.maxExtDimensionCount ?? 3}
            disabled={readOnly}
            onChange={(e) => patch({ maxExtDimensionCount: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="md-field-row">
          <label>Маска кода:</label>
          <input
            value={model.codeMask ?? ''}
            disabled={readOnly}
            placeholder="@@.@@.@"
            onChange={(e) => patch({ codeMask: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Длина кода:</label>
          <input
            type="number"
            min={1}
            value={model.codeLength ?? 8}
            disabled={readOnly}
            onChange={(e) => patch({ codeLength: Number(e.target.value) || 1 })}
          />
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.autoOrderByCode !== false}
            disabled={readOnly}
            onChange={(e) => patch({ autoOrderByCode: e.target.checked })}
          />
          <span>Автопорядок по коду</span>
        </label>
        <div className="md-section-divider" />
        {renderFlags('Признаки учета', model.accountingFlags ?? [], (next) => patch({ accountingFlags: next }))}
        {renderFlags('Признаки учета субконто', model.extDimensionAccountingFlags ?? [], (next) =>
          patch({ extDimensionAccountingFlags: next })
        )}
      </div>
    );
  }

  // 14. План видов расчета
  if (section === 'chartOfCalc') {
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Зависимость от базы:</label>
          <select
            value={model.dependenceOnCalculationTypes ?? 'DontUse'}
            disabled={readOnly}
            onChange={(e) => patch({ dependenceOnCalculationTypes: e.target.value })}
          >
            <option value="DontUse">Не зависит</option>
            <option value="OnActionPeriod">По периоду действия</option>
            <option value="OnRegistrationPeriod">По периоду регистрации</option>
          </select>
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={Boolean(model.actionPeriodUse)}
            disabled={readOnly}
            onChange={(e) => patch({ actionPeriodUse: e.target.checked })}
          />
          <span>Использовать период действия</span>
        </label>
        <div className="md-field-row">
          <label>Длина кода:</label>
          <input
            type="number"
            value={model.codeLength ?? 9}
            disabled={readOnly}
            onChange={(e) => patch({ codeLength: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="md-field-row">
          <label>Длина наименования:</label>
          <input
            type="number"
            value={model.descriptionLength ?? 25}
            disabled={readOnly}
            onChange={(e) => patch({ descriptionLength: Number(e.target.value) || 0 })}
          />
        </div>
      </div>
    );
  }

  // 15. Регистр бухгалтерии / Регистр расчета
  if (section === 'accCalcRegister') {
    if (model.category === 'AccountingRegisters') {
      return (
        <div className="md-form-grid">
          <div className="md-field-row">
            <label>План счетов:</label>
            <input
              value={model.chartOfAccounts ?? ''}
              disabled={readOnly}
              placeholder="ChartOfAccounts.Хозрасчетный"
              onChange={(e) => patch({ chartOfAccounts: e.target.value })}
            />
          </div>
          <label className="md-check-row">
            <input
              type="checkbox"
              checked={model.correspondence !== false}
              disabled={readOnly}
              onChange={(e) => patch({ correspondence: e.target.checked })}
            />
            <span>Корреспонденция (двойная запись)</span>
          </label>
          <div className="md-field-row">
            <label>Длина корректировки периода:</label>
            <input
              type="number"
              min={0}
              value={model.periodAdjustmentLength ?? 0}
              disabled={readOnly}
              onChange={(e) => patch({ periodAdjustmentLength: Number(e.target.value) || 0 })}
            />
          </div>
          <label className="md-check-row">
            <input
              type="checkbox"
              checked={model.enableTotalsSplitting !== false}
              disabled={readOnly}
              onChange={(e) => patch({ enableTotalsSplitting: e.target.checked })}
            />
            <span>Разрешить разделение итогов</span>
          </label>
        </div>
      );
    }
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>План видов расчета:</label>
          <input
            value={model.chartOfCalculationTypes ?? ''}
            disabled={readOnly}
            placeholder="ChartOfCalculationTypes.Начисления"
            onChange={(e) => patch({ chartOfCalculationTypes: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Периодичность:</label>
          <select
            value={model.calcPeriodicity ?? 'Month'}
            disabled={readOnly}
            onChange={(e) => patch({ calcPeriodicity: e.target.value })}
          >
            <option value="Day">День</option>
            <option value="Month">Месяц</option>
            <option value="Quarter">Квартал</option>
            <option value="Year">Год</option>
          </select>
        </div>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.actionPeriod !== false}
            disabled={readOnly}
            onChange={(e) => patch({ actionPeriod: e.target.checked })}
          />
          <span>Период действия</span>
        </label>
        <label className="md-check-row">
          <input
            type="checkbox"
            checked={model.basePeriod !== false}
            disabled={readOnly}
            onChange={(e) => patch({ basePeriod: e.target.checked })}
          />
          <span>Базовый период</span>
        </label>
        <div className="md-field-row">
          <label>График (регистр сведений):</label>
          <input
            value={model.schedule ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ schedule: e.target.value })}
          />
        </div>
      </div>
    );
  }

  // 16. Бизнес-процесс / Задача
  if (section === 'bpTask') {
    if (model.category === 'BusinessProcesses') {
      return (
        <div className="md-form-grid">
          <div className="md-field-row">
            <label>Задача:</label>
            <input
              value={model.bpTask ?? ''}
              disabled={readOnly}
              placeholder="Task.ЗадачаИсполнителя"
              onChange={(e) => patch({ bpTask: e.target.value })}
            />
          </div>
          <label className="md-check-row">
            <input
              type="checkbox"
              checked={Boolean(model.createTaskInPrivilegedMode)}
              disabled={readOnly}
              onChange={(e) => patch({ createTaskInPrivilegedMode: e.target.checked })}
            />
            <span>Создавать задачи в привилегированном режиме</span>
          </label>
        </div>
      );
    }
    return (
      <div className="md-form-grid">
        <div className="md-field-row">
          <label>Адресация (регистр сведений):</label>
          <input
            value={model.taskAddressing ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ taskAddressing: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Основной реквизит адресации:</label>
          <input
            value={model.mainAddressingAttribute ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ mainAddressingAttribute: e.target.value })}
          />
        </div>
        <div className="md-field-row">
          <label>Текущий исполнитель:</label>
          <input
            value={model.currentPerformer ?? ''}
            disabled={readOnly}
            onChange={(e) => patch({ currentPerformer: e.target.value })}
          />
        </div>
      </div>
    );
  }

  // 17. Прочие настройки (XDTO, WS-ссылка, Макет, Картинка, Общая форма, Стиль, Язык, Бот)
  if (section === 'miscProps') {
    return (
      <div className="md-form-grid">
        {model.category === 'XDTOPackages' && (
          <div className="md-field-row">
            <label>Пространство имён (Namespace):</label>
            <input
              value={model.namespace ?? ''}
              disabled={readOnly}
              onChange={(e) => patch({ namespace: e.target.value })}
            />
          </div>
        )}
        {model.category === 'WSReferences' && (
          <div className="md-field-row">
            <label>URL описания (WSDL):</label>
            <input
              value={model.locationURL ?? ''}
              disabled={readOnly}
              placeholder="https://example.org/service?wsdl"
              onChange={(e) => patch({ locationURL: e.target.value })}
            />
          </div>
        )}
        {model.category === 'CommonTemplates' && (
          <div className="md-field-row">
            <label>Тип макета:</label>
            <select
              value={model.templateType ?? 'SpreadsheetDocument'}
              disabled={readOnly}
              onChange={(e) => patch({ templateType: e.target.value })}
            >
              <option value="SpreadsheetDocument">Табличный документ</option>
              <option value="TextDocument">Текстовый документ</option>
              <option value="HTMLDocument">HTML-документ</option>
              <option value="BinaryData">Двоичные данные</option>
              <option value="DataCompositionSchema">Схема компоновки данных</option>
              <option value="ActiveDocument">Active-документ</option>
              <option value="GraphicalSchema">Графическая схема</option>
              <option value="GeographicalSchema">Географическая схема</option>
              <option value="AddIn">Внешняя компонента</option>
            </select>
          </div>
        )}
        {model.category === 'CommonPictures' && (
          <>
            <label className="md-check-row">
              <input
                type="checkbox"
                checked={model.availabilityForChoice !== false}
                disabled={readOnly}
                onChange={(e) => patch({ availabilityForChoice: e.target.checked })}
              />
              <span>Доступность для выбора</span>
            </label>
            <label className="md-check-row">
              <input
                type="checkbox"
                checked={model.availabilityForAppearance !== false}
                disabled={readOnly}
                onChange={(e) => patch({ availabilityForAppearance: e.target.checked })}
              />
              <span>Доступность для оформления</span>
            </label>
          </>
        )}
        {model.category === 'CommonForms' && (
          <>
            <div className="md-field-row">
              <label>Тип формы:</label>
              <select
                value={model.formType ?? 'Managed'}
                disabled={readOnly}
                onChange={(e) => patch({ formType: e.target.value })}
              >
                <option value="Managed">Управляемая</option>
                <option value="Ordinary">Обычная</option>
              </select>
            </div>
            <label className="md-check-row">
              <input
                type="checkbox"
                checked={model.useStandardCommands !== false}
                disabled={readOnly}
                onChange={(e) => patch({ useStandardCommands: e.target.checked })}
              />
              <span>Использовать стандартные команды</span>
            </label>
          </>
        )}
        {model.category === 'StyleItems' && (
          <div className="md-field-row">
            <label>Тип элемента стиля:</label>
            <select
              value={model.styleItemType ?? 'Color'}
              disabled={readOnly}
              onChange={(e) => patch({ styleItemType: e.target.value })}
            >
              <option value="Color">Цвет</option>
              <option value="Font">Шрифт</option>
              <option value="Border">Рамка</option>
            </select>
          </div>
        )}
        {model.category === 'Languages' && (
          <div className="md-field-row">
            <label>Код языка:</label>
            <input
              value={model.languageCode ?? 'ru'}
              disabled={readOnly}
              placeholder="ru / en"
              onChange={(e) => patch({ languageCode: e.target.value })}
            />
          </div>
        )}
        {model.category === 'Bots' && (
          <label className="md-check-row">
            <input
              type="checkbox"
              checked={Boolean(model.botPredefined)}
              disabled={readOnly}
              onChange={(e) => patch({ botPredefined: e.target.checked })}
            />
            <span>Предопределённый бот</span>
          </label>
        )}
      </div>
    );
  }

  return null;
};
