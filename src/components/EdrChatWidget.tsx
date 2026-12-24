import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Phone, RotateCcw, Send, Sparkles, X } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Welcome to EDR GROUPS PVT LTD. Ask me about our 6 approved layouts (including our 200-plot Crestwood Greens community), Available/Reserved/Sold plot maps, the 1+24 month 100% return plan, or referral rewards.',
};

const QUICK_PROMPTS = [
  'Tell me about the 200-plot Crestwood Greens layout',
  'Which projects are available in Tirupathi?',
  'How does the 1+24 month 100% return work?',
  'How do Corner & Cross plot measurements work?',
];

export function EdrChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [open, messages.length, sending]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages.filter((m) => !m.error && m.id !== 'welcome'), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: data.error || 'Unable to get a response right now. Please try again shortly.',
            error: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || '',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Network error while reaching the assistant. Please check your connection or call +91 91602 32405.',
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label="EDR AI Property Assistant"
          className="fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[calc(100vh-7rem)] rounded-3xl bg-white border border-[#D4DEE6] shadow-[0_28px_70px_-20px_rgba(7,19,33,0.45)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#071321] via-[#0F2438] to-[#0B3B35] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#C9A24B]/20 border border-[#E8C675]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#F0D284]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">EDR Property Assistant</p>
                <p className="text-[11px] text-[#CFE0DC] truncate">Plots · 5-Level Unilevel · Legal Docs</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="Reset conversation"
                aria-label="Reset conversation"
                onClick={() => setMessages([WELCOME_MESSAGE])}
                className="p-2 rounded-xl text-[#CFE0DC] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Close chat"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl text-[#CFE0DC] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#F6F8FA]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                    msg.role === 'user'
                      ? 'bg-[#0B1726] text-white rounded-br-md'
                      : msg.error
                      ? 'bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] rounded-bl-md'
                      : 'bg-white text-[#111C1A] border border-[#E2E8E5] shadow-[0_2px_6px_rgba(11,23,38,0.04)] rounded-bl-md'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="pt-2 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#51615D] px-1">
                  Quick Questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="text-left text-[11px] font-medium px-3 py-1.5 rounded-xl bg-white border border-[#DCE5E1] text-[#0F2438] hover:border-[#0D6B57] hover:bg-[#E9F4F1]/60 transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white border border-[#E2E8E5] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D6B57] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D6B57] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D6B57] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Direct Support Strip */}
          <div className="px-4 py-2 bg-white border-t border-[#EDF2F0] flex items-center justify-between text-[11px] text-[#51615D] shrink-0">
            <span>Prefer speaking with our desk?</span>
            <a
              href="tel:+919160232405"
              className="inline-flex items-center gap-1 font-semibold text-[#0D6B57] hover:underline"
            >
              <Phone className="w-3 h-3" /> +91 91602 32405
            </a>
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-white border-t border-[#E2E8E5] flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about plots, payouts, or referrals..."
              maxLength={600}
              disabled={sending}
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-[#F4F6F8] border border-[#DCE5E1] focus:border-[#0D6B57] focus:bg-white focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="w-10 h-10 rounded-xl bg-[#0D6B57] hover:bg-[#095343] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close EDR AI Assistant' : 'Open EDR AI Assistant'}
        className="fixed bottom-4 right-4 sm:right-6 z-50 inline-flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-full bg-gradient-to-r from-[#071321] via-[#0F2438] to-[#0D6B57] text-white border border-[#E8C675]/45 shadow-[0_14px_34px_-10px_rgba(7,19,33,0.6)] hover:shadow-[0_18px_40px_-10px_rgba(13,107,87,0.6)] hover:-translate-y-0.5 transition-all cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#C9A24B]/25 border border-[#E8C675]/50 flex items-center justify-center">
          {open ? (
            <MessageCircle className="w-4 h-4 text-[#F0D284]" />
          ) : (
            <Bot className="w-4 h-4 text-[#F0D284]" />
          )}
        </span>
        <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
          {open ? 'Hide Assistant' : 'Ask EDR AI'}
        </span>
      </button>
    </>
  );
}
