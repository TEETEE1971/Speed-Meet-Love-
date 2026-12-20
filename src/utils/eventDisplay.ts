import { EventPairing, SpeedEvent } from '../types';
import { EventSeatStatus, normalizeEventPairing } from './eventSeats';

export type EventHeadline = 'Men Meet Women' | 'Men Meet Men' | 'Women Meet Women';

export interface EventCardTheme {
  headline: EventHeadline;
  pairing: EventPairing;
  isLGBTQ: boolean;
  primaryBadgeLabel: string;
  outerFrameClass: string;
  topStripeClass: string;
  badgeClass: string;
  ctaButtonClass: string;
  progressBarClass: string;
  spotsTextClass: string;
  footerBgClass: string;
  dividerClass: string;
}

export function getTodayDateET(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getWeekdayFromEventDate(eventDate?: string, fallbackDay?: string): string {
  if (eventDate && /^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    const [y, m, d] = eventDate.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(utcDate.getTime())) {
      try {
        return new Intl.DateTimeFormat('en-US', {
          weekday: 'long',
          timeZone: 'UTC',
        }).format(utcDate);
      } catch {
        // fall through to fallback
      }
    }
  }
  return fallbackDay || 'Upcoming';
}

export function formatStartTimeEastern(startTime?: string): string {
  if (startTime && /^\d{1,2}:\d{2}$/.test(startTime.trim())) {
    const [hStr, mStr] = startTime.trim().split(':');
    const hour24 = Number(hStr);
    const minute = Number(mStr);
    if (Number.isInteger(hour24) && hour24 >= 0 && hour24 <= 23 && Number.isInteger(minute) && minute >= 0 && minute <= 59) {
      const period = hour24 >= 12 ? 'PM' : 'AM';
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${hour12}:${String(minute).padStart(2, '0')} ${period} Eastern`;
    }
  }
  return '7:00 PM Eastern';
}

export function isEventTonight(evt: SpeedEvent, isLive?: boolean, todayET?: string): boolean {
  if (isLive) return true;
  const today = todayET || getTodayDateET();
  return Boolean(evt.EventDate && evt.EventDate === today);
}

export function sortEventsSoonestFirst(events: SpeedEvent[]): SpeedEvent[] {
  return [...events].sort((a, b) => {
    const dateA = a.EventDate || '9999-12-31';
    const dateB = b.EventDate || '9999-12-31';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const timeA = a.EventStartTime || '19:00';
    const timeB = b.EventStartTime || '19:00';
    return timeA.localeCompare(timeB);
  });
}

export function groupEventsTonightAndComingUp(
  events: SpeedEvent[],
  isEventLiveFn: (evt: SpeedEvent) => boolean
): { tonight: SpeedEvent[]; comingUp: SpeedEvent[] } {
  const todayET = getTodayDateET();
  const tonight: SpeedEvent[] = [];
  const comingUp: SpeedEvent[] = [];

  for (const evt of sortEventsSoonestFirst(events)) {
    if (isEventTonight(evt, isEventLiveFn(evt), todayET)) {
      tonight.push(evt);
    } else {
      comingUp.push(evt);
    }
  }

  return { tonight, comingUp };
}

export function getEventHeadline(evt: SpeedEvent): EventHeadline {
  const pairing = normalizeEventPairing(evt.EventType, evt.Pairing);
  if (pairing === 'Men + Men') return 'Men Meet Men';
  if (pairing === 'Women + Women') return 'Women Meet Women';
  return 'Men Meet Women';
}

export function formatEventFriendlyLine(
  evt: SpeedEvent,
  options: { isLive?: boolean; promoActive?: boolean; todayET?: string } = {}
): string {
  const timeLabel = formatStartTimeEastern(evt.EventStartTime);
  const whenLabel = isEventTonight(evt, options.isLive, options.todayET)
    ? `Tonight · ${timeLabel}`
    : `${getWeekdayFromEventDate(evt.EventDate, evt.DayOfWeek)} · ${timeLabel}`;
  const totalRounds = evt.TotalRounds || 5;
  const datesLabel = `${totalRounds} ${totalRounds === 1 ? 'date' : 'dates'}`;
  const parts = [whenLabel, datesLabel];
  if (options.promoActive) {
    parts.push('Free through Dec 27 — no card needed');
  }
  return parts.join(' · ');
}

export function formatSpotsPlainWords(seatStatus: EventSeatStatus): string {
  const spotsLeft = Math.max(0, seatStatus.totalCapacity - seatStatus.totalRegistered);
  if (seatStatus.isEventFull || spotsLeft <= 0) {
    return 'Full';
  }
  if (seatStatus.totalRegistered === 0) {
    return `${seatStatus.totalCapacity} ${seatStatus.totalCapacity === 1 ? 'spot' : 'spots'} open`;
  }
  return `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`;
}

export function getEventCardTheme(evt: SpeedEvent): EventCardTheme {
  const pairing = normalizeEventPairing(evt.EventType, evt.Pairing);
  const isLGBTQ = evt.EventType === 'LGBTQ+';
  const headline = getEventHeadline(evt);

  if (pairing === 'Men + Men') {
    return {
      headline,
      pairing,
      isLGBTQ,
      primaryBadgeLabel: 'Men Meet Men',
      outerFrameClass:
        'rounded-[26px] p-[3px] bg-gradient-to-br from-blue-600 via-sky-500 to-blue-700 shadow-md hover:shadow-xl transition-all duration-200',
      topStripeClass:
        'h-2 w-full bg-gradient-to-r from-red-500 via-orange-400 via-yellow-400 via-green-500 via-blue-500 to-purple-600',
      badgeClass: 'bg-blue-600 text-white',
      ctaButtonClass:
        'w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-extrabold text-base shadow-md shadow-blue-600/25 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer',
      progressBarClass: 'bg-gradient-to-r from-blue-500 to-blue-700',
      spotsTextClass: 'text-blue-700',
      footerBgClass: 'bg-blue-50/70',
      dividerClass: 'border-blue-100',
    };
  }

  if (pairing === 'Women + Women') {
    return {
      headline,
      pairing,
      isLGBTQ,
      primaryBadgeLabel: 'Women Meet Women',
      outerFrameClass:
        'rounded-[26px] p-[3px] bg-gradient-to-br from-purple-600 via-fuchsia-500 to-pink-500 shadow-md hover:shadow-xl transition-all duration-200',
      topStripeClass:
        'h-2 w-full bg-gradient-to-r from-red-500 via-orange-400 via-yellow-400 via-green-500 via-blue-500 to-purple-600',
      badgeClass: 'bg-gradient-to-r from-purple-600 to-pink-500 text-white',
      ctaButtonClass:
        'w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-500 hover:from-purple-700 hover:to-pink-600 active:scale-[0.98] text-white font-extrabold text-base shadow-md shadow-fuchsia-500/25 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer',
      progressBarClass: 'bg-gradient-to-r from-purple-600 to-pink-500',
      spotsTextClass: 'text-purple-800',
      footerBgClass: 'bg-fuchsia-50/60',
      dividerClass: 'border-fuchsia-100',
    };
  }

  if (isLGBTQ) {
    return {
      headline,
      pairing,
      isLGBTQ: true,
      primaryBadgeLabel: 'LGBTQ+ · Men + Women',
      outerFrameClass:
        'rounded-[26px] p-[3px] bg-gradient-to-r from-red-500 via-amber-400 via-emerald-400 via-blue-500 to-purple-600 shadow-md hover:shadow-xl transition-all duration-200',
      topStripeClass:
        'h-2 w-full bg-gradient-to-r from-red-500 via-orange-400 via-yellow-400 via-green-500 via-blue-500 to-purple-600',
      badgeClass: 'bg-gradient-to-r from-red-600 via-orange-600 via-emerald-600 via-blue-600 to-purple-600 text-white',
      ctaButtonClass:
        'w-full min-h-[54px] py-3.5 px-6 !rounded-2xl btn-glossy-rainbow font-extrabold text-base cursor-pointer flex items-center justify-center gap-2',
      progressBarClass: 'bg-gradient-to-r from-red-500 via-amber-400 via-emerald-500 via-blue-500 to-purple-600',
      spotsTextClass: 'text-purple-900',
      footerBgClass: 'bg-slate-50/90',
      dividerClass: 'border-purple-100',
    };
  }

  return {
    headline,
    pairing,
    isLGBTQ: false,
    primaryBadgeLabel: evt.EventType === 'Straight' ? 'Men + Women' : evt.EventType,
    outerFrameClass:
      'rounded-[26px] p-[3px] bg-gradient-to-br from-[#DC2626] via-[#E11D48] to-[#FF2E93] shadow-md hover:shadow-xl transition-all duration-200',
    topStripeClass: 'h-2 w-full bg-gradient-to-r from-[#DC2626] via-[#E11D48] to-[#FF2E93]',
    badgeClass: 'bg-gradient-to-r from-[#BE185D] to-[#DC2626] text-white',
    ctaButtonClass:
      'w-full min-h-[54px] py-3.5 px-6 !rounded-2xl btn-glossy-red-pink font-extrabold text-base cursor-pointer flex items-center justify-center gap-2',
    progressBarClass: 'bg-gradient-to-r from-[#DC2626] to-[#FF2E93]',
    spotsTextClass: 'text-[#BE185D]',
    footerBgClass: 'bg-[#FFF8FA]',
    dividerClass: 'border-rose-100',
  };
}
