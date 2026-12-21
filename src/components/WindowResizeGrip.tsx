import React, { useRef } from 'react';

export const WindowResizeGrip: React.FC = () => {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    rafId: number | null;
    nextW: number;
    nextH: number;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.screenX,
      startY: e.screenY,
      startW: window.outerWidth,
      startH: window.outerHeight,
      rafId: null,
      nextW: window.outerWidth,
      nextH: window.outerHeight,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    st.nextW = st.startW + (e.screenX - st.startX);
    st.nextH = st.startH + (e.screenY - st.startY);
    if (st.rafId === null) {
      st.rafId = requestAnimationFrame(() => {
        const cur = dragRef.current;
        if (!cur) return;
        cur.rafId = null;
        void window.ideApi.setWindowSize(cur.nextW, cur.nextH);
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    if (st.rafId !== null) cancelAnimationFrame(st.rafId);
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="win-resize-grip"
      title="Изменить размер окна"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <rect x="9" y="1" width="2" height="2" rx="0.4" />
        <rect x="5" y="5" width="2" height="2" rx="0.4" />
        <rect x="9" y="5" width="2" height="2" rx="0.4" />
        <rect x="1" y="9" width="2" height="2" rx="0.4" />
        <rect x="5" y="9" width="2" height="2" rx="0.4" />
        <rect x="9" y="9" width="2" height="2" rx="0.4" />
      </svg>
    </div>
  );
};
