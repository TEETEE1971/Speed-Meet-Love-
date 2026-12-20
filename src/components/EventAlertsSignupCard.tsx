import React, { useId, useState } from 'react';
import { Mail, Bell, CheckCircle2, AlertCircle } from 'lucide-react';

interface EventAlertsSignupCardProps {
  source: 'Home' | 'Events';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const EventAlertsSignupCard: React.FC<EventAlertsSignupCardProps> = ({ source }) => {
  const inputId = useId();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    type: 'success' | 'already' | 'error';
    message: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
      setStatus({
        type: 'error',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/email-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, source }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.alreadySubscribed) {
          setStatus({
            type: 'already',
            message: "You're already on the list.",
          });
        } else {
          setStatus({
            type: 'success',
            message: "You're on the list! Watch your inbox before the next event.",
          });
          setEmail('');
        }
      } else {
        setStatus({
          type: 'error',
          message: data.error || 'Please enter a valid email address.',
        });
      }
    } catch {
      setStatus({
        type: 'error',
        message: 'Could not save your email right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="rounded-3xl bg-gradient-to-br from-white via-[#FFF7FA] to-[#F0FDFA] border-2 border-pink-300 p-6 sm:p-8 shadow-lg"
    >
      <div className="max-w-4xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#EC4899] to-[#14B8A6] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Bell className="w-5 h-5" />
            </div>
            <h2
              id={`${inputId}-title`}
              className="text-2xl sm:text-3xl font-black text-[#111827] font-heading tracking-tight"
            >
              Never miss a date night
            </h2>
          </div>

          <p className="text-sm sm:text-base text-[#111827] font-medium leading-relaxed">
            Get a quick email before each Speed Meet Love event — nightly video dates, special events, and free Premium Plus nights. No spam, just date nights.
          </p>
        </div>

        <div className="w-full lg:w-auto lg:min-w-[380px] space-y-2.5">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <label htmlFor={inputId} className="sr-only">
              Email address for event alerts
            </label>
            <div className="relative flex-1">
              <Mail className="w-4 h-4 text-[#BE185D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={inputId}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={e => {
                  setEmail(e.target.value);
                  if (status?.type === 'error') setStatus(null);
                }}
                placeholder="Enter your email address"
                disabled={submitting}
                className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-white border-2 border-rose-200 focus:border-[#BE185D] focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-300 text-sm text-[#111827] font-semibold placeholder:text-slate-500 shadow-xs transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl btn-glossy-red-pink text-white font-black text-sm shadow-md hover:brightness-105 active:scale-95 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
            >
              <span>{submitting ? 'Saving...' : 'Notify me'}</span>
            </button>
          </form>

          {status && (
            <div
              role={status.type === 'error' ? 'alert' : 'status'}
              className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2 ${
                status.type === 'error'
                  ? 'bg-red-50 border-red-300 text-[#991B1B]'
                  : status.type === 'already'
                  ? 'bg-teal-50 border-teal-300 text-[#0F766E]'
                  : 'bg-emerald-50 border-emerald-300 text-[#065F46]'
              }`}
            >
              {status.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
              ) : (
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    status.type === 'already' ? 'text-[#0D9488]' : 'text-[#047857]'
                  }`}
                />
              )}
              <span>{status.message}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
