import { VacationCategory } from "./tournament.model";

export interface CategoryArtwork {
  src: string;
  alt: string;
  caption: string;
}

const SVG_THEMES: Record<
  VacationCategory,
  {
    bgStart: string;
    bgEnd: string;
    accent: string;
    badge: string;
    caption: string;
    scene: string;
  }
> = {
  'Crociera': {
    bgStart: '#0f172a',
    bgEnd: '#0284c7',
    accent: '#f8fafc',
    badge: 'CROCIERA',
    caption: 'Rotta sul ponte principale',
    scene: `
      <path d="M0 155 Q200 135 400 155 T800 155 L800 240 L0 240 Z" fill="#0369a1" opacity="0.85"/>
      <polygon points="180,152 610,152 565,186 235,186" fill="#ffffff"/>
      <rect x="260" y="122" width="250" height="30" rx="6" fill="#e0f2fe"/>
      <rect x="330" y="96" width="110" height="26" rx="5" fill="#bae6fd"/>
      <polygon points="370,96 392,66 414,96" fill="#f59e0b"/>
      <circle cx="670" cy="58" r="28" fill="#fde047" opacity="0.9"/>
    `
  },
  'Città + Mare': {
    bgStart: '#0369a1',
    bgEnd: '#2dd4bf',
    accent: '#ffffff',
    badge: 'CITTÀ + MARE',
    caption: 'Vicoli, skyline e tuffi',
    scene: `
      <path d="M0 165 Q240 145 480 168 T800 162 L800 240 L0 240 Z" fill="#0f766e" opacity="0.85"/>
      <rect x="90" y="75" width="52" height="95" rx="4" fill="#fef3c7"/>
      <rect x="154" y="52" width="64" height="118" rx="4" fill="#fde68a"/>
      <rect x="230" y="92" width="48" height="78" rx="4" fill="#fffbeb"/>
      <circle cx="655" cy="64" r="32" fill="#fb923c"/>
    `
  },
  'Mare': {
    bgStart: '#0284c7',
    bgEnd: '#38bdf8',
    accent: '#fef9c3',
    badge: 'MARE',
    caption: 'Sabbia, onde e relax',
    scene: `
      <rect x="0" y="150" width="800" height="90" fill="#facc15"/>
      <path d="M0 142 Q180 112 380 142 T800 138 L800 172 L0 172 Z" fill="#0ea5e9"/>
      <circle cx="640" cy="62" r="36" fill="#fde047"/>
      <path d="M130 165 Q155 110 190 92" stroke="#78350f" stroke-width="8" fill="none" stroke-linecap="round"/>
      <ellipse cx="190" cy="88" rx="42" ry="14" fill="#16a34a"/>
    `
  },
  'Città': {
    bgStart: '#1e1b4b',
    bgEnd: '#4f46e5',
    accent: '#e0e7ff',
    badge: 'CITTÀ',
    caption: 'Quartieri, luci e metro',
    scene: `
      <rect x="110" y="64" width="76" height="176" rx="6" fill="#312e81"/>
      <rect x="206" y="38" width="96" height="202" rx="6" fill="#4338ca"/>
      <rect x="322" y="88" width="70" height="152" rx="6" fill="#3730a3"/>
      <rect x="520" y="72" width="110" height="168" rx="6" fill="#312e81"/>
      <circle cx="675" cy="56" r="22" fill="#fef08a"/>
    `
  },
  'Stato': {
    bgStart: '#14532d',
    bgEnd: '#16a34a',
    accent: '#dcfce7',
    badge: 'STATO',
    caption: 'Un intero paese on the road',
    scene: `
      <polygon points="0,240 210,88 410,240" fill="#166534"/>
      <polygon points="240,240 490,62 760,240" fill="#15803d"/>
      <path d="M360 240 Q420 185 520 165" stroke="#fde047" stroke-width="7" fill="none" stroke-dasharray="14 10"/>
      <circle cx="660" cy="58" r="28" fill="#fef08a"/>
    `
  }
};

export function generateCategoryArtwork(category: VacationCategory): CategoryArtwork {
  const theme = SVG_THEMES[category];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 240" width="800" height="240">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${theme.bgStart}"/>
          <stop offset="100%" stop-color="${theme.bgEnd}"/>
        </linearGradient>
      </defs>
      <rect width="800" height="240" rx="20" fill="url(#bg)"/>
      <g class="scene-layer">
        ${theme.scene}
        <animateTransform
          attributeName="transform"
          type="translate"
          values="0 0; 0 -4; 0 0"
          dur="4.5s"
          repeatCount="indefinite"
        />
      </g>
      <rect x="28" y="24" width="180" height="34" rx="17" fill="rgba(15,23,42,0.55)"/>
      <text x="118" y="46" text-anchor="middle" fill="${theme.accent}" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="1.5">
        ${theme.badge}
      </text>
    </svg>
  `.trim();

  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    alt: `Illustrazione categoria ${category}`,
    caption: theme.caption
  };
}