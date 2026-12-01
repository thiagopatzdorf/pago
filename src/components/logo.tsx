export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-bold tracking-tight ${className}`}>
      Pag<span className="text-brand-600">ô</span>
    </span>
  );
}
