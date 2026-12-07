"use client";

export default function ReloadButton({ label = "Try again" }: { label?: string }) {
  return (
    <button type="button" className="chip" onClick={() => window.location.reload()}>
      {label}
    </button>
  );
}
