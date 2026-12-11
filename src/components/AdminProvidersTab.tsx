import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Globe,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  buildEnvTemplateForRegistry,
  FAMOUS_THIRD_PARTY_PROVIDERS,
  getWebsiteHostLabel,
  loadAdminProviderRegistry,
  parseEnvVarList,
  PROVIDER_CATEGORIES,
  PROVIDER_CATEGORY_META,
  saveAdminProviderRegistry,
  type AdminProviderRegistryState,
  type ProviderCatalogEntry,
  type ProviderCategory,
  type SavedProviderConfig,
} from '../lib/thirdPartyProviders';
import { sanitizeSafeExternalUrl } from '../lib/urlSafety';

interface AdminProvidersTabProps {
  adminUid: string;
  onStatus?: (message: string | null) => void;
  onError?: (message: string | null) => void;
}

const CATEGORY_ICONS: Record<ProviderCategory, React.ComponentType<{ className?: string }>> = {
  video_call: Video,
  voice_call: Phone,
  instant_messaging: MessageSquare,
  notification_alerts: Bell,
  mobile_sms_verification: Smartphone,
  data_store: Database,
};

const STATUS_BADGE_STYLES: Record<
  SavedProviderConfig['status'],
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className:
      'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  standby: {
    label: 'Standby',
    className: 'border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  planned: {
    label: 'Saved for Later',
    className: 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  disabled: {
    label: 'Disabled',
    className: 'border-slate-300 dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
  },
};

