export function MuteButton({ muted, onClick }: { muted: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className="icon-btn"
      data-testid="mute-toggle"
      aria-pressed={muted}
      aria-label={muted ? '音を出す' : '音を消す'}
      onClick={onClick}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="#2a2118" />
        {muted ? (
          <path d="M16 9l5 6M21 9l-5 6" stroke="#d7263d" strokeWidth="2.2" strokeLinecap="round" />
        ) : (
          <path d="M16 9c1.6 1.2 1.6 4.8 0 6M18.5 7c2.6 2 2.6 8 0 10" stroke="#2a2118" strokeWidth="2" fill="none" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
