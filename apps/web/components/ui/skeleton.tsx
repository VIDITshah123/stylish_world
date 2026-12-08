export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`sw-skeleton bg-fog ${className}`} />
  );
}
