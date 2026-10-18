export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5" data-testid="brand-logo">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect x="1.2" y="1.2" width="29.6" height="29.6" rx="8" fill="#2563eb" />
        <path d="M9 22.2V10.2h6.1a4 4 0 0 1 0 8H9" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M15.8 16.4H18a3.5 3.5 0 0 1 0 7H9" fill="none" stroke="#dbeafe" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="23.2" cy="8.8" r="1.35" fill="#ffffff" />
      </svg>
      {compact ? null : (
        <div className="leading-none">
          <div className="text-[13px] font-semibold tracking-[0.12em] text-ink">BOBINOU</div>
          <div className="mt-1 text-[10px] font-medium tracking-[0.16em] text-gold">STUDIO CAD</div>
        </div>
      )}
    </div>
  );
}
