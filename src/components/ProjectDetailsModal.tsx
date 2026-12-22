import { ArrowRight, Check, Layers, MapPin, X } from 'lucide-react';
import {
  PROJECT_BLUEPRINT,
  type BrochureProject,
  type ProjectKey,
  type ShowcaseProject,
} from '../lib/catalog';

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
  return (
    <div
      className="fixed inset-0 z-50 bg-[#071321]/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${project.name} details`}
    >
      <div className="bg-white border border-[#DCE3EA] rounded-2xl max-w-4xl w-full my-8 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="relative h-64 sm:h-72 bg-[#0C1C2C] overflow-hidden">
          <img
            src={project.image}
            alt={project.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover edr-kenburns"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1826] via-[#0F2438]/45 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="absolute top-4 right-4 p-2 rounded-xl bg-[#0B1826]/70 hover:bg-[#0B1826] text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <p className="text-xs text-[#E4C27A] mb-1.5">
              {project.approval} · {project.totalAcres} · {project.totalPlots}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
              {project.name}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#D5E0DD] mt-2">
              <MapPin className="w-3.5 h-3.5 text-[#E4C27A]" />
              {project.location} · {project.corridor}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-8">
          {/* Key specs grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="rounded-xl p-4 bg-[#F4F6F5]">
              <p className="text-[11px] text-[#51615D]">Price per Sq.Ft</p>
              <p className="font-mono-num text-sm font-semibold text-[#0F1D1B] mt-1">{project.pricePerSqFtRange}</p>
            </div>
            <div className="rounded-xl p-4 bg-[#F4F6F5]">
              <p className="text-[11px] text-[#51615D]">Plot Area Range</p>
              <p className="font-mono-num text-sm font-semibold text-[#0F1D1B] mt-1">{project.areaRange}</p>
            </div>
            <div className="rounded-xl p-4 bg-[#F4F6F5]">
              <p className="text-[11px] text-[#51615D]">Road Infrastructure</p>
              <p className="text-sm font-semibold text-[#0F1D1B] mt-1">{project.roadWidths}</p>
            </div>
            <div className="rounded-xl p-4 bg-[#F4F6F5]">
              <p className="text-[11px] text-[#51615D]">Possession</p>
              <p className="text-sm font-semibold text-[#0D6B57] mt-1">{project.possession}</p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-xl font-semibold text-[#111C1A] mb-2">
              Project Overview
            </h3>
            <p className="text-sm text-[#495754] leading-relaxed">{project.fullSummary}</p>
          </div>

          {/* Dedicated 3D Brochure Layout Blueprint Preview */}
          <div className="rounded-2xl bg-gradient-to-r from-[#0F2438] via-[#132B42] to-[#0D4F41] text-white p-5 sm:p-6 border border-[#C9A24B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E8C675]">
                <Layers className="w-3.5 h-3.5" />
                Dedicated 3D Masterplan Brochure
              </p>
              <p className="text-sm font-semibold text-white">
                {blueprint.totalPlots} Numbered Plots · 4 Zones ({blueprint.blockNames.join(', ')})
              </p>
              <p className="text-xs text-[#A7BDB7]">
                {blueprint.highwayLabel} · Centerpiece: {blueprint.centerpieceLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onExplore3D(projectKey);
              }}
              className="px-5 py-3 rounded-xl text-xs font-semibold edr-btn-gold edr-btn-shimmer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Launch 3D View ({blueprint.totalPlots})
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-7">
              <h3 className="font-display text-xl font-semibold text-[#111C1A] mb-4">
                Infrastructure &amp; Amenities
              </h3>
              <ul className="space-y-2.5 text-sm text-[#495754]">
                {project.amenities.map((a) => (
                  <li key={a} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#0F5C4D] shrink-0 mt-0.5" />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-5 rounded-2xl edr-hero-dark text-white p-6 space-y-4">
              <p className="text-xs text-[#E8C675] font-semibold">Project Highlights</p>
              <dl className="divide-y divide-white/10 text-sm">
                {project.highlights.map((h) => (
                  <div key={h.label} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#B6C5C1]">{h.label}</dt>
                    <dd className="font-mono-num font-medium text-right">{h.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="pt-2 border-t border-white/15 text-xs text-[#C7D4D1]">
                Limited-time offer: Eligible purchases qualify for 100% monthly cashback (1 cooling + 24 payments) plus a <strong className="text-[#E8C675]">2% referral bonus</strong> open to everyone.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-[#E2E8E5]">
            <button
              type="button"
              onClick={() => {
                onClose();
                onExplore3D(projectKey);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border border-[#0D6B57] text-[#0D6B57] hover:bg-[#E9F4F1] transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              Open {project.name.replace('EDR ', '')} 3D Brochure
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onBookProject();
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold edr-btn-primary cursor-pointer"
            >
              Book a Plot in {project.name.replace('EDR ', '')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
