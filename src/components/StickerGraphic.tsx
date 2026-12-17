import React, { useState } from 'react';
import { getStickerById, type StickerMotionStyle } from '../lib/stickers';

interface StickerGraphicProps {
  stickerId: string;
  size?: 'sm' | 'md' | 'lg';
  labelFallback?: string;
  animated?: boolean;
  interactive?: boolean;
}

function resolveMotionClass(motionStyle?: StickerMotionStyle, animated = true): string {
  if (!animated || !motionStyle) return '';
  switch (motionStyle) {
    case 'wave':
      return 'clearline-sticker-wave';
    case 'heartbeat':
      return 'clearline-sticker-heartbeat';
    case 'rocket':
      return 'clearline-sticker-rocket';
    case 'flame':
      return 'clearline-sticker-flame';
    case 'laugh':
    case 'wobble':
      return 'clearline-sticker-laugh';
    case 'twinkle':
    case 'spin-pop':
      return 'clearline-sticker-twinkle';
    case 'bounce':
    case 'float':
    default:
      return 'clearline-sticker-float';
  }
}

export const StickerGraphic: React.FC<StickerGraphicProps> = ({
  stickerId,
  size = 'lg',
  labelFallback,
  animated = true,
  interactive = false,
}) => {
  const def = getStickerById(stickerId);
  const [popSeq, setPopSeq] = useState(0);
  const dimClass =
    size === 'sm' ? 'h-12 w-12' : size === 'md' ? 'h-16 w-16' : 'h-28 w-28 sm:h-32 sm:w-32';
  const bg = def?.accentBg || '#10b981';
  const stroke = def?.accentStroke || '#064e3b';
  const caption = (def?.caption || labelFallback || 'HI').slice(0, 7);
  const motionClass = resolveMotionClass(def?.motionStyle, animated);

  const renderArtwork = () => {
    switch (stickerId) {
      case 'wave_hi':
        return (
          <>
            <circle cx="48" cy="48" r="29" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <circle cx="38" cy="44" r="3.5" fill={stroke} />
            <circle cx="58" cy="44" r="3.5" fill={stroke} />
            <path d="M36 56 Q48 67 60 56" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
            <g className={animated ? 'clearline-sticker-wave' : ''}>
              <path d="M74 34 C83 25 90 34 83 45 L73 53" fill="#fde047" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </>
        );
      case 'good_morning':
        return (
          <>
            <g className={motionClass}>
              <circle cx="50" cy="44" r="20" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
              <path d="M50 15 V20 M50 68 V73 M21 44 H26 M74 44 H79 M29 24 L33 28 M67 60 L71 64 M71 24 L67 28 M33 60 L29 64" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
            </g>
            <circle cx="43" cy="43" r="3" fill={stroke} />
            <circle cx="57" cy="43" r="3" fill={stroke} />
            <path d="M43 51 Q50 57 57 51" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'good_night':
        return (
          <>
            <g className={motionClass}>
              <path d="M62 24 A24 24 0 1 0 74 62 A19 19 0 1 1 62 24 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="71" cy="30" r="3.2" fill="#fef08a" />
              <circle cx="78" cy="44" r="2.4" fill="#ffffff" />
              <circle cx="32" cy="28" r="2.7" fill="#ffffff" />
            </g>
          </>
        );
      case 'on_my_way':
        return (
          <g className={motionClass}>
            <path d="M22 46 H58 L46 31 M58 46 L46 61" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M18 35 H34 M14 57 H30" stroke="#bef264" strokeWidth="4" strokeLinecap="round" />
            <circle cx="74" cy="46" r="10" fill="#fde047" stroke={stroke} strokeWidth="3.2" />
          </g>
        );
      case 'call_me':
        return (
          <>
            <g className={motionClass}>
              <path d="M31 28 C27 32 28 45 39 57 C50 68 63 70 68 65 L73 59 C75 57 74 54 71 52 L63 48 C61 47 58 48 56 50 L53 53 C49 51 44 46 42 42 L45 39 C47 37 48 34 47 32 L43 24 C41 21 38 20 36 22 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M58 27 Q70 28 72 40 M62 20 Q78 22 80 39" fill="none" stroke="#bef264" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'be_right_back':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="46" r="26" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
            <path d="M50 30 V47 L62 54" fill="none" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="50" cy="47" r="3" fill={bg} />
          </g>
        );
      case 'cool_shades':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="48" r="29" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <rect x="27" y="38" width="20" height="12" rx="4" fill="#0f172a" stroke={stroke} strokeWidth="2.5" />
            <rect x="53" y="38" width="20" height="12" rx="4" fill="#0f172a" stroke={stroke} strokeWidth="2.5" />
            <path d="M47 42 H53" stroke="#0f172a" strokeWidth="3" />
            <path d="M39 59 Q51 67 63 57" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'haha_lol':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="48" r="29" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <path d="M33 41 L42 45 L33 49 M67 41 L58 45 L67 49" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M34 55 Q50 71 66 55 Z" fill="#f43f5e" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
            <circle cx="24" cy="54" r="4.5" fill="#38bdf8" />
            <circle cx="76" cy="54" r="4.5" fill="#38bdf8" />
          </g>
        );
      case 'mind_blown':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="52" r="25" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M30 30 C35 14 48 14 50 24 C54 12 69 14 70 30" fill="#fb7185" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <circle cx="41" cy="49" r="3.5" fill={stroke} />
            <circle cx="59" cy="49" r="3.5" fill={stroke} />
            <ellipse cx="50" cy="63" rx="5.5" ry="7" fill={stroke} />
          </g>
        );
      case 'thumbs_ok':
        return (
          <g className={motionClass}>
            <path d="M35 45 H25 C22 45 20 47 20 50 V66 C20 69 22 71 25 71 H35 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M35 45 L45 24 C48 20 54 22 54 28 L52 40 H69 C74 40 77 44 76 49 L72 65 C71 69 67 71 63 71 H35 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
          </g>
        );
      case 'hmm_think':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="47" r="28" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M35 39 L44 37 M56 40 L65 41" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="40" cy="46" r="3" fill={stroke} />
            <circle cx="60" cy="46" r="3" fill={stroke} />
            <path d="M41 59 Q50 56 59 60" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'oops_sweat':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="48" r="28" fill="#fed7aa" stroke={stroke} strokeWidth="3.5" />
            <circle cx="40" cy="44" r="3.5" fill={stroke} />
            <circle cx="60" cy="44" r="3.5" fill={stroke} />
            <path d="M40 59 Q45 55 50 59 Q55 63 60 59" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M74 26 C79 34 79 40 74 40 C69 40 69 34 74 26 Z" fill="#38bdf8" stroke={stroke} strokeWidth="2.5" />
          </g>
        );
      case 'big_heart':
      case 'miss_you':
        return (
          <g className={motionClass}>
            <path d="M50 74 C50 74 20 55 20 36 C20 25 29 18 39 18 C45 18 48 22 50 26 C52 22 55 18 61 18 C71 18 80 25 80 36 C80 55 50 74 50 74 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M31 32 Q34 26 40 27" fill="none" stroke={bg} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'warm_hug':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="45" r="26" fill="#fde047" stroke={stroke} strokeWidth="3.5" />
            <path d="M36 41 Q40 37 44 41 M56 41 Q60 37 64 41" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M41 53 Q50 61 59 53" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M23 55 C28 48 36 52 38 60 M77 55 C72 48 64 52 62 60" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
          </g>
        );
      case 'thank_you':
        return (
          <g className={motionClass}>
            <path d="M48 25 L34 65 H48 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M52 25 L66 65 H52 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M27 25 L31 31 M73 25 L69 31 M50 15 V20" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'peace_vibe':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="46" r="26" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
            <path d="M50 20 V72 M50 46 L31 64 M50 46 L69 64" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'star_eyes':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="47" r="28" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <polygon points="39,34 42,41 49,41 43,46 45,53 39,49 33,53 35,46 29,41 36,41" fill="#ec4899" stroke={stroke} strokeWidth="2" />
            <polygon points="61,34 64,41 71,41 65,46 67,53 61,49 55,53 57,46 51,41 58,41" fill="#ec4899" stroke={stroke} strokeWidth="2" />
            <path d="M38 60 Q50 70 62 60" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'party_pop':
        return (
          <>
            <g className={motionClass}>
              <polygon points="24,69 42,27 65,50" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="66" cy="24" r="4.5" fill="#fb7185" />
              <circle cx="77" cy="36" r="4" fill="#34d399" />
              <circle cx="53" cy="18" r="3.5" fill="#38bdf8" />
              <path d="M57 35 Q68 27 76 23" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
            </g>
          </>
        );
      case 'hundred_win':
        return (
          <g className={motionClass}>
            <text x="50" y="56" textAnchor="middle" fill="#ffffff" stroke={stroke} strokeWidth="2.5" fontSize="34" fontWeight="900" fontFamily="system-ui, sans-serif">
              100
            </text>
            <path d="M24 65 H76 M28 72 H72" stroke="#fef08a" strokeWidth="4" strokeLinecap="round" />
          </g>
        );
      case 'trophy_champ':
        return (
          <g className={motionClass}>
            <path d="M34 23 H66 V40 C66 51 59 58 50 58 C41 58 34 51 34 40 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" />
            <path d="M34 28 H25 C23 38 27 44 34 44 M66 28 H75 C77 38 73 44 66 44" fill="none" stroke="#fef08a" strokeWidth="3.5" />
            <path d="M50 58 V68 M38 68 H62" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
          </g>
        );
      case 'rocket_go':
        return (
          <g className={motionClass}>
            <path d="M50 17 C63 29 66 47 61 60 H39 C34 47 37 29 50 17 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="50" cy="40" r="6" fill="#38bdf8" stroke={stroke} strokeWidth="2.5" />
            <path d="M44 60 L50 75 L56 60" fill="#fb923c" stroke={stroke} strokeWidth="2.5" />
          </g>
        );
      case 'fire_hot':
        return (
          <g className={motionClass}>
            <path d="M52 16 C67 31 74 44 70 59 C67 69 59 75 50 75 C38 75 29 66 30 53 C31 44 37 36 41 31 C42 38 45 41 48 41 C45 31 47 22 52 16 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M50 45 C57 52 59 60 55 66 C53 69 47 69 44 65 C41 60 44 51 50 45 Z" fill="#fb923c" />
          </g>
        );
      case 'yes_boss':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="46" r="27" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
            <path d="M35 47 L46 58 L67 35" fill="none" stroke={bg} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'no_way':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="47" r="27" fill="#fef08a" stroke={stroke} strokeWidth="3.5" />
            <circle cx="40" cy="41" r="4" fill={stroke} />
            <circle cx="60" cy="41" r="4" fill={stroke} />
            <ellipse cx="50" cy="58" rx="7" ry="9" fill="#dc2626" stroke={stroke} strokeWidth="2.8" />
          </g>
        );
      case 'sleepy_zzz':
        return (
          <>
            <g className={motionClass}>
              <circle cx="48" cy="50" r="25" fill="#fde047" stroke={stroke} strokeWidth="3.4" />
              <path d="M36 47 Q40 51 44 47 M52 47 Q56 51 60 47" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
              <circle cx="48" cy="58" r="4.2" fill={stroke} />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <text x="68" y="34" fill="#ffffff" fontSize="14" fontWeight="900">Z</text>
              <text x="77" y="24" fill="#fef08a" fontSize="11" fontWeight="900">z</text>
            </g>
          </>
        );
      case 'sorry_plead':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="48" r="27" fill="#fde047" stroke={stroke} strokeWidth="3.4" />
            <circle cx="40" cy="44" r="5" fill={stroke} />
            <circle cx="38.5" cy="42.5" r="1.8" fill="#ffffff" />
            <circle cx="60" cy="44" r="5" fill={stroke} />
            <circle cx="58.5" cy="42.5" r="1.8" fill="#ffffff" />
            <path d="M42 60 Q50 55 58 60" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'clap_bravo':
        return (
          <>
            <g className={motionClass}>
              <path d="M34 62 L28 40 C27 35 33 33 36 37 L44 50 L49 30 C51 25 57 27 56 32 L54 46 L63 34 C66 30 72 34 68 39 L58 62 Z" fill="#fde047" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M24 27 L30 33 M76 27 L70 33 M50 16 V23" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );
      case 'ghost_peek':
        return (
          <g className={motionClass}>
            <path d="M27 66 V44 C27 29 37 19 50 19 C63 19 73 29 73 44 V66 L64 60 L57 66 L50 60 L43 66 L36 60 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="42" cy="42" r="3.5" fill={stroke} />
            <circle cx="58" cy="42" r="3.5" fill={stroke} />
            <ellipse cx="50" cy="52" rx="4.5" ry="5.5" fill="#ec4899" />
          </g>
        );
      case 'happy_cat':
        return (
          <g className={motionClass}>
            <polygon points="27,42 30,20 44,32" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <polygon points="73,42 70,20 56,32" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="50" cy="49" r="24" fill="#fef08a" stroke={stroke} strokeWidth="3.2" />
            <circle cx="41" cy="45" r="3" fill={stroke} />
            <circle cx="59" cy="45" r="3" fill={stroke} />
            <path d="M44 54 Q47 58 50 54 Q53 58 56 54" fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="34" cy="52" r="3.5" fill="#fb7185" opacity="0.7" />
            <circle cx="66" cy="52" r="3.5" fill="#fb7185" opacity="0.7" />
          </g>
        );
      case 'cool_frog':
        return (
          <g className={motionClass}>
            <circle cx="35" cy="33" r="9" fill="#bef264" stroke={stroke} strokeWidth="3" />
            <circle cx="65" cy="33" r="9" fill="#bef264" stroke={stroke} strokeWidth="3" />
            <ellipse cx="50" cy="50" rx="27" ry="20" fill="#bef264" stroke={stroke} strokeWidth="3.2" />
            <circle cx="35" cy="33" r="3.2" fill={stroke} />
            <circle cx="65" cy="33" r="3.2" fill={stroke} />
            <path d="M37 54 Q50 63 63 54" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'love_bear':
        return (
          <g className={motionClass}>
            <circle cx="31" cy="30" r="9" fill="#fde68a" stroke={stroke} strokeWidth="3" />
            <circle cx="69" cy="30" r="9" fill="#fde68a" stroke={stroke} strokeWidth="3" />
            <circle cx="50" cy="47" r="24" fill="#fde68a" stroke={stroke} strokeWidth="3.2" />
            <ellipse cx="50" cy="52" rx="10" ry="7.5" fill="#ffffff" />
            <circle cx="42" cy="42" r="3" fill={stroke} />
            <circle cx="58" cy="42" r="3" fill={stroke} />
            <circle cx="50" cy="49" r="3" fill={stroke} />
            <path d="M46 55 Q50 59 54 55" fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      case 'cheeky_fox':
        return (
          <g className={motionClass}>
            <polygon points="24,45 28,20 45,34" fill="#fdba74" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <polygon points="76,45 72,20 55,34" fill="#fdba74" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <path d="M24 45 C24 62 38 69 50 69 C62 69 76 62 76 45 C70 34 30 34 24 45 Z" fill="#fdba74" stroke={stroke} strokeWidth="3.2" />
            <circle cx="41" cy="47" r="3" fill={stroke} />
            <circle cx="59" cy="47" r="3" fill={stroke} />
            <circle cx="50" cy="57" r="3.5" fill={stroke} />
          </g>
        );
      case 'sparkle_star':
        return (
          <g className={motionClass}>
            <polygon
              points="50,16 58,36 80,38 63,52 68,72 50,61 32,72 37,52 20,38 42,36"
              fill="#fef08a"
              stroke={stroke}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <circle cx="43" cy="45" r="2.8" fill={stroke} />
            <circle cx="57" cy="45" r="2.8" fill={stroke} />
            <path d="M45 53 Q50 57 55 53" fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'lucky_clover':
        return (
          <g className={motionClass}>
            <circle cx="40" cy="36" r="12" fill="#86efac" stroke={stroke} strokeWidth="3" />
            <circle cx="60" cy="36" r="12" fill="#86efac" stroke={stroke} strokeWidth="3" />
            <circle cx="40" cy="54" r="12" fill="#86efac" stroke={stroke} strokeWidth="3" />
            <circle cx="60" cy="54" r="12" fill="#86efac" stroke={stroke} strokeWidth="3" />
            <path d="M50 52 V71" stroke="#fef08a" strokeWidth="4.5" strokeLinecap="round" />
          </g>
        );
      case 'vibing_music':
        return (
          <>
            <g className={motionClass}>
              <path d="M27 50 V44 C27 30 37 20 50 20 C63 20 73 30 73 44 V50" fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" />
              <rect x="21" y="44" width="12" height="22" rx="6" fill="#38bdf8" stroke={stroke} strokeWidth="3" />
              <rect x="67" y="44" width="12" height="22" rx="6" fill="#38bdf8" stroke={stroke} strokeWidth="3" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <path d="M47 57 V39 L59 36 V52" fill="none" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="44" cy="58" r="3.8" fill="#fef08a" />
              <circle cx="56" cy="54" r="3.8" fill="#fef08a" />
            </g>
          </>
        );
      case 'goat_icon':
        return (
          <>
            <g className={motionClass}>
              <path d="M23 58 L27 30 L40 43 L50 23 L60 43 L73 30 L77 58 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
              <rect x="23" y="58" width="54" height="9" rx="4" fill="#f59e0b" stroke={stroke} strokeWidth="3" />
              <circle cx="50" cy="48" r="4" fill="#ec4899" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="24" cy="22" r="3" fill="#ffffff" />
              <circle cx="77" cy="22" r="3" fill="#ffffff" />
            </g>
          </>
        );
      case 'dino_roar':
        return (
          <g className={motionClass}>
            <polygon points="34,26 40,18 45,25" fill="#fef08a" stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            <polygon points="48,24 54,16 58,24" fill="#fef08a" stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M29 58 C27 38 38 25 56 26 C68 27 76 35 75 44 C74 49 66 51 58 51 L62 66 H34 Z" fill="#bef264" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
            <circle cx="57" cy="36" r="3.2" fill={stroke} />
            <path d="M60 45 Q66 47 71 44" fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'unicorn_magic':
        return (
          <>
            <g className={motionClass}>
              <polygon points="50,14 44,31 56,31" fill="#fde047" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
              <ellipse cx="50" cy="48" rx="21" ry="18" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
              <path d="M32 34 C28 24 38 22 42 30" fill="#f472b6" stroke={stroke} strokeWidth="2.6" />
              <circle cx="42" cy="45" r="2.8" fill={stroke} />
              <circle cx="58" cy="45" r="2.8" fill={stroke} />
              <ellipse cx="50" cy="57" rx="11" ry="7" fill="#fbcfe8" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="24" cy="28" r="3" fill="#fef08a" />
              <circle cx="76" cy="27" r="3" fill="#fef08a" />
            </g>
          </>
        );
      case 'super_hero':
        return (
          <g className={motionClass}>
            <path d="M26 26 H74 L67 54 L50 70 L33 54 Z" fill="#fef08a" stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="53,31 40,49 50,49 46,62 62,44 51,44" fill="#ef4444" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          </g>
        );
      case 'rainbow_smile':
        return (
          <g className={motionClass}>
            <path d="M24 54 A26 26 0 0 1 76 54" fill="none" stroke="#fb7185" strokeWidth="6" strokeLinecap="round" />
            <path d="M30 54 A20 20 0 0 1 70 54" fill="none" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
            <path d="M36 54 A14 14 0 0 1 64 54" fill="none" stroke="#34d399" strokeWidth="5" strokeLinecap="round" />
            <path d="M24 58 C24 52 31 49 36 53 C40 47 50 47 54 53 C60 49 69 52 70 59 C70 64 65 67 59 67 H31 C26 67 24 63 24 58 Z" fill="#ffffff" stroke={stroke} strokeWidth="3" />
          </g>
        );
      case 'space_astronaut':
        return (
          <>
            <g className={motionClass}>
              <circle cx="50" cy="46" r="24" fill="#ffffff" stroke={stroke} strokeWidth="3.5" />
              <rect x="32" y="34" width="36" height="22" rx="10" fill="#0ea5e9" stroke={stroke} strokeWidth="2.8" />
              <path d="M38 40 Q44 37 49 40" fill="none" stroke="#e0f2fe" strokeWidth="2.8" strokeLinecap="round" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="22" cy="24" r="3" fill="#fef08a" />
              <circle cx="78" cy="28" r="2.8" fill="#fef08a" />
              <circle cx="75" cy="64" r="2.5" fill="#ffffff" />
            </g>
          </>
        );
      case 'happy_puppy':
        return (
          <g className={motionClass}>
            <ellipse cx="28" cy="44" rx="8" ry="15" transform="rotate(14 28 44)" fill="#92400e" stroke={stroke} strokeWidth="3" />
            <ellipse cx="72" cy="44" rx="8" ry="15" transform="rotate(-14 72 44)" fill="#92400e" stroke={stroke} strokeWidth="3" />
            <circle cx="50" cy="47" r="22" fill="#fde68a" stroke={stroke} strokeWidth="3.2" />
            <circle cx="42" cy="43" r="3" fill={stroke} />
            <circle cx="58" cy="43" r="3" fill={stroke} />
            <ellipse cx="50" cy="50" rx="4.5" ry="3.2" fill={stroke} />
            <path d="M46 57 C46 63 54 63 54 57 Z" fill="#fb7185" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'forever_us':
        return (
          <g className={motionClass}>
            <path d="M39 62 C39 62 21 50 21 37 C21 29 27 24 34 24 C38 24 41 27 43 30 C45 27 48 24 52 24 C59 24 65 29 65 37 C65 50 39 62 39 62 Z" fill="#fbcfe8" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
            <path d="M60 68 C60 68 41 55 41 42 C41 34 47 29 54 29 C58 29 61 32 63 35 C65 32 68 29 72 29 C79 29 85 34 85 42 C85 55 60 68 60 68 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
          </g>
        );
      case 'date_night':
        return (
          <>
            <g className={motionClass}>
              <path d="M31 28 H47 L44 45 C43 49 35 49 34 45 Z" fill="#fde047" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
              <path d="M39 48 V64 M33 64 H45" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
              <path d="M53 28 H69 L66 45 C65 49 57 49 56 45 Z" fill="#fbcfe8" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
              <path d="M61 48 V64 M55 64 H67" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
            </g>
            <g className={animated ? 'clearline-sticker-twinkle' : ''}>
              <circle cx="50" cy="19" r="3.2" fill="#fef08a" />
              <circle cx="24" cy="24" r="2.5" fill="#ffffff" />
              <circle cx="76" cy="24" r="2.5" fill="#ffffff" />
            </g>
          </>
        );
      case 'kiss_mwah':
        return (
          <>
            <g className={motionClass}>
              <path d="M23 47 C30 35 42 35 50 42 C58 35 70 35 77 47 C68 61 32 61 23 47 Z" fill="#fb7185" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
              <path d="M26 47 Q50 51 74 47" fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M74 28 C74 23 80 21 82 26 C84 21 90 23 90 28 C90 34 82 39 82 39 C82 39 74 34 74 28 Z" fill="#ffffff" stroke={stroke} strokeWidth="2" />
          </>
        );
      case 'thinking_of_u':
        return (
          <g className={motionClass}>
            <path d="M25 46 C25 36 33 30 41 33 C45 22 61 23 65 34 C73 33 79 40 77 48 C76 55 70 59 62 59 H36 C29 59 25 53 25 46 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M51 52 C51 52 40 44 40 38 C40 34 43 31 47 31 C49 31 50.5 32.5 51 34 C51.5 32.5 53 31 55 31 C59 31 62 34 62 38 C62 44 51 52 51 52 Z" fill="#f43f5e" />
            <circle cx="34" cy="66" r="4" fill="#ffffff" stroke={stroke} strokeWidth="2.2" />
          </g>
        );
      case 'cuddle_time':
        return (
          <g className={motionClass}>
            <rect x="23" y="29" width="54" height="38" rx="14" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M35 45 Q40 49 45 45 M55 45 Q60 49 65 45" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <path d="M44 55 Q50 60 56 55" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <circle cx="33" cy="52" r="3.5" fill="#f472b6" opacity="0.6" />
            <circle cx="67" cy="52" r="3.5" fill="#f472b6" opacity="0.6" />
          </g>
        );
      case 'my_valentine':
        return (
          <g className={motionClass}>
            <path d="M50 48 V70" stroke="#4ade80" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M50 60 Q63 54 64 62 Q57 67 50 60 Z" fill="#4ade80" stroke={stroke} strokeWidth="2" />
            <circle cx="50" cy="36" r="15" fill="#fb7185" stroke={stroke} strokeWidth="3.2" />
            <path d="M43 35 C43 29 55 29 55 36 C55 42 46 43 44 38" fill="none" stroke="#881337" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        );
      case 'on_a_call':
        return (
          <>
            <g className={motionClass}>
              <path d="M29 48 V41 C29 29 38 20 50 20 C62 20 71 29 71 41 V48" fill="none" stroke="#ffffff" strokeWidth="4.8" strokeLinecap="round" />
              <rect x="23" y="42" width="10" height="18" rx="5" fill="#fde047" stroke={stroke} strokeWidth="2.8" />
              <rect x="67" y="42" width="10" height="18" rx="5" fill="#fde047" stroke={stroke} strokeWidth="2.8" />
              <path d="M70 57 Q60 66 49 64" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="48" cy="64" r="3.5" fill="#38bdf8" stroke={stroke} strokeWidth="2" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M44 41 V49 M50 37 V53 M56 41 V49" stroke="#bef264" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'working_late':
        return (
          <g className={motionClass}>
            <rect x="27" y="27" width="46" height="30" rx="5" fill="#0f172a" stroke="#ffffff" strokeWidth="3.2" />
            <path d="M35 37 H65 M35 44 H55" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
            <path d="M20 59 H80 L74 67 H26 Z" fill="#e2e8f0" stroke={stroke} strokeWidth="2.8" strokeLinejoin="round" />
          </g>
        );
      case 'got_it_pro':
        return (
          <g className={motionClass}>
            <rect x="29" y="22" width="42" height="47" rx="8" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <rect x="41" y="17" width="18" height="9" rx="4" fill="#fde047" stroke={stroke} strokeWidth="2.5" />
            <path d="M39 46 L47 54 L62 37" fill="none" stroke={bg} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      case 'meeting_soon':
        return (
          <g className={motionClass}>
            <rect x="25" y="25" width="50" height="43" rx="8" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
            <path d="M25 36 H75" stroke={stroke} strokeWidth="3" />
            <rect x="25" y="25" width="50" height="11" rx="4" fill="#fde047" stroke={stroke} strokeWidth="2.5" />
            <circle cx="50" cy="52" r="10" fill={bg} opacity="0.2" />
            <path d="M50 45 V53 L56 56" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'weekend_vibes':
        return (
          <g className={motionClass}>
            <circle cx="50" cy="40" r="17" fill="#fef08a" stroke={stroke} strokeWidth="3" />
            <path d="M22 57 Q36 51 50 57 Q64 63 78 57" fill="none" stroke="#bae6fd" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M26 65 Q40 59 54 65 Q68 71 76 66" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'coffee_run':
        return (
          <>
            <g className={motionClass}>
              <path d="M35 32 H65 L61 67 H39 Z" fill="#ffffff" stroke={stroke} strokeWidth="3.2" strokeLinejoin="round" />
              <rect x="33" y="26" width="34" height="7" rx="3" fill="#fde68a" stroke={stroke} strokeWidth="2.8" />
              <rect x="37" y="42" width="26" height="14" rx="3" fill="#d97706" />
              <circle cx="50" cy="49" r="3.5" fill="#ffffff" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M43 17 Q41 21 44 23 M55 16 Q53 20 56 22" fill="none" stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" />
          </>
        );
      case 'cheers_coffee':
      default:
        return (
          <>
            <g className={motionClass}>
              <rect x="29" y="34" width="34" height="33" rx="6" fill="#ffffff" stroke={stroke} strokeWidth="3.2" />
              <path d="M63 40 H69 C73 40 75 43 75 48 C75 53 73 56 69 56 H63" fill="none" stroke="#ffffff" strokeWidth="4" />
            </g>
            <path className={animated ? 'clearline-sticker-twinkle' : ''} d="M39 21 Q36 26 40 29 M51 20 Q48 25 52 28" fill="none" stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <svg
      key={popSeq}
      viewBox="0 0 100 100"
      role="img"
      aria-label={def?.label || labelFallback || 'Sticker'}
      onClick={
        interactive && animated
          ? () => setPopSeq((n) => n + 1)
          : undefined
      }
      className={`${dimClass} select-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.22)] ${
        animated ? 'clearline-sticker-pop-in' : ''
      } ${interactive ? 'active:scale-95 transition-transform' : ''}`}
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

