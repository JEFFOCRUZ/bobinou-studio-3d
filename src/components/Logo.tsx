export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect x="1.2" y="1.2" width="29.6" height="29.6" rx="8" fill="#14120c" stroke="#d4af37" strokeWidth="1.2" />
        <path d="M9 22.2V10.2h6.1a4 4 0 0 1 0 8H9" fill="none" stroke="#f3dc9a" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M15.8 16.4H18a3.5 3.5 0 0 1 0 7H9" fill="none" stroke="#d4af37" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="23.2" cy="8.8" r="1.35" fill="#d4af37" />
      </svg>
      {compact ? null : (
        <div className="leading-none">
          <div className="text-[13px] font-semibold tracking-[0.18em] text-paper">BOBINOU</div>
          <div className="mt-1 text-[10px] tracking-[0.22em] text-gold">STUDIO 3D</div>
        </div>
      )}
    </div>
  );
}
