import { useId } from 'react';

const FILE_PALETTES = {
  pdf: {
    primary: '#f43f5e',
    secondary: '#fb7185',
    soft: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(251, 113, 133, 0.36)',
  },
  word: {
    primary: '#3b82f6',
    secondary: '#60a5fa',
    soft: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(96, 165, 250, 0.36)',
  },
  excel: {
    primary: '#10b981',
    secondary: '#34d399',
    soft: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(52, 211, 153, 0.36)',
  },
  powerpoint: {
    primary: '#ff6a00',
    secondary: '#ff8a24',
    soft: 'rgba(255, 106, 0, 0.17)',
    border: 'rgba(255, 138, 36, 0.38)',
  },
  image: {
    primary: '#0ea5e9',
    secondary: '#38bdf8',
    soft: 'rgba(14, 165, 233, 0.16)',
    border: 'rgba(56, 189, 248, 0.36)',
  },
  video: {
    primary: '#8b5cf6',
    secondary: '#c084fc',
    soft: 'rgba(139, 92, 246, 0.17)',
    border: 'rgba(192, 132, 252, 0.38)',
  },
  audio: {
    primary: '#ec4899',
    secondary: '#f472b6',
    soft: 'rgba(236, 72, 153, 0.16)',
    border: 'rgba(244, 114, 182, 0.36)',
  },
  archive: {
    primary: '#f59e0b',
    secondary: '#fbbf24',
    soft: 'rgba(245, 158, 11, 0.17)',
    border: 'rgba(251, 191, 36, 0.38)',
  },
  code: {
    primary: '#14b8a6',
    secondary: '#2dd4bf',
    soft: 'rgba(20, 184, 166, 0.16)',
    border: 'rgba(45, 212, 191, 0.36)',
  },
  document: {
    primary: '#ff6a00',
    secondary: '#a1a1aa',
    soft: 'rgba(255, 106, 0, 0.13)',
    border: 'rgba(255, 255, 255, 0.2)',
  },
};

/**
 * Tactile 3D Layered WindHub Folder Icon (Pure Black × Vibrant Orange #FF6A00 DNA).
 * Features a sculpted backplate tab, two peeking inner document sheets that lift on hover,
 * and a bevel-lit glossy orange front pocket.
 */
