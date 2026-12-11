"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

type ScrollTableProps = {
  /** Names the scroll region for a screen reader. */
  label: string;
  children: ReactNode;
};

/**
 * A wide table in a box that scrolls sideways. The box is a labelled region the keyboard can focus and scroll. A line
 * says there are more columns only while the table really overflows its box: the columns off screen are easy to miss.
 */
export function ScrollTable({ label, children }: ScrollTableProps) {
  const box = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const measure = () => setOverflows(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.firstElementChild !== null) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {overflows && <p className="mb-2 text-caption text-app-muted">Scroll sideways: the table has more columns.</p>}
      <div ref={box} role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
        {children}
      </div>
    </>
  );
}
