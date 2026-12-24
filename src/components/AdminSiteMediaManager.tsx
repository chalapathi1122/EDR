import React, { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ESTATE_IMAGES, SHOWCASE_PROJECTS, type ProjectKey } from '../lib/catalog';
import { saveSiteContent } from '../lib/firestoreService';
import { uploadAdminMedia } from '../lib/mediaUpload';
import {
  isSafeImageUrl,
  isVideoUrl,
  type CustomSiteProject,
  type SiteContent,
  type SiteProjectOverride,
} from '../lib/types';

interface AdminSiteMediaManagerProps {
  siteContent: SiteContent;
  onSiteContentRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
  openAddProjectSignal?: number;
}

const GLOBAL_SLOTS = [
  { key: 'heroImageUrl', label: 'Hero Banner Background', hint: 'Image or short looping MP4/WebM', fallback: ESTATE_IMAGES.hero },
  { key: 'buySellImageUrl', label: 'Buy & Sell Section Media', hint: 'Featured visual beside advisory desk', fallback: ESTATE_IMAGES.buy_sell_handover },
  { key: 'clubhouseImageUrl', label: '01 · Clubhouse & Amenities', hint: 'Lifestyle card media', fallback: ESTATE_IMAGES.clubhouse_lifestyle },
  { key: 'siteVisitImageUrl', label: '02 · Free Family Site Visit', hint: 'Hospitality card media', fallback: ESTATE_IMAGES.family_site_visit },
  { key: 'clearTitleImageUrl', label: '03 · Clear Title Verification', hint: 'Documents card media', fallback: ESTATE_IMAGES.clear_title_docs },
] as const;

const MAP_3D_OPTIONS: Array<{ value: ProjectKey; label: string }> = [
  { value: 'emerald_enclave', label: 'Emerald Enclave Layout (108 plots)' },
  { value: 'sovereign_ridge', label: 'Sovereign Ridge Layout (108 plots)' },
  { value: 'lotus_courtyard', label: 'Lotus Courtyard Layout (108 plots)' },
  { value: 'tirumala_meadows', label: 'Tirumala Meadows Layout (120 plots)' },
  { value: 'golden_banyan', label: 'Golden Banyan Layout (96 plots)' },
  { value: 'crestwood_greens', label: 'Crestwood Greens Layout (144 plots)' },
];

function buildFormState(sc: SiteContent): SiteContent {
  const projectOverrides: Record<string, SiteProjectOverride> = {};
  for (const proj of SHOWCASE_PROJECTS) {
    const ov = sc.projectOverrides?.[proj.id] || {};
    projectOverrides[proj.id] = {
      imageUrl: ov.imageUrl || '',
      videoUrl: ov.videoUrl || '',
      statusTag: ov.statusTag || '',
      hidden: ov.hidden === true,
      name: ov.name || '',
      location: ov.location || '',
      pricePerSqFtRange: ov.pricePerSqFtRange || '',
      description: ov.description || '',
    };
  }
  return {
    heroImageUrl: sc.heroImageUrl || '',
    buySellImageUrl: sc.buySellImageUrl || '',
    clubhouseImageUrl: sc.clubhouseImageUrl || '',
    siteVisitImageUrl: sc.siteVisitImageUrl || '',
    clearTitleImageUrl: sc.clearTitleImageUrl || '',
    projectOverrides,
    hiddenProjectIds: Array.isArray(sc.hiddenProjectIds) ? [...sc.hiddenProjectIds] : [],
    customProjects: Array.isArray(sc.customProjects) ? sc.customProjects.map((p) => ({ ...p })) : [],
  };
}

function emptyCustomProject(): CustomSiteProject {
  return {
    id: `custom_${Date.now().toString(36)}`,
    name: '',
    location: '',
    corridor: '',
    approval: 'DTCP & RERA Approved',
    totalAcres: '15 Acres',
    totalPlots: '60 Plots',
    roadWidths: '40 ft & 60 ft Blacktop Roads',
    pricePerSqFtRange: '₹1,500 – ₹1,950 / sq.ft',
    priceRange: '₹18 L – ₹75 L',
    areaRange: '150 – 400 Sq.Yds',
    possession: 'Immediate Registration',
    statusTag: 'New Launch',
    description: '',
    imageUrl: ESTATE_IMAGES.emerald_enclave,
    videoUrl: '',
    hidden: false,
    map3DKey: 'emerald_enclave',
  };
}

