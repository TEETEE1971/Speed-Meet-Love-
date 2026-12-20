import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { SpeedEvent, EventType, EventPairing } from '../types';
import {
  Calendar,
  Clock,
  Users,
  Sparkles,
  Heart,
  Plus,
  Play,
  CheckCircle,
  Lock,
  Flame,
  ShieldCheck,
  Table,
  Crown,
  Check,
  Radio,
  Trash2,
  Pencil,
} from 'lucide-react';
import { EventsTableInspector } from './EventsTableInspector';
import { EventAlertsSignupCard } from './EventAlertsSignupCard';
import { RainbowHeart } from './RainbowHeart';
import { formatEventSeatPairSummary, getEventSeatStatus, normalizeEventPairing } from '../utils/eventSeats';
import {
  formatEventFriendlyLine,
  formatSpotsPlainWords,
  getEventCardTheme,
  groupEventsTonightAndComingUp,
} from '../utils/eventDisplay';

export const EventList: React.FC = () => {
  const {
    events,
    users,
    confirmedLaunchEvents,
    ownerLaunchEvents,
    scheduleLaunchEvent,
    updateLaunchEvent,
    confirmLaunchEvent,
    deleteLaunchEvent,
    waitlistJoined,
    waitlistLoading,
    joinWaitlist,
    leaveWaitlist,
    currentUser,
    registerForEvent,
    leaveEvent,
    setCurrentView,
    setSelectedEventId,
    startEventLive,
    canAccessLiveSpeedDating,
    showNotification,
    isEventLive,
    appMode,
    toggleSimulateLiveEvent,
    simulatedLiveEvents,
    serverTimeFormattedET,
    setAppMode,
    clearLiveSession,
    liveSession,
    setActiveRoundIndex,
    openAuthModal,
    setIsEmailVerificationModalOpen,
    isOwner,
    isFreeDuringLaunch,
    premiumPlusPromoActive,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'cards' | 'table'>('cards');
  const [selectedDayFilter, setSelectedDayFilter] = useState<'All' | 'Friday' | 'Saturday' | 'Sunday'>('All');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [confirmImmediately, setConfirmImmediately] = useState(false);
  const [submittingLaunchEvent, setSubmittingLaunchEvent] = useState(false);
  const [registrationModalData, setRegistrationModalData] = useState<{
    eventName: string;
    day: string;
    date: string;
    time: string;
    eventId: string;
  } | null>(null);

  const isEligibleForSpeedDating = canAccessLiveSpeedDating(currentUser);
  const isDemoOwnerSandbox = isOwner && appMode === 'demonstration';

  const getDefaultLaunchFormData = () => ({
    EventName: 'Speed Meet Love Launch Event',
    DayOfWeek: 'Friday' as 'Friday' | 'Saturday' | 'Sunday',
    EventDate: '2026-12-04',
    EventStartTime: '19:00',
    EventEndTime: '20:15',
    TimeZone: '7:00 PM EST (4:00 PM PST)',
    MenSeats: 5,
    WomenSeats: 5,
    MaxParticipants: 10,
    EventType: 'Straight' as EventType,
    Pairing: 'Men + Women' as EventPairing,
    Description:
      'Inaugural Speed Meet Love video speed dating session. Five-minute one-on-one video rounds, up to 2-minute break, private like or pass, and compatible-partner waiting room.',
    MinAge: '18',
    MaxAge: '99',
    LocationName: 'Virtual Lounge · 7:00 PM EST',
    TotalRounds: 5,
    RoundDurationSeconds: 300,
    BreakDurationSeconds: 120,
  });

  // Form state for founder scheduling or editing a manual launch event
  const [formData, setFormData] = useState(getDefaultLaunchFormData);

  const openCreateModal = () => {
    setEditingEventId(null);
    setFormData(getDefaultLaunchFormData());
    setConfirmImmediately(false);
    setShowCreateModal(true);
  };

  const openEditModal = (evt: SpeedEvent) => {
    const defaultMen =
      typeof evt.MenSeats === 'number' && Number.isFinite(evt.MenSeats)
        ? evt.MenSeats
        : Math.floor((evt.MaxParticipants || 10) / 2);
    const defaultWomen =
      typeof evt.WomenSeats === 'number' && Number.isFinite(evt.WomenSeats)
        ? evt.WomenSeats
        : Math.max(0, (evt.MaxParticipants || 10) - defaultMen);
    setEditingEventId(evt.EventID);
    setFormData({
      EventName: evt.EventName || 'Speed Meet Love Launch Event',
      DayOfWeek: evt.DayOfWeek || 'Friday',
      EventDate: evt.EventDate || '2026-12-04',
      EventStartTime: evt.EventStartTime || '19:00',
      EventEndTime: evt.EventEndTime || '20:15',
      TimeZone: evt.TimeZone || '7:00 PM EST (4:00 PM PST)',
      MenSeats: defaultMen,
      WomenSeats: defaultWomen,
      MaxParticipants: defaultMen + defaultWomen,
      EventType: evt.EventType || 'Straight',
      Pairing: normalizeEventPairing(evt.EventType, evt.Pairing),
      Description: evt.Description || '',
      MinAge: String(typeof evt.MinAge === 'number' && Number.isFinite(evt.MinAge) ? evt.MinAge : 18),
      MaxAge: String(typeof evt.MaxAge === 'number' && Number.isFinite(evt.MaxAge) ? evt.MaxAge : 99),
      LocationName: evt.LocationName || 'Virtual Lounge · 7:00 PM EST',
      TotalRounds: evt.TotalRounds === 1 || evt.TotalRounds === 3 || evt.TotalRounds === 5 ? evt.TotalRounds : 5,
      RoundDurationSeconds: evt.RoundDurationSeconds || 300,
      BreakDurationSeconds: evt.BreakDurationSeconds || 120,
    });
    setConfirmImmediately(Boolean(evt.Confirmed));
    setShowCreateModal(true);
  };

  const closeLaunchModal = () => {
    setShowCreateModal(false);
    setEditingEventId(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!formData.EventName.trim()) {
      showNotification('Please enter an event name', 'info');
      return;
    }

    const menSeats = Math.max(0, Math.floor(Number(formData.MenSeats) || 0));
    const womenSeats = Math.max(0, Math.floor(Number(formData.WomenSeats) || 0));
    if (menSeats + womenSeats < 2) {
      showNotification('Total capacity must be at least 2 seats.', 'info');
      return;
    }

    const parsedMinAge = formData.MinAge.trim() === '' ? NaN : Number(formData.MinAge);
    const parsedMaxAge = formData.MaxAge.trim() === '' ? NaN : Number(formData.MaxAge);
    if (!Number.isFinite(parsedMinAge) || !Number.isFinite(parsedMaxAge)) {
      showNotification('Please enter valid numbers for Minimum Age and Maximum Age.', 'info');
      return;
    }
    const minAge = Math.floor(parsedMinAge);
    const maxAge = Math.floor(parsedMaxAge);
    if (minAge < 18 || maxAge > 99 || minAge > maxAge) {
      showNotification('Age range must be between 18 and 99, with Minimum Age less than or equal to Maximum Age.', 'info');
      return;
    }

    const resolvedPairing = normalizeEventPairing(formData.EventType, formData.Pairing);
    const payload = {
      ...formData,
      Pairing: resolvedPairing,
      MinAge: minAge,
      MaxAge: maxAge,
      MenSeats: menSeats,
      WomenSeats: womenSeats,
      MaxParticipants: menSeats + womenSeats,
      Confirmed: confirmImmediately,
    };

    setSubmittingLaunchEvent(true);
    try {
      const res = editingEventId
        ? await updateLaunchEvent(editingEventId, payload)
        : await scheduleLaunchEvent(payload);
      if (res.success) {
        setShowCreateModal(false);
        setEditingEventId(null);
        setConfirmImmediately(false);
      }
    } finally {
      setSubmittingLaunchEvent(false);
    }
  };

  const handleRegisterSingle = (evt: SpeedEvent, side?: 'A' | 'B') => {
    const res = registerForEvent(evt.EventID, side);
    if (res.success) {
      setRegistrationModalData({
        eventName: evt.EventName,
        day: evt.DayOfWeek,
        date: evt.EventDate,
        time: evt.TimeZone,
        eventId: evt.EventID,
      });
    }
  };

  // In production / member view, show ONLY founder-confirmed manual launch events.
  // In owner Demo Sandbox mode, preserve sandbox event testing.
  const sourceEvents = isDemoOwnerSandbox ? events : confirmedLaunchEvents;
  const filteredEvents = sourceEvents.filter(e => {
    const matchesDay = selectedDayFilter === 'All' || e.DayOfWeek === selectedDayFilter;
    const matchesType = selectedType === 'All' || e.EventType === selectedType;
    return matchesDay && matchesType;
  });

  const { tonight: tonightEvents, comingUp: comingUpEvents } = groupEventsTonightAndComingUp(
    filteredEvents,
    isEventLive
  );

  const renderEventCard = (evt: SpeedEvent) => {
    const isRegistered = Boolean(currentUser && evt.ParticipantsList.includes(currentUser.UserID));
    const seatStatus = getEventSeatStatus(evt, users, currentUser?.Gender);
    const isFull = seatStatus.isEventFull || Boolean(seatStatus.blockReason);
    const fullButtonLabel = seatStatus.isEventFull ? 'Full' : seatStatus.blockReason || 'Full';
    const isLive = isEventLive(evt);
    const isSimulated = simulatedLiveEvents.includes(evt.EventID);
    const theme = getEventCardTheme(evt);
    const friendlyLine = formatEventFriendlyLine(evt, {
      isLive,
      promoActive: premiumPlusPromoActive,
    });
    const spotsLabel = formatSpotsPlainWords(seatStatus);
    const progressPercent =
      seatStatus.totalCapacity > 0
        ? Math.min(100, Math.round((seatStatus.totalRegistered / seatStatus.totalCapacity) * 100))
        : 100;

    return (
      <div
        key={evt.EventID}
        className={`${theme.outerFrameClass} ${isLive ? 'ring-4 ring-red-500/35' : ''}`}
      >
        <div className="rounded-[23px] bg-white flex flex-col justify-between overflow-hidden h-full">
          <div>
            {/* Accent Top Stripe */}
            <div className={theme.topStripeClass} aria-hidden="true" />

            <div className="p-6 sm:p-7 space-y-4">
              {/* Clean Room Badge Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold tracking-wide shadow-xs ${theme.badgeClass}`}
                  >
                    {theme.isLGBTQ ? (
                      <RainbowHeart size={15} />
                    ) : (
                      <Heart className="w-3.5 h-3.5 fill-white text-white" />
                    )}
                    <span>{theme.primaryBadgeLabel}</span>
                  </span>
                  {theme.isLGBTQ && theme.pairing !== 'Men + Women' && (
                    <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1">
                      <span>LGBTQ+</span>
                    </span>
                  )}
                </div>

                {isLive && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-red-600 text-white text-xs font-extrabold tracking-wide animate-pulse">
                    {isSimulated ? 'Live (Demo)' : 'Live Now'}
                  </span>
                )}
              </div>

              {/* Big Plain-Language Headline + Event Title + Friendly Summary Line */}
              <div className="space-y-1.5">
                <h3 className="text-2xl sm:text-[26px] font-extrabold text-[#111827] font-heading tracking-tight leading-tight text-balance">
                  {theme.headline}
                </h3>
                <p className="text-sm font-semibold text-slate-700 leading-snug">
                  {evt.EventName}
                </p>
                <p className="text-sm font-medium text-[#111827] leading-relaxed pt-1">
                  {friendlyLine}
                </p>
              </div>

              {/* Plain-Words Spots Bar */}
              <div className={`space-y-2 pt-3 border-t ${theme.dividerClass}`}>
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      seatStatus.isEventFull ? 'text-[#B91C1C]' : theme.spotsTextClass
                    }`}
                  >
                    {spotsLabel}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    Ages {evt.MinAge ?? 18}–{evt.MaxAge ?? 99}
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      seatStatus.isEventFull ? 'bg-slate-400' : theme.progressBarClass
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Big, Bright, Easy-to-Tap Action Footer */}
          <div className={`p-5 sm:p-6 border-t ${theme.dividerClass} ${theme.footerBgClass} space-y-2.5`}>
            {!isRegistered && seatStatus.isEventFull ? (
              <button
                type="button"
                disabled
                className="w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-slate-200 text-slate-700 border border-slate-300 font-extrabold text-base flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <Lock className="w-4 h-4 text-slate-600" />
                <span>Full</span>
              </button>
            ) : !isEligibleForSpeedDating ? (
              <button
                type="button"
                onClick={() => {
                  if (premiumPlusPromoActive && !currentUser) {
                    openAuthModal('signup');
                  } else if (premiumPlusPromoActive && currentUser && currentUser.EmailVerified !== true) {
                    showNotification('Verify your email to unlock your free Dec 13–27 Premium Plus access.', 'pink');
                    setIsEmailVerificationModalOpen(true);
                  } else {
                    showNotification('Live speed dating requires an active Premium Plus ($14.99/mo) membership.', 'pink');
                    setCurrentView('pricing');
                  }
                }}
                className="w-full min-h-[54px] py-3.5 px-5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-[#78350F] border-2 border-amber-300 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 text-[#B45309] shrink-0" />
                <span>
                  {premiumPlusPromoActive
                    ? currentUser
                      ? 'Verify Email for Free Dec 13–27 Plus'
                      : 'Join & Verify for Free Dec 13–27 Plus'
                    : 'Unlock with Premium Plus'}
                </span>
              </button>
            ) : isRegistered ? (
              <div className="w-full space-y-2.5">
                <div className="flex items-stretch gap-2.5">
                  {isLive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEventId(evt.EventID);
                        startEventLive(evt.EventID);
                      }}
                      className={`flex-1 min-h-[52px] py-3 px-4 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer ${theme.ctaButtonClass}`}
                    >
                      <Play className="w-4 h-4 fill-white shrink-0" />
                      <span>Enter Live Event</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEventId(evt.EventID);
                        setCurrentView('lobby');
                      }}
                      className="flex-1 min-h-[52px] py-3 px-4 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-300 text-[#065F46] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      <span>You’re In · Waiting Room</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => leaveEvent(evt.EventID)}
                    className="min-h-[52px] px-4 py-3 rounded-2xl bg-white hover:bg-rose-50 text-[#BE123C] font-bold text-sm border-2 border-rose-200 cursor-pointer flex items-center justify-center transition-colors"
                    title="Cancel your registration"
                  >
                    Cancel
                  </button>
                </div>

                {isOwner && appMode === 'demonstration' && (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
                    <span className="text-[#111827] font-semibold">Demo Sandbox:</span>
                    <button
                      type="button"
                      onClick={() => toggleSimulateLiveEvent(evt.EventID, !isSimulated)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                        isSimulated
                          ? 'bg-amber-100 text-[#78350F] hover:bg-amber-200'
                          : 'bg-slate-200 text-[#111827] hover:bg-slate-300'
                      }`}
                    >
                      {isSimulated ? 'Stop Demo Start' : 'Simulate 7 PM Start'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full space-y-2">
                {isFull ? (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[54px] py-3.5 px-6 rounded-2xl bg-slate-200 text-slate-700 border border-slate-300 font-extrabold text-base flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>{fullButtonLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRegisterSingle(evt)}
                    className={theme.ctaButtonClass}
                  >
                    {theme.isLGBTQ ? (
                      <RainbowHeart size={20} />
                    ) : (
                      <Heart className="w-5 h-5 fill-white text-white shrink-0" />
                    )}
                    <span>Save My Spot</span>
                  </button>
                )}

                {(evt.EventType === '30 & Older' || evt.MinAge >= 30) &&
                  currentUser &&
                  (!currentUser.Age || currentUser.Age < 30) && (
                    <p className="text-xs text-[#92400E] text-center font-semibold">
                      Requires Age 30+ (Your profile: age {currentUser.Age || 'Not set'})
                    </p>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-white border border-pink-100 p-6 sm:p-10 shadow-xs">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-widest uppercase text-[#BE185D] font-heading">
            <Calendar className="w-4 h-4 text-[#BE185D]" />
            <span>
              {confirmedLaunchEvents.length > 0
                ? `${confirmedLaunchEvents.length} Confirmed Launch Event${confirmedLaunchEvents.length > 1 ? 's' : ''} · 7:00 PM EST`
                : 'First event date coming soon.'}
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold text-[#111827] tracking-tight leading-tight font-heading">
            Fast connections.{' '}
            <span className="bg-gradient-to-r from-[#BE185D] via-[#E11D48] to-[#B91C1C] bg-clip-text text-transparent">
              Real chemistry.
            </span>
          </h1>

          {/* Launch Waiting List / Holiday Promo Announcement */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#FFF8FA] border-2 border-pink-200 space-y-2">
            {premiumPlusPromoActive ? (
              <>
                <p className="text-sm sm:text-base text-[#111827] font-bold leading-relaxed">
                  🎉 <span className="text-[#BE185D]">Premium Plus is FREE for 14 days (December 13–27)</span> — including a live speed-dating event every night at 7:00 PM Eastern (one 5-minute date each night)!
                </p>
                <p className="text-xs text-[#111827] font-medium">
                  Every email-verified member automatically receives full Premium Plus access with no card required. Live video rounds never pair you without a compatible partner.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm sm:text-base text-[#111827] font-bold leading-relaxed">
                  We’re welcoming our first members! Live speed-dating events run at 7:00 PM Eastern, with private matching after every round.
                </p>
                <p className="text-xs text-[#111827] font-medium">
                  Joining the Event Waiting List is completely free. Live 5-minute video rounds never pair you without a compatible partner.
                </p>
              </>
            )}
          </div>

          {serverTimeFormattedET && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-300 text-xs text-[#111827] font-medium">
              <Clock className="w-3.5 h-3.5 text-[#BE185D]" />
              <span>Current Server Time: <strong className="font-mono text-[#111827]">{serverTimeFormattedET}</strong></span>
            </div>
          )}

          {/* Primary Actions: Free Waiting List + Owner Controls + Membership Status */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {waitlistJoined ? (
              <>
                <span className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-[#065F46] font-bold text-sm flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[#047857]" />
                  <span>You’re on the Event Waiting List</span>
                </span>
                <button
                  type="button"
                  disabled={waitlistLoading}
                  onClick={() => leaveWaitlist()}
                  className="min-h-[48px] px-5 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-[#BE123C] border border-rose-300 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {waitlistLoading ? 'Updating...' : 'Leave Waiting List'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={waitlistLoading}
                onClick={() => {
                  if (!currentUser) {
                    openAuthModal('signin');
                    return;
                  }
                  joinWaitlist();
                }}
                className="min-h-[48px] px-6 py-3 rounded-2xl btn-pink-gradient font-bold text-sm flex items-center gap-2 shadow-md shadow-pink-500/20 cursor-pointer disabled:opacity-60"
              >
                <Heart className="w-4 h-4 fill-white text-white" />
                <span>{waitlistLoading ? 'Saving...' : 'Join the Event Waiting List'}</span>
              </button>
            )}

            {isEligibleForSpeedDating ? (
              confirmedLaunchEvents.length > 0 && (
                <button
                  onClick={() => {
                    if (!currentUser) {
                      openAuthModal('signin');
                      return;
                    }
                    const regLive = confirmedLaunchEvents.find(
                      e => e.ParticipantsList.includes(currentUser.UserID) && e.EventStatus === 'Live'
                    );
                    const regUpcoming = confirmedLaunchEvents.find(e => e.ParticipantsList.includes(currentUser.UserID));
                    if (regLive) {
                      setSelectedEventId(regLive.EventID);
                      if (
                        liveSession &&
                        liveSession.eventId === regLive.EventID &&
                        liveSession.lastActive &&
                        Date.now() - liveSession.lastActive < 30 * 60 * 1000
                      ) {
                        setCurrentView('live');
                      } else {
                        setActiveRoundIndex(0);
                        setCurrentView('lobby');
                      }
                    } else if (regUpcoming) {
                      setSelectedEventId(regUpcoming.EventID);
                      setActiveRoundIndex(0);
                      setCurrentView('lobby');
                    } else {
                      const targetEvent = confirmedLaunchEvents[0];
                      setSelectedEventId(targetEvent.EventID);
                      setActiveRoundIndex(0);
                      setCurrentView('lobby');
                    }
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Enter Event Lobby</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (premiumPlusPromoActive && !currentUser) {
                    openAuthModal('signup');
                  } else if (premiumPlusPromoActive && currentUser && currentUser.EmailVerified !== true) {
                    setIsEmailVerificationModalOpen(true);
                  } else {
                    setCurrentView('pricing');
                  }
                }}
                className="min-h-[48px] px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-[#78350F] border border-amber-300 font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Crown className="w-4 h-4 text-[#B45309]" />
                <span>
                  {premiumPlusPromoActive
                    ? currentUser
                      ? 'Verify email for Free Dec 13–27 Premium Plus'
                      : 'Sign up & verify for Free Dec 13–27 Premium Plus'
                    : 'Unlock Events with Premium Plus'}
                </span>
              </button>
            )}

            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#111827] font-bold text-sm transition-colors flex items-center gap-2 cursor-pointer border border-slate-300"
                >
                  <Plus className="w-4 h-4 text-[#BE185D]" />
                  <span>Schedule Launch Event</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentView('owner_waitlist')}
                  className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-[#78350F] text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer border border-amber-300"
                >
                  <Users className="w-4 h-4 text-[#B45309]" />
                  <span>Private Event Waitlist</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'cards' ? 'table' : 'cards')}
                  className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-pink-50 hover:bg-pink-100 text-[#BE185D] text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer border border-pink-200"
                >
                  <Table className="w-4 h-4" />
                  <span>{activeTab === 'cards' ? 'Events Relational Table' : 'Card View'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quick Feature Metric Strip */}
        <div className="mt-8 pt-6 border-t border-pink-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-[#111827] font-semibold">Launch Schedule</div>
            <div className="text-[#111827] font-bold text-sm">
              {confirmedLaunchEvents.length > 0 ? confirmedLaunchEvents[0].EventDate : 'First event date coming soon.'}
            </div>
            <div className="text-[11px] text-[#111827] font-medium">Announced manually when ready</div>
          </div>
          <div>
            <div className="text-[#111827] font-semibold">Video Round Format</div>
            <div className="text-[#BE185D] font-bold text-sm">5 Minutes per 1-on-1 Date</div>
            <div className="text-[11px] text-[#111827] font-medium">Up to 2-Min Break Between Dates</div>
          </div>
          <div>
            <div className="text-[#111827] font-semibold">Compatible Partner Match</div>
            <div className="text-[#111827] font-bold text-sm">Partner Verified First</div>
            <div className="text-[11px] text-[#111827] font-medium">Never enter without a partner</div>
          </div>
          <div>
            <div className="text-[#111827] font-semibold">Membership &amp; Access</div>
            <div className="text-[#B45309] font-bold text-sm flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" />
              {premiumPlusPromoActive
                ? 'Premium Plus Free · Dec 13–27'
                : isFreeDuringLaunch
                ? 'Free During Launch'
                : currentUser?.SubscriptionTier || 'Guest'}
            </div>
            <div className="text-[11px] text-[#111827] font-medium">
              {premiumPlusPromoActive
                ? currentUser
                  ? isEligibleForSpeedDating
                    ? 'Active & Free · Nightly 7 PM ET events unlocked'
                    : 'Verify your email to unlock Free Dec 13–27 Premium Plus'
                  : 'Free for verified members Dec 13–27 · No card required'
                : isFreeDuringLaunch
                ? currentUser
                  ? 'Free live events unlocked · No card required'
                  : 'Join Free to attend · No card required'
                : currentUser
                ? isEligibleForSpeedDating
                  ? 'Existing Plus / Tester Access Active'
                  : waitlistJoined
                  ? 'Free Waiting List Joined'
                  : 'Premium Plus ($14.99/mo)'
                : 'Sign in to join waiting list'}
            </div>
          </div>
        </div>
      </div>

      {/* DEVELOPER 2-PERSON LIVEKIT STAGING TEST (Restricted to Authorized Accounts) */}
      {Boolean(currentUser && ['usr_kristy', 'usr_me', 'usr_01', 'usr_02', 'usr_03'].includes(currentUser.UserID)) && (
        <div className="p-5 rounded-3xl bg-slate-900 border border-pink-500/30 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-pink-500/20 border border-pink-500/30 flex items-center justify-center text-[#FF2E93] shrink-0">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base font-heading text-white">
                  Developer 2-Person LiveKit Staging Test
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold uppercase">
                  Authorized Accounts Only
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                Server-authenticated staging room. Connect two real devices (e.g. Kristy on phone 1 and Marcus on phone 2) to test two-way LiveKit WebRTC video and audio now without waiting for a launch event.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              onClick={() => {
                if (appMode !== 'production') {
                  setAppMode('production');
                }
                clearLiveSession();
                registerForEvent('evt_staging_dev');
                setSelectedEventId('evt_staging_dev');
                setCurrentView('lobby');
                showNotification(
                  'Developer Staging Test initialized! Waiting Room open. Tap "Begin Matchmaking (I\'m Ready)" to connect.',
                  'pink'
                );
              }}
              className="px-5 py-2.5 rounded-xl btn-pink-gradient font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Launch 2-Person Test</span>
            </button>
          </div>
        </div>
      )}

      {/* FOUNDER-ONLY LAUNCH EVENT MANAGER (Drafts & Confirmed Events) */}
      {isOwner && (
        <div className="p-6 rounded-3xl bg-white border-2 border-amber-300 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200 pb-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#92400E] uppercase tracking-wider font-heading">
                <Lock className="w-3.5 h-3.5 text-[#B45309]" />
                <span>Founder-Only Launch Event Control</span>
              </div>
              <h2 className="text-lg font-bold text-[#111827] font-heading mt-0.5">
                Manual Launch Event Schedule ({ownerLaunchEvents.length})
              </h2>
              <p className="text-xs text-[#111827] font-medium mt-0.5">
                Only events marked <strong>Confirmed</strong> are displayed to members. No invitations or notifications are sent automatically.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-xl btn-pink-gradient text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Launch Event</span>
              </button>
            </div>
          </div>

          {ownerLaunchEvents.length === 0 ? (
            <div className="p-5 rounded-2xl bg-amber-50/60 border border-dashed border-amber-300 text-center text-xs text-[#111827] font-medium">
              No manual launch events scheduled yet. Members currently see <strong>“First event date coming soon.”</strong> Review your{' '}
              <button
                type="button"
                onClick={() => setCurrentView('owner_waitlist')}
                className="font-bold text-[#BE185D] underline cursor-pointer"
              >
                Private Event Waitlist
              </button>{' '}
              and click <strong>Schedule Launch Event</strong> when you are ready to set the date.
            </div>
          ) : (
            <div className="space-y-3">
              {ownerLaunchEvents.map(evt => (
                <div
                  key={evt.EventID}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    evt.Confirmed ? 'bg-emerald-50/60 border-emerald-300' : 'bg-slate-50 border-slate-300'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          evt.Confirmed
                            ? 'bg-emerald-100 text-[#065F46] border border-emerald-300'
                            : 'bg-amber-100 text-[#78350F] border border-amber-300'
                        }`}
                      >
                        {evt.Confirmed ? 'Confirmed (Visible to Members)' : 'Draft (Hidden from Members)'}
                      </span>
                      <span className="font-mono text-[11px] text-[#111827] font-semibold">{evt.EventID}</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-[#B91C1C] border border-rose-200 font-bold text-[10px]">
                        {evt.EventType}
                      </span>
                      {evt.EventType === 'LGBTQ+' && (
                        <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200 font-bold text-[10px]">
                          {normalizeEventPairing(evt.EventType, evt.Pairing)}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[#111827]">{evt.EventName}</div>
                    {(() => {
                      const seatInfo = getEventSeatStatus(evt, users, currentUser?.Gender);
                      return (
                        <div className="text-[#111827] font-medium">
                          {evt.DayOfWeek}, {evt.EventDate} · {evt.TimeZone} · Ages {evt.MinAge ?? 18}–{evt.MaxAge ?? 99} · {evt.TotalRounds || 5}{' '}
                          {(evt.TotalRounds || 5) === 1 ? 'Round' : 'Rounds'} ·{' '}
                          {seatInfo.hasGenderSeats
                            ? `${formatEventSeatPairSummary(seatInfo)} (${seatInfo.totalRegistered}/${seatInfo.totalCapacity} total)`
                            : `${seatInfo.totalRegistered}/${seatInfo.totalCapacity} joined`}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(evt)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#111827] border border-slate-300 font-bold text-xs cursor-pointer transition-colors flex items-center gap-1.5"
                      title="Edit launch event"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#BE185D]" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmLaunchEvent(evt.EventID, !evt.Confirmed)}
                      className={`px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                        evt.Confirmed
                          ? 'bg-amber-100 hover:bg-amber-200 text-[#78350F] border border-amber-300'
                          : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                      }`}
                    >
                      {evt.Confirmed ? 'Move to Draft' : 'Confirm Launch Event'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLaunchEvent(evt.EventID)}
                      className="p-2 rounded-xl bg-white hover:bg-red-50 text-[#BE123C] border border-rose-200 cursor-pointer transition-colors"
                      title="Delete launch event"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EVENT ALERTS EMAIL SIGNUP CARD (Above the Event List) */}
      <EventAlertsSignupCard source="Events" />

      {/* FILTER CONTROLS (shown when events exist or in owner table/demo mode) */}
      {(sourceEvents.length > 0 || (isOwner && activeTab === 'table')) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['All', 'Friday', 'Saturday', 'Sunday'] as const).map(day => (
              <button
                key={day}
                onClick={() => setSelectedDayFilter(day)}
                className={`min-h-[44px] px-4 py-2.5 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedDayFilter === day
                    ? 'btn-pink-gradient text-white shadow-xs'
                    : 'bg-white text-[#111827] border border-slate-300 hover:border-pink-300'
                }`}
              >
                {day === 'All' ? 'All Nights' : `${day} 7:00 PM`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {['All', 'Straight', 'LGBTQ+', '30 & Older', 'Age-specific'].map(type => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`min-h-[44px] px-4 py-2.5 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedType === type
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-[#111827] border border-slate-300 hover:border-pink-300'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: TABLE OR CARDS OR "FIRST EVENT DATE COMING SOON." PLACEHOLDER */}
      {isOwner && activeTab === 'table' ? (
        <EventsTableInspector onOpenCreateModal={openCreateModal} />
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-3xl bg-white border-2 border-pink-200 p-8 sm:p-12 text-center space-y-5 shadow-xs">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-pink-50 border border-pink-200 flex items-center justify-center text-[#BE185D]">
            <Calendar className="w-8 h-8" />
          </div>
          <div className="space-y-2 max-w-xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] font-heading">
              First event date coming soon.
            </h2>
            <p className="text-sm text-[#111827] font-medium leading-relaxed">
              We’re welcoming our first members! Our first speed-dating event will be announced once enough compatible singles have joined.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {waitlistJoined ? (
              <>
                <span className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-[#065F46] font-bold text-sm flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[#047857]" />
                  <span>You’re on the Event Waiting List</span>
                </span>
                <button
                  type="button"
                  disabled={waitlistLoading}
                  onClick={() => leaveWaitlist()}
                  className="min-h-[48px] px-5 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-[#BE123C] border border-rose-300 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {waitlistLoading ? 'Updating...' : 'Leave Waiting List'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={waitlistLoading}
                onClick={() => {
                  if (!currentUser) {
                    openAuthModal('signin');
                    return;
                  }
                  joinWaitlist();
                }}
                className="min-h-[48px] px-6 py-3 rounded-2xl btn-pink-gradient font-bold text-sm flex items-center gap-2 shadow-md shadow-pink-500/20 cursor-pointer disabled:opacity-60"
              >
                <Heart className="w-4 h-4 fill-white text-white" />
                <span>{waitlistLoading ? 'Saving...' : 'Join the Event Waiting List'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {tonightEvents.length > 0 && (
            <section aria-labelledby="events-heading-tonight" className="space-y-5">
              <div className="flex items-baseline justify-between gap-3 border-b border-pink-200 pb-2">
                <h2
                  id="events-heading-tonight"
                  className="text-2xl sm:text-3xl font-extrabold text-[#111827] font-heading tracking-tight"
                >
                  Tonight
                </h2>
                <span className="text-sm font-semibold text-slate-600 tabular-nums">
                  {tonightEvents.length} {tonightEvents.length === 1 ? 'event' : 'events'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                {tonightEvents.map(renderEventCard)}
              </div>
            </section>
          )}

          {comingUpEvents.length > 0 && (
            <section aria-labelledby="events-heading-coming-up" className="space-y-5">
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2">
                <h2
                  id="events-heading-coming-up"
                  className="text-2xl sm:text-3xl font-extrabold text-[#111827] font-heading tracking-tight"
                >
                  Coming Up
                </h2>
                <span className="text-sm font-semibold text-slate-600 tabular-nums">
                  {comingUpEvents.length} {comingUpEvents.length === 1 ? 'event' : 'events'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                {comingUpEvents.map(renderEventCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* FOUNDER-ONLY SCHEDULE LAUNCH EVENT MODAL */}
      {isOwner && showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-pink-100 shadow-2xl p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-pink-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-pink-50 border border-pink-200 flex items-center justify-center text-[#BE185D]">
                  <Calendar className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[#111827] font-heading">
                  {editingEventId
                    ? 'Edit Launch Event (Founder Only)'
                    : 'Schedule Manual Launch Event (Founder Only)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeLaunchModal}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-[#111827] font-bold flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#111827] font-semibold mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={formData.EventName}
                  onChange={e => setFormData({ ...formData, EventName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D] focus:ring-1 focus:ring-[#BE185D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Category
                  </label>
                  <select
                    value={formData.EventType}
                    onChange={e => {
                      const nextType = e.target.value as EventType;
                      setFormData({
                        ...formData,
                        EventType: nextType,
                        Pairing: nextType === 'LGBTQ+' ? formData.Pairing : 'Men + Women',
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  >
                    <option value="Straight">Straight</option>
                    <option value="LGBTQ+">LGBTQ+</option>
                    <option value="30 & Older">30 &amp; Older</option>
                    <option value="Age-specific">Age-specific</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Day of the Week
                  </label>
                  <select
                    value={formData.DayOfWeek}
                    onChange={e =>
                      setFormData({ ...formData, DayOfWeek: e.target.value as 'Friday' | 'Saturday' | 'Sunday' })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  >
                    <option value="Friday">Friday (7:00 PM EST)</option>
                    <option value="Saturday">Saturday (7:00 PM EST)</option>
                    <option value="Sunday">Sunday (7:00 PM EST)</option>
                  </select>
                </div>
              </div>

              {formData.EventType === 'LGBTQ+' && (
                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Pairing
                  </label>
                  <select
                    value={formData.Pairing}
                    onChange={e => setFormData({ ...formData, Pairing: e.target.value as EventPairing })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-300 text-[#111827] font-medium focus:outline-none focus:border-purple-600"
                  >
                    <option value="Men + Women">Men + Women</option>
                    <option value="Men + Men">Men + Men</option>
                    <option value="Women + Women">Women + Women</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Calendar Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.EventDate}
                    onChange={e => setFormData({ ...formData, EventDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  />
                </div>

                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Number of Rounds
                  </label>
                  <select
                    value={formData.TotalRounds}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setFormData({ ...formData, TotalRounds: val === 1 || val === 3 ? val : 5 });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  >
                    <option value={5}>5 Rounds (Default)</option>
                    <option value={3}>3 Rounds (Trial)</option>
                    <option value={1}>1 Round (Nightly Date)</option>
                  </select>
                </div>
              </div>

              {(() => {
                const activePairing = normalizeEventPairing(formData.EventType, formData.Pairing);
                const sideALabel =
                  activePairing === 'Men + Men'
                    ? "Men's Seats (Side A)"
                    : activePairing === 'Women + Women'
                    ? "Women's Seats (Side A)"
                    : "Men's Seats";
                const sideBLabel =
                  activePairing === 'Men + Men'
                    ? "Men's Seats (Side B)"
                    : activePairing === 'Women + Women'
                    ? "Women's Seats (Side B)"
                    : "Women's Seats";
                const sideAUnit = activePairing === 'Women + Women' ? 'women' : 'men';
                const sideBUnit = activePairing === 'Men + Men' ? 'men' : 'women';
                const countA = formData.MenSeats || 0;
                const countB = formData.WomenSeats || 0;
                return (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[#111827] font-semibold mb-1">
                          {sideALabel}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          required
                          value={formData.MenSeats}
                          onChange={e => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            setFormData({
                              ...formData,
                              MenSeats: val,
                              MaxParticipants: val + formData.WomenSeats,
                            });
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                        />
                      </div>

                      <div>
                        <label className="block text-[#111827] font-semibold mb-1">
                          {sideBLabel}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          required
                          value={formData.WomenSeats}
                          onChange={e => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            setFormData({
                              ...formData,
                              WomenSeats: val,
                              MaxParticipants: formData.MenSeats + val,
                            });
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] font-semibold text-[#111827]">
                      Total capacity: {countA + countB} seats ({countA} {sideAUnit} + {countB} {sideBUnit})
                    </p>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Minimum Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    required
                    value={formData.MinAge}
                    onChange={e => setFormData({ ...formData, MinAge: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  />
                </div>

                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Maximum Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    required
                    value={formData.MaxAge}
                    onChange={e => setFormData({ ...formData, MaxAge: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Start Time (EST)
                  </label>
                  <input
                    type="time"
                    value={formData.EventStartTime}
                    onChange={e => setFormData({ ...formData, EventStartTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  />
                </div>

                <div>
                  <label className="block text-[#111827] font-semibold mb-1">
                    Time Zone Display
                  </label>
                  <input
                    type="text"
                    value={formData.TimeZone}
                    onChange={e => setFormData({ ...formData, TimeZone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#111827] font-semibold mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formData.Description}
                  onChange={e => setFormData({ ...formData, Description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-[#111827] font-medium focus:outline-none focus:border-[#BE185D]"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmImmediately}
                  onChange={e => setConfirmImmediately(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded text-[#047857] border-slate-400 cursor-pointer"
                />
                <span className="text-[#111827] font-medium leading-snug">
                  <strong>Confirm &amp; publish launch event now</strong> (visible to members on Home &amp; Events; no invitations or notifications are sent automatically)
                </span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeLaunchModal}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingLaunchEvent}
                  className="px-5 py-2.5 rounded-xl btn-pink-gradient font-bold text-white shadow-md cursor-pointer disabled:opacity-60"
                >
                  {submittingLaunchEvent
                    ? 'Saving...'
                    : editingEventId
                    ? 'Save Changes'
                    : confirmImmediately
                    ? 'Schedule & Confirm Launch Event'
                    : 'Save Launch Event as Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTRATION CONFIRMATION MODAL */}
      {registrationModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl bg-white border border-pink-100 shadow-2xl p-6 sm:p-7 space-y-4 text-center animate-in zoom-in-95 duration-150">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 border-2 border-emerald-300 flex items-center justify-center text-[#047857]">
              <CheckCircle className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-[#111827] font-heading">
                Registration Confirmed!
              </h3>
              <p className="text-sm font-bold text-[#BE185D]">
                {registrationModalData.eventName}
              </p>
              <p className="text-xs text-[#111827] font-medium">
                {registrationModalData.day} · {registrationModalData.time}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF8FA] border border-pink-200 text-xs text-[#111827] font-medium text-left space-y-2">
              <div className="font-bold text-[#111827]">Your Speed Dating Pass includes:</div>
              <div className="flex items-center gap-2 text-[11px]">
                <Check className="w-3.5 h-3.5 text-[#BE185D] shrink-0" />
                <span>5-minute one-on-one live video rounds</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <Check className="w-3.5 h-3.5 text-[#BE185D] shrink-0" />
                <span>Up to 2-minute break to reflect &amp; relax</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <Check className="w-3.5 h-3.5 text-[#BE185D] shrink-0" />
                <span>Compatible partner pairing verified before every call</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <Check className="w-3.5 h-3.5 text-[#BE185D] shrink-0" />
                <span>Private Like or Pass ballot after each date</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  setSelectedEventId(registrationModalData.eventId);
                  setRegistrationModalData(null);
                  setCurrentView('lobby');
                }}
                className="flex-1 py-2.5 rounded-xl btn-pink-gradient font-bold text-xs text-white shadow-md cursor-pointer"
              >
                Enter Virtual Lobby
              </button>
              <button
                onClick={() => setRegistrationModalData(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] font-semibold text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
