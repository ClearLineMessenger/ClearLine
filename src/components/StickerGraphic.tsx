import React from 'react';
import { getStickerById } from '../lib/stickers';

interface StickerGraphicProps {
  stickerId: string;
  size?: 'sm' | 'md' | 'lg';
  labelFallback?: string;
}

export const StickerGraphic: React.FC<StickerGraphicProps> = ({
  stickerId,
  size = 'lg',
  labelFallback,
}) => {
  const def = getStickerById(stickerId);
  const dimClass =
    size === 'sm' ? 'h-12 w-12' : size === 'md' ? 'h-16 w-16' : 'h-28 w-28 sm:h-32 sm:w-32';
  const bg = def?.accentBg || '#10b981';
  const stroke = def?.accentStroke || '#064e3b';
  const caption = (def?.caption || labelFallback || 'HI').slice(0, 7);

  const renderArtwork = () => {
    switch (stickerId) {
      case 'wave_hi':
        return (
          <>
            <circle cx="50" cy="48" r="30" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <circle cx="40" cy="44" r="3.5" fill={stroke} />
            <circle cx="60" cy="44" r="3.5" fill={stroke} />
            <path d="M38 56 Q50 67 62 56" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M76 34 C84 26 90 34 83 45 L75 53" fill="#fde047" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'good_morning':
        return (
          <>
            <circle cx="50" cy="44" r="20" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <path d="M50 15 V20 M50 68 V73 M21 44 H26 M74 44 H79 M29 24 L33 28 M67 60 L71 64 M71 24 L67 28 M33 60 L29 64" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="43" cy="43" r="3" fill={stroke} />
            <circle cx="57" cy="43" r="3" fill={stroke} />
            <path d="M43 51 Q50 57 57 51" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'good_night':
        return (
          <>
            <path d="M62 24 A24 24 0 1 0 74 62 A19 19 0 1 1 62 24 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="71" cy="30" r="3" fill="#fef08a" />
            <circle cx="78" cy="44" r="2.2" fill="#ffffff" />
            <circle cx="32" cy="28" r="2.5" fill="#ffffff" />
          </>
        );
      case 'on_my_way':
        return (
          <>
            <path d="M22 46 H58 L46 31 M58 46 L46 61" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18 35 H34 M14 57 H30" stroke="#bef264" strokeWidth="4" strokeLinecap="round" />
            <circle cx="74" cy="46" r="10" fill="#fde047" stroke={stroke} strokeWidth="3.2" />
          </>
        );
      case 'call_me':
        return (
          <>
            <path d="M31 28 C27 32 28 45 39 57 C50 68 63 70 68 65 L73 59 C75 57 74 54 71 52 L63 48 C61 47 58 48 56 50 L53 53 C49 51 44 46 42 42 L45 39 C47 37 48 34 47 32 L43 24 C41 21 38 20 36 22 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M58 27 Q70 28 72 40 M62 20 Q78 22 80 39" fill="none" stroke="#bef264" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'be_right_back':
        return (
          <>
            <circle cx="50" cy="46" r="26" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
            <path d="M50 30 V47 L62 54" fill="none" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="50" cy="47" r="3" fill={bg} />
          </>
        );
      case 'cool_shades':
        return (
          <>
            <circle cx="50" cy="48" r="29" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <rect x="27" y="38" width="20" height="12" rx="4" fill="#0f172a" stroke={stroke} strokeWidth="2.5" />
            <rect x="53" y="38" width="20" height="12" rx="4" fill="#0f172a" stroke={stroke} strokeWidth="2.5" />
            <path d="M47 42 H53" stroke="#0f172a" strokeWidth="3" />
            <path d="M39 59 Q51 67 63 57" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'haha_lol':
        return (
          <>
            <circle cx="50" cy="48" r="29" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <path d="M33 41 L42 45 L33 49 M67 41 L58 45 L67 49" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M34 55 Q50 71 66 55 Z" fill="#f43f5e" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
            <circle cx="24" cy="54" r="4.5" fill="#38bdf8" />
            <circle cx="76" cy="54" r="4.5" fill="#38bdf8" />
          </>
        );
      case 'mind_blown':
        return (
          <>
            <circle cx="50" cy="52" r="25" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M30 30 C35 14 48 14 50 24 C54 12 69 14 70 30" fill="#fb7185" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <circle cx="41" cy="49" r="3.5" fill={stroke} />
            <circle cx="59" cy="49" r="3.5" fill={stroke} />
            <ellipse cx="50" cy="63" rx="5.5" ry="7" fill={stroke} />
          </>
        );
      case 'thumbs_ok':
        return (
          <>
            <path d="M35 45 H25 C22 45 20 47 20 50 V66 C20 69 22 71 25 71 H35 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M35 45 L45 24 C48 20 54 22 54 28 L52 40 H69 C74 40 77 44 76 49 L72 65 C71 69 67 71 63 71 H35 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
          </>
        );
      case 'hmm_think':
        return (
          <>
            <circle cx="50" cy="47" r="28" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M35 39 L44 37 M56 40 L65 41" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="40" cy="46" r="3" fill={stroke} />
            <circle cx="60" cy="46" r="3" fill={stroke} />
            <path d="M41 59 Q50 56 59 60" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          </>
        );
      case 'oops_sweat':
        return (
          <>
            <circle cx="50" cy="48" r="28" fill="#fed7aa" stroke={stroke} strokeWidth="3.5" />
            <circle cx="40" cy="44" r="3.5" fill={stroke} />
            <circle cx="60" cy="44" r="3.5" fill={stroke} />
            <path d="M40 59 Q45 55 50 59 Q55 63 60 59" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M74 26 C79 34 79 40 74 40 C69 40 69 34 74 26 Z" fill="#38bdf8" stroke={stroke} strokeWidth="2.5" />
          </>
        );
      case 'big_heart':
      case 'miss_you':
        return (
          <>
            <path d="M50 74 C50 74 20 55 20 36 C20 25 29 18 39 18 C45 18 48 22 50 26 C52 22 55 18 61 18 C71 18 80 25 80 36 C80 55 50 74 50 74 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M31 32 Q34 26 40 27" fill="none" stroke={bg} strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'warm_hug':
        return (
          <>
            <circle cx="50" cy="45" r="26" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M36 41 Q40 37 44 41 M56 41 Q60 37 64 41" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M41 53 Q50 61 59 53" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M23 55 C28 48 36 52 38 60 M77 55 C72 48 64 52 62 60" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
          </>
        );
      case 'thank_you':
        return (
          <>
            <path d="M48 25 L34 65 H48 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M52 25 L66 65 H52 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M27 25 L31 31 M73 25 L69 31 M50 15 V20" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'peace_vibe':
        return (
          <>
            <circle cx="50" cy="46" r="26" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
            <path d="M50 20 V72 M50 46 L31 64 M50 46 L69 64" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'star_eyes':
        return (
          <>
            <circle cx="50" cy="47" r="28" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <polygon points="39,34 42,41 49,41 43,46 45,53 39,49 33,53 35,46 29,41 36,41" fill="#ec4899" stroke={stroke} strokeWidth="2" />
            <polygon points="61,34 64,41 71,41 65,46 67,53 61,49 55,53 57,46 51,41 58,41" fill="#ec4899" stroke={stroke} strokeWidth="2" />
            <path d="M38 60 Q50 70 62 60" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'party_pop':
        return (
          <>
            <polygon points="24,69 42,27 65,50" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="66" cy="24" r="4.5" fill="#fb7185" />
            <circle cx="77" cy="36" r="4" fill="#34d399" />
            <circle cx="53" cy="18" r="3.5" fill="#38bdf8" />
            <path d="M57 35 Q68 27 76 23" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'hundred_win':
        return (
          <>
            <text x="50" y="56" textAnchor="middle" fill="#ffffff" stroke={stroke} strokeWidth="2.5" fontSize="34" fontWeight="900" fontFamily="system-ui, sans-serif">
              100
            </text>
            <path d="M24 65 H76 M28 72 H72" stroke="#fef08a" strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'trophy_champ':
        return (
          <>
            <path d="M34 23 H66 V40 C66 51 59 58 50 58 C41 58 34 51 34 40 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" />
            <path d="M34 28 H25 C23 38 27 44 34 44 M66 28 H75 C77 38 73 44 66 44" fill="none" stroke="#fef08a" strokeWidth="3.5" />
            <path d="M50 58 V68 M38 68 H62" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          </>
        );
      case 'rocket_go':
        return (
          <>
            <path d="M50 17 C63 29 66 47 61 60 H39 C34 47 37 29 50 17 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="50" cy="40" r="6" fill="#38bdf8" stroke={stroke} strokeWidth="2.5" />
            <path d="M44 60 L50 75 L56 60" fill="#fb923c" stroke={stroke} strokeWidth="2.5" />
          </>
        );
      case 'fire_hot':
        return (
          <>
            <path d="M52 16 C67 31 74 44 70 59 C67 69 59 75 50 75 C38 75 29 66 30 53 C31 44 37 36 41 31 C42 38 45 41 48 41 C45 31 47 22 52 16 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M50 45 C57 52 59 60 55 66 C53 69 47 69 44 65 C41 60 44 51 50 45 Z" fill="#fb923c" />
          </>
        );
      case 'cheers_coffee':
      default:
        return (
          <>
            <rect x="29" y="34" width="34" height="33" rx="6" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M63 40 H69 C73 40 75 43 75 48 C75 53 73 56 69 56 H63" fill="none" stroke="#ffffff" strokeWidth="4" />
            <path d="M39 21 Q36 26 40 29 M51 20 Q48 25 52 28" fill="none" stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={def?.label || labelFallback || 'Sticker'}
      className={`${dimClass} select-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.22)]`}
    >
      <defs>
        <linearGradient id={`stk_bg_${stickerId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bg} stopOpacity="0.96" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="26"
        fill={`url(#stk_bg_${stickerId})`}
        stroke="#ffffff"
        strokeWidth="3.5"
      />
      {renderArtwork()}
      <rect
        x="21"
        y="74"
        width="58"
        height="17"
        rx="8.5"
        fill="#ffffff"
        stroke={stroke}
        strokeWidth="2.4"
      />
      <text
        x="50"
        y="85.8"
        textAnchor="middle"
        fill={stroke}
        fontSize="10.2"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.5"
      >
        {caption}
      </text>
    </svg>
  );
};
