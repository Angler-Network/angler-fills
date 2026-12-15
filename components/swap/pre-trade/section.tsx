import type { ReactNode } from "react";

type SectionProps = {
  title: string;
  children: ReactNode;
};

export function Section({ title, children }: SectionProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-caption font-semibold text-app-ink">{title}</h3>
      {children}
    </div>
  );
}
