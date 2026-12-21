import React, { useEffect, useState } from 'react';
import { Copy, Eye, Loader2, Play, X } from 'lucide-react';
import { DebugEvalResponse, DebugSessionState } from '../types';
import { DebugVariableTree } from './DebugVariableTree';

interface DebugEvaluateModalProps {
  open: boolean;
  initialExpression: string;
  session: DebugSessionState;
  onClose: () => void;
  onAddWatch: (expr: string) => void;
}

export const DebugEvaluateModal: React.FC<DebugEvaluateModalProps> = ({
  open,
  initialExpression,
  session,
  onClose,
  onAddWatch,
}) => {
  const [expr, setExpr] = useState(initialExpression);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DebugEvalResponse | null>(null);

  useEffect(() => {
    if (open) {
      setExpr(initialExpression);
      setResult(null);
      if (initialExpression.trim() && session.status === 'paused') {
        void runEvaluate(initialExpression.trim());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialExpression]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const runEvaluate = async (textToEval?: string) => {
    const code = (textToEval ?? expr).trim();
    if (!code) return;
    setLoading(true);
    try {
      const res = await window.ideApi.debugEvalExpr({
        pathSteps: [{ itemType: 'expression', expression: code }],
        targetId: session.activeTargetId ?? undefined,
        stackLevel: session.activeFrameLevel,
        interfaces: ['context', 'collection', 'enum'],
      });
      setResult(res);
      setHistory((prev) => [code, ...prev.filter((x) => x !== code)].slice(0, 15));
    } catch (err) {
      setResult({ ok: false, error: String(err), durationMs: 0 });
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const isPaused = session.status === 'paused';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dbg-eval-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <span>Вычислить выражение (Shift+F9)</span>
          <button type="button" onClick={onClose} className="tab-close">
            <X size={15} />
          </button>
        </div>

        <div className="dbg-eval-body">
          <div className="dbg-eval-input-wrap">
            <textarea
              value={expr}
              autoFocus
              rows={3}
              placeholder="Введите выражение BSL, например: Объект.Ссылка или СтруктураДанных"
              onChange={(e) => setExpr(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void runEvaluate();
                }
              }}
            />
            <div className="dbg-eval-toolbar">
              <span className="dbg-eval-hint">Ctrl+Enter — вычислить</span>
              <div className="dbg-eval-btns">
                {expr.trim() && (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => onAddWatch(expr.trim())}
                  >
                    <Eye size={12} /> В Табло
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary-sm"
                  disabled={!isPaused || loading || !expr.trim()}
                  onClick={() => void runEvaluate()}
                >
                  {loading ? <Loader2 size={12} className="spin" /> : <Play size={12} />} Вычислить
                </button>
              </div>
            </div>
          </div>

          {history.length > 0 && (
            <div className="dbg-eval-history">
              {history.slice(0, 6).map((h) => (
                <button
                  key={h}
                  type="button"
                  className="dbg-eval-hist-chip"
                  onClick={() => {
                    setExpr(h);
                    void runEvaluate(h);
                  }}
                >
                  {h}
                </button>
              ))}
            </div>
          )}

          {!isPaused && (
            <div className="dbg-eval-notice">
              Вычисление выражений доступно только при остановке выполнения (на точке останова или шаге).
            </div>
          )}

          {result && (
            <div className="dbg-eval-result">
              <div className="dbg-eval-result-head">
                <span className={result.ok ? 'accent-green' : 'accent-red'}>
                  {result.ok ? `Выполнено · ${result.durationMs} мс` : 'Ошибка вычисления'}
                </span>
                {result.ok && result.variable && (
                  <button
                    type="button"
                    className="dbg-mini-btn"
                    title="Копировать значение"
                    onClick={() =>
                      navigator.clipboard?.writeText(result.variable?.value ?? '').catch(() => {})
                    }
                  >
                    <Copy size={12} />
                  </button>
                )}
              </div>
              {!result.ok ? (
                <div className="dbg-eval-error">{result.error}</div>
              ) : result.variable ? (
                <div className="dbg-eval-tree-wrap">
                  <DebugVariableTree
                    variables={[
                      {
                        ...result.variable,
                        name: expr.trim(),
                        children:
                          result.children && result.children.length > 0
                            ? result.children
                            : undefined,
                      },
                    ]}
                    targetId={session.activeTargetId ?? undefined}
                    stackLevel={session.activeFrameLevel}
                    onAddWatch={onAddWatch}
                  />
                </div>
              ) : (
                <div className="dbg-section-empty">Пустой результат</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
