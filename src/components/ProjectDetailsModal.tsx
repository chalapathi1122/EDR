import { useEffect, useState } from 'react';
import { ArrowRight, Check, Film, Image as ImageIcon, Layers, MapPin, Phone, X } from 'lucide-react';
import {
  PROJECT_BLUEPRINT,
  type BrochureProject,
  type ProjectKey,
  type ShowcaseProject,
} from '../lib/catalog';
import { isSafeImageUrl } from '../lib/types';

interface ProjectDetailsModalProps {
  project: BrochureProject | ShowcaseProject;
  onClose: () => void;
  onExplore3D: (key: ProjectKey) => void;
  onBookProject: () => void;
}

export function ProjectDetailsModal({
  project,
  onClose,
  onExplore3D,
  onBookProject,
}: ProjectDetailsModalProps) {
  const projectKey: ProjectKey = 'map3DKey' in project ? project.map3DKey : project.key;
  const blueprint = PROJECT_BLUEPRINT[projectKey];
  const videoUrl = 'videoUrl' in project && project.videoUrl && isSafeImageUrl(project.videoUrl) ? project.videoUrl : null;
  const [mediaMode, setMediaMode] = useState<'video' | 'image'>(videoUrl ? 'video' : 'image');

  useEffect(() => {
    setMediaMode(videoUrl ? 'video' : 'image');
  }, [project, videoUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusTag = 'statusTag' in project ? project.statusTag : project.approval;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071321]/70 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${project.name} details`}
      onClick={onClose}
    >
      <div
        className="relative bg-white border-l border-[#DCE3EA] w-full max-w-2xl h-full overflow-y-auto shadow-[0_0_60px_-10px_rgba(7,19,33,0.65)] animate-[edr-slide-in-right_240ms_cubic-bezier(0.16,1,0.3,1)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Media Header with Hover Zoom / Video Walkthrough */}
        <div className="group relative h-72 sm:h-80 bg-[#0C1C2C] overflow-hidden">
          {mediaMode === 'video' && videoUrl ? (
            <video
              src={videoUrl}
              poster={project.image}
              controls
              muted
              playsInline
              autoPlay
              loop
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={project.image}
              alt={project.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
            />
          )}

          {mediaMode === 'image' && (
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1826]/95 via-[#0F2438]/35 to-transparent pointer-events-none" />
          )}

          {/* Top Bar Controls */}
          <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2 z-10">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-[#E8C675]/45 text-[11px] font-semibold text-[#F0D284]">
                {statusTag}
              </span>
              {videoUrl && (
                <div className="inline-flex rounded-full bg-black/55 backdrop-blur-md border border-white/20 p-0.5">
                  <button
                    type="button"
                    onClick={() => setMediaMode('video')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                      mediaMode === 'video' ? 'bg-[#E8C675] text-[#0B1826]' : 'text-white/85 hover:text-white'
                    }`}
                  >
                    <Film className="w-3 h-3" /> Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode('image')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                      mediaMode === 'image' ? 'bg-white text-[#0B1826]' : 'text-white/85 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" /> Photo
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="p-2 rounded-xl bg-[#0B1826]/75 hover:bg-[#0B1826] border border-white/20 text-white transition-transform duration-150 hover:scale-105 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {mediaMode === 'image' && (
            <div className="absolute bottom-5 left-6 right-6 text-white pointer-events-none">
              <p className="text-xs text-[#E4C27A] mb-1">
                {project.approval} · {project.totalAcres} · {project.totalPlots}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                {project.name}
              </h2>
              <p className="inline-flex items-center gap-1.5 text-xs text-[#D5E0DD] mt-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#E4C27A] shrink-0" />
                {project.location}
                {project.corridor ? ` · ${project.corridor}` : ''}
              </p>
            </div>
          )}
        </div>

        {/* Title bar when video is active (keeps video controls unobscured) */}
        {mediaMode === 'video' && (
          <div className="px-6 pt-5 pb-3 border-b border-[#E6ECE9] bg-[#F8FAFC]">
            <p className="text-[11px] font-semibold text-[#0D6B57] uppercase tracking-wider mb-0.5">
              {project.approval} · {project.totalAcres} · {project.totalPlots}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2438]">
              {project.name}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#51615D] mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
              {project.location}
              {project.corridor ? ` · ${project.corridor}` : ''}
            </p>
          </div>
        )}

        <div className="p-6 space-y-6">
          {/* Key specs grid with subtle hover zoom */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Guide Price / Sq.Ft', value: project.pricePerSqFtRange || 'On request', accent: 'text-[#0F2438]' },
              { label: 'Plot Area Range', value: project.areaRange || '150 – 400 Sq.Yds', accent: 'text-[#0F2438]' },
              { label: 'Road Infrastructure', value: project.roadWidths || '40 ft & 60 ft Roads', accent: 'text-[#0F2438]' },
              { label: 'Possession', value: project.possession || 'Immediate Registration', accent: 'text-[#0D6B57]' },
            ].map((spec) => (
              <div
                key={spec.label}
                className="rounded-xl p-3.5 bg-[#F4F6F8] border border-[#E2E8EE] transition-transform duration-200 hover:scale-[1.02] hover:border-[#C9A24B]/50"
              >
                <p className="text-[11px] text-[#51615D]">{spec.label}</p>
                <p className={`text-sm font-semibold mt-0.5 font-mono-num ${spec.accent}`}>{spec.value}</p>
              </div>
            ))}
          </div>

          <div>
            <h3 className="font-display text-lg font-bold text-[#0F2438] mb-2">
              Project Overview
            </h3>
            <p className="text-sm text-[#495754] leading-relaxed">{project.fullSummary || project.description}</p>
          </div>

          {/* 3D Masterplan Launcher */}
          <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D4F41] text-white p-5 border border-[#C9A24B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E8C675]">
                <Layers className="w-3.5 h-3.5" />
                Interactive 3D Layout
              </p>
              <p className="text-sm font-semibold text-white">
                {blueprint.totalPlots} Numbered Plots · {blueprint.blockNames.join(', ')}
              </p>
              <p className="text-xs text-[#A7BDB7]">{blueprint.highwayLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onExplore3D(projectKey);
              }}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold edr-btn-gold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Open 3D View
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Highlights */}
          {project.highlights.length > 0 && (
            <div className="rounded-2xl edr-hero-dark text-white p-5 space-y-3">
              <p className="text-xs text-[#E8C675] font-semibold">Project Highlights</p>
              <dl className="divide-y divide-white/10 text-xs sm:text-sm">
                {project.highlights.map((h) => (
                  <div key={h.label} className="py-2 flex justify-between gap-4">
                    <dt className="text-[#B6C5C1]">{h.label}</dt>
                    <dd className="font-mono-num font-medium text-right">{h.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="pt-2 border-t border-white/15 text-[11px] text-[#C7D4D1]">
                Eligible bookings qualify for the limited-time 100% monthly cashback plan (1 cooling + 24 payments) plus a <strong className="text-[#E8C675]">2% direct referral bonus</strong>.
              </p>
            </div>
          )}

          {/* Amenities */}
          {project.amenities.length > 0 && (
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F2438] mb-3">
                Infrastructure &amp; Amenities
              </h3>
              <ul className="grid sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-[#495754]">
                {project.amenities.map((a) => (
                  <li key={a} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#0D6B57] shrink-0 mt-0.5" />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Sticky Footer Actions */}
          <div className="sticky bottom-0 -mx-6 px-6 py-4 bg-white/95 backdrop-blur-md border-t border-[#DCE3EA] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <a
                href="tel:+919160232405"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-[#DCE3EA] text-[#0F2438] hover:border-[#0D6B57] transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#0D6B57]" /> Call Desk
              </a>
              <a
                href={`https://wa.me/919160232405?text=${encodeURIComponent(`Hello EDR GROUPS, I would like details and a site visit for ${project.name}.`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-[#25D366] hover:bg-[#1EB858] text-white transition-colors"
              >
                WhatsApp
              </a>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onBookProject();
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold edr-btn-primary cursor-pointer"
            >
              Book / Inquire Now
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
