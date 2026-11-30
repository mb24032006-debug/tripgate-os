"use client";

export default function PrintButton({ label, className = "btn btn-gold" }: { label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()}>
      {label}
    </button>
  );
}
