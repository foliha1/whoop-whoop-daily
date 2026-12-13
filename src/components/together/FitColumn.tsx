import React, { useEffect, useState, useRef } from "react";

/**
 * Fits an entry screen's column into the frame without scrolling. The column is
 * measured at its natural size and, when it is taller than the space between
 * the pattern strips, uniformly scaled down from the top. This is the same
 * "measure then scale" approach the board uses for cards, and it keeps the
 * entry screens whole at 390x520 instead of clipping them.
 */
export const FitColumn: React.FC<{ children: React.ReactNode; off?: boolean }> = ({ children, off = false }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const measure = () => {
      const avail = box.clientHeight;
      const natural = inner.scrollHeight;
      if (!avail || !natural) return;
      setScale(Math.min(1, avail / natural));
    };
    if (off) { setScale(1); return; }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [children, off]);

  return (
    <div
      ref={boxRef}
      style={{ width: "100%", flex: "1 1 auto", minHeight: 0, display: "flex", justifyContent: "center" }}
    >
      <div
        ref={innerRef}
        style={{
          width: "100%",
          transform: scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: "center center",
          alignSelf: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
};
