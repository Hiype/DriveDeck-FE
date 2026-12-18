import React from 'react';
import type { LanguageCode } from '../i18n/types';

interface CountryFlagProps {
  code: LanguageCode;
  className?: string;
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  code,
  className = 'w-5 h-3.5 rounded-[3px] shrink-0',
}) => {
  const renderArtwork = () => {
    switch (code) {
      case 'en':
        return (
          <>
            <rect width="24" height="16" fill="#012169" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.5" />
            <rect x="9.5" y="0" width="5" height="16" fill="#FFFFFF" />
            <rect x="0" y="5.5" width="24" height="5" fill="#FFFFFF" />
            <rect x="10.5" y="0" width="3" height="16" fill="#C8102E" />
            <rect x="0" y="6.5" width="24" height="3" fill="#C8102E" />
          </>
        );
      case 'lv':
        return (
          <>
            <rect width="24" height="16" fill="#9E3039" />
            <rect x="0" y="6.4" width="24" height="3.2" fill="#FFFFFF" />
          </>
        );
      case 'lt':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FDB913" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#006A44" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#C1272D" />
          </>
        );
      case 'et':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#0072CE" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#111318" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#FFFFFF" />
          </>
        );
      case 'ru':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#0039A6" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#D52B1E" />
          </>
        );
      case 'uk':
        return (
          <>
            <rect x="0" y="0" width="24" height="8" fill="#0057B7" />
            <rect x="0" y="8" width="24" height="8" fill="#FFD700" />
          </>
        );
      case 'kk':
        return (
          <>
            <rect width="24" height="16" fill="#00AFCA" />
            <rect x="1.6" y="1.4" width="1.2" height="13.2" fill="#FEC50C" rx="0.5" />
            <circle cx="13" cy="7.5" r="2.7" fill="#FEC50C" />
            <path d="M9.6 11.4Q13 13 16.4 11.4" stroke="#FEC50C" strokeWidth="1.2" fill="none" strokeLinecap="round" />
          </>
        );
      case 'pl':
        return (
          <>
            <rect x="0" y="0" width="24" height="8" fill="#FFFFFF" />
            <rect x="0" y="8" width="24" height="8" fill="#DC143C" />
          </>
        );
      case 'cs':
        return (
          <>
            <rect x="0" y="0" width="24" height="8" fill="#FFFFFF" />
            <rect x="0" y="8" width="24" height="8" fill="#D7141A" />
            <polygon points="0,0 11.5,8 0,16" fill="#11457E" />
          </>
        );
      case 'sk':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#0B4EA2" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#EE1C25" />
            <path
              d="M4.8 4.4H9.2V8.2C9.2 10 7 11.4 7 11.4C7 11.4 4.8 10 4.8 8.2V4.4Z"
              fill="#EE1C25"
              stroke="#FFFFFF"
              strokeWidth="0.6"
            />
            <path d="M7 5.3V9.5M5.8 6.4H8.2M5.5 7.7H8.5" stroke="#FFFFFF" strokeWidth="0.7" />
          </>
        );
      case 'sl':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#005DA4" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#ED1C24" />
            <path
              d="M4.4 3.4H7.6V6.1C7.6 7.3 6 8.2 6 8.2C6 8.2 4.4 7.3 4.4 6.1V3.4Z"
              fill="#005DA4"
              stroke="#ED1C24"
              strokeWidth="0.5"
            />
            <path d="M4.8 6.6L5.5 5.4L6 6L6.5 5.4L7.2 6.6Z" fill="#FFFFFF" />
          </>
        );
      case 'de':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#111318" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#DD0000" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#FFCE00" />
          </>
        );
      case 'nl':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#AE1C28" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#21468B" />
          </>
        );
      case 'fr':
        return (
          <>
            <rect x="0" y="0" width="8" height="16" fill="#0055A4" />
            <rect x="8" y="0" width="8" height="16" fill="#FFFFFF" />
            <rect x="16" y="0" width="8" height="16" fill="#EF4135" />
          </>
        );
      case 'es':
        return (
          <>
            <rect x="0" y="0" width="24" height="4" fill="#AA151B" />
            <rect x="0" y="4" width="24" height="8" fill="#F1BF00" />
            <rect x="0" y="12" width="24" height="4" fill="#AA151B" />
            <rect x="5.4" y="5.8" width="2.8" height="4.4" rx="0.8" fill="#AA151B" />
            <rect x="6.1" y="6.5" width="1.4" height="2.4" fill="#F1BF00" />
          </>
        );
      case 'it':
        return (
          <>
            <rect x="0" y="0" width="8" height="16" fill="#009246" />
            <rect x="8" y="0" width="8" height="16" fill="#FFFFFF" />
            <rect x="16" y="0" width="8" height="16" fill="#CE2B37" />
          </>
        );
      case 'pt':
        return (
          <>
            <rect x="0" y="0" width="9.6" height="16" fill="#006600" />
            <rect x="9.6" y="0" width="14.4" height="16" fill="#FF0000" />
            <circle cx="9.6" cy="8" r="3.1" fill="#FFCC00" />
            <rect x="8.3" y="6.6" width="2.6" height="2.8" rx="0.7" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="0.6" />
          </>
        );
      case 'sv':
        return (
          <>
            <rect width="24" height="16" fill="#006AA7" />
            <rect x="7" y="0" width="3.2" height="16" fill="#FECC00" />
            <rect x="0" y="6.4" width="24" height="3.2" fill="#FECC00" />
          </>
        );
      case 'da':
        return (
          <>
            <rect width="24" height="16" fill="#C8102E" />
            <rect x="7.2" y="0" width="2.8" height="16" fill="#FFFFFF" />
            <rect x="0" y="6.6" width="24" height="2.8" fill="#FFFFFF" />
          </>
        );
      case 'fi':
        return (
          <>
            <rect width="24" height="16" fill="#FFFFFF" />
            <rect x="6.8" y="0" width="3.6" height="16" fill="#003580" />
            <rect x="0" y="6.2" width="24" height="3.6" fill="#003580" />
          </>
        );
      case 'nb':
        return (
          <>
            <rect width="24" height="16" fill="#BA0C2F" />
            <rect x="6.4" y="0" width="4.4" height="16" fill="#FFFFFF" />
            <rect x="0" y="5.8" width="24" height="4.4" fill="#FFFFFF" />
            <rect x="7.4" y="0" width="2.4" height="16" fill="#00205B" />
            <rect x="0" y="6.8" width="24" height="2.4" fill="#00205B" />
          </>
        );
      case 'hu':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#CD2A3E" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#436F4D" />
          </>
        );
      case 'ro':
        return (
          <>
            <rect x="0" y="0" width="8" height="16" fill="#002B7F" />
            <rect x="8" y="0" width="8" height="16" fill="#FCD116" />
            <rect x="16" y="0" width="8" height="16" fill="#CE1126" />
          </>
        );
      case 'bg':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#00966E" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#D62612" />
          </>
        );
      case 'hr':
        return (
          <>
            <rect x="0" y="0" width="24" height="5.34" fill="#FF0000" />
            <rect x="0" y="5.33" width="24" height="5.34" fill="#FFFFFF" />
            <rect x="0" y="10.66" width="24" height="5.34" fill="#171796" />
            <rect x="10.1" y="5.2" width="3.8" height="4.8" rx="0.8" fill="#FFFFFF" stroke="#171796" strokeWidth="0.4" />
            <rect x="10.4" y="5.5" width="1.6" height="1.8" fill="#FF0000" />
            <rect x="12" y="7.3" width="1.6" height="1.8" fill="#FF0000" />
          </>
        );
      case 'el':
        return (
          <>
            <rect width="24" height="16" fill="#FFFFFF" />
            <rect y="0" width="24" height="1.78" fill="#0D5EAF" />
            <rect y="3.56" width="24" height="1.78" fill="#0D5EAF" />
            <rect y="7.11" width="24" height="1.78" fill="#0D5EAF" />
            <rect y="10.67" width="24" height="1.78" fill="#0D5EAF" />
            <rect y="14.22" width="24" height="1.78" fill="#0D5EAF" />
            <rect x="0" y="0" width="9.8" height="8.89" fill="#0D5EAF" />
            <rect x="4" y="0" width="1.8" height="8.89" fill="#FFFFFF" />
            <rect x="0" y="3.56" width="9.8" height="1.78" fill="#FFFFFF" />
          </>
        );
      case 'ga':
        return (
          <>
            <rect x="0" y="0" width="8" height="16" fill="#169B62" />
            <rect x="8" y="0" width="8" height="16" fill="#FFFFFF" />
            <rect x="16" y="0" width="8" height="16" fill="#FF883E" />
          </>
        );
      case 'mt':
        return (
          <>
            <rect x="0" y="0" width="12" height="16" fill="#FFFFFF" />
            <rect x="12" y="0" width="12" height="16" fill="#CF142B" />
            <path
              d="M3.2 2H4.6V3H5.6V4.4H4.6V5.4H3.2V4.4H2.2V3H3.2V2Z"
              fill="#B8C0C8"
              stroke="#7A8490"
              strokeWidth="0.35"
            />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className={`overflow-hidden shadow-xs ring-1 ring-inset ring-white/15 ${className}`}
    >
      {renderArtwork()}
    </svg>
  );
};