export const AdminProvidersTab: React.FC<AdminProvidersTabProps> = ({
  adminUid,
  onStatus,
  onError,
}) => {
  const [registry, setRegistry] = useState<AdminProviderRegistryState>(() =>
    loadAdminProviderRegistry(adminUid)
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | ProviderCategory>('all');
  const [onlyConfigured, setOnlyConfigured] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedEnv, setCopiedEnv] = useState(false);

  // Editing an existing/catalog provider
  const [editingProvider, setEditingProvider] = useState<ProviderCatalogEntry | null>(null);
  const [editStatus, setEditStatus] = useState<SavedProviderConfig['status']>('planned');
  const [editIsPrimary, setEditIsPrimary] = useState(false);
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editDocsUrl, setEditDocsUrl] = useState('');
  const [editApiEndpoint, setEditApiEndpoint] = useState('');
  const [editPublicAppId, setEditPublicAppId] = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editEnvVarsText, setEditEnvVarsText] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  // Custom provider creation form
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<ProviderCategory>('video_call');
  const [customWebsite, setCustomWebsite] = useState('');
  const [customDocs, setCustomDocs] = useState('');
  const [customSummary, setCustomSummary] = useState('');
  const [customEnvVars, setCustomEnvVars] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [customSetPrimary, setCustomSetPrimary] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const allProviders = useMemo(
    () => [...registry.customProviders, ...FAMOUS_THIRD_PARTY_PROVIDERS],
    [registry.customProviders]
  );

  const persistRegistry = (next: AdminProviderRegistryState) => {
    setRegistry(next);
    saveAdminProviderRegistry(adminUid, next);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<ProviderCategory, { total: number; configured: number; primaryName?: string }> = {
      video_call: { total: 0, configured: 0 },
      voice_call: { total: 0, configured: 0 },
      instant_messaging: { total: 0, configured: 0 },
      notification_alerts: { total: 0, configured: 0 },
      mobile_sms_verification: { total: 0, configured: 0 },
      data_store: { total: 0, configured: 0 },
    };
    for (const p of allProviders) {
      counts[p.category].total += 1;
      const cfg = registry.configs[p.id];
      if (cfg && cfg.status !== 'disabled') {
        counts[p.category].configured += 1;
        if (cfg.isPrimary) {
          counts[p.category].primaryName = p.name;
        }
      }
    }
    return counts;
  }, [allProviders, registry.configs]);

  const totalConfiguredCount = useMemo(
    () =>
      Object.values(registry.configs).filter((cfg) => cfg.status !== 'disabled').length,
    [registry.configs]
  );

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allProviders.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      const cfg = registry.configs[p.id];
      if (onlyConfigured && (!cfg || cfg.status === 'disabled')) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.websiteUrl.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.highlights.some((h) => h.toLowerCase().includes(q)) ||
        p.recommendedEnvVars.some((v) => v.toLowerCase().includes(q)) ||
        (cfg?.adminNotes || '').toLowerCase().includes(q) ||
        (cfg?.publicAppId || '').toLowerCase().includes(q)
      );
    });
  }, [allProviders, selectedCategory, onlyConfigured, searchQuery, registry.configs]);

  const openEditor = (provider: ProviderCatalogEntry) => {
    onError?.(null);
    onStatus?.(null);
    const existing = registry.configs[provider.id];
    setEditingProvider(provider);
    setEditStatus(existing?.status || 'planned');
    setEditIsPrimary(Boolean(existing?.isPrimary));
    setEditWebsiteUrl(existing?.websiteUrl || provider.websiteUrl);
    setEditDocsUrl(existing?.docsUrl || provider.docsUrl);
    setEditApiEndpoint(existing?.apiEndpoint || '');
    setEditPublicAppId(existing?.publicAppId || '');
    setEditRegion(existing?.region || '');
    setEditEnvVarsText(
      (existing?.envVars?.length ? existing.envVars : provider.recommendedEnvVars).join(', ')
    );
    setEditAdminNotes(existing?.adminNotes || '');
  };

  const handleSaveProviderConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider) return;
    onError?.(null);

    const safeWebsite = sanitizeSafeExternalUrl(editWebsiteUrl);
    if (!safeWebsite) {
      onError?.('Please enter a valid https:// or http:// website URL.');
      return;
    }
    const safeDocs = editDocsUrl.trim()
      ? sanitizeSafeExternalUrl(editDocsUrl)
      : undefined;
    if (editDocsUrl.trim() && !safeDocs) {
      onError?.('Docs URL must start with https:// or http://.');
      return;
    }
    const safeEndpoint = editApiEndpoint.trim()
      ? sanitizeSafeExternalUrl(editApiEndpoint)
      : undefined;
    if (editApiEndpoint.trim() && !safeEndpoint) {
      onError?.('API endpoint URL must start with https:// or http://.');
      return;
    }

    const nextConfigs: Record<string, SavedProviderConfig> = { ...registry.configs };

    // Ensure only one primary provider per category
    if (editIsPrimary && editStatus !== 'disabled') {
      for (const [id, cfg] of Object.entries(nextConfigs)) {
        if (cfg.category === editingProvider.category && id !== editingProvider.id && cfg.isPrimary) {
          nextConfigs[id] = { ...cfg, isPrimary: false };
        }
      }
    }

    nextConfigs[editingProvider.id] = {
      providerId: editingProvider.id,
      status: editStatus,
      isPrimary: editStatus === 'disabled' ? false : editIsPrimary,
      customName: editingProvider.isCustom ? editingProvider.name : undefined,
      category: editingProvider.category,
      websiteUrl: safeWebsite,
      docsUrl: safeDocs || undefined,
      apiEndpoint: safeEndpoint || undefined,
      publicAppId: editPublicAppId.trim().slice(0, 160) || undefined,
      region: editRegion.trim().slice(0, 60) || undefined,
      envVars: parseEnvVarList(editEnvVarsText),
      adminNotes: editAdminNotes.trim().slice(0, 500) || undefined,
      updatedAt: new Date().toISOString(),
      isCustom: editingProvider.isCustom,
    };

    persistRegistry({
      ...registry,
      configs: nextConfigs,
    });
    onStatus?.(`Saved ${editingProvider.name} (${editStatus}) for ClearLine integration.`);
    setEditingProvider(null);
  };

  const handleRemoveProviderConfig = (providerId: string, providerName: string) => {
    const nextConfigs = { ...registry.configs };
    delete nextConfigs[providerId];
    persistRegistry({
      ...registry,
      configs: nextConfigs,
    });
    setEditingProvider(null);
    onStatus?.(`Cleared saved configuration for ${providerName}.`);
  };

  const handleDeleteCustomProvider = (provider: ProviderCatalogEntry) => {
    const nextConfigs = { ...registry.configs };
    delete nextConfigs[provider.id];
    persistRegistry({
      configs: nextConfigs,
      customProviders: registry.customProviders.filter((p) => p.id !== provider.id),
    });
    setEditingProvider(null);
    onStatus?.(`Deleted custom provider ${provider.name}.`);
  };

  const handleCreateCustomProvider = (e: React.FormEvent) => {
    e.preventDefault();
    onError?.(null);
    const name = customName.trim().slice(0, 80);
    if (!name) {
      onError?.('Provider name is required.');
      return;
    }
    const safeWeb = sanitizeSafeExternalUrl(customWebsite);
    if (!safeWeb) {
      onError?.('Website URL must be a valid https:// or http:// address.');
      return;
    }
    const safeDocs = customDocs.trim()
      ? sanitizeSafeExternalUrl(customDocs)
      : safeWeb;
    if (customDocs.trim() && !safeDocs) {
      onError?.('Docs URL must be a valid https:// or http:// address.');
      return;
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const id = `custom-${slug || 'provider'}-${Date.now().toString(36)}`;
    const envVars = parseEnvVarList(customEnvVars);

    const newEntry: ProviderCatalogEntry = {
      id,
      name,
      category: customCategory,
      websiteUrl: safeWeb,
      docsUrl: safeDocs || safeWeb,
      summary:
        customSummary.trim().slice(0, 220) ||
        `Custom ${PROVIDER_CATEGORY_META[customCategory].shortLabel} service added by admin.`,
      highlights: ['Custom Provider', PROVIDER_CATEGORY_META[customCategory].shortLabel],
      recommendedEnvVars: envVars,
      isCustom: true,
    };

    const nextConfigs: Record<string, SavedProviderConfig> = { ...registry.configs };
    if (customSetPrimary) {
      for (const [existingId, cfg] of Object.entries(nextConfigs)) {
        if (cfg.category === customCategory && cfg.isPrimary) {
          nextConfigs[existingId] = { ...cfg, isPrimary: false };
        }
      }
    }

    nextConfigs[id] = {
      providerId: id,
      status: 'planned',
      isPrimary: customSetPrimary,
      customName: name,
      category: customCategory,
      websiteUrl: safeWeb,
      docsUrl: safeDocs || safeWeb,
      envVars,
      adminNotes: customNotes.trim().slice(0, 500) || undefined,
      updatedAt: new Date().toISOString(),
      isCustom: true,
    };

    persistRegistry({
      configs: nextConfigs,
      customProviders: [newEntry, ...registry.customProviders],
    });

    setCustomName('');
    setCustomWebsite('');
    setCustomDocs('');
    setCustomSummary('');
    setCustomEnvVars('');
    setCustomNotes('');
    setCustomSetPrimary(false);
    setShowCustomForm(false);
    setSelectedCategory(customCategory);
    onStatus?.(`Added custom provider "${name}" and saved it to your registry.`);
  };

  const handleCopyEnvTemplate = async () => {
    onError?.(null);
    const content = buildEnvTemplateForRegistry(allProviders, registry.configs);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2200);
      onStatus?.('Copied .env secret placeholders for your saved providers.');
    } catch {
      onError?.('Unable to access clipboard. Use Export JSON instead.');
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'ClearLine',
      registry,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearline-service-providers-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onStatus?.('Exported admin third-party provider registry JSON.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError?.(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        registry?: Partial<AdminProviderRegistryState>;
        configs?: Record<string, SavedProviderConfig>;
        customProviders?: ProviderCatalogEntry[];
      };
      const candidate = parsed.registry || parsed;
      window.localStorage.setItem(
        `clearline_admin_providers_v1_${(adminUid || 'default').replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        JSON.stringify({
          configs: candidate.configs || {},
          customProviders: Array.isArray(candidate.customProviders) ? candidate.customProviders : [],
        })
      );
      const reloaded = loadAdminProviderRegistry(adminUid);
      setRegistry(reloaded);
      onStatus?.(
        `Imported ${Object.keys(reloaded.configs).length} provider configurations (${reloaded.customProviders.length} custom).`
      );
    } catch {
      onError?.('Invalid provider backup JSON file.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Intro & Security Notice */}
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Server className="h-4 w-4 text-emerald-500 shrink-0" />
            Third-Party Service Providers Directory &amp; Staging Registry
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Pre-configure and organize famous third-party providers for Video Calls, Voice Calls, Instant Messaging, Notification Alerts, Mobile &amp; SMS Verification, and Data Storage so you can activate them later. Store live API secrets in server <code className="font-mono text-[11px] px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">.env</code> / Secrets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Custom Website
          </button>
          <button
            type="button"
            onClick={() => void handleCopyEnvTemplate()}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedEnv ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedEnv ? 'Copied .env' : 'Copy .env Keys'}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1 cursor-pointer"
            title="Export saved providers JSON"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1 cursor-pointer"
            title="Import saved providers JSON"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* 6-Category Stack Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {PROVIDER_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat];
          const meta = PROVIDER_CATEGORY_META[cat];
          const stat = categoryCounts[cat];
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory((prev) => (prev === cat ? 'all' : cat))}
              className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                active
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-emerald-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Icon className="h-4 w-4 text-emerald-500 shrink-0" />
                  {meta.shortLabel}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {stat.configured}/{stat.total} saved
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {stat.primaryName ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Primary: {stat.primaryName}
                  </span>
                ) : (
                  meta.description
                )}
              </p>
            </button>
          );
        })}
      </div>

      {/* Custom Provider Creator */}
      {showCustomForm && (
        <form
          onSubmit={handleCreateCustomProvider}
          className="rounded-2xl border border-emerald-500/35 bg-slate-50/80 dark:bg-[#0B0F14] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Add Custom Third-Party Provider Website
            </h4>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              aria-label="Close custom provider form"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Provider Name *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Kaleyra SMS or Mux Video"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Service Category *
              </label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as ProviderCategory)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
              >
                {PROVIDER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROVIDER_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Official Website URL *
              </label>
              <input
                type="url"
                required
                value={customWebsite}
                onChange={(e) => setCustomWebsite(e.target.value)}
                placeholder="https://example.com"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                API Docs URL (optional)
              </label>
              <input
                type="url"
                value={customDocs}
                onChange={(e) => setCustomDocs(e.target.value)}
                placeholder="https://docs.example.com"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Short Service Summary
              </label>
              <input
                type="text"
                maxLength={220}
                value={customSummary}
                onChange={(e) => setCustomSummary(e.target.value)}
                placeholder="What this provider handles in ClearLine..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Required Env Key Names (comma-separated)
              </label>
              <input
                type="text"
                value={customEnvVars}
                onChange={(e) => setCustomEnvVars(e.target.value)}
                placeholder="PROVIDER_API_KEY, PROVIDER_SECRET"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <textarea
            rows={2}
            maxLength={500}
            value={customNotes}
            onChange={(e) => setCustomNotes(e.target.value)}
            placeholder="Optional admin notes for future setup (account region, pricing plan, rollout notes)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={customSetPrimary}
                onChange={(e) => setCustomSetPrimary(e.target.checked)}
                className="accent-emerald-600"
              />
              Set as Primary provider for {PROVIDER_CATEGORY_META[customCategory].shortLabel}
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                Save Provider
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Provider Configuration Editor */}
      {editingProvider && (
        <form
          onSubmit={handleSaveProviderConfig}
          className="rounded-2xl border border-emerald-500/40 bg-white dark:bg-[#131922] p-4 space-y-3.5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                {PROVIDER_CATEGORY_META[editingProvider.category].label}
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Configure {editingProvider.name}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setEditingProvider(null)}
              aria-label="Close provider editor"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Readiness Status
              </label>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as SavedProviderConfig['status'])
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="planned">Saved for Later (Planned)</option>
                <option value="standby">Standby / Failover</option>
                <option value="active">Active / Ready</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Public App / Project / Sender ID
              </label>
              <input
                type="text"
                maxLength={160}
                value={editPublicAppId}
                onChange={(e) => setEditPublicAppId(e.target.value)}
                placeholder="e.g. App ID, Bucket, Service SID"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Region / Cluster (optional)
              </label>
              <input
                type="text"
                maxLength={60}
                value={editRegion}
                onChange={(e) => setEditRegion(e.target.value)}
                placeholder="e.g. us-east-1, ap-south-1, global"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Website URL *
              </label>
              <input
                type="url"
                required
                value={editWebsiteUrl}
                onChange={(e) => setEditWebsiteUrl(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                API Docs URL
              </label>
              <input
                type="url"
                value={editDocsUrl}
                onChange={(e) => setEditDocsUrl(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                API Endpoint / Base URL
              </label>
              <input
                type="url"
                value={editApiEndpoint}
                onChange={(e) => setEditApiEndpoint(e.target.value)}
                placeholder="https://api.provider.com/v1"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Server Environment Secret Names (stored in .env / Secrets, never in browser)
            </label>
            <input
              type="text"
              value={editEnvVarsText}
              onChange={(e) => setEditEnvVarsText(e.target.value)}
              placeholder="API_KEY, API_SECRET"
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Admin Notes / Future Activation Plan
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={editAdminNotes}
              onChange={(e) => setEditAdminNotes(e.target.value)}
              placeholder="Account owner, billing tier, webhook callback notes, or rollout checklist..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editIsPrimary}
                disabled={editStatus === 'disabled'}
                onChange={(e) => setEditIsPrimary(e.target.checked)}
                className="accent-emerald-600"
              />
              Set as Primary for {PROVIDER_CATEGORY_META[editingProvider.category].shortLabel}
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {registry.configs[editingProvider.id] && (
                <button
                  type="button"
                  onClick={() =>
                    handleRemoveProviderConfig(editingProvider.id, editingProvider.name)
                  }
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-500 cursor-pointer"
                >
                  Reset Config
                </button>
              )}
              {editingProvider.isCustom && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustomProvider(editingProvider)}
                  className="min-h-[38px] px-3 rounded-xl border border-rose-500/35 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Custom
                </button>
              )}
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Save for Later Use
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Category Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Twilio, Agora, LiveKit, OneSignal, Supabase, MSG91, env keys..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-10 pr-3.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyConfigured((prev) => !prev)}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
              onlyConfigured
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Saved Only ({totalConfiguredCount})
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All ({allProviders.length})
          </button>
          {PROVIDER_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat];
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {PROVIDER_CATEGORY_META[cat].shortLabel} ({categoryCounts[cat].total})
              </button>
            );
          })}
        </div>
      </div>

      {/* Providers Grid */}
      {filteredProviders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No third-party service providers match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredProviders.map((provider) => {
            const CategoryIcon = CATEGORY_ICONS[provider.category];
            const saved = registry.configs[provider.id];
            const safeWebsite = sanitizeSafeExternalUrl(saved?.websiteUrl || provider.websiteUrl);
            const safeDocs = sanitizeSafeExternalUrl(saved?.docsUrl || provider.docsUrl);
            const envVars = saved?.envVars?.length ? saved.envVars : provider.recommendedEnvVars;
            const statusStyle = saved ? STATUS_BADGE_STYLES[saved.status] : null;

            return (
              <div
                key={provider.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  saved?.isPrimary
                    ? 'border-emerald-500/50 bg-emerald-500/[0.04]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CategoryIcon className="h-3.5 w-3.5" />
                          {PROVIDER_CATEGORY_META[provider.category].shortLabel}
                        </span>
                        {provider.isCustom && (
                          <span className="px-1.5 py-0.5 rounded-md border border-sky-500/30 bg-sky-500/10 text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                            Custom
                          </span>
                        )}
                        {saved?.isPrimary && (
                          <span className="px-1.5 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            Primary
                          </span>
                        )}
                        {statusStyle && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${statusStyle.className}`}
                          >
                            {statusStyle.label}
                          </span>
                        )}
                      </div>

                      <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-white truncate">
                        {provider.name}
                      </h4>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                        <Globe className="h-3 w-3 shrink-0" />
                        {getWebsiteHostLabel(saved?.websiteUrl || provider.websiteUrl)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditor(provider)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                        saved
                          ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {saved ? 'Edit Config' : 'Add / Configure'}
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {provider.summary}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {provider.highlights.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-[10px] font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {saved?.publicAppId && (
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                      ID: {saved.publicAppId}
                      {saved.region ? ` · ${saved.region}` : ''}
                    </p>
                  )}

                  {saved?.adminNotes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-[#131922] rounded-xl px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 line-clamp-2">
                      Note: {saved.adminNotes}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 min-w-0">
                    {envVars.slice(0, 3).map((envKey) => (
                      <code
                        key={envKey}
                        className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                      >
                        {envKey}
                      </code>
                    ))}
                    {envVars.length > 3 && (
                      <span className="text-[10px] font-mono text-slate-400">
                        +{envVars.length - 3}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {safeWebsite && (
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        Website
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {safeDocs && safeDocs !== safeWebsite && (
                      <a
                        href={safeDocs}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                      >
                        Docs
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
