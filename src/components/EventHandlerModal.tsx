import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export type EventExecMode =
  | 'client'
  | 'clientAndServerNoContext'
  | 'clientAndServer'
  | 'server';

export type EventCallType = 'normal' | 'before' | 'after' | 'instead';

export interface EventHandlerCreateRequest {
  tabId: string;
  handlerName: string;
  isServerOnly: boolean;
  paramSig: string;
  regionName: string;
  isExtensionForm: boolean;
  extensionPrefix?: string;
  bindEvent?: (finalHandler: string, callType?: 'Before' | 'After' | 'Instead') => void;
}

interface EventHandlerModalProps {
  request: EventHandlerCreateRequest | null;
  onCancel: () => void;
  onConfirm: (opts: {
    execMode: EventExecMode;
    callType: EventCallType;
    handlerName: string;
  }) => void;
}

export const EventHandlerModal: React.FC<EventHandlerModalProps> = ({
  request,
  onCancel,
  onConfirm,
}) => {
  const [execMode, setExecMode] = useState<EventExecMode>('client');
  const [callType, setCallType] = useState<EventCallType>('normal');

  useEffect(() => {
    if (!request) return;
    setExecMode(request.isServerOnly ? 'server' : 'client');
    setCallType(request.isExtensionForm ? 'after' : 'normal');
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, onCancel]);

  if (!request) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      execMode,
      callType,
      handlerName: request.handlerName,
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card event-handler-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Создание обработчика события</span>
          <button type="button" className="icon-btn" onClick={onCancel} title="Закрыть">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body event-handler-body">
          <div className="event-handler-subtitle">
            Создание обработчика события <b>{request.handlerName}</b>:
          </div>

          <div className="event-handler-radio-group">
            {request.isServerOnly ? (
              <label className="event-handler-radio">
                <input
                  type="radio"
                  name="execMode"
                  checked={execMode === 'server'}
                  onChange={() => setExecMode('server')}
                />
                <span>Создать на сервере (&amp;НаСервере)</span>
              </label>
            ) : (
              <>
                <label className="event-handler-radio">
                  <input
                    type="radio"
                    name="execMode"
                    checked={execMode === 'client'}
                    onChange={() => setExecMode('client')}
                  />
                  <span>Создать на клиенте</span>
                </label>
                <label className="event-handler-radio">
                  <input
                    type="radio"
                    name="execMode"
                    checked={execMode === 'clientAndServerNoContext'}
                    onChange={() => setExecMode('clientAndServerNoContext')}
                  />
                  <span>Создать на клиенте и процедуру на сервере без контекста</span>
                </label>
                <label className="event-handler-radio">
                  <input
                    type="radio"
                    name="execMode"
                    checked={execMode === 'clientAndServer'}
                    onChange={() => setExecMode('clientAndServer')}
                  />
                  <span>Создать на клиенте и процедуру на сервере</span>
                </label>
              </>
            )}
          </div>

          <fieldset className="event-handler-fieldset">
            <legend>Тип вызова</legend>
            {!request.isExtensionForm && (
              <label className="event-handler-radio">
                <input
                  type="radio"
                  name="callType"
                  checked={callType === 'normal'}
                  onChange={() => setCallType('normal')}
                />
                <span>Обычный обработчик события</span>
              </label>
            )}
            <label className="event-handler-radio">
              <input
                type="radio"
                name="callType"
                checked={callType === 'before'}
                onChange={() => setCallType('before')}
              />
              <span>Вызывать перед</span>
            </label>
            <label className="event-handler-radio">
              <input
                type="radio"
                name="callType"
                checked={callType === 'after'}
                onChange={() => setCallType('after')}
              />
              <span>Вызывать после</span>
            </label>
            <label className="event-handler-radio">
              <input
                type="radio"
                name="callType"
                checked={callType === 'instead'}
                onChange={() => setCallType('instead')}
              />
              <span>Вызывать вместо</span>
            </label>
          </fieldset>

          <div className="modal-footer" style={{ paddingTop: 6 }}>
            <button type="submit" className="btn-primary-sm">
              ОК
            </button>
            <button type="button" className="btn-secondary-sm" onClick={onCancel}>
              Отмена
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
