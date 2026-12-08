"use client";

import type { StudentClass } from "@client/types/student";
import { CLASS_COLORS, CLASS_OPTIONS } from "@/lib/classes";

export function ClassPicker({
  value,
  onChange,
}: {
  value: StudentClass | null;
  onChange: (value: StudentClass) => void;
}) {
  return (
    <div className="class-picker" role="radiogroup" aria-label="반">
      {CLASS_OPTIONS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          className={`class-option ${value === key ? "is-selected" : ""}`}
          style={{ "--class-color": CLASS_COLORS[key] } as React.CSSProperties}
          onClick={() => onChange(key)}
        >
          <span className="class-dot" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function ClassBadge({ value, label }: { value: StudentClass; label: string }) {
  return (
    <span
      className="class-badge"
      style={{ "--class-color": CLASS_COLORS[value] } as React.CSSProperties}
    >
      <span className="class-dot" />
      {label}
    </span>
  );
}
