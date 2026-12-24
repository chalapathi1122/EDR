import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import {
  type ReminderCategory,
  type ReminderChannel,
  type ReminderItem,
  buildEmailUrl,
  buildSmsUrl,
  buildWhatsAppUrl,
  getSentReminderMap,
  markReminderSent,
} from '../lib/notifications';

interface NotificationCenterModalProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  subtitle?: string;
  uid: string;
  items: ReminderItem[];
  embedded?: boolean;
  onSendLog?: (item: ReminderItem, channel: ReminderChannel) => Promise<void> | void;
}

const PRIORITY_CLASS: Record<ReminderItem['priority'], string> = {
  urgent: 'bg-[#FEE2E2] text-[#B91C1C]',
  high: 'bg-[#FEF3C7] text-[#92400E]',
  normal: 'bg-[#DCFCE7] text-[#047857]',
};

const CATEGORY_LABELS: Array<{ id: 'all' | ReminderCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'leads', label: 'Leads' },
  { id: 'referrals', label: 'Referrals' },
  { id: 'milestones', label: 'Milestones' },
];

export function NotificationCenterModal({
  open,
  onClose,
  title = 'Notifications & Reminders',
  subtitle = 'Send one-tap updates via WhatsApp, Email, or SMS using verified live records.',
  uid,
  items,
  embedded = false,
  onSendLog,
}: NotificationCenterModalProps) {
  const [filter, setFilter] = useState<'all' | ReminderCategory>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sentMap, setSentMap] = useState(() => getSentReminderMap(uid));

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  const urgentCount = useMemo(
    () => items.filter((i) => i.priority === 'urgent').length,
    [items]
  );

  if (!open && !embedded) return null;

  const recordSend = (item: ReminderItem, channel: ReminderChannel) => {
    const next = markReminderSent(uid, item.id, channel);
    setSentMap(next);
    void onSendLog?.(item, channel);
  };

  const handleCopy = async (item: ReminderItem) => {
    try {
      await navigator.clipboard.writeText(item.message);
      setCopiedId(item.id);
      recordSend(item, 'copy');
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const body = (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-4 ${
          embedded
            ? 'rounded-t-2xl bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white p-6'
            : 'bg-gradient-to-r from-[#0F2438] via-[#132C44] to-[#0E3F39] text-white p-5 sm:p-6 shrink-0'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-white/12 border border-[#E8C675]/35 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#F0D284]" />
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                {title}
              </h2>
              <p className="text-xs text-[#CBD5E1] mt-0.5">{subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-[#E2E8F0]">
            <span className="font-mono-num">
              <strong className="text-white">{items.length}</strong> active alerts
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              <strong className="text-[#FCA5A5]">{urgentCount}</strong> urgent
            </span>
            <span aria-hidden="true">·</span>
            <span>Channels: WhatsApp · Email · SMS</span>
          </div>
        </div>

        {!embedded && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category filter strip */}
      <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#DCE3EA] flex flex-wrap items-center gap-1.5 shrink-0">
        {CATEGORY_LABELS.map((cat) => {
          const count = cat.id === 'all' ? items.length : items.filter((i) => i.category === cat.id).length;
          if (cat.id !== 'all' && count === 0) return null;
          const active = filter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F2438] text-white'
                  : 'bg-white text-[#475569] border border-[#DCE3EA] hover:border-[#0D6B57]'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* List */}
      <div className={`${embedded ? 'p-5' : 'flex-1 overflow-y-auto p-5'} space-y-3 bg-[#F4F6F8]`}>
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EA] p-10 text-center space-y-2">
            <CheckCircle2 className="w-9 h-9 text-[#0D6B57] mx-auto" />
            <p className="font-display text-base font-bold text-[#0F2438]">You are all caught up</p>
            <p className="text-xs text-[#64748B]">
              No pending reminders or follow-ups in this category right now.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const sent = sentMap[item.id];
            const waUrl = buildWhatsAppUrl(item.recipientPhone, item.message);
            const emailUrl = buildEmailUrl(item.recipientEmail, item.emailSubject, item.message);
            const smsUrl = buildSmsUrl(item.recipientPhone, item.smsMessage);

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-[#DCE3EA] p-4 sm:p-5 space-y-3 hover:border-[#0D6B57]/45 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`font-semibold px-2 py-0.5 rounded-md capitalize ${PRIORITY_CLASS[item.priority]}`}>
                        {item.priority}
                      </span>
                      <span className="text-[#64748B] capitalize">{item.category}</span>
                      {item.dateLabel && (
                        <>
                          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="text-[#64748B] font-mono-num">{item.dateLabel}</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#0F2438]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#4E5E6E]">{item.subtitle}</p>
                  </div>

                  {item.amountLabel && (
                    <span className="font-mono-num text-xs font-bold text-[#0D6B57] bg-[#E9F4F1] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                      {item.amountLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8EEF3]">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => recordSend(item, 'whatsapp')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#25D366] hover:bg-[#1FB858] text-white transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <a
                      href={emailUrl}
                      onClick={() => recordSend(item, 'email')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F2438] hover:bg-[#1C3A57] text-white transition-colors whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email
                    </a>
                    <a
                      href={smsUrl}
                      onClick={() => recordSend(item, 'sms')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0D6B57] hover:bg-[#095243] text-white transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      SMS
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CBD5E1] text-[#0F2438] hover:bg-[#F1F5F9] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0D6B57]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Text
                        </>
                      )}
                    </button>
                  </div>

                  {sent && (
                    <span className="text-[11px] font-medium text-[#047857] whitespace-nowrap">
                      Sent via {sent.channel} · {new Date(sent.sentAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Honest note about delivery */}
      <div className="px-5 py-3 bg-white border-t border-[#DCE3EA] text-[11px] text-[#64748B] shrink-0">
        Messages open pre-filled in your WhatsApp, Email, or SMS app so you can review and send instantly with zero extra messaging charges.
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl overflow-hidden border border-[#CBD5E1] bg-white shadow-sm">
        {body}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#071321]/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col">
        {body}
      </div>
    </div>
  );
}
