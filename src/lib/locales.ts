export interface WorldLocaleOption {
  code: string;
  label: string;
  nativeName: string;
  englishName: string;
  region: string;
  dir: 'ltr' | 'rtl';
}

export const WORLDWIDE_LOCALES: WorldLocaleOption[] = [
  // North & South America
  { code: 'en-US', label: 'English (United States)', nativeName: 'English (US)', englishName: 'English (United States)', region: 'Americas', dir: 'ltr' },
  { code: 'en-CA', label: 'English (Canada)', nativeName: 'English (Canada)', englishName: 'English (Canada)', region: 'Americas', dir: 'ltr' },
  { code: 'en-JM', label: 'English (Jamaica & Caribbean Islands)', nativeName: 'English (Caribbean)', englishName: 'English (Caribbean)', region: 'Americas', dir: 'ltr' },
  { code: 'es-MX', label: 'Español (México)', nativeName: 'Español (México)', englishName: 'Spanish (Mexico)', region: 'Americas', dir: 'ltr' },
  { code: 'es-AR', label: 'Español (Argentina)', nativeName: 'Español (Argentina)', englishName: 'Spanish (Argentina)', region: 'Americas', dir: 'ltr' },
  { code: 'es-CO', label: 'Español (Colombia)', nativeName: 'Español (Colombia)', englishName: 'Spanish (Colombia)', region: 'Americas', dir: 'ltr' },
  { code: 'es-CL', label: 'Español (Chile)', nativeName: 'Español (Chile)', englishName: 'Spanish (Chile)', region: 'Americas', dir: 'ltr' },
  { code: 'es-PE', label: 'Español (Perú)', nativeName: 'Español (Perú)', englishName: 'Spanish (Peru)', region: 'Americas', dir: 'ltr' },
  { code: 'pt-BR', label: 'Português (Brasil)', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', region: 'Americas', dir: 'ltr' },
  { code: 'fr-CA', label: 'Français (Canada / Québec)', nativeName: 'Français (Québec)', englishName: 'French (Canada)', region: 'Americas', dir: 'ltr' },
  { code: 'ht-HT', label: 'Kreyòl Ayisyen (Haiti)', nativeName: 'Kreyòl Ayisyen', englishName: 'Haitian Creole', region: 'Americas', dir: 'ltr' },
  { code: 'qu-PE', label: 'Runasimi / Quechua (Andes)', nativeName: 'Runasimi (Quechua)', englishName: 'Quechua', region: 'Americas', dir: 'ltr' },
  { code: 'gn-PY', label: 'Avañeʼẽ / Guarani (Paraguay)', nativeName: 'Avañeʼẽ (Guarani)', englishName: 'Guarani', region: 'Americas', dir: 'ltr' },

  // Europe
  { code: 'en-GB', label: 'English (United Kingdom)', nativeName: 'English (UK)', englishName: 'English (United Kingdom)', region: 'Europe', dir: 'ltr' },
  { code: 'en-IE', label: 'English (Ireland)', nativeName: 'English (Ireland)', englishName: 'English (Ireland)', region: 'Europe', dir: 'ltr' },
  { code: 'es-ES', label: 'Español (España)', nativeName: 'Español (España)', englishName: 'Spanish (Spain)', region: 'Europe', dir: 'ltr' },
  { code: 'fr-FR', label: 'Français (France)', nativeName: 'Français', englishName: 'French', region: 'Europe', dir: 'ltr' },
  { code: 'fr-BE', label: 'Français (Belgique)', nativeName: 'Français (Belgique)', englishName: 'French (Belgium)', region: 'Europe', dir: 'ltr' },
  { code: 'pt-PT', label: 'Português (Portugal)', nativeName: 'Português (Portugal)', englishName: 'Portuguese (Portugal)', region: 'Europe', dir: 'ltr' },
  { code: 'de-DE', label: 'Deutsch (Deutschland)', nativeName: 'Deutsch', englishName: 'German', region: 'Europe', dir: 'ltr' },
  { code: 'de-AT', label: 'Deutsch (Österreich)', nativeName: 'Deutsch (Österreich)', englishName: 'German (Austria)', region: 'Europe', dir: 'ltr' },
  { code: 'de-CH', label: 'Deutsch (Schweiz / Switzerland)', nativeName: 'Deutsch (Schweiz)', englishName: 'German (Switzerland)', region: 'Europe', dir: 'ltr' },
  { code: 'it-IT', label: 'Italiano (Italia)', nativeName: 'Italiano', englishName: 'Italian', region: 'Europe', dir: 'ltr' },
  { code: 'nl-NL', label: 'Nederlands (Nederland)', nativeName: 'Nederlands', englishName: 'Dutch', region: 'Europe', dir: 'ltr' },
  { code: 'nl-BE', label: 'Nederlands / Vlaams (België)', nativeName: 'Vlaams', englishName: 'Dutch (Belgium)', region: 'Europe', dir: 'ltr' },
  { code: 'ru-RU', label: 'Русский (Russia)', nativeName: 'Русский', englishName: 'Russian', region: 'Europe', dir: 'ltr' },
  { code: 'uk-UA', label: 'Українська (Україна)', nativeName: 'Українська', englishName: 'Ukrainian', region: 'Europe', dir: 'ltr' },
  { code: 'be-BY', label: 'Беларуская (Belarus)', nativeName: 'Беларуская', englishName: 'Belarusian', region: 'Europe', dir: 'ltr' },
  { code: 'pl-PL', label: 'Polski (Polska)', nativeName: 'Polski', englishName: 'Polish', region: 'Europe', dir: 'ltr' },
  { code: 'cs-CZ', label: 'Čeština (Česko)', nativeName: 'Čeština', englishName: 'Czech', region: 'Europe', dir: 'ltr' },
  { code: 'sk-SK', label: 'Slovenčina (Slovensko)', nativeName: 'Slovenčina', englishName: 'Slovak', region: 'Europe', dir: 'ltr' },
  { code: 'hu-HU', label: 'Magyar (Magyarország)', nativeName: 'Magyar', englishName: 'Hungarian', region: 'Europe', dir: 'ltr' },
  { code: 'ro-RO', label: 'Română (România)', nativeName: 'Română', englishName: 'Romanian', region: 'Europe', dir: 'ltr' },
  { code: 'bg-BG', label: 'Български (България)', nativeName: 'Български', englishName: 'Bulgarian', region: 'Europe', dir: 'ltr' },
  { code: 'el-GR', label: 'Ελληνικά (Ελλάδα & Islands)', nativeName: 'Ελληνικά', englishName: 'Greek', region: 'Europe', dir: 'ltr' },
  { code: 'tr-TR', label: 'Türkçe (Türkiye)', nativeName: 'Türkçe', englishName: 'Turkish', region: 'Europe', dir: 'ltr' },
  { code: 'sv-SE', label: 'Svenska (Sverige)', nativeName: 'Svenska', englishName: 'Swedish', region: 'Europe', dir: 'ltr' },
  { code: 'nb-NO', label: 'Norsk Bokmål (Norge)', nativeName: 'Norsk', englishName: 'Norwegian', region: 'Europe', dir: 'ltr' },
  { code: 'da-DK', label: 'Dansk (Danmark)', nativeName: 'Dansk', englishName: 'Danish', region: 'Europe', dir: 'ltr' },
  { code: 'fi-FI', label: 'Suomi (Finland)', nativeName: 'Suomi', englishName: 'Finnish', region: 'Europe', dir: 'ltr' },
  { code: 'is-IS', label: 'Íslenska (Ísland)', nativeName: 'Íslenska', englishName: 'Icelandic', region: 'Europe', dir: 'ltr' },
  { code: 'hr-HR', label: 'Hrvatski (Hrvatska)', nativeName: 'Hrvatski', englishName: 'Croatian', region: 'Europe', dir: 'ltr' },
  { code: 'sr-RS', label: 'Српски / Srpski (Srbija)', nativeName: 'Српски', englishName: 'Serbian', region: 'Europe', dir: 'ltr' },
  { code: 'bs-BA', label: 'Bosanski (Bosna i Hercegovina)', nativeName: 'Bosanski', englishName: 'Bosnian', region: 'Europe', dir: 'ltr' },
  { code: 'sl-SI', label: 'Slovenščina (Slovenija)', nativeName: 'Slovenščina', englishName: 'Slovenian', region: 'Europe', dir: 'ltr' },
  { code: 'et-EE', label: 'Eesti (Eesti)', nativeName: 'Eesti', englishName: 'Estonian', region: 'Europe', dir: 'ltr' },
  { code: 'lv-LV', label: 'Latviešu (Latvija)', nativeName: 'Latviešu', englishName: 'Latvian', region: 'Europe', dir: 'ltr' },
  { code: 'lt-LT', label: 'Lietuvių (Lietuva)', nativeName: 'Lietuvių', englishName: 'Lithuanian', region: 'Europe', dir: 'ltr' },
  { code: 'sq-AL', label: 'Shqip (Shqipëri / Kosovo)', nativeName: 'Shqip', englishName: 'Albanian', region: 'Europe', dir: 'ltr' },
  { code: 'mk-MK', label: 'Македонски (North Macedonia)', nativeName: 'Македонски', englishName: 'Macedonian', region: 'Europe', dir: 'ltr' },
  { code: 'ga-IE', label: 'Gaeilge (Éire / Ireland)', nativeName: 'Gaeilge', englishName: 'Irish', region: 'Europe', dir: 'ltr' },
  { code: 'cy-GB', label: 'Cymraeg (Wales)', nativeName: 'Cymraeg', englishName: 'Welsh', region: 'Europe', dir: 'ltr' },
  { code: 'gd-GB', label: 'Gàidhlig (Scottish Gaelic)', nativeName: 'Gàidhlig', englishName: 'Scottish Gaelic', region: 'Europe', dir: 'ltr' },
  { code: 'ca-ES', label: 'Català (Catalunya)', nativeName: 'Català', englishName: 'Catalan', region: 'Europe', dir: 'ltr' },
  { code: 'eu-ES', label: 'Euskara (Basque)', nativeName: 'Euskara', englishName: 'Basque', region: 'Europe', dir: 'ltr' },
  { code: 'gl-ES', label: 'Galego (Galicia)', nativeName: 'Galego', englishName: 'Galician', region: 'Europe', dir: 'ltr' },
  { code: 'mt-MT', label: 'Malti (Malta Island)', nativeName: 'Malti', englishName: 'Maltese', region: 'Europe', dir: 'ltr' },
  { code: 'lb-LU', label: 'Lëtzebuergesch (Luxembourg)', nativeName: 'Lëtzebuergesch', englishName: 'Luxembourgish', region: 'Europe', dir: 'ltr' },
  { code: 'yi-001', label: 'ייִדיש (Yiddish)', nativeName: 'ייִדיש', englishName: 'Yiddish', region: 'Europe', dir: 'rtl' },

  // Middle East & Caucasus
  { code: 'ar-SA', label: 'العربية (السعودية)', nativeName: 'العربية (السعودية)', englishName: 'Arabic (Saudi Arabia)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ar-AE', label: 'العربية (الإمارات)', nativeName: 'العربية (الإمارات)', englishName: 'Arabic (UAE)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ar-EG', label: 'العربية (مصر)', nativeName: 'العربية (مصر)', englishName: 'Arabic (Egypt)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ar-MA', label: 'العربية (المغرب)', nativeName: 'العربية (المغرب)', englishName: 'Arabic (Morocco)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ar-IQ', label: 'العربية (العراق)', nativeName: 'العربية (العراق)', englishName: 'Arabic (Iraq)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ar-JO', label: 'العربية (الأردن / Levant)', nativeName: 'العربية (الأردن)', englishName: 'Arabic (Jordan)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'he-IL', label: 'עברית (ישראל)', nativeName: 'עברית', englishName: 'Hebrew', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'fa-IR', label: 'فارسی (ایران)', nativeName: 'فارسی', englishName: 'Persian (Farsi)', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ps-AF', label: 'پښتو (Afghanistan / KPK)', nativeName: 'پښتو', englishName: 'Pashto', region: 'Middle East & Africa', dir: 'rtl' },
  { code: 'ku-IQ', label: 'کوردی / Kurdî (Kurdish)', nativeName: 'کوردی / Kurdî', englishName: 'Kurdish', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'az-AZ', label: 'Azərbaycan dili (Azerbaijan)', nativeName: 'Azərbaycan dili', englishName: 'Azerbaijani', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'hy-AM', label: 'Հայերեն (Հայաստան)', nativeName: 'Հայերեն', englishName: 'Armenian', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'ka-GE', label: 'ქართული (საქართველო)', nativeName: 'ქართული', englishName: 'Georgian', region: 'Middle East & Africa', dir: 'ltr' },

  // Africa
  { code: 'sw-KE', label: 'Kiswahili (East Africa)', nativeName: 'Kiswahili', englishName: 'Swahili', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'en-NG', label: 'English (Nigeria)', nativeName: 'English (Nigeria)', englishName: 'English (Nigeria)', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'en-ZA', label: 'English (South Africa)', nativeName: 'English (South Africa)', englishName: 'English (South Africa)', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'fr-MA', label: 'Français (North & West Africa)', nativeName: 'Français (Afrique)', englishName: 'French (Africa)', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'am-ET', label: 'አማርኛ (Ethiopia)', nativeName: 'አማርኛ', englishName: 'Amharic', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'ti-ER', label: 'ትግርኛ (Tigrinya)', nativeName: 'ትግርኛ', englishName: 'Tigrinya', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'om-ET', label: 'Afaan Oromoo (Oromo)', nativeName: 'Afaan Oromoo', englishName: 'Oromo', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'so-SO', label: 'Soomaali (Somalia)', nativeName: 'Soomaali', englishName: 'Somali', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'ha-NG', label: 'Hausa (West Africa)', nativeName: 'Hausa', englishName: 'Hausa', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'yo-NG', label: 'Yorùbá (Nigeria / Benin)', nativeName: 'Yorùbá', englishName: 'Yoruba', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'ig-NG', label: 'Asụsụ Igbo (Nigeria)', nativeName: 'Igbo', englishName: 'Igbo', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'zu-ZA', label: 'isiZulu (South Africa)', nativeName: 'isiZulu', englishName: 'Zulu', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'xh-ZA', label: 'isiXhosa (South Africa)', nativeName: 'isiXhosa', englishName: 'Xhosa', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'af-ZA', label: 'Afrikaans (South Africa / Namibia)', nativeName: 'Afrikaans', englishName: 'Afrikaans', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'mg-MG', label: 'Malagasy (Madagascar Island)', nativeName: 'Malagasy', englishName: 'Malagasy', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'rw-RW', label: 'Kinyarwanda (Rwanda)', nativeName: 'Kinyarwanda', englishName: 'Kinyarwanda', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'sn-ZW', label: 'chiShona (Zimbabwe)', nativeName: 'chiShona', englishName: 'Shona', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'wo-SN', label: 'Wolof (Senegal / Gambia)', nativeName: 'Wolof', englishName: 'Wolof', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'ny-MW', label: 'Chichewa (Malawi / Zambia)', nativeName: 'Chichewa', englishName: 'Chichewa', region: 'Middle East & Africa', dir: 'ltr' },
  { code: 'st-LS', label: 'Sesotho (Lesotho / South Africa)', nativeName: 'Sesotho', englishName: 'Sesotho', region: 'Middle East & Africa', dir: 'ltr' },

  // South Asia
  { code: 'en-IN', label: 'English (India — All States & Islands)', nativeName: 'English (India)', englishName: 'English (India)', region: 'Asia', dir: 'ltr' },
  { code: 'hi-IN', label: 'हिन्दी (भारत / India)', nativeName: 'हिन्दी', englishName: 'Hindi', region: 'Asia', dir: 'ltr' },
  { code: 'bn-BD', label: 'বাংলা (Bangladesh & West Bengal)', nativeName: 'বাংলা', englishName: 'Bengali', region: 'Asia', dir: 'ltr' },
  { code: 'ur-PK', label: 'اردو (Pakistan & India)', nativeName: 'اردو', englishName: 'Urdu', region: 'Asia', dir: 'rtl' },
  { code: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjab)', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', region: 'Asia', dir: 'ltr' },
  { code: 'mr-IN', label: 'मराठी (Maharashtra)', nativeName: 'मराठी', englishName: 'Marathi', region: 'Asia', dir: 'ltr' },
  { code: 'te-IN', label: 'తెలుగు (Andhra / Telangana)', nativeName: 'తెలుగు', englishName: 'Telugu', region: 'Asia', dir: 'ltr' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil Nadu / Sri Lanka / SG)', nativeName: 'தமிழ்', englishName: 'Tamil', region: 'Asia', dir: 'ltr' },
  { code: 'gu-IN', label: 'ગુજરાતી (Gujarat)', nativeName: 'ગુજરાતી', englishName: 'Gujarati', region: 'Asia', dir: 'ltr' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Karnataka)', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', region: 'Asia', dir: 'ltr' },
  { code: 'ml-IN', label: 'മലയാളം (Kerala & Lakshadweep)', nativeName: 'മലയാളം', englishName: 'Malayalam', region: 'Asia', dir: 'ltr' },
  { code: 'or-IN', label: 'ଓଡ଼ିଆ (Odisha)', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', region: 'Asia', dir: 'ltr' },
  { code: 'as-IN', label: 'অসমীয়া (Assam)', nativeName: 'অসমীয়া', englishName: 'Assamese', region: 'Asia', dir: 'ltr' },
  { code: 'sd-PK', label: 'سنڌي (Sindhi)', nativeName: 'سنڌي', englishName: 'Sindhi', region: 'Asia', dir: 'rtl' },
  { code: 'ne-NP', label: 'नेपाली (Nepal & Sikkim)', nativeName: 'नेपाली', englishName: 'Nepali', region: 'Asia', dir: 'ltr' },
  { code: 'si-LK', label: 'සිංහල (Sri Lanka Island)', nativeName: 'සිංහල', englishName: 'Sinhala', region: 'Asia', dir: 'ltr' },
  { code: 'dv-MV', label: 'ދިވެހި (Maldives Islands)', nativeName: 'ދިވެހި', englishName: 'Dhivehi', region: 'Asia', dir: 'rtl' },
  { code: 'sa-IN', label: 'संस्कृतम् (Sanskrit)', nativeName: 'संस्कृतम्', englishName: 'Sanskrit', region: 'Asia', dir: 'ltr' },

  // East, Southeast & Central Asia
  { code: 'zh-CN', label: '简体中文 (China — Simplified)', nativeName: '简体中文', englishName: 'Chinese (Simplified)', region: 'Asia', dir: 'ltr' },
  { code: 'zh-TW', label: '繁體中文 (Taiwan — Traditional)', nativeName: '繁體中文', englishName: 'Chinese (Traditional)', region: 'Asia', dir: 'ltr' },
  { code: 'zh-HK', label: '粵語 / 繁體中文 (Hong Kong / Macau)', nativeName: '粵語中文', englishName: 'Cantonese / Chinese (Hong Kong)', region: 'Asia', dir: 'ltr' },
  { code: 'ja-JP', label: '日本語 (Japan Islands)', nativeName: '日本語', englishName: 'Japanese', region: 'Asia', dir: 'ltr' },
  { code: 'ko-KR', label: '한국어 (Korea)', nativeName: '한국어', englishName: 'Korean', region: 'Asia', dir: 'ltr' },
  { code: 'id-ID', label: 'Bahasa Indonesia (Indonesia Islands)', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', region: 'Asia', dir: 'ltr' },
  { code: 'jv-ID', label: 'Basa Jawa (Java Island)', nativeName: 'Basa Jawa', englishName: 'Javanese', region: 'Asia', dir: 'ltr' },
  { code: 'su-ID', label: 'Basa Sunda (Sunda)', nativeName: 'Basa Sunda', englishName: 'Sundanese', region: 'Asia', dir: 'ltr' },
  { code: 'ms-MY', label: 'Bahasa Melayu (Malaysia / Brunei)', nativeName: 'Bahasa Melayu', englishName: 'Malay', region: 'Asia', dir: 'ltr' },
  { code: 'en-SG', label: 'English (Singapore)', nativeName: 'English (Singapore)', englishName: 'English (Singapore)', region: 'Asia', dir: 'ltr' },
  { code: 'fil-PH', label: 'Filipino / Tagalog (Philippines Islands)', nativeName: 'Filipino / Tagalog', englishName: 'Filipino (Tagalog)', region: 'Asia', dir: 'ltr' },
  { code: 'ceb-PH', label: 'Binisaya / Cebuano (Visayas & Mindanao)', nativeName: 'Cebuano', englishName: 'Cebuano', region: 'Asia', dir: 'ltr' },
  { code: 'vi-VN', label: 'Tiếng Việt (Việt Nam)', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', region: 'Asia', dir: 'ltr' },
  { code: 'th-TH', label: 'ไทย (ประเทศไทย / Thailand)', nativeName: 'ภาษาไทย', englishName: 'Thai', region: 'Asia', dir: 'ltr' },
  { code: 'lo-LA', label: 'ລາວ (Laos)', nativeName: 'ພາສາລາວ', englishName: 'Lao', region: 'Asia', dir: 'ltr' },
  { code: 'km-KH', label: 'ខ្មែរ (Cambodia)', nativeName: 'ភាសាខ្មែរ', englishName: 'Khmer', region: 'Asia', dir: 'ltr' },
  { code: 'my-MM', label: 'မြန်မာဘာသာ (Myanmar / Burma)', nativeName: 'မြန်မာဘာသာ', englishName: 'Burmese', region: 'Asia', dir: 'ltr' },
  { code: 'mn-MN', label: 'Монгол (Mongolia)', nativeName: 'Монгол', englishName: 'Mongolian', region: 'Asia', dir: 'ltr' },
  { code: 'kk-KZ', label: 'Қазақ тілі (Kazakhstan)', nativeName: 'Қазақ тілі', englishName: 'Kazakh', region: 'Asia', dir: 'ltr' },
  { code: 'uz-UZ', label: 'Oʻzbekcha (Uzbekistan)', nativeName: 'Oʻzbekcha', englishName: 'Uzbek', region: 'Asia', dir: 'ltr' },
  { code: 'ky-KG', label: 'Кыргызча (Kyrgyzstan)', nativeName: 'Кыргызча', englishName: 'Kyrgyz', region: 'Asia', dir: 'ltr' },
  { code: 'tg-TJ', label: 'Тоҷикӣ (Tajikistan)', nativeName: 'Тоҷикӣ', englishName: 'Tajik', region: 'Asia', dir: 'ltr' },
  { code: 'tk-TM', label: 'Türkmençe (Turkmenistan)', nativeName: 'Türkmençe', englishName: 'Turkmen', region: 'Asia', dir: 'ltr' },
  { code: 'ug-CN', label: 'ئۇيغۇرچە (Uyghur)', nativeName: 'ئۇيغۇرچە', englishName: 'Uyghur', region: 'Asia', dir: 'rtl' },
  { code: 'bo-CN', label: 'བོད་སྐད (Tibetan)', nativeName: 'བོད་སྐད', englishName: 'Tibetan', region: 'Asia', dir: 'ltr' },

  // Oceania & Pacific Islands
  { code: 'en-AU', label: 'English (Australia — All States)', nativeName: 'English (Australia)', englishName: 'English (Australia)', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'en-NZ', label: 'English (Aotearoa New Zealand)', nativeName: 'English (New Zealand)', englishName: 'English (New Zealand)', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'mi-NZ', label: 'Te Reo Māori (New Zealand)', nativeName: 'Te Reo Māori', englishName: 'Māori', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'en-FJ', label: 'English (Fiji & Pacific Islands)', nativeName: 'English (Fiji)', englishName: 'English (Fiji)', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'sm-WS', label: 'Gagana Sāmoa (Samoa Islands)', nativeName: 'Gagana Sāmoa', englishName: 'Samoan', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'to-TO', label: 'Lea faka-Tonga (Tonga Islands)', nativeName: 'Lea faka-Tonga', englishName: 'Tongan', region: 'Oceania & Islands', dir: 'ltr' },
  { code: 'haw-US', label: 'ʻŌlelo Hawaiʻi (Hawaiian Islands)', nativeName: 'ʻŌlelo Hawaiʻi', englishName: 'Hawaiian', region: 'Oceania & Islands', dir: 'ltr' },

  // Universal Auxiliary
  { code: 'eo-001', label: 'Esperanto (International)', nativeName: 'Esperanto', englishName: 'Esperanto', region: 'Global', dir: 'ltr' },
];

export function getLocaleOption(code?: string): WorldLocaleOption | undefined {
  if (!code) return undefined;
  const trimmed = code.trim();
  const exact = WORLDWIDE_LOCALES.find((l) => l.code.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;
  const base = trimmed.split('-')[0].toLowerCase();
  return WORLDWIDE_LOCALES.find((l) => l.code.toLowerCase().startsWith(`${base}-`));
}

export function getLocaleDirection(code?: string): 'ltr' | 'rtl' {
  const opt = getLocaleOption(code);
  if (opt) return opt.dir;
  const base = (code || '').split('-')[0].toLowerCase();
  return ['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'dv', 'yi', 'ug'].includes(base) ? 'rtl' : 'ltr';
}

export function applyDocumentLocale(code?: string) {
  if (typeof document === 'undefined') return;
  const resolved = getLocaleOption(code)?.code || code || 'en-US';
  document.documentElement.lang = resolved;
  document.documentElement.dir = getLocaleDirection(resolved);
}

export function detectBrowserLocale(): string {
  if (typeof navigator === 'undefined') return 'en-US';
  const raw = navigator.language || navigator.languages?.[0] || 'en-US';
  const exact = WORLDWIDE_LOCALES.find((l) => l.code.toLowerCase() === raw.toLowerCase());
  if (exact) return exact.code;
  const langPrefix = raw.split('-')[0].toLowerCase();
  const byLang = WORLDWIDE_LOCALES.find((l) => l.code.toLowerCase().startsWith(`${langPrefix}-`));
  return byLang?.code || raw.slice(0, 20) || 'en-US';
}
