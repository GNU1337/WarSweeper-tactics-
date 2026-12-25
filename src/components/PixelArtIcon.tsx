interface PixelArtIconProps {
  kind: string;
  accent?: string;
  size?: number;
  className?: string;
}

export function PixelArtIcon({
  kind,
  accent = '#f5b841',
  size = 48,
  className = '',
}: PixelArtIconProps) {
  const renderScene = () => {
    switch (kind) {
      case 'great_hall':
        return (
          <>
            <rect width="32" height="32" fill="#325c4c" />
            <rect y="20" width="32" height="12" fill="#5b7a38" />
            <polygon points="4,15 16,5 28,15" fill="#b45a28" />
            <rect x="6" y="15" width="20" height="12" fill="#7f4f24" />
            <rect x="13" y="19" width="6" height="8" fill="#18120c" />
            <rect x="14" y="10" width="4" height="4" fill="#f1ece1" />
            <rect x="21" y="17" width="3" height="6" fill="#2980ff" />
          </>
        );
      case 'barracks':
        return (
          <>
            <rect width="32" height="32" fill="#2c3e55" />
            <rect y="21" width="32" height="11" fill="#4f6d34" />
            <rect x="4" y="11" width="24" height="14" fill="#6b4226" />
            <polygon points="2,12 16,4 30,12" fill="#492c16" />
            <rect x="8" y="15" width="4" height="7" fill="#2a8ce8" />
            <rect x="20" y="15" width="4" height="7" fill="#2a8ce8" />
            <rect x="14" y="17" width="4" height="8" fill="#19140f" />
          </>
        );
      case 'watch_tower':
        return (
          <>
            <rect width="32" height="32" fill="#2f4d6b" />
            <rect y="22" width="32" height="10" fill="#416b35" />
            <rect x="11" y="11" width="10" height="16" fill="#7a5230" />
            <rect x="8" y="7" width="16" height="6" fill="#9c6c42" />
            <rect x="7" y="5" width="18" height="3" fill="#54351b" />
            <rect x="19" y="12" width="4" height="6" fill="#2176ff" />
          </>
        );
      case 'palisade':
        return (
          <>
            <rect width="32" height="32" fill="#29483b" />
            <rect y="20" width="32" height="12" fill="#4f6d34" />
            {[4, 10, 16, 22].map((x) => (
              <g key={x}>
                <rect x={x} y="9" width="5" height="18" fill="#8c582b" />
                <polygon points={`${x},9 ${x + 2.5},5 ${x + 5},9`} fill="#b0753e" />
              </g>
            ))}
            <rect x="3" y="16" width="26" height="3" fill="#4f2f15" />
          </>
        );
      case 'wheat_farm':
        return (
          <>
            <rect width="32" height="32" fill="#4e799e" />
            <rect y="14" width="32" height="18" fill="#8a5d2e" />
            {[16, 21, 26].map((y) => (
              <rect key={y} x="2" y={y} width="28" height="3" fill="#f4c430" />
            ))}
            <circle cx="25" cy="7" r="4" fill="#ffe066" />
          </>
        );
      case 'pig_farm':
        return (
          <>
            <rect width="32" height="32" fill="#3a5f42" />
            <rect y="16" width="32" height="16" fill="#704f32" />
            <rect x="6" y="16" width="10" height="7" fill="#f7a8b8" />
            <rect x="17" y="19" width="10" height="7" fill="#f48fb1" />
            <rect x="4" y="9" width="24" height="4" fill="#9e6d3d" />
          </>
        );
      case 'windmill':
        return (
          <>
            <rect width="32" height="32" fill="#406a8a" />
            <rect y="22" width="32" height="10" fill="#d9a426" />
            <rect x="11" y="13" width="10" height="14" fill="#8b6f4e" />
            <rect x="14" y="4" width="4" height="22" fill="#f3e5ab" />
            <rect x="5" y="13" width="22" height="4" fill="#f3e5ab" />
            <rect x="13" y="12" width="6" height="6" fill="#5c4028" />
          </>
        );
      case 'war_forge':
        return (
          <>
            <rect width="32" height="32" fill="#232433" />
            <rect x="5" y="10" width="22" height="17" fill="#4b4e57" />
            <rect x="10" y="15" width="12" height="9" fill="#ff6d00" />
            <rect x="13" y="18" width="6" height="6" fill="#ffd60a" />
            <rect x="7" y="6" width="6" height="6" fill="#343742" />
          </>
        );
      case 'house':
        return (
          <>
            <rect width="32" height="32" fill="#2d574b" />
            <rect y="22" width="32" height="10" fill="#527a34" />
            <rect x="7" y="15" width="18" height="12" fill="#9e6b3f" />
            <polygon points="4,16 16,6 28,16" fill="#e5a93b" />
            <rect x="13" y="19" width="6" height="8" fill="#24170c" />
          </>
        );
      case 'tools':
        return (
          <>
            <rect width="32" height="32" fill="#3c2a1e" />
            <rect x="8" y="14" width="16" height="4" fill="#cbd5e1" transform="rotate(-35 16 16)" />
            <rect x="15" y="10" width="3" height="17" fill="#a46a34" transform="rotate(-35 16 16)" />
            <rect x="20" y="8" width="4" height="4" fill="#ff9f1c" />
          </>
        );
      case 'garrison':
        return (
          <>
            <rect width="32" height="32" fill="#242e42" />
            <rect x="6" y="14" width="8" height="11" fill="#3fb4ff" />
            <rect x="18" y="14" width="8" height="11" fill="#3fb4ff" />
            <rect x="7" y="8" width="6" height="6" fill="#4cc44b" />
            <rect x="19" y="8" width="6" height="6" fill="#4cc44b" />
          </>
        );
      case 'fortifications':
        return (
          <>
            <rect width="32" height="32" fill="#1e3a2f" />
            <polygon points="16,5 26,10 26,20 16,27 6,20 6,10" fill="#62d159" />
            <polygon points="16,8 23,12 23,18 16,24 9,18 9,12" fill="#2d6a4f" />
          </>
        );
      case 'orc_avatar':
        return (
          <>
            <rect width="32" height="32" fill="#232c3d" />
            <rect x="4" y="21" width="24" height="11" fill="#8f542c" />
            <rect x="8" y="8" width="16" height="16" fill="#4bb847" />
            <rect x="10" y="4" width="12" height="6" fill="#252830" />
            <rect x="11" y="13" width="3" height="3" fill="#ffe066" />
            <rect x="18" y="13" width="3" height="3" fill="#ffe066" />
            <rect x="12" y="19" width="2" height="3" fill="#ffffff" />
            <rect x="18" y="19" width="2" height="3" fill="#ffffff" />
          </>
        );
      default:
        // Relic & camp card procedural art driven by accent color
        return (
          <>
            <rect width="32" height="32" fill="#1d2236" />
            <circle cx="16" cy="16" r="11" fill={accent} opacity="0.28" />
            <polygon points="16,5 24,13 21,25 11,25 8,13" fill={accent} />
            <polygon points="16,8 20,13 18,22 14,22 12,13" fill="#ffffff" opacity="0.45" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`shrink-0 block ${className}`}
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      {renderScene()}
    </svg>
  );
}