export function WindFolderGlyph({ size = 'lg', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const backGradId = `wh-fld-back-${uid}`;
  const frontGradId = `wh-fld-front-${uid}`;
  const sheenGradId = `wh-fld-sheen-${uid}`;

  if (size === 'xs') {
    return (
      <svg
        width="15"
        height="13"
        viewBox="0 0 24 20"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        <path
          d="M2 4.5C2 3.12 3.12 2 4.5 2H9.2C9.93 2 10.62 2.32 11.1 2.88L12.35 4.35H19.5C20.88 4.35 22 5.47 22 6.85V15.5C22 16.88 20.88 18 19.5 18H4.5C3.12 18 2 16.88 2 15.5V4.5Z"
          fill="#C2410C"
        />
        <rect x="4.5" y="5" width="15" height="6" rx="1.5" fill="#FFF7ED" fillOpacity="0.92" />
        <rect x="2" y="7.2" width="20" height="10.8" rx="2.6" fill="#FF6A00" />
        <rect x="2.6" y="7.8" width="18.8" height="1.2" rx="0.6" fill="#FFAB66" fillOpacity="0.65" />
      </svg>
    );
  }

  if (size === 'sm') {
    return (
      <svg
        width="24"
        height="21"
        viewBox="0 0 32 28"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <defs>
          <linearGradient id={frontGradId} x1="16" y1="9" x2="16" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF8A24" />
            <stop offset="55%" stopColor="#FF6A00" />
            <stop offset="100%" stopColor="#D95300" />
          </linearGradient>
        </defs>
        <path
          d="M2.5 6C2.5 4.34 3.84 3 5.5 3H11.8C12.74 3 13.63 3.44 14.2 4.19L15.7 6.15H26.5C28.16 6.15 29.5 7.49 29.5 9.15V22C29.5 23.66 28.16 25 26.5 25H5.5C3.84 25 2.5 23.66 2.5 22V6Z"
          fill="#C2410C"
        />
        <rect x="6" y="6.8" width="20" height="8" rx="2" fill="#FFF7ED" />
        <rect x="8.5" y="8.8" width="9" height="1.4" rx="0.7" fill="#FDBA74" />
        <rect x="2.5" y="10" width="27" height="15.2" rx="3.8" fill={`url(#${frontGradId})`} />
        <rect x="3.5" y="11" width="25" height="1.4" rx="0.7" fill="#FFFFFF" fillOpacity="0.34" />
      </svg>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:scale-[1.06] ${className}`}
    >
      <svg
        width="82"
        height="68"
        viewBox="0 0 88 74"
        fill="none"
        aria-hidden="true"
        className="drop-shadow-[0_10px_18px_rgba(255,106,0,0.22)]"
      >
        <defs>
          <linearGradient id={backGradId} x1="44" y1="6" x2="44" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={frontGradId} x1="44" y1="24" x2="44" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF9438" />
            <stop offset="48%" stopColor="#FF6A00" />
            <stop offset="100%" stopColor="#CC4E00" />
          </linearGradient>
          <linearGradient id={sheenGradId} x1="12" y1="24" x2="68" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="42%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
          </linearGradient>
        </defs>

        <path
          d="M8 14C8 9.58 11.58 6 16 6H32.4C34.92 6 37.3 7.19 38.81 9.21L42.4 14H72C76.42 14 80 17.58 80 22V58C80 62.42 76.42 66 72 66H16C11.58 66 8 62.42 8 58V14Z"
          fill={`url(#${backGradId})`}
        />
        <path
          d="M8.75 14C8.75 10 12 6.75 16 6.75H32.4C34.68 6.75 36.84 7.82 38.21 9.66L42.02 14.75H72C76 14.75 79.25 18 79.25 22"
          stroke="#FFAB66"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />

        <g className="origin-bottom transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:-rotate-2">
          <rect x="17" y="15.5" width="52" height="24" rx="5" fill="#FFEDD5" fillOpacity="0.88" />
        </g>

        <g className="origin-bottom transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-2">
          <rect x="14" y="18.5" width="60" height="25" rx="5.5" fill="#FFFFFF" />
          <rect x="20" y="23" width="22" height="2.6" rx="1.3" fill="#FF6A00" fillOpacity="0.75" />
          <rect x="20" y="28" width="36" height="2.2" rx="1.1" fill="#D4D4D8" />
        </g>

        <rect x="6" y="25" width="76" height="43" rx="10.5" fill={`url(#${frontGradId})`} />
        <rect x="6" y="25" width="76" height="43" rx="10.5" fill={`url(#${sheenGradId})`} />

        <rect x="8.5" y="26.5" width="71" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.42" />
        <rect x="12" y="64" width="64" height="2" rx="1" fill="#7C2D12" fillOpacity="0.38" />

        <rect x="58" y="53" width="15" height="6" rx="3" fill="#000000" fillOpacity="0.22" />
        <circle cx="62" cy="56" r="1.3" fill="#FFF7ED" fillOpacity="0.85" />
        <rect x="65" y="55.1" width="5.5" height="1.8" rx="0.9" fill="#FFF7ED" fillOpacity="0.75" />
      </svg>
    </div>
  );
}

function renderCategoryEmblem(category, palette) {
  switch (category) {
    case 'pdf':
      return (
        <g>
          <rect x="14" y="28" width="28" height="18" rx="5" fill={palette.soft} />
          <path
            d="M28 31.5C26.2 35.8 22.8 40.4 20.5 42.2C19.3 43.1 18.6 42.3 19.4 41.1C21.2 38.6 25.9 38.1 34.8 39.8C36.3 40.1 36.8 38.8 35.6 38C32.4 35.8 29.1 33.8 28 31.5Z"
            stroke={palette.primary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="15" y="50" width="26" height="2.6" rx="1.3" fill={palette.secondary} fillOpacity="0.55" />
        </g>
      );
    case 'word':
      return (
        <g>
          <rect x="14" y="28" width="12" height="11" rx="3" fill={palette.soft} stroke={palette.primary} strokeWidth="1.5" />
          <path d="M17.2 31.2L18.7 36.2L20 32.5L21.3 36.2L22.8 31.2" stroke={palette.primary} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="29" y="29.5" width="13" height="2.5" rx="1.25" fill={palette.secondary} />
          <rect x="29" y="34.5" width="10" height="2.5" rx="1.25" fill={palette.secondary} fillOpacity="0.6" />
          <rect x="14" y="43.5" width="28" height="2.5" rx="1.25" fill={palette.secondary} fillOpacity="0.65" />
          <rect x="14" y="49" width="21" height="2.5" rx="1.25" fill={palette.secondary} fillOpacity="0.4" />
        </g>
      );
    case 'excel':
      return (
        <g>
          <rect x="14" y="28" width="28" height="23" rx="4" fill={palette.soft} stroke={palette.primary} strokeWidth="1.6" />
          <line x1="14" y1="35.5" x2="42" y2="35.5" stroke={palette.primary} strokeWidth="1.5" />
          <line x1="14" y1="43" x2="42" y2="43" stroke={palette.primary} strokeOpacity="0.55" strokeWidth="1.3" />
          <line x1="25.5" y1="28" x2="25.5" y2="51" stroke={palette.primary} strokeOpacity="0.65" strokeWidth="1.4" />
        </g>
      );
    case 'powerpoint':
      return (
        <g>
          <rect x="14" y="28" width="28" height="21" rx="4.5" fill={palette.soft} stroke={palette.primary} strokeWidth="1.6" />
          <circle cx="23.5" cy="38.5" r="5" fill={palette.primary} fillOpacity="0.28" stroke={palette.primary} strokeWidth="1.6" />
          <path d="M23.5 33.5V38.5H28.5" stroke={palette.secondary} strokeWidth="1.6" strokeLinecap="round" />
          <rect x="32" y="34" width="6" height="2.4" rx="1.2" fill={palette.secondary} />
          <rect x="32" y="38.5" width="4.5" height="2.4" rx="1.2" fill={palette.secondary} fillOpacity="0.65" />
          <line x1="22" y1="53" x2="34" y2="53" stroke={palette.primary} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'image':
      return (
        <g>
          <rect x="14" y="27.5" width="28" height="23" rx="4.5" fill={palette.soft} stroke={palette.primary} strokeWidth="1.6" />
          <circle cx="21.5" cy="34.5" r="2.6" fill={palette.secondary} />
          <path
            d="M15.5 47.5L23 39.5L28.5 44.5L33.5 38.5L40.5 47.5"
            stroke={palette.primary}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case 'video':
      return (
        <g>
          <rect x="14" y="28" width="28" height="22" rx="5" fill={palette.soft} stroke={palette.primary} strokeWidth="1.6" />
          <path d="M25.5 34.5L33.5 39L25.5 43.5V34.5Z" fill={palette.primary} />
        </g>
      );
    case 'audio':
      return (
        <g stroke={palette.primary} strokeWidth="2.4" strokeLinecap="round">
          <line x1="18" y1="41" x2="18" y2="37" />
          <line x1="23" y1="45" x2="23" y2="33" />
          <line x1="28" y1="48" x2="28" y2="30" />
          <line x1="33" y1="44" x2="33" y2="34" />
          <line x1="38" y1="41" x2="38" y2="37" />
        </g>
      );
    case 'archive':
      return (
        <g>
          <rect x="24.5" y="24" width="7" height="28" rx="3" fill={palette.soft} />
          <rect x="26" y="26" width="4" height="2.4" rx="1" fill={palette.primary} />
          <rect x="26" y="30.5" width="4" height="2.4" rx="1" fill={palette.secondary} />
          <rect x="26" y="35" width="4" height="2.4" rx="1" fill={palette.primary} />
          <rect x="25" y="40.5" width="6" height="8" rx="2.5" stroke={palette.primary} strokeWidth="1.7" fill="none" />
        </g>
      );
    case 'code':
      return (
        <g stroke={palette.primary} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 34L16.5 39.5L22 45" />
          <path d="M34 34L39.5 39.5L34 45" />
          <line x1="30" y1="32" x2="26" y2="47" stroke={palette.secondary} />
        </g>
      );
    default:
      return (
        <g>
          <rect x="15" y="30" width="14" height="3" rx="1.5" fill={palette.primary} />
          <rect x="15" y="37" width="26" height="2.6" rx="1.3" fill="#A1A1AA" fillOpacity="0.7" />
          <rect x="15" y="43" width="22" height="2.6" rx="1.3" fill="#A1A1AA" fillOpacity="0.5" />
          <rect x="15" y="49" width="17" height="2.6" rx="1.3" fill="#A1A1AA" fillOpacity="0.35" />
        </g>
      );
  }
}

/**
 * Sculpted Folded-Corner File Sheet Icon (`size = 'lg' | 'sm'`).
 * Adapts cleanly to both Pure Black dark mode and crisp light mode.
 */
export function WindFileGlyph({ category = 'document', size = 'lg', className = '' }) {
  const palette = FILE_PALETTES[category] || FILE_PALETTES.document;

  if (size === 'sm') {
    return (
      <svg
        width="24"
        height="28"
        viewBox="0 0 56 66"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 transition-transform duration-200 group-hover:scale-105 ${className}`}
      >
        <path
          d="M8 10C8 6.69 10.69 4 14 4H35.5L48 16.5V56C48 59.31 45.31 62 42 62H14C10.69 62 8 59.31 8 56V10Z"
          className="fill-white dark:fill-[#1A1B1F]"
          stroke={palette.border}
          strokeWidth="2.4"
        />
        <path
          d="M35.5 4V13.5C35.5 15.16 36.84 16.5 38.5 16.5H48L35.5 4Z"
          fill={palette.primary}
          fillOpacity="0.88"
        />
        {renderCategoryEmblem(category, palette)}
      </svg>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-1 group-hover:scale-[1.07] ${className}`}
    >
      <svg
        width="56"
        height="66"
        viewBox="0 0 56 66"
        fill="none"
        aria-hidden="true"
        className="drop-shadow-[0_10px_20px_rgba(0,0,0,0.38)]"
      >
        <rect
          x="12"
          y="7"
          width="38"
          height="56"
          rx="7"
          fill={palette.primary}
          fillOpacity="0.16"
        />
        <path
          d="M8 10C8 6.69 10.69 4 14 4H35.5L48 16.5V56C48 59.31 45.31 62 42 62H14C10.69 62 8 59.31 8 56V10Z"
          className="fill-white dark:fill-[#191A1E]"
          stroke={palette.border}
          strokeWidth="1.75"
        />
        <rect x="14" y="12" width="13" height="3" rx="1.5" fill={palette.primary} fillOpacity="0.85" />
        <path
          d="M35.5 4V13C35.5 14.93 37.07 16.5 39 16.5H48L35.5 4Z"
          fill={palette.primary}
        />
        <path
          d="M36.5 16.5H48L39 21.5L36.5 16.5Z"
          fill="#000000"
          fillOpacity="0.16"
        />
        {renderCategoryEmblem(category, palette)}
      </svg>
    </div>
  );
}
