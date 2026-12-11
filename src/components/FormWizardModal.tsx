import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MetadataCategoryKey, MetadataObjectModel } from '../types';

export type FormPurposeKind =
  | 'object'
  | 'list'
  | 'choice'
  | 'folder'
  | 'folderChoice'
  | 'record'
  | 'arbitrary';

export interface FormWizardSubmitPayload {
  name: string;
  synonym: string;
  comment: string;
  formPurpose: FormPurposeKind;
  setAsDefault: boolean;
  selectedAttributes: string[];
  selectedTabularSections: { name: string; columns: string[] }[];
}

interface FormTypeOption {
  purpose: FormPurposeKind;
  label: string;
  defaultName: string;
  defaultSynonym: string;
}

function getFormOptionsForCategory(category: MetadataCategoryKey): FormTypeOption[] {
  if (category === 'Documents') {
    return [
      { purpose: 'object', label: 'Форма документа', defaultName: 'ФормаДокумента', defaultSynonym: 'Форма документа' },
      { purpose: 'list', label: 'Форма списка документа', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
      { purpose: 'choice', label: 'Форма выбора документа', defaultName: 'ФормаВыбора', defaultSynonym: 'Форма выбора' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
    ];
  }
  if (category === 'Catalogs' || category === 'ChartsOfCharacteristicTypes') {
    return [
      { purpose: 'object', label: 'Форма элемента', defaultName: 'ФормаЭлемента', defaultSynonym: 'Форма элемента' },
      { purpose: 'folder', label: 'Форма группы', defaultName: 'ФормаГруппы', defaultSynonym: 'Форма группы' },
      { purpose: 'list', label: 'Форма списка', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
      { purpose: 'choice', label: 'Форма выбора', defaultName: 'ФормаВыбора', defaultSynonym: 'Форма выбора' },
      { purpose: 'folderChoice', label: 'Форма выбора группы', defaultName: 'ФормаВыбораГруппы', defaultSynonym: 'Форма выбора группы' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
    ];
  }
  if (category === 'InformationRegisters') {
    return [
      { purpose: 'record', label: 'Форма записи', defaultName: 'ФормаЗаписи', defaultSynonym: 'Форма записи' },
      { purpose: 'list', label: 'Форма списка', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
    ];
  }
  if (
    category === 'AccumulationRegisters' ||
    category === 'AccountingRegisters' ||
    category === 'CalculationRegisters' ||
    category === 'DocumentJournals'
  ) {
    return [
      { purpose: 'list', label: 'Форма списка', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
    ];
  }
  if (category === 'Enums') {
    return [
      { purpose: 'list', label: 'Форма списка', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
      { purpose: 'choice', label: 'Форма выбора', defaultName: 'ФормаВыбора', defaultSynonym: 'Форма выбора' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
    ];
  }
  if (category === 'DataProcessors') {
    return [
      { purpose: 'object', label: 'Форма обработки', defaultName: 'Форма', defaultSynonym: 'Форма' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'ПроизвольнаяФорма', defaultSynonym: 'Произвольная форма' },
    ];
  }
  if (category === 'Reports') {
    return [
      { purpose: 'object', label: 'Форма отчета', defaultName: 'ФормаОтчета', defaultSynonym: 'Форма отчета' },
      { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'ФормаНастроек', defaultSynonym: 'Форма настроек' },
    ];
  }
  return [
    { purpose: 'object', label: 'Форма объекта', defaultName: 'ФормаОбъекта', defaultSynonym: 'Форма объекта' },
    { purpose: 'list', label: 'Форма списка', defaultName: 'ФормаСписка', defaultSynonym: 'Форма списка' },
    { purpose: 'choice', label: 'Форма выбора', defaultName: 'ФормаВыбора', defaultSynonym: 'Форма выбора' },
    { purpose: 'arbitrary', label: 'Произвольная форма', defaultName: 'Форма', defaultSynonym: 'Форма' },
  ];
}

function getStandardAttrs(category: MetadataCategoryKey): string[] {
  if (category === 'Documents') return ['Номер', 'Дата'];
  if (category === 'Catalogs' || category === 'ChartsOfCharacteristicTypes' || category === 'ExchangePlans') {
    return ['Код', 'Наименование'];
  }
  if (category === 'ChartsOfAccounts') return ['Код', 'Наименование', 'Вид', 'Забалансовый'];
  if (category === 'BusinessProcesses' || category === 'Tasks') return ['Номер', 'Дата', 'Наименование'];
  if (category === 'InformationRegisters') return ['Период'];
  return [];
}

function getWizardTitle(category: MetadataCategoryKey): string {
  if (category === 'Documents') return 'Конструктор формы документа';
  if (category === 'Catalogs') return 'Конструктор формы справочника';
  if (category === 'DataProcessors') return 'Конструктор формы обработки';
  if (category === 'Reports') return 'Конструктор формы отчета';
  if (category === 'InformationRegisters') return 'Конструктор формы регистра сведений';
  if (category === 'AccumulationRegisters') return 'Конструктор формы регистра накопления';
  if (category === 'DocumentJournals') return 'Конструктор формы журнала документов';
  return 'Конструктор формы';
}

interface FormWizardModalProps {
  open: boolean;
  model: MetadataObjectModel | null;
  namePrefix?: string;
  extraExistingNames?: string[];
  onClose: () => void;
  onSubmit: (payload: FormWizardSubmitPayload) => Promise<void>;
}

export const FormWizardModal: React.FC<FormWizardModalProps> = ({
  open,
  model,
  namePrefix = '',
  extraExistingNames = [],
  onClose,
  onSubmit,
}) => {
  const options = useMemo(
    () => (model ? getFormOptionsForCategory(model.category) : []),
    [model]
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [purpose, setPurpose] = useState<FormPurposeKind>('object');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [name, setName] = useState('ФормаДокумента');
  const [synonym, setSynonym] = useState('Форма документа');
  const [comment, setComment] = useState('');
  const [selectedAttrs, setSelectedAttrs] = useState<Record<string, boolean>>({});
  const [selectedTs, setSelectedTs] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allAttrNames = useMemo(() => {
    if (!model) return [];
    const std = getStandardAttrs(model.category);
    const custom = [
      ...model.dimensions.map((d) => d.name),
      ...model.resources.map((r) => r.name),
      ...model.attributes.map((a) => a.name),
    ];
    return Array.from(new Set([...std, ...custom]));
  }, [model]);

  const allExistingNames = useMemo(() => {
    const s = new Set<string>();
    if (model) {
      for (const f of model.forms) s.add(f.name.toLowerCase());
    }
    for (const n of extraExistingNames) {
      if (n) s.add(n.toLowerCase());
    }
    return s;
  }, [model, extraExistingNames]);

  const makePrefixedUnique = (base: string) => {
    const prefix = namePrefix.trim();
    const withPrefix =
      prefix && !base.toLowerCase().startsWith(prefix.toLowerCase()) ? `${prefix}${base}` : base;
    if (!allExistingNames.has(withPrefix.toLowerCase())) return withPrefix;
    let i = 1;
    while (allExistingNames.has(`${withPrefix}${i}`.toLowerCase())) i++;
    return `${withPrefix}${i}`;
  };

  useEffect(() => {
    if (!open || !model) return;
    const opts = getFormOptionsForCategory(model.category);
    const first = opts[0];

    setStep(1);
    setPurpose(first.purpose);
    setSetAsDefault(first.purpose !== 'arbitrary');
    setName(makePrefixedUnique(first.defaultName));
    setSynonym(first.defaultSynonym);
    setComment('');
    setError(null);

    const attrInit: Record<string, boolean> = {};
    for (const a of allAttrNames) attrInit[a] = true;
    setSelectedAttrs(attrInit);

    const tsInit: Record<string, boolean> = {};
    for (const ts of model.tabularSections) tsInit[ts.name] = true;
    setSelectedTs(tsInit);
  }, [open, model, allAttrNames, namePrefix]);

  if (!open || !model) return null;

  const validateName = (rawName: string): string | null => {
    const cleanName = rawName.trim();
    if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(cleanName)) {
      return 'Имя формы должно быть корректным идентификатором 1С.';
    }
    if (allExistingNames.has(cleanName.toLowerCase())) {
      return 'Имя не уникально!';
    }
    return null;
  };

  const handleSelectPurpose = (opt: FormTypeOption) => {
    setPurpose(opt.purpose);
    setName(makePrefixedUnique(opt.defaultName));
    setSynonym(opt.defaultSynonym);
    setSetAsDefault(opt.purpose !== 'arbitrary');
    setError(null);
  };

  const handleNextStep = () => {
    const err = validateName(name);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleFinish = async () => {
    const cleanName = name.trim();
    const err = validateName(cleanName);
    if (err) {
      setError(err);
      setStep(1);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const attrsOut = allAttrNames.filter((a) => selectedAttrs[a]);
      const tsOut =
        purpose === 'list' || purpose === 'choice' || purpose === 'folderChoice' || purpose === 'arbitrary'
          ? []
          : model.tabularSections
              .filter((ts) => selectedTs[ts.name])
              .map((ts) => ({ name: ts.name, columns: ts.attributes.map((c) => c.name) }));
      await onSubmit({
        name: cleanName,
        synonym: synonym.trim() || cleanName,
        comment: comment.trim(),
        formPurpose: purpose,
        setAsDefault: purpose !== 'arbitrary' && setAsDefault,
        selectedAttributes: purpose === 'arbitrary' ? [] : attrsOut,
        selectedTabularSections: tsOut,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>
            {getWizardTitle(model.category)} — <b>{model.name}</b>
          </span>
          <button className="icon-btn" onClick={() => !submitting && onClose()}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 14 }}>
          {step === 1 ? (
            <>
              <fieldset className="wizard-fieldset">
                <legend>Выберите тип формы:</legend>
                <div className="wizard-radio-list">
                  {options.map((opt) => (
                    <label key={opt.purpose} className="wizard-radio-row">
                      <input
                        type="radio"
                        name="formPurpose"
                        checked={purpose === opt.purpose}
                        onChange={() => handleSelectPurpose(opt)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {purpose !== 'arbitrary' && (
                <label className="wizard-check-row">
                  <input
                    type="checkbox"
                    checked={setAsDefault}
                    onChange={(e) => setSetAsDefault(e.target.checked)}
                  />
                  <span>Назначить форму основной</span>
                </label>
              )}

              <div className="wizard-fields">
                <label className="wizard-field-row">
                  <span>Имя:</span>
                  <input
                    className="form-input"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    autoFocus
                  />
                </label>
                <label className="wizard-field-row">
                  <span>Синоним:</span>
                  <input
                    className="form-input"
                    value={synonym}
                    onChange={(e) => setSynonym(e.target.value)}
                  />
                </label>
                <label className="wizard-field-row">
                  <span>Комментарий:</span>
                  <input
                    className="form-input"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </label>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                {purpose === 'list' || purpose === 'choice' || purpose === 'folderChoice'
                  ? 'Выберите колонки динамического списка:'
                  : 'Выберите реквизиты и табличные части для размещения на форме:'}
              </div>
              <div className="wizard-attrs-box">
                {allAttrNames.length === 0 && model.tabularSections.length === 0 ? (
                  <div className="muted" style={{ fontSize: 12, padding: 8 }}>
                    У объекта пока нет дополнительных реквизитов — будет создана базовая форма.
                  </div>
                ) : (
                  <>
                    {allAttrNames.map((a) => (
                      <label key={a} className="wizard-check-row">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedAttrs[a])}
                          onChange={(e) => setSelectedAttrs((p) => ({ ...p, [a]: e.target.checked }))}
                        />
                        <span>{a}</span>
                      </label>
                    ))}
                    {purpose !== 'list' &&
                      purpose !== 'choice' &&
                      purpose !== 'folderChoice' &&
                      model.tabularSections.map((ts) => (
                        <label key={`ts:${ts.name}`} className="wizard-check-row">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedTs[ts.name])}
                            onChange={(e) => setSelectedTs((p) => ({ ...p, [ts.name]: e.target.checked }))}
                          />
                          <span>
                            Табличная часть: <b>{ts.name}</b> ({ts.attributes.length} кол.)
                          </span>
                        </label>
                      ))}
                  </>
                )}
              </div>
            </>
          )}

          {error && <div style={{ color: '#dc2626', fontSize: 12 }}>{error}</div>}

          <div className="modal-footer">
            <button
              type="button"
              className="ext-btn"
              disabled={step === 1 || submitting}
              onClick={() => setStep(1)}
            >
              <ChevronLeft size={13} /> Назад
            </button>
            <button
              type="button"
              className="ext-btn"
              disabled={step === 2 || purpose === 'arbitrary' || submitting}
              onClick={handleNextStep}
            >
              Далее <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="ext-btn ext-btn-primary"
              disabled={submitting}
              onClick={handleFinish}
            >
              {submitting ? 'Создание...' : 'Готово'}
            </button>
            <button type="button" className="ext-btn" disabled={submitting} onClick={onClose}>
              Отмена
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
