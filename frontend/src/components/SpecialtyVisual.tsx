export function SpecialtyVisual({ specialtyId }: { specialtyId: string }) {
  switch (specialtyId) {
    case "cardiology":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <path
            d="M14 52 H44 L54 28 L66 64 L78 20 L90 54 L102 44 H166"
            fill="none"
            stroke="#087F7D"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="136" cy="44" r="16" fill="#075F5E" opacity="0.12" />
          <path
            d="M136 53 C136 53 125 46 125 38 C125 34.5 128 32 131.5 32 C133.8 32 135.4 33.3 136 34.8 C136.6 33.3 138.2 32 140.5 32 C144 32 147 34.5 147 38 C147 46 136 53 136 53 Z"
            fill="#F7941E"
          />
        </svg>
      );
    case "orthopaedics":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <rect x="78" y="14" width="24" height="24" rx="10" fill="#087F7D" />
          <rect x="78" y="48" width="24" height="24" rx="10" fill="#075F5E" />
          <ellipse cx="90" cy="43" rx="19" ry="6" fill="#F7941E" opacity="0.9" />
          <path d="M40 43 H62 M118 43 H140" stroke="#087F7D" strokeWidth="2.5" strokeDasharray="4 4" strokeLinecap="round" />
        </svg>
      );
    case "oncology":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <circle cx="90" cy="43" r="24" fill="none" stroke="#087F7D" strokeWidth="2.5" />
          <circle cx="90" cy="43" r="14" fill="none" stroke="#075F5E" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="90" cy="43" r="6" fill="#F7941E" />
          <path d="M52 43 H66 M114 43 H128 M90 12 V20 M90 66 V74" stroke="#087F7D" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "organ-transplantation":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <path
            d="M72 24 C56 24 52 38 56 50 C59 60 72 64 78 56 C82 51 77 45 77 40 C77 35 82 24 72 24 Z"
            fill="#087F7D"
          />
          <path
            d="M108 24 C124 24 128 38 124 50 C121 60 108 64 102 56 C98 51 103 45 103 40 C103 35 98 24 108 24 Z"
            fill="#075F5E"
          />
          <circle cx="90" cy="43" r="6" fill="#F7941E" />
        </svg>
      );
    case "neurology":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <path
            d="M54 50 C46 50 42 42 46 34 C46 25 56 18 68 20 C76 15 92 15 100 21 C112 19 124 26 124 36 C130 42 126 52 116 52 H62"
            fill="none"
            stroke="#087F7D"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="72" cy="36" r="4" fill="#F7941E" />
          <circle cx="94" cy="31" r="4" fill="#075F5E" />
          <circle cx="106" cy="42" r="4" fill="#F7941E" />
          <path d="M72 36 L94 31 L106 42 M94 31 V58 M94 64 V72" stroke="#075F5E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "fertility":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <circle cx="72" cy="43" r="18" fill="#087F7D" opacity="0.16" stroke="#087F7D" strokeWidth="2.5" />
          <circle cx="72" cy="43" r="7" fill="#F7941E" />
          <circle cx="114" cy="43" r="18" fill="#075F5E" opacity="0.14" stroke="#075F5E" strokeWidth="2.5" />
          <circle cx="114" cy="43" r="7" fill="#087F7D" />
        </svg>
      );
    case "dental":
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <path
            d="M72 22 C72 16 83 16 90 21 C97 16 108 16 108 22 C110 34 106 46 102 64 C100 68 95 66 93 56 C92 49 88 49 87 56 C85 66 80 68 78 64 C74 46 70 34 72 22 Z"
            fill="#FFFFFF"
            stroke="#087F7D"
            strokeWidth="3"
          />
          <path d="M84 54 H96 M85 61 H95" stroke="#F7941E" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 180 86" className="specialty-svg" aria-hidden="true">
          <rect x="0" y="0" width="180" height="86" rx="12" fill="#EAF5F4" />
          <rect x="54" y="20" width="72" height="46" rx="10" fill="none" stroke="#087F7D" strokeWidth="2.5" />
          <path d="M90 26 V60 M64 43 H116" stroke="#075F5E" strokeWidth="2" strokeDasharray="4 4" />
          <circle cx="90" cy="43" r="8" fill="#F7941E" opacity="0.9" />
        </svg>
      );
  }
}
