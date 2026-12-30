import React, {useState} from 'react';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-14 h-14 rounded-2xl',
  lg: 'w-28 h-28 sm:w-32 sm:h-32 rounded-3xl',
};

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 56,
  lg: 128,
};

export const OFFICIAL_LOGO_WEBP = '/official-logo.webp';
export const OFFICIAL_LOGO_SRC = '/official-logo.jpg';

export const AppLogo: React.FC<AppLogoProps> = ({size = 'sm', className = ''}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const px = SIZE_PX[size];

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#064E3B] border border-[#C9A84C]/45 shadow-xs ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgFailed ? (
        <picture>
          <source srcSet={OFFICIAL_LOGO_WEBP} type="image/webp" />
          <img
            src={OFFICIAL_LOGO_SRC}
            alt="Logo Resmi QUR'AN HAFALAN PARA SAHABAT"
            width={px}
            height={px}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </picture>
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full"
          role="img"
          aria-label="Logo Resmi QUR'AN HAFALAN PARA SAHABAT"
        >
          <rect width="64" height="64" fill="#064E3B" />
          <g transform="translate(32 32)" fill="none" stroke="#C9A84C" strokeWidth="2.2">
            <rect x="-17" y="-17" width="34" height="34" rx="2" />
            <rect x="-17" y="-17" width="34" height="34" rx="2" transform="rotate(45)" />
          </g>
          <path
            d="M21 26c4-2 8-1 11 2 3-3 7-4 11-2v14c-4-2-8-1-11 2-3-3-7-4-11-2V26z"
            fill="#FBF7EC"
            stroke="#C9A84C"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="32" y1="28" x2="32" y2="42" stroke="#064E3B" strokeWidth="1.2" />
        </svg>
      )}
    </div>
  );
};
