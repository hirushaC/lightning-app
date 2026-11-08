/** The Lightning bolt mark. Inherits the current text colour; crackles on hover of its link. */
export function Bolt({ className = 'h-[25px] w-[14px]', charging }: { className?: string; charging?: boolean }) {
  return (
    <svg className={`bolt-mark ${charging ? 'charging' : ''} ${className}`} viewBox="0 0 55.5 100" aria-hidden="true" fill="currentColor">
      <path d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" />
    </svg>
  );
}
