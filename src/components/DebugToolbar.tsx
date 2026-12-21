import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Calculator,
  CornerDownRight,
  Pause,
  Play,
  RotateCw,
  Square,
} from 'lucide-react';
import { DebugSessionState } from '../types';

interface DebugToolbarProps {
  session: DebugSessionState;
  onContinue: () => void;
  onPause: () => void;
  onStepOver: () => void;
  onStepInto: () => void;
  onStepOut: () => void;
  onRestart: () => void;
  onStop: () => void;
  onEvaluate: () => void;
}

export const DebugToolbar: React.FC<DebugToolbarProps> = ({
  session,
  onContinue,
  onPause,
  onStepOver,
  onStepInto,
  onStepOut,
  onRestart,
  onStop,
  onEvaluate,
}) => {
  if (session.status !== 'running' && session.status !== 'paused' && session.status !== 'starting') {
    return null;
  }

  const isPaused = session.status === 'paused';

  return (
    <div className="dbg-floating-bar" role="toolbar" aria-label="Управление отладкой">
      <div className={`dbg-floating-status ${session.status}`}>
        <span className={`dbg-dot ${isPaused ? 'amber' : 'green'}`} />
        <span>{isPaused ? 'Пауза' : session.status === 'starting' ? 'Запуск' : 'Отладка'}</span>
      </div>
      <div className="dbg-floating-sep" />
      {isPaused ? (
        <button
          type="button"
          className="dbg-ctrl-btn dbg-ctrl-continue"
          onClick={onContinue}
          title="Продолжить (F5)"
        >
          <Play size={14} />
        </button>
      ) : (
        <button
          type="button"
          className="dbg-ctrl-btn"
          onClick={onPause}
          disabled={session.status === 'starting'}
          title="Остановить на следующем операторе"
        >
          <Pause size={14} />
        </button>
      )}
      <button
        type="button"
        className="dbg-ctrl-btn"
        disabled={!isPaused}
        onClick={onStepOver}
        title="Шагнуть через (F10)"
      >
        <CornerDownRight size={14} />
      </button>
      <button
        type="button"
        className="dbg-ctrl-btn"
        disabled={!isPaused}
        onClick={onStepInto}
        title="Шагнуть в (F11)"
      >
        <ArrowDownToLine size={14} />
      </button>
      <button
        type="button"
        className="dbg-ctrl-btn"
        disabled={!isPaused}
        onClick={onStepOut}
        title="Шагнуть из (Shift+F11)"
      >
        <ArrowUpFromLine size={14} />
      </button>
      <div className="dbg-floating-sep" />
      <button
        type="button"
        className="dbg-ctrl-btn"
        disabled={!isPaused}
        onClick={onEvaluate}
        title="Вычислить выражение (Shift+F9)"
      >
        <Calculator size={14} />
      </button>
      <button
        type="button"
        className="dbg-ctrl-btn"
        onClick={onRestart}
        title="Перезапустить отладку (Ctrl+Shift+F5)"
      >
        <RotateCw size={13} />
      </button>
      <button
        type="button"
        className="dbg-ctrl-btn dbg-ctrl-stop"
        onClick={onStop}
        title="Завершить отладку (Shift+F5)"
      >
        <Square size={12} />
      </button>
    </div>
  );
};
