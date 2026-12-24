import React, { useEffect, useRef } from 'react';

export const WindowResizeGrip: React.FC = () => {
  const pointer = useRef<number | null>(null);
  const finish = () => {
    if (pointer.current === null) return;
    pointer.current = null;
    window.ideApi.endWindowResize();
  };
  useEffect(() => finish, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || pointer.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = e.pointerId;
    window.ideApi.beginWindowResize();
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current === e.pointerId) finish();
  };

  return (
    <div
      className="win-resize-grip"
      title="Изменить размер окна"
      onPointerDown={handlePointerDown}
      onLostPointerCapture={handlePointerUp}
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
