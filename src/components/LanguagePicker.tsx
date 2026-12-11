import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Globe, Search } from 'lucide-react';
import { WORLDWIDE_LOCALES, getLocaleOption } from '../lib/locales';
import { useTranslation } from '../lib/i18n';

interface LanguagePickerProps {
  isOpen: boolean;
  selectedLocale: string;
  title?: string;
  subtitle?: string;
  onSelect: (localeCode: string) => void | Promise<void>;
  onClose: () => void;
}

export const LanguagePicker: React.FC<LanguagePickerProps> = ({
  isOpen,
  selectedLocale,
  title,
  subtitle,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation(selectedLocale);
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [savingCode, setSavingCode] = useState<string | null>(null);

  const regions = useMemo(() => {
    const set = new Set(WORLDWIDE_LOCALES.map((l) => l.region));
    return ['All', ...Array.from(set)];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORLDWIDE_LOCALES.filter((loc) => {
      if (regionFilter !== 'All' && loc.region !== regionFilter) return false;
      if (!q) return true;
      return (
        loc.label.toLowerCase().includes(q) ||
        loc.nativeName.toLowerCase().includes(q) ||
        loc.englishName.toLowerCase().includes(q) ||
        loc.code.toLowerCase().includes(q) ||
        loc.region.toLowerCase().includes(q)
      );
    });
  }, [query, regionFilter]);

  if (!isOpen) return null;

  const activeOpt = getLocaleOption(selectedLocale);

  const handlePick = async (code: string) => {
    setSavingCode(code);
    try {
      await onSelect(code);
      onClose();
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('backToChats')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <Globe className="h-5 w-5 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {title || t('chooseLanguage')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {subtitle ||
                `${WORLDWIDE_LOCALES.length}+ global languages · Current: ${
                  activeOpt?.nativeName || selectedLocale
                }`}
            </p>
          </div>
        </div>
      </header>

      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141B] px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-4xl mx-auto space-y-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchLanguagesPlaceholder')}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] pl-10 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {regions.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setRegionFilter(region)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  regionFilter === region
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-[#151D28] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50'
                }`}
              >
                {region}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((loc) => {
            const isSelected = loc.code.toLowerCase() === selectedLocale.toLowerCase();
            const isSaving = savingCode === loc.code;
            return (
              <button
                key={loc.code}
                type="button"
                disabled={Boolean(savingCode)}
                onClick={() => void handlePick(loc.code)}
                className={`min-h-[60px] flex items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] hover:border-emerald-500/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {loc.nativeName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {loc.englishName} · <span className="font-mono">{loc.code}</span>
                    {loc.dir === 'rtl' ? ' · RTL' : ''}
                  </p>
                </div>
                {isSelected && <Check className="h-4 w-4 text-emerald-500 shrink-0" />}
                {isSaving && (
                  <span className="text-[11px] font-mono text-emerald-600 shrink-0">...</span>
                )}
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No languages matched "{query}". Try another language name, country, or code.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
