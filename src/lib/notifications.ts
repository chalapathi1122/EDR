import { computeAgentMilestoneProgress } from './agentRewards';
import { formatDateLabel, formatINR, formatINRCompact } from './finance';
import type {
  CommissionRecord,
  InquiryRecord,
  ProgramSettings,
  Purchase,
  ReferralRewardRecord,
  UserProfile,
} from './types';

export type ReminderChannel = 'whatsapp' | 'email' | 'sms' | 'copy';
export type ReminderCategory = 'approvals' | 'payouts' | 'leads' | 'milestones' | 'referrals';
export type ReminderPriority = 'urgent' | 'high' | 'normal';

export interface ReminderItem {
  id: string;
  category: ReminderCategory;
  priority: ReminderPriority;
  title: string;
  subtitle: string;
  recipientName: string;
  recipientPhone?: string;
  recipientEmail?: string;
  emailSubject: string;
  message: string;
  smsMessage: string;
  amountLabel?: string;
  dateLabel?: string;
}

export interface SentReminderMeta {
  channel: ReminderChannel;
  sentAtIso: string;
}

const DEFAULT_COUNTRY_CODE = '91';

/** Converts phone string into digits-only format suitable for wa.me links. */
export function normalizePhoneForWa(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `${DEFAULT_COUNTRY_CODE}${digits}`;
  return digits;
}