function MediaPreview({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  if (isVideoUrl(src)) {
    return (
      <video
        src={src}
        muted
        loop
        playsInline
        autoPlay
        className={className}
        aria-label={alt}
      />
    );
  }
  return <img src={src} alt={alt} referrerPolicy="no-referrer" className={className} />;
}

export function AdminSiteMediaManager({
  siteContent,
  onSiteContentRefresh,
  onNotice,
  onError,
  openAddProjectSignal = 0,
}: AdminSiteMediaManagerProps) {
  const [form, setForm] = useState<SiteContent>(() => buildFormState(siteContent));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'projects' | 'custom' | 'global'>('projects');
  const [editingCustom, setEditingCustom] = useState<CustomSiteProject | null>(null);
  const [isNewCustom, setIsNewCustom] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setForm(buildFormState(siteContent));
    setDirty(false);
  }, [siteContent]);

  useEffect(() => {
    if (openAddProjectSignal > 0) {
      setIsNewCustom(true);
      setEditingCustom(emptyCustomProject());
    }
  }, [openAddProjectSignal]);

  const hiddenSet = new Set(form.hiddenProjectIds || []);
  const customList = form.customProjects || [];
  const visibleBuiltInCount = SHOWCASE_PROJECTS.filter((p) => !hiddenSet.has(p.id) && !form.projectOverrides?.[p.id]?.hidden).length;
  const visibleCustomCount = customList.filter((p) => !p.hidden).length;
  const totalHiddenCount = SHOWCASE_PROJECTS.length - visibleBuiltInCount + (customList.length - visibleCustomCount);

  const persistSiteContent = async (next: SiteContent, successMessage: string) => {
    onError(null);
    setSaving(true);
    try {
      await saveSiteContent(next);
      await onSiteContentRefresh();
      setDirty(false);
      onNotice(successMessage);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save site media & projects.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const urlChecks: Array<[string, string | undefined]> = [
      ['Hero Banner Media', form.heroImageUrl],
      ['Buy / Sell Desk Media', form.buySellImageUrl],
      ['Clubhouse Media', form.clubhouseImageUrl],
      ['Site Visit Media', form.siteVisitImageUrl],
      ['Clear Title Media', form.clearTitleImageUrl],
    ];
    for (const [label, val] of urlChecks) {
      if (val && val.trim() && !isSafeImageUrl(val)) {
        onError(`${label} must be an https:// URL or a local /uploads/ or /assets/ path.`);
        return;
      }
    }
    for (const proj of SHOWCASE_PROJECTS) {
      const ov = form.projectOverrides?.[proj.id];
      if (ov?.imageUrl?.trim() && !isSafeImageUrl(ov.imageUrl)) {
        onError(`${proj.name} image URL must start with https:// or /.`);
        return;
      }
      if (ov?.videoUrl?.trim() && !isSafeImageUrl(ov.videoUrl)) {
        onError(`${proj.name} video URL must start with https:// or /.`);
        return;
      }
    }
    await persistSiteContent(form, 'Saved! Home Page projects, images, and videos updated live.');
  };

  const handleReset = async () => {
    const empty: SiteContent = {
      heroImageUrl: '',
      buySellImageUrl: '',
      clubhouseImageUrl: '',
      siteVisitImageUrl: '',
      clearTitleImageUrl: '',
      projectOverrides: {},
      hiddenProjectIds: [],
      customProjects: [],
    };
    setForm(buildFormState({}));
    await persistSiteContent(empty, 'Reset all site media and project cards to built-in defaults.');
  };

  const handleUpload = async (
    uploadId: string,
    file: File | undefined,
    kind: 'image' | 'video' | 'any',
    onUploaded: (url: string) => void
  ) => {
    if (!file) return;
    onError(null);
    setUploadingKey(uploadId);
    try {
      const result = await uploadAdminMedia(file, kind);
      onUploaded(result.url);
      setDirty(true);
      onNotice(
        result.mediaType === 'video'
          ? 'Video uploaded! Click "Save & Publish" to update the Home Page.'
          : 'Image uploaded! Click "Save & Publish" to update the Home Page.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploadingKey(null);
    }
  };

  const toggleBuiltInVisibility = (projectId: string) => {
    setForm((prev) => {
      const current = new Set(prev.hiddenProjectIds || []);
      const currentlyHidden = current.has(projectId) || prev.projectOverrides?.[projectId]?.hidden === true;
      if (currentlyHidden) {
        current.delete(projectId);
      } else {
        current.add(projectId);
      }
      return {
        ...prev,
        hiddenProjectIds: Array.from(current),
        projectOverrides: {
          ...(prev.projectOverrides || {}),
          [projectId]: {
            ...(prev.projectOverrides?.[projectId] || {}),
            hidden: !currentlyHidden,
          },
        },
      };
    });
    setDirty(true);
  };

  const updateOverride = (projectId: string, patch: Partial<SiteProjectOverride>) => {
    setForm((prev) => ({
      ...prev,
      projectOverrides: {
        ...(prev.projectOverrides || {}),
        [projectId]: {
          ...(prev.projectOverrides?.[projectId] || {}),
          ...patch,
        },
      },
    }));
    setDirty(true);
  };

  const handleSaveCustomModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustom) return;
    onError(null);

    if (editingCustom.name.trim().length < 2) {
      onError('Please enter a project name (at least 2 characters).');
      return;
    }
    if (!editingCustom.imageUrl.trim() || !isSafeImageUrl(editingCustom.imageUrl)) {
      onError('Please upload a cover image or enter a valid https:// or / image URL.');
      return;
    }
    if (editingCustom.videoUrl?.trim() && !isSafeImageUrl(editingCustom.videoUrl)) {
      onError('Video URL must be an https:// URL or a local /uploads/ path.');
      return;
    }

    const cleaned: CustomSiteProject = {
      ...editingCustom,
      name: editingCustom.name.trim(),
      location: editingCustom.location.trim(),
      corridor: editingCustom.corridor.trim(),
      approval: editingCustom.approval.trim() || 'DTCP & RERA Approved',
      totalAcres: editingCustom.totalAcres.trim(),
      totalPlots: editingCustom.totalPlots.trim(),
      roadWidths: editingCustom.roadWidths.trim(),
      pricePerSqFtRange: editingCustom.pricePerSqFtRange.trim(),
      priceRange: editingCustom.priceRange.trim(),
      areaRange: editingCustom.areaRange.trim(),
      possession: editingCustom.possession.trim(),
      statusTag: editingCustom.statusTag.trim() || 'New Launch',
      description: editingCustom.description.trim(),
      imageUrl: editingCustom.imageUrl.trim(),
      videoUrl: editingCustom.videoUrl?.trim() || '',
    };

    const existing = form.customProjects || [];
    const nextCustom = isNewCustom
      ? [...existing, cleaned]
      : existing.map((p) => (p.id === cleaned.id ? cleaned : p));

    if (nextCustom.length > 20) {
      onError('Maximum of 20 custom projects allowed.');
      return;
    }

    const nextForm: SiteContent = {
      ...form,
      customProjects: nextCustom,
    };
    setForm(nextForm);
    setEditingCustom(null);
    setSubTab('custom');
    await persistSiteContent(
      nextForm,
      isNewCustom
        ? `Added "${cleaned.name}" and published live.`
        : `Updated "${cleaned.name}" and published live.`
    );
  };

  const toggleCustomVisibility = async (projId: string) => {
    const nextCustom = (form.customProjects || []).map((p) =>
      p.id === projId ? { ...p, hidden: !p.hidden } : p
    );
    const nextForm: SiteContent = { ...form, customProjects: nextCustom };
    setForm(nextForm);
    await persistSiteContent(nextForm, 'Project visibility updated on Home Page.');
  };

  const deleteCustomProject = async (projId: string) => {
    const target = (form.customProjects || []).find((p) => p.id === projId);
    const nextCustom = (form.customProjects || []).filter((p) => p.id !== projId);
    const nextForm: SiteContent = { ...form, customProjects: nextCustom };
    setForm(nextForm);
    setConfirmDeleteId(null);
    await persistSiteContent(nextForm, `Removed "${target?.name || 'project'}" from Home Page.`);
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      {/* Top Action Header */}
      <div className="edr-hero-dark text-white rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-[0_18px_36px_-22px_rgba(14,31,29,0.55)]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E8C675] mb-1">
            Live Home Page CMS · Local Image &amp; Video Upload
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Site Media &amp; Projects
          </h2>
          <p className="text-xs text-[#CFE0DC] mt-1.5 max-w-2xl">
            Upload photos or MP4/WebM walkthrough videos directly from your computer (up to 25 MB), add brand-new projects, or hide any layout from the public Home Page instantly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsNewCustom(true);
              setEditingCustom(emptyCustomProject());
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold edr-btn-gold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add New Project
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/18 border border-white/20 text-white cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="submit"
            disabled={saving || uploadingKey !== null}
            className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
              dirty
                ? 'bg-[#14B88A] hover:bg-[#0D9470] text-[#06211A] shadow-lg ring-2 ring-[#E8C675]/60'
                : 'bg-white text-[#0F2438] hover:bg-[#F1F5F9]'
            }`}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : dirty ? 'Save & Publish Changes' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="edr-surface rounded-2xl p-4">
          <p className="text-[11px] text-[#51615D]">Live on Home Page</p>
          <p className="font-mono-num text-2xl font-bold text-[#0D6B57] mt-1">
            {visibleBuiltInCount + visibleCustomCount}
          </p>
          <p className="text-[11px] text-[#647470] mt-0.5">Visible projects</p>
        </div>
        <div className="edr-surface rounded-2xl p-4">
          <p className="text-[11px] text-[#51615D]">Hidden from Home</p>
          <p className="font-mono-num text-2xl font-bold text-[#A67C23] mt-1">
            {totalHiddenCount}
          </p>
          <p className="text-[11px] text-[#647470] mt-0.5">Paused from visitors</p>
        </div>
        <div className="edr-surface rounded-2xl p-4">
          <p className="text-[11px] text-[#51615D]">Custom Projects</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F2438] mt-1">
            {customList.length}
          </p>
          <p className="text-[11px] text-[#647470] mt-0.5">Up to 20 allowed</p>
        </div>
        <div className="edr-surface rounded-2xl p-4">
          <p className="text-[11px] text-[#51615D]">Unsaved Changes</p>
          <p className={`text-lg font-bold mt-1.5 ${dirty ? 'text-[#B45309]' : 'text-[#0D6B57]'}`}>
            {dirty ? 'Pending Publish' : 'Up to Date'}
          </p>
          <p className="text-[11px] text-[#647470] mt-0.5">Syncs instantly</p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE3EA] pb-3">
        {[
          { id: 'projects', label: `Built-In Layouts (${SHOWCASE_PROJECTS.length})` },
          { id: 'custom', label: `Custom Projects (${customList.length})` },
          { id: 'global', label: 'Hero & Section Media (5)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as 'projects' | 'custom' | 'global')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              subTab === t.id
                ? 'bg-[#0F2438] text-white shadow-sm'
                : 'bg-white border border-[#DCE3EA] text-[#4E5E6E] hover:border-[#0D6B57] hover:text-[#0F2438]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Built-in 6 Showcase Projects */}
      {subTab === 'projects' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {SHOWCASE_PROJECTS.map((proj) => {
            const ov = form.projectOverrides?.[proj.id] || {};
            const isHidden = hiddenSet.has(proj.id) || ov.hidden === true;
            const previewImg = ov.imageUrl?.trim() && isSafeImageUrl(ov.imageUrl) ? ov.imageUrl.trim() : proj.image;
            const hasVideo = Boolean(ov.videoUrl?.trim() && isSafeImageUrl(ov.videoUrl));

            return (
              <div
                key={proj.id}
                className={`edr-surface rounded-2xl p-5 space-y-4 transition-all duration-200 ${
                  isHidden ? 'opacity-75 bg-[#F8FAFC] border-dashed border-[#CBD5E1]' : 'hover:border-[#0D6B57]/45'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="relative group w-28 h-24 rounded-xl overflow-hidden border border-[#DCE3EA] shrink-0 bg-[#0C1C2C]">
                    <MediaPreview
                      src={hasVideo && ov.videoUrl ? ov.videoUrl : previewImg}
                      alt={proj.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    {hasVideo && (
                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-[#F0D284]">
                        <Film className="w-2.5 h-2.5" /> Video
                      </span>
                    )}
                    {isHidden && (
                      <span className="absolute inset-0 bg-[#0F172A]/55 flex items-center justify-center text-[10px] font-bold uppercase tracking-wider text-white">
                        Hidden
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F2438] truncate">
                          {ov.name || proj.name}
                        </p>
                        <p className="text-[11px] text-[#51615D] truncate">{ov.location || proj.location}</p>
                        <p className="text-[11px] font-mono-num text-[#0D6B57] mt-0.5">
                          {ov.pricePerSqFtRange || proj.pricePerSqFtRange}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBuiltInVisibility(proj.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 ${
                          isHidden
                            ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] hover:bg-[#FDE68A]'
                            : 'bg-[#E9F4F1] text-[#0D6B57] border-[#0D6B57]/25 hover:bg-[#D1EBE4]'
                        }`}
                        title={isHidden ? 'Click to show on Home Page' : 'Click to hide from Home Page'}
                      >
                        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {isHidden ? 'Hidden' : 'Visible'}
                      </button>
                    </div>

                    {/* Local Image & Video Upload Buttons */}
                    <div className="flex flex-wrap gap-2 mt-3">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0F2438] hover:bg-[#163653] text-white cursor-pointer transition-colors">
                        {uploadingKey === `${proj.id}_img` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3 h-3 text-[#E8C675]" />
                        )}
                        Upload Image
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(`${proj.id}_img`, file, 'image', (url) =>
                              updateOverride(proj.id, { imageUrl: url })
                            );
                          }}
                        />
                      </label>

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white cursor-pointer transition-colors">
                        {uploadingKey === `${proj.id}_vid` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Film className="w-3 h-3 text-[#F0D284]" />
                        )}
                        Upload Video
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(`${proj.id}_vid`, file, 'video', (url) =>
                              updateOverride(proj.id, { videoUrl: url })
                            );
                          }}
                        />
                      </label>

                      {hasVideo && (
                        <button
                          type="button"
                          onClick={() => updateOverride(proj.id, { videoUrl: '' })}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-[#B91C1C] bg-[#FEE2E2]/70 hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          <X className="w-3 h-3" /> Clear Video
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Editable Project Details */}
                <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E6ECE9]">
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Image URL</label>
                    <input
                      type="text"
                      value={ov.imageUrl || ''}
                      placeholder="Upload above or paste URL"
                      onChange={(e) => updateOverride(proj.id, { imageUrl: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Walkthrough Video URL</label>
                    <input
                      type="text"
                      value={ov.videoUrl || ''}
                      placeholder="Optional MP4 / WebM URL"
                      onChange={(e) => updateOverride(proj.id, { videoUrl: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Display Name</label>
                    <input
                      type="text"
                      value={ov.name || ''}
                      placeholder={proj.name}
                      onChange={(e) => updateOverride(proj.id, { name: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Status Tag</label>
                    <input
                      type="text"
                      value={ov.statusTag || ''}
                      placeholder={proj.statusTag}
                      onChange={(e) => updateOverride(proj.id, { statusTag: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Location</label>
                    <input
                      type="text"
                      value={ov.location || ''}
                      placeholder={proj.location}
                      onChange={(e) => updateOverride(proj.id, { location: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Guide Rate / sq.ft</label>
                    <input
                      type="text"
                      value={ov.pricePerSqFtRange || ''}
                      placeholder={proj.pricePerSqFtRange}
                      onChange={(e) => updateOverride(proj.id, { pricePerSqFtRange: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5754] mb-0.5">Short Description</label>
                    <textarea
                      rows={2}
                      value={ov.description || ''}
                      placeholder={proj.description}
                      onChange={(e) => updateOverride(proj.id, { description: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D4DBD7] rounded-lg bg-white resize-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Custom Added Projects */}
      {subTab === 'custom' && (
        <div className="space-y-4">
          {customList.length === 0 ? (
            <div className="edr-surface rounded-2xl p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#E9F4F1] text-[#0D6B57] flex items-center justify-center mx-auto">
                <Plus className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#0F2438]">No custom projects added yet</h3>
              <p className="text-xs text-[#51615D] max-w-md mx-auto">
                Add new plotted ventures with photos and walkthrough videos straight from your computer. They appear live on the Home Page carousel, grid, and inquiry dropdown.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsNewCustom(true);
                  setEditingCustom(emptyCustomProject());
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold edr-btn-primary cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create First Project
              </button>
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-5">
              {customList.map((proj) => (
                <div
                  key={proj.id}
                  className={`edr-surface rounded-2xl p-4 flex gap-4 items-start transition-all ${
                    proj.hidden ? 'opacity-75 bg-[#F8FAFC] border-dashed border-[#CBD5E1]' : 'hover:border-[#0D6B57]/45'
                  }`}
                >
                  <div className="relative group w-28 h-24 rounded-xl overflow-hidden border border-[#DCE3EA] shrink-0 bg-[#0C1C2C]">
                    <MediaPreview
                      src={proj.videoUrl?.trim() ? proj.videoUrl : proj.imageUrl}
                      alt={proj.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    {proj.videoUrl?.trim() && (
                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-[#F0D284]">
                        <Film className="w-2.5 h-2.5" /> Video
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F2438] truncate">{proj.name}</p>
                        <p className="text-[11px] text-[#51615D] truncate">{proj.location || 'Location pending'}</p>
                        <p className="text-[11px] font-mono-num text-[#0D6B57]">
                          {proj.approval} · {proj.pricePerSqFtRange || proj.priceRange}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          proj.hidden
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#E9F4F1] text-[#0D6B57]'
                        }`}
                      >
                        {proj.hidden ? 'Hidden' : 'Live'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void toggleCustomVisibility(proj.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#DCE3EA] bg-white hover:border-[#0D6B57] cursor-pointer"
                      >
                        {proj.hidden ? <Eye className="w-3 h-3 text-[#0D6B57]" /> : <EyeOff className="w-3 h-3 text-[#A67C23]" />}
                        {proj.hidden ? 'Show' : 'Hide'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewCustom(false);
                          setEditingCustom({ ...proj });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#DCE3EA] bg-white hover:border-[#0F2438] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>

                      {confirmDeleteId === proj.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void deleteCustomProject(proj.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#B91C1C] text-white cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 rounded-lg text-[11px] text-[#51615D] hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Global Section Media (Hero, Buy/Sell, 3 Lifestyle Cards) */}
      {subTab === 'global' && (
        <div className="edr-surface rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2438]">Hero &amp; Section Media Slots</h3>
              <p className="text-xs text-[#51615D]">
                Upload an image (JPG/PNG/WebP/GIF) or looping video (MP4/WebM/MOV) directly from your computer for any homepage banner.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {GLOBAL_SLOTS.map((slot) => {
              const currentVal = form[slot.key] || '';
              const previewSrc = currentVal.trim() && isSafeImageUrl(currentVal) ? currentVal.trim() : slot.fallback;
              const isUploading = uploadingKey === slot.key;

              return (
                <div key={slot.key} className="flex gap-3.5 p-4 rounded-xl border border-[#DCE3EA] bg-[#FAFBFB]">
                  <div className="relative group w-28 h-24 rounded-xl overflow-hidden border border-[#DCE5E1] shrink-0 bg-[#0C1C2C]">
                    <MediaPreview
                      src={previewSrc}
                      alt={slot.label}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    {isVideoUrl(previewSrc) && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-[#F0D284]">
                        Video
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div>
                      <label className="block text-xs font-bold text-[#0F2438]">{slot.label}</label>
                      <p className="text-[10px] text-[#647470]">{slot.hint}</p>
                    </div>
                    <input
                      type="text"
                      value={currentVal}
                      placeholder="https://... or upload from computer"
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, [slot.key]: e.target.value }));
                        setDirty(true);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0F2438] hover:bg-[#163653] text-white cursor-pointer">
                        {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3 text-[#E8C675]" />}
                        {isUploading ? 'Uploading...' : 'Upload Image / Video'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleUpload(slot.key, file, 'any', (url) => {
                              setForm((prev) => ({ ...prev, [slot.key]: url }));
                            });
                          }}
                        />
                      </label>
                      {currentVal.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, [slot.key]: '' }));
                            setDirty(true);
                          }}
                          className="text-[11px] text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Use default
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-over Modal for Adding / Editing a Custom Project */}
      {editingCustom && (
        <div
          className="fixed inset-0 z-50 bg-[#071321]/70 backdrop-blur-xs flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={isNewCustom ? 'Add New Project' : 'Edit Project'}
          onClick={() => setEditingCustom(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full overflow-y-auto shadow-2xl border-l border-[#DCE3EA] p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E6ECE9] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0D6B57]">
                  {isNewCustom ? 'Create Live Listing' : 'Modify Listing'}
                </p>
                <h3 className="font-display text-2xl font-bold text-[#0F2438]">
                  {isNewCustom ? 'Add New Project' : editingCustom.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCustom(null)}
                className="p-2 rounded-xl hover:bg-[#F1F5F9] text-[#4E5E6E] cursor-pointer"
                aria-label="Close project editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cover Image & Video Uploader */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl border border-[#DCE3EA] bg-[#FAFBFB] space-y-2.5">
                <p className="text-xs font-bold text-[#0F2438]">Cover Image *</p>
                <div className="relative h-28 rounded-lg overflow-hidden bg-[#0C1C2C] border border-[#DCE3EA]">
                  {editingCustom.imageUrl && isSafeImageUrl(editingCustom.imageUrl) && (
                    <img
                      src={editingCustom.imageUrl}
                      alt="Cover preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0F2438] hover:bg-[#163653] text-white cursor-pointer">
                  {uploadingKey === 'custom_img' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5 text-[#E8C675]" />}
                  Upload from Computer
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleUpload('custom_img', file, 'image', (url) =>
                        setEditingCustom((prev) => (prev ? { ...prev, imageUrl: url } : null))
                      );
                    }}
                  />
                </label>
                <input
                  type="text"
                  value={editingCustom.imageUrl}
                  placeholder="https://... or /uploads/..."
                  onChange={(e) => setEditingCustom({ ...editingCustom, imageUrl: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-[11px] font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                />
              </div>

              <div className="p-3 rounded-xl border border-[#DCE3EA] bg-[#FAFBFB] space-y-2.5">
                <p className="text-xs font-bold text-[#0F2438]">Walkthrough Video (Optional)</p>
                <div className="relative h-28 rounded-lg overflow-hidden bg-[#0C1C2C] border border-[#DCE3EA] flex items-center justify-center">
                  {editingCustom.videoUrl && isSafeImageUrl(editingCustom.videoUrl) ? (
                    <video
                      src={editingCustom.videoUrl}
                      muted
                      loop
                      playsInline
                      controls
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
                      <Film className="w-3.5 h-3.5" /> No video uploaded
                    </span>
                  )}
                </div>
                <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white cursor-pointer">
                  {uploadingKey === 'custom_vid' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5 text-[#F0D284]" />}
                  Upload MP4 / WebM
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleUpload('custom_vid', file, 'video', (url) =>
                        setEditingCustom((prev) => (prev ? { ...prev, videoUrl: url } : null))
                      );
                    }}
                  />
                </label>
                <input
                  type="text"
                  value={editingCustom.videoUrl || ''}
                  placeholder="Optional video URL"
                  onChange={(e) => setEditingCustom({ ...editingCustom, videoUrl: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-[11px] font-mono-num border border-[#D4DBD7] rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0F2438] mb-1">Project Name *</label>
                <input
                  type="text"
                  required
                  value={editingCustom.name}
                  placeholder="e.g. EDR Heritage Valley"
                  onChange={(e) => setEditingCustom({ ...editingCustom, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Location *</label>
                <input
                  type="text"
                  value={editingCustom.location}
                  placeholder="e.g. Tirupathi – Renigunta"
                  onChange={(e) => setEditingCustom({ ...editingCustom, location: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Corridor / Access</label>
                <input
                  type="text"
                  value={editingCustom.corridor}
                  placeholder="e.g. 15 mins to Airport"
                  onChange={(e) => setEditingCustom({ ...editingCustom, corridor: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Approval</label>
                <input
                  type="text"
                  value={editingCustom.approval}
                  placeholder="DTCP & RERA Approved"
                  onChange={(e) => setEditingCustom({ ...editingCustom, approval: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Status Badge</label>
                <input
                  type="text"
                  value={editingCustom.statusTag}
                  placeholder="New Launch"
                  onChange={(e) => setEditingCustom({ ...editingCustom, statusTag: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Total Acres</label>
                <input
                  type="text"
                  value={editingCustom.totalAcres}
                  onChange={(e) => setEditingCustom({ ...editingCustom, totalAcres: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Total Plots</label>
                <input
                  type="text"
                  value={editingCustom.totalPlots}
                  onChange={(e) => setEditingCustom({ ...editingCustom, totalPlots: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Guide Rate / sq.ft</label>
                <input
                  type="text"
                  value={editingCustom.pricePerSqFtRange}
                  onChange={(e) => setEditingCustom({ ...editingCustom, pricePerSqFtRange: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Plot Area Range</label>
                <input
                  type="text"
                  value={editingCustom.areaRange}
                  onChange={(e) => setEditingCustom({ ...editingCustom, areaRange: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Road Widths</label>
                <input
                  type="text"
                  value={editingCustom.roadWidths}
                  onChange={(e) => setEditingCustom({ ...editingCustom, roadWidths: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Possession</label>
                <input
                  type="text"
                  value={editingCustom.possession}
                  onChange={(e) => setEditingCustom({ ...editingCustom, possession: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">3D Masterplan Template</label>
                <select
                  value={editingCustom.map3DKey || 'emerald_enclave'}
                  onChange={(e) =>
                    setEditingCustom({
                      ...editingCustom,
                      map3DKey: e.target.value as ProjectKey,
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl bg-white"
                >
                  {MAP_3D_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4E5E6E] mb-1">Project Description</label>
                <textarea
                  rows={3}
                  value={editingCustom.description}
                  placeholder="Highlights, road widths, amenities, and proximity to highways/airports..."
                  onChange={(e) => setEditingCustom({ ...editingCustom, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D4DBD7] rounded-xl resize-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F8FAFC] border border-[#DCE3EA] cursor-pointer text-xs font-medium text-[#0F2438]">
              <input
                type="checkbox"
                checked={!editingCustom.hidden}
                onChange={(e) => setEditingCustom({ ...editingCustom, hidden: !e.target.checked })}
                className="w-4 h-4 accent-[#0D6B57]"
              />
              Show this project immediately on the public Home Page
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#E6ECE9]">
              <button
                type="button"
                onClick={() => setEditingCustom(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-medium border border-[#DCE3EA] text-[#4E5E6E] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || uploadingKey !== null}
                onClick={(e) => void handleSaveCustomModal(e)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold edr-btn-primary cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {isNewCustom ? 'Publish Project' : 'Save Project Updates'}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
