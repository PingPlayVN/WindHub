export default function LoadingState({
  label = 'Đang tải dữ liệu...',
  subtitle = 'Vui lòng chờ trong giây lát.',
  fullScreen = false,
}) {
  const card = (
    <div role="status" aria-live="polite" className="wh-tab-loader-card">
      <div className="wh-tab-loader-orbit" aria-hidden="true">
        <span className="wh-tab-loader-ring-outer" />
        <span className="wh-tab-loader-ring-inner" />
        <span className="wh-tab-loader-core">
          <img src="/windhub-192.png" alt="WindHub" />
        </span>
      </div>
      <div className="flex w-full flex-col items-center gap-2">
        {label && (
          <p className="text-sm font-extrabold tracking-tight text-[var(--os-text-primary)]">
            {label}
          </p>
        )}
        {subtitle && (
          <p className="text-xs leading-relaxed text-[var(--os-text-muted)]">
            {subtitle}
          </p>
        )}
        <div className="wh-tab-loader-track mt-1">
          <div className="wh-tab-loader-bar" />
        </div>
        <div className="wh-tab-loader-dots mt-0.5" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-[var(--z-toast)] flex items-center justify-center bg-[var(--os-bg)]/90 p-6 backdrop-blur-md">
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-[260px] w-full flex-1 items-center justify-center p-6">
      {card}
    </div>
  );
}