/** Converts phone string into tel/sms friendly format. */
export function normalizePhoneForSms(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+${DEFAULT_COUNTRY_CODE}${digits}`;
  return raw.trim().startsWith('+') ? `+${digits}` : `+${digits}`;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const digits = normalizePhoneForWa(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildEmailUrl(email: string | undefined, subject: string, body: string): string {
  const to = (email || '').trim();
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildSmsUrl(phone: string | undefined, message: string): string {
  const to = normalizePhoneForSms(phone);
  return `sms:${to}?body=${encodeURIComponent(message)}`;
}

export function buildInviteMessage(params: {
  senderName: string;
  referralCode: string;
  shareUrl: string;
  l1Rate: number;
  isAgent?: boolean;
}): { subject: string; message: string; sms: string } {
  const roleLine = params.isAgent
    ? 'Join my EDR GROUPS PVT LTD Channel Partner network'
    : 'Explore clear-title plots with EDR GROUPS PVT LTD';
  const subject = `${roleLine} — Referral Code ${params.referralCode}`;
  const message =
    `Hello!\n\n` +
    `${params.senderName} invited you to EDR GROUPS PVT LTD (DTCP, HMDA, TUDA & RERA approved layouts across Hyderabad & Tirupathi).\n\n` +
    `Use referral code: ${params.referralCode}\n` +
    `Register here: ${params.shareUrl}\n\n` +
    `• Inspect 740 plots in 3D with exact measurements\n` +
    `• Transparent verified booking & title documentation\n` +
    `• Free family & NRI site visits\n\n` +
    `Advisory Desk: +91 91602 32405`;
  const sms = `EDR GROUPS invite from ${params.senderName}! Code: ${params.referralCode}. Explore 740 approved plots & book a site visit: ${params.shareUrl}`;
  return { subject, message, sms };
}

export function getSentReminderMap(uid: string): Record<string, SentReminderMeta> {
  try {
    const raw = localStorage.getItem(`edr_reminders_sent_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SentReminderMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function markReminderSent(uid: string, id: string, channel: ReminderChannel): Record<string, SentReminderMeta> {
  const current = getSentReminderMap(uid);
  const next: Record<string, SentReminderMeta> = {
    ...current,
    [id]: { channel, sentAtIso: new Date().toISOString() },
  };
  try {
    localStorage.setItem(`edr_reminders_sent_${uid}`, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function buildAdminReminders(params: {
  purchases: Purchase[];
  commissions: CommissionRecord[];
  referrals: ReferralRewardRecord[];
  inquiries: InquiryRecord[];
  users: UserProfile[];
  settings: ProgramSettings;
}): ReminderItem[] {
  const items: ReminderItem[] = [];
  const userById = new Map(params.users.map((u) => [u.uid, u]));

  // 1. Pending purchase approvals
  params.purchases
    .filter((p) => p.status === 'pending')
    .forEach((p) => {
      const cust = userById.get(p.customerUid);
      items.push({
        id: `adm_pur_${p.id}`,
        category: 'approvals',
        priority: 'urgent',
        title: `Pending Approval · ${p.customerName}`,
        subtitle: `${p.projectName} · ${p.plotLabel} · Ref: ${p.paymentReference}`,
        recipientName: p.customerName,
        recipientPhone: cust?.phone,
        recipientEmail: cust?.email,
        emailSubject: `EDR GROUPS Booking Verification — ${p.purchaseCode}`,
        message:
          `Hello ${p.customerName},\n\n` +
          `We received your plot booking request (${p.purchaseCode}) for ${p.projectName} (${p.plotLabel}) of ${formatINR(p.amount)}.\n` +
          `Our finance team is currently verifying payment reference ${p.paymentReference}. Once approved, your ${p.coolingMonths}+${p.payoutMonths}-month schedule will activate immediately.\n\n` +
          `Need help? Reply here or call +91 91602 32405.\n— EDR GROUPS PVT LTD`,
        smsMessage: `EDR GROUPS: Booking ${p.purchaseCode} (${formatINRCompact(p.amount)}) is under verification (Ref ${p.paymentReference}). Call +91 91602 32405 for support.`,
        amountLabel: formatINRCompact(p.amount),
        dateLabel: p.paymentDate || formatDateLabel(p.createdAt),
      });
    });

  // 2. Historical legacy agent commissions requiring audited settlement review
  params.commissions
    .filter((c) => c.status === 'approved')
    .forEach((c) => {
      const ag = userById.get(c.agentUid);
      items.push({
        id: `adm_com_${c.id}`,
        category: 'payouts',
        priority: 'high',
        title: `Historical Archive Settlement · ${c.agentName}`,
        subtitle: `Legacy ${c.commissionCode} (${c.purchaseCode}) — review via maker-checker in Historical Archive`,
        recipientName: c.agentName,
        recipientPhone: ag?.phone,
        recipientEmail: ag?.email,
        emailSubject: `EDR GROUPS Historical Record Review — ${c.commissionCode}`,
        message:
          `Hello ${c.agentName},\n\n` +
          `Your historical commission record (${c.commissionCode}) of ${formatINR(c.commissionAmount)} for ${c.purchaseCode} is preserved in our Historical Archive and queued for separate audited settlement review.\n\n` +
          `Active partner commissions run exclusively under the 5-Level Unilevel Plan.\n— EDR GROUPS PVT LTD`,
        smsMessage: `EDR GROUPS: Historical record ${c.commissionCode} (${formatINR(c.commissionAmount)}) is preserved for separate audited settlement review.`,
        amountLabel: formatINRCompact(c.commissionAmount),
        dateLabel: formatDateLabel(c.createdAt),
      });
    });

  // 3. Historical legacy referral records requiring audited settlement review
  params.referrals
    .filter((r) => r.status === 'approved')
    .forEach((r) => {
      const refUser = userById.get(r.referrerUid);
      items.push({
        id: `adm_ref_${r.id}`,
        category: 'referrals',
        priority: 'high',
        title: `Historical Referral Review · ${r.referrerName}`,
        subtitle: `Archived legacy record (${r.purchaseCode}) — settle only via maker-checker`,
        recipientName: r.referrerName,
        recipientPhone: refUser?.phone,
        recipientEmail: refUser?.email,
        emailSubject: `EDR GROUPS Historical Referral Review — ${r.purchaseCode}`,
        message:
          `Hello ${r.referrerName},\n\n` +
          `Your historical referral record of ${formatINR(r.bonusAmount)} from ${r.purchaseCode} is preserved read-only in our Historical Archive for separate authorized settlement review.\n\n` +
          `Legacy referral percentages are retired for new bookings.\n— EDR GROUPS PVT LTD`,
        smsMessage: `EDR GROUPS: Historical referral record (${formatINR(r.bonusAmount)}) is preserved for authorized settlement review.`,
        amountLabel: formatINRCompact(r.bonusAmount),
        dateLabel: formatDateLabel(r.createdAt),
      });
    });

  // 4. New unassigned / open inquiries
  params.inquiries
    .filter((inq) => inq.status === 'new')
    .slice(0, 12)
    .forEach((inq) => {
      items.push({
        id: `adm_inq_${inq.id}`,
        category: 'leads',
        priority: 'high',
        title: `New Inquiry · ${inq.name}`,
        subtitle: `${inq.preferredProject} · ${inq.investmentRange}`,
        recipientName: inq.name,
        recipientPhone: inq.phone,
        recipientEmail: inq.email,
        emailSubject: `EDR GROUPS Plot Details — ${inq.preferredProject}`,
        message:
          `Hello ${inq.name},\n\n` +
          `Thank you for contacting EDR GROUPS PVT LTD regarding ${inq.preferredProject} (${inq.investmentRange}).\n` +
          `Would you like us to share the 3D brochure, exact plot measurements, or schedule a free family site visit / video tour this week?\n\n` +
          `Call / WhatsApp: +91 91602 32405\n— EDR GROUPS PVT LTD`,
        smsMessage: `Hello ${inq.name}, thanks for inquiring about ${inq.preferredProject} with EDR GROUPS. Call/WA +91 91602 32405 to book a free site visit!`,
        amountLabel: inq.investmentRange,
        dateLabel: formatDateLabel(inq.createdAt),
      });
    });

  // 5. Milestone-ready agent congratulations
  params.users
    .filter((u) => u.role === 'agent')
    .forEach((ag) => {
      const vol = params.purchases
        .filter((p) => p.agentUid === ag.uid && (p.status === 'active' || p.status === 'completed'))
        .reduce((s, p) => s + p.amount, 0);
      const mp = computeAgentMilestoneProgress(vol);
      if (mp.highestUnlocked) {
        items.push({
          id: `adm_ms_${ag.uid}_${mp.highestUnlocked.id}`,
          category: 'milestones',
          priority: 'normal',
          title: `Milestone Achieved · ${ag.fullName}`,
          subtitle: `Unlocked ${mp.highestUnlocked.shortLabel} (${formatINRCompact(vol)} verified sales)`,
          recipientName: ag.fullName,
          recipientPhone: ag.phone,
          recipientEmail: ag.email,
          emailSubject: `Congratulations! You unlocked ${mp.highestUnlocked.title}`,
          message:
            `Hello ${ag.fullName},\n\n` +
            `Huge congratulations from EDR GROUPS PVT LTD! With ${formatINR(vol)} in verified sales, you have qualified for the ${mp.highestUnlocked.title} (${mp.highestUnlocked.rewardHeadline}).\n\n` +
            `Our team will coordinate verification and voucher release after the cooling period clears.\n— EDR GROUPS Management`,
          smsMessage: `Congrats ${ag.fullName}! You unlocked ${mp.highestUnlocked.shortLabel} at EDR GROUPS with ${formatINRCompact(vol)} verified sales!`,
          amountLabel: mp.highestUnlocked.shortLabel,
        });
      }
    });

  return items;
}

export function buildAgentReminders(params: {
  profile: UserProfile;
  purchases: Purchase[];
  commissions: CommissionRecord[];
  referrals: ReferralRewardRecord[];
  leads: InquiryRecord[];
  settings: ProgramSettings;
}): ReminderItem[] {
  const items: ReminderItem[] = [];
  const totalVol = params.purchases
    .filter((p) => p.status === 'active' || p.status === 'completed')
    .reduce((s, p) => s + p.amount, 0);
  const mp = computeAgentMilestoneProgress(totalVol);

  // 1. Next milestone goal reminder
  if (mp.nextMilestone) {
    const status = mp.items.find((i) => i.milestone.id === mp.nextMilestone?.id);
    if (status) {
      items.push({
        id: `ag_ms_${mp.nextMilestone.id}`,
        category: 'milestones',
        priority: status.progressPct >= 60 ? 'urgent' : 'normal',
        title: `Next Offer · ${mp.nextMilestone.shortLabel} (${status.progressPct}%)`,
        subtitle: `${formatINRCompact(status.remainingFreshVolume)} fresh business left to unlock ${mp.nextMilestone.rewardHeadline}`,
        recipientName: 'Your Team / Prospects',
        emailSubject: `Limited Offer — Book Approved Plots with EDR GROUPS`,
        message:
          `Hello!\n\n` +
          `I am working with EDR GROUPS PVT LTD (${params.profile.fullName}, Partner ID: ${params.profile.agentCode || params.profile.referralCode}).\n` +
          `We have 740 approved clear-title plots across Hyderabad & Tirupathi with 3D plot maps and optional 1+24 month return plans.\n` +
          `Use code ${params.profile.referralCode} for a free guided visit!\n\nCall/WA: +91 91602 32405`,
        smsMessage: `EDR GROUPS plots by ${params.profile.fullName}: 740 approved plots, 3D tour & optional 1+24 mo return. Code: ${params.profile.referralCode}.`,
        amountLabel: `${formatINRCompact(status.remainingFreshVolume)} left`,
      });
    }
  }

  // 2. Open leads to follow up
  params.leads
    .filter((l) => l.status === 'new' || l.status === 'contacted')
    .slice(0, 12)
    .forEach((l) => {
      items.push({
        id: `ag_lead_${l.id}`,
        category: 'leads',
        priority: l.status === 'new' ? 'urgent' : 'high',
        title: `Follow Up · ${l.name}`,
        subtitle: `${l.preferredProject} · ${l.investmentRange} (${l.status})`,
        recipientName: l.name,
        recipientPhone: l.phone,
        recipientEmail: l.email,
        emailSubject: `${l.preferredProject} — Plot Brochure & Site Visit`,
        message:
          `Hello ${l.name},\n\n` +
          `This is ${params.profile.fullName} from EDR GROUPS PVT LTD following up on your interest in ${l.preferredProject} (${l.investmentRange}).\n` +
          `I can share the latest plot availability map and arrange a complimentary site visit at your convenience.\n\n` +
          `Partner Code: ${params.profile.agentCode || params.profile.referralCode}`,
        smsMessage: `Hi ${l.name}, ${params.profile.fullName} from EDR GROUPS following up on ${l.preferredProject}. Shall we arrange a free site visit?`,
        amountLabel: l.investmentRange,
        dateLabel: formatDateLabel(l.createdAt),
      });
    });

  // 3. Approved commissions notification
  params.commissions
    .filter((c) => c.status === 'approved')
    .forEach((c) => {
      items.push({
        id: `ag_com_${c.id}`,
        category: 'payouts',
        priority: 'high',
        title: `Commission Approved · ${formatINR(c.commissionAmount)}`,
        subtitle: `${c.commissionCode} · ${c.customerName} (${c.plotLabel})`,
        recipientName: 'EDR Accounts Desk',
        recipientPhone: params.settings.supportPhone || '+919160232405',
        recipientEmail: params.settings.supportEmail,
        emailSubject: `Commission Payout Follow-up — ${c.commissionCode}`,
        message:
          `Hello EDR Accounts Desk,\n\n` +
          `Following up on my approved commission ${c.commissionCode} (${formatINR(c.commissionAmount)}) for ${c.customerName} (${c.purchaseCode}).\nAgent ID: ${params.profile.agentCode || params.profile.referralCode}.`,
        smsMessage: `EDR Accounts: Commission ${c.commissionCode} (${formatINRCompact(c.commissionAmount)}) follow-up from ${params.profile.fullName}.`,
        amountLabel: formatINRCompact(c.commissionAmount),
      });
    });

  // 4. Referral bonuses earned
  params.referrals
    .filter((r) => r.status === 'approved' || r.status === 'paid')
    .slice(0, 8)
    .forEach((r) => {
      items.push({
        id: `ag_ref_${r.id}`,
        category: 'referrals',
        priority: 'normal',
        title: `L${r.level} Network Bonus · ${formatINR(r.bonusAmount)}`,
        subtitle: `From ${r.referredName} (${r.status}) · ${r.purchaseCode}`,
        recipientName: r.referredName,
        emailSubject: `Thank you from ${params.profile.fullName} — EDR GROUPS`,
        message:
          `Hello ${r.referredName},\n\nThank you for booking ${r.purchaseCode} with EDR GROUPS PVT LTD. Let me know anytime you want updates on your payout schedule or site progress!\n— ${params.profile.fullName}`,
        smsMessage: `Thank you ${r.referredName} for booking with EDR GROUPS! Reach out anytime for updates. — ${params.profile.fullName}`,
        amountLabel: formatINRCompact(r.bonusAmount),
      });
    });

  return items;
}

export function buildCustomerReminders(params: {
  profile: UserProfile;
  purchases: Purchase[];
  referrals: ReferralRewardRecord[];
  settings: ProgramSettings;
}): ReminderItem[] {
  const items: ReminderItem[] = [];
  const supportPhone = params.settings.supportPhone || '+919160232405';
  const supportEmail = params.settings.supportEmail;

  // 1. Pending bookings
  params.purchases
    .filter((p) => p.status === 'pending')
    .forEach((p) => {
      items.push({
        id: `cu_pend_${p.id}`,
        category: 'approvals',
        priority: 'urgent',
        title: `Verification Pending · ${p.plotLabel}`,
        subtitle: `${p.purchaseCode} · ${formatINR(p.amount)} · Ref: ${p.paymentReference}`,
        recipientName: 'EDR Verification Desk',
        recipientPhone: supportPhone,
        recipientEmail: supportEmail,
        emailSubject: `Booking Verification Check — ${p.purchaseCode}`,
        message:
          `Hello EDR GROUPS Desk,\n\nI submitted plot booking ${p.purchaseCode} for ${p.projectName} (${p.plotLabel}) of ${formatINR(p.amount)} with reference ${p.paymentReference}. Could you confirm approval status?\n— ${params.profile.fullName}`,
        smsMessage: `EDR GROUPS: Please confirm verification for booking ${p.purchaseCode} (Ref ${p.paymentReference}). — ${params.profile.fullName}`,
        amountLabel: formatINRCompact(p.amount),
      });
    });

  // 2. Active purchase payout tracker
  params.purchases
    .filter((p) => p.status === 'active')
    .forEach((p) => {
      items.push({
        id: `cu_act_${p.id}`,
        category: 'payouts',
        priority: 'normal',
        title: `Active Payout Plan · ${p.monthsPaid}/${p.payoutMonths} Paid`,
        subtitle: `${p.projectName} · ${p.plotLabel} · ${formatINR(p.monthlyPayout)}/mo`,
        recipientName: 'EDR Payout Desk',
        recipientPhone: supportPhone,
        recipientEmail: supportEmail,
        emailSubject: `Monthly Payout Inquiry — ${p.purchaseCode}`,
        message:
          `Hello EDR GROUPS Desk,\n\nChecking on my next monthly return payout for ${p.purchaseCode} (${p.projectName} · ${p.plotLabel}, ${p.monthsPaid}/${p.payoutMonths} months paid).\n— ${params.profile.fullName}`,
        smsMessage: `EDR GROUPS: Status check on monthly payout for ${p.purchaseCode} (${p.monthsPaid}/${p.payoutMonths} paid). — ${params.profile.fullName}`,
        amountLabel: `${formatINRCompact(p.monthlyPayout)}/mo`,
      });
    });

  // 3. Referral earnings
  params.referrals
    .filter((r) => r.status === 'approved' || r.status === 'paid')
    .slice(0, 6)
    .forEach((r) => {
      items.push({
        id: `cu_ref_${r.id}`,
        category: 'referrals',
        priority: 'normal',
        title: `Referral Reward (${r.status}) · ${formatINR(r.bonusAmount)}`,
        subtitle: `L${r.level} bonus from ${r.referredName} (${r.purchaseCode})`,
        recipientName: 'EDR Support Desk',
        recipientPhone: supportPhone,
        recipientEmail: supportEmail,
        emailSubject: `Referral Reward Query — ${r.purchaseCode}`,
        message: `Hello EDR GROUPS,\n\nChecking status of my L${r.level} referral reward (${formatINR(r.bonusAmount)}) from ${r.referredName} (${r.purchaseCode}).\n— ${params.profile.fullName}`,
        smsMessage: `EDR GROUPS: Query on L${r.level} referral reward ${formatINRCompact(r.bonusAmount)} (${r.purchaseCode}).`,
        amountLabel: formatINRCompact(r.bonusAmount),
      });
    });

  return items;
}
