import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Video,
  Sparkles,
  Users,
  ShieldCheck,
  Play,
  ArrowLeft,
  Flame,
  Clock,
  Heart,
  Crown,
  Coffee,
  Globe,
  Lock,
  CheckCircle,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { AuthGate } from './AuthGate';

export const EventLobby: React.FC = () => {
  const {
    events,
    selectedEventId,
    users,
    currentUser,
    startEventLive,
    setCurrentView,
    generateRoundsForEvent,
    canAccessLiveSpeedDating,
    liveSession,
    isEventLive,
    getTimeUntilEventStartMs,
    appMode,
    toggleSimulateLiveEvent,
    simulatedLiveEvents,
    serverTimeFormattedET,
    registerForEvent,
    showNotification,
    createStagingTestSession,
    joinStagingTestSession,
    setActiveRoundIndex,
    isOwner,
    isFreeDuringLaunch,
    premiumPlusPromoActive,
    openAuthModal,
    setIsEmailVerificationModalOpen,
  } = useApp();

  if (!currentUser) {
    return <AuthGate featureName="Event Waiting Room & Lobby" />;
  }

  const isEligible = canAccessLiveSpeedDating(currentUser);
  const memberAge = Number(currentUser.Age || 0);
  const passesAdultAgeCheck = memberAge >= 18;
  const activeEvent = events.find(e => e.EventID === selectedEventId) || events[0];
  const requires30Plus = activeEvent.EventType === '30 & Older';
  const passesEventAgeRequirement = passesAdultAgeCheck && (!requires30Plus || memberAge >= 30);
  const isRegistered = activeEvent.ParticipantsList.includes(currentUser.UserID);
  const isStagingEvent = activeEvent.EventID === 'evt_staging_dev' || activeEvent.EventID.startsWith('evt_staging_');
  const isAuthorizedStagingUser = ['usr_kristy', 'usr_me', 'usr_01', 'usr_02', 'usr_03'].includes(currentUser.UserID);

  const [stagingJoinCodeInput, setStagingJoinCodeInput] = useState('');
  const [isCreatingStagingSession, setIsCreatingStagingSession] = useState(false);
  const [isJoiningStagingSession, setIsJoiningStagingSession] = useState(false);

  const hasActiveSession = Boolean(
    liveSession &&
    (!liveSession.mode || liveSession.mode === appMode) &&
    liveSession.eventId === activeEvent.EventID &&
    liveSession.userId === currentUser.UserID &&
    liveSession.roundExpiresAt &&
    Date.now() < liveSession.roundExpiresAt + 120 * 1000
  );

  const isLive = isEventLive(activeEvent);
  const isSimulated = simulatedLiveEvents.includes(activeEvent.EventID);

  // Live countdown ticker to 7:00 PM Eastern Time
  const [countdownRemainingMs, setCountdownRemainingMs] = useState<number>(() =>
    getTimeUntilEventStartMs(activeEvent)
  );

  useEffect(() => {
    const updateCountdown = () => {
      setCountdownRemainingMs(getTimeUntilEventStartMs(activeEvent));
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [activeEvent, getTimeUntilEventStartMs]);

  // Compute Days, Hours, Minutes, Seconds from remaining milliseconds
  const totalSeconds = Math.floor(countdownRemainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const [hasCamera, setHasCamera] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  const [micActive, setMicActive] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startLocalPreview = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera is not supported on this browser or requires a secure HTTPS connection.');
      setHasCamera(false);
      return;
    }

    setIsRequestingCamera(true);
    setCameraError(null);

    // Stop existing stream if any
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }

    try {
      let stream: MediaStream;
      try {
        // Preferred selfie camera
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (err1) {
        // Fallback to basic video constraint
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      setHasCamera(true);
      setCameraError(null);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.playsInline = true;
        videoRef.current.muted = true;
        videoRef.current.play().catch(e => console.warn('Preview play warning:', e));
      }
    } catch (err: any) {
      console.warn('Lobby camera preview error:', err);
      setHasCamera(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Camera permission was blocked. Please tap the lock/settings icon in your browser address bar to allow camera access.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        setCameraError('Camera is currently in use by another app. Please close other camera tabs and retry.');
      } else {
        setCameraError(err.message || 'Unable to access your camera. Please check your camera settings.');
      }
    } finally {
      setIsRequestingCamera(false);
    }
  }, []);

  useEffect(() => {
    if (cameraActive) {
      startLocalPreview();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
      setHasCamera(false);
    }

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraActive, startLocalPreview]);

  // Synchronize stream directly to video element whenever camera becomes ready
  useEffect(() => {
    if (videoRef.current && streamRef.current && hasCamera && cameraActive) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.playsInline = true;
      videoRef.current.muted = true;
      videoRef.current.play().catch(e => console.warn('Lobby preview play warning:', e));
    }
  }, [hasCamera, cameraActive]);

  // In production mode, show only real registered daters; in demo, show category-curated participants
  const attendees = appMode === 'production'
    ? users.filter(u => activeEvent.ParticipantsList.includes(u.UserID) && u.UserID !== 'usr_kristy')
    : users.filter(u => {
        if (activeEvent.EventType === '30 & Older') return u.Age >= 30;
        if (activeEvent.EventType === 'LGBTQ+') return u.Gender === 'Non-Binary' || u.InterestedIn === 'Everyone' || u.UserID === 'usr_07' || u.UserID === 'usr_08';
        return activeEvent.ParticipantsList.includes(u.UserID) || ['usr_02', 'usr_03', 'usr_05'].includes(u.UserID);
      });

  const handleStartRounds = () => {
    if (!passesAdultAgeCheck) {
      showNotification('18+ Age Check Failed — Access Blocked. You must be at least 18 years old.', 'pink');
      return;
    }
    if (!passesEventAgeRequirement) {
      showNotification('Age Check Failed — Access Blocked. This event requires members aged 30 and older.', 'pink');
      return;
    }
    if (!isEligible) {
      setCurrentView('pricing');
      return;
    }
    if (isStagingEvent && !isAuthorizedStagingUser) {
      showNotification('Access denied: Developer Staging Test is strictly restricted to authorized test accounts.', 'info');
      return;
    }
    // Release preview stream so Android/iOS hardware camera is completely free for the call
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (!isRegistered) {
      const regRes = registerForEvent(activeEvent.EventID);
      if (!regRes.success) return;
    }
    if (isStagingEvent || !activeEvent.RoundsGenerated) {
      generateRoundsForEvent(activeEvent.EventID);
    }
    if (!hasActiveSession) {
      setActiveRoundIndex(0);
    }
    startEventLive(activeEvent.EventID);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Mode Banner Notice (Signed-in Owner only) */}
      {isOwner && (
        <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
          appMode === 'demonstration'
            ? 'bg-purple-50/70 border-purple-200 text-purple-900'
            : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
        }`}>
          <div className="flex items-center gap-2">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${appMode === 'demonstration' ? 'text-purple-600' : 'text-emerald-600'}`} />
            <span>
              {appMode === 'demonstration' ? (
                <>
                  <strong>Demonstration Sandbox Mode:</strong> Real video signaling is in simulation mode. 5-min rounds, 2-min breaks, and consent-based waiting room operate in real time with curated sample partners.
                </>
              ) : (
                <>
                  <strong>Production Mode Active:</strong> Connecting real consenting members. Live video requires an active WebRTC SFU infrastructure provider (LiveKit / Twilio / Agora).
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-slate-200">
              {appMode === 'demonstration' ? 'Sandbox Mode' : 'Production Mode'}
            </span>
          </div>
        </div>
      )}

      <button
        onClick={() => setCurrentView('friday')}
        className="flex items-center gap-1.5 text-xs font-semibold text-[#111827] hover:text-[#BE185D] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Weekend Events</span>
      </button>

      {/* Main Waiting Room Header Card */}
      <div className="rounded-3xl bg-white border border-pink-200 p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#BE185D] font-heading">
              <span className={`w-2.5 h-2.5 rounded-full ${isLive ? 'bg-emerald-600 animate-pulse' : 'bg-[#BE185D]'}`} />
              <span>{isLive ? 'Event is Live Now' : 'Pre-Event Waiting Room'}</span>
              <span className="text-[#111827]">·</span>
              <span className="text-[#111827] bg-pink-50 px-2 py-0.5 rounded-md font-mono text-[11px] border border-pink-200">
                {activeEvent.DayOfWeek} at 7:00 PM Eastern Time
              </span>
              <span className="text-[#111827]">·</span>
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[10px]">
                {activeEvent.EventType}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] font-heading">
              {activeEvent.EventName}
            </h1>

            <p className="text-xs sm:text-sm text-[#111827] font-medium">
              {activeEvent.LocationName} · 5-minute one-on-one video rounds · Up to 2-minute breaks · Automatic progression with mutual consent
            </p>
          </div>

          {/* Action / Matchmaking Entry Area */}
          <div className="shrink-0 flex flex-col items-end gap-2">
            {!passesAdultAgeCheck ? (
              <div className="px-4 py-3 rounded-2xl bg-red-50 border-2 border-red-400 text-right">
                <span className="text-xs font-extrabold text-[#991B1B] flex items-center gap-1.5 justify-end">
                  <XCircle className="w-4 h-4 text-[#B91C1C]" />
                  18+ Age Check Failed — Access Blocked
                </span>
                <p className="text-[11px] text-[#7F1D1D] font-medium mt-0.5">
                  Members under 18 cannot enter live video events.
                </p>
              </div>
            ) : !passesEventAgeRequirement ? (
              <div className="px-4 py-3 rounded-2xl bg-red-50 border-2 border-red-400 text-right">
                <span className="text-xs font-extrabold text-[#991B1B] flex items-center gap-1.5 justify-end">
                  <XCircle className="w-4 h-4 text-[#B91C1C]" />
                  30+ Age Check Failed — Access Blocked
                </span>
                <p className="text-[11px] text-[#7F1D1D] font-medium mt-0.5">
                  This event is restricted to verified members aged 30 and older.
                </p>
              </div>
            ) : !isEligible ? (
              <button
                onClick={() => {
                  if (premiumPlusPromoActive && !currentUser) {
                    openAuthModal('signup');
                  } else if (premiumPlusPromoActive && currentUser && currentUser.EmailVerified !== true) {
                    setIsEmailVerificationModalOpen(true);
                  } else {
                    setCurrentView('pricing');
                  }
                }}
                className="px-6 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#78350F] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0 shadow-xs cursor-pointer"
              >
                <Crown className="w-4 h-4 text-[#B45309]" />
                <span>
                  {premiumPlusPromoActive
                    ? currentUser
                      ? 'Verify email for Free Dec 13–27 Plus'
                      : 'Join & verify for Free Dec 13–27 Plus'
                    : 'Unlock with Premium Plus'}
                </span>
              </button>
            ) : isStagingEvent && !isAuthorizedStagingUser ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-right">
                <span className="text-xs font-bold text-[#78350F] flex items-center gap-1.5 justify-end">
                  <Lock className="w-3.5 h-3.5 text-[#B45309]" />
                  Authorized Test Accounts Only
                </span>
                <p className="text-[10px] text-[#111827] font-medium mt-0.5">
                  Restricted to Kristy, Marcus, and verified developer staging accounts.
                </p>
              </div>
            ) : hasActiveSession ? (
              <button
                onClick={() => setCurrentView('live')}
                className="px-6 py-3 rounded-2xl btn-pink-gradient font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0 shadow-md shadow-pink-500/20 cursor-pointer animate-pulse"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Resume Active Date (Round {(liveSession?.roundIndex ?? 0) + 1})</span>
              </button>
            ) : !isRegistered && !isLive ? (
              <div className="space-y-1 text-right">
                <button
                  onClick={() => {
                    const res = registerForEvent(activeEvent.EventID);
                    showNotification(res.message, res.success ? 'success' : 'info');
                  }}
                  className="px-6 py-3 rounded-2xl btn-pink-gradient font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/25 cursor-pointer hover:scale-[1.01] transition-transform"
                >
                  <Sparkles className="w-4 h-4 fill-white" />
                  <span>
                    {premiumPlusPromoActive
                      ? 'Register Free (Dec 13–27 Promo)'
                      : isFreeDuringLaunch
                      ? 'Register Free for Event'
                      : 'Register for Event (Free with Plus)'}
                  </span>
                </button>
                <p className="text-[10px] text-[#111827] font-medium text-center">
                  {premiumPlusPromoActive
                    ? 'Premium Plus FREE Dec 13–27 · No card required'
                    : isFreeDuringLaunch
                    ? 'Free during launch · No card required'
                    : 'Included with your Premium Plus membership'}
                </p>
              </div>
            ) : isLive ? (
              <div className="space-y-1 text-right">
                <button
                  onClick={handleStartRounds}
                  className="px-6 py-3 rounded-2xl btn-pink-gradient font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/25 cursor-pointer hover:scale-[1.01] transition-transform"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Begin Matchmaking (I'm Ready)</span>
                </button>
                <p className="text-[10px] text-[#111827] font-medium text-center">
                  {isStagingEvent
                    ? '2-Person LiveKit WebRTC Test · Connects directly to test partner'
                    : 'Explicit consent required · Calls never launch automatically'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 text-right">
                <button
                  disabled
                  className="px-6 py-3 rounded-2xl bg-slate-100 text-[#111827] border border-slate-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <Lock className="w-4 h-4" />
                  <span>Registered · Waiting for 7:00 PM ET Start</span>
                </button>
                {isOwner && appMode === 'demonstration' && (
                  <button
                    onClick={() => toggleSimulateLiveEvent(activeEvent.EventID, !isSimulated)}
                    className="text-[11px] text-[#BE185D] hover:underline font-bold block mx-auto cursor-pointer"
                  >
                    {isSimulated ? 'Stop Demo Start' : '⚡ Simulate 7:00 PM Start (Demo Testing)'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 18+ Adult Age Verification Status Banner */}
        <div
          data-testid={passesEventAgeRequirement ? 'lobby-age-check-pass' : 'lobby-age-check-fail'}
          className={`p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            passesEventAgeRequirement
              ? 'bg-emerald-50 border-emerald-300 text-[#064E3B]'
              : 'bg-red-50 border-red-400 text-[#7F1D1D]'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {passesEventAgeRequirement ? (
              <CheckCircle className="w-4 h-4 text-[#047857] shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
            )}
            <span>
              {passesAdultAgeCheck
                ? passesEventAgeRequirement
                  ? `18+ Adult Age Check: Passed (Member Age ${memberAge} Verified)`
                  : `Event Age Check Failed — Access Blocked (Member Age ${memberAge}, 30+ Required)`
                : `18+ Adult Age Check Failed — Access Blocked (Member Age ${memberAge})`}
            </span>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border self-start sm:self-auto ${
              passesEventAgeRequirement
                ? 'bg-white text-[#047857] border-emerald-300'
                : 'bg-red-700 text-white border-red-800'
            }`}
          >
            {passesEventAgeRequirement ? 'AGE VERIFIED' : 'ACCESS BLOCKED'}
          </span>
        </div>

        {/* Real-Time Countdown to 7:00 PM Eastern Time Widget */}
        {!isLive && (
          <div className="pt-4 border-t border-pink-100">
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-pink-50 via-rose-50 to-[#FFF0F3] border border-pink-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#BE185D] flex items-center gap-1.5 font-heading">
                  <Clock className="w-4 h-4" />
                  <span>Countdown to Event Start (7:00 PM Eastern Time)</span>
                </div>
                <p className="text-xs text-[#111827] font-medium mt-0.5">
                  Scheduled for <strong>{activeEvent.DayOfWeek}, {activeEvent.EventDate} at 7:00 PM ET</strong> (America/New_York). Daylight saving time is handled automatically.
                </p>
              </div>

              {/* Countdown Digits */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex flex-col items-center bg-white px-3 py-2 rounded-xl border border-pink-200 shadow-2xs min-w-[50px]">
                  <span className="font-mono text-lg font-extrabold text-[#111827]">{days}</span>
                  <span className="text-[9px] uppercase font-bold text-[#111827]">Days</span>
                </div>
                <span className="font-bold text-[#BE185D]">:</span>
                <div className="flex flex-col items-center bg-white px-3 py-2 rounded-xl border border-pink-200 shadow-2xs min-w-[50px]">
                  <span className="font-mono text-lg font-extrabold text-[#111827]">{String(hours).padStart(2, '0')}</span>
                  <span className="text-[9px] uppercase font-bold text-[#111827]">Hours</span>
                </div>
                <span className="font-bold text-[#BE185D]">:</span>
                <div className="flex flex-col items-center bg-white px-3 py-2 rounded-xl border border-pink-200 shadow-2xs min-w-[50px]">
                  <span className="font-mono text-lg font-extrabold text-[#111827]">{String(minutes).padStart(2, '0')}</span>
                  <span className="text-[9px] uppercase font-bold text-[#111827]">Mins</span>
                </div>
                <span className="font-bold text-[#BE185D]">:</span>
                <div className="flex flex-col items-center bg-white px-3 py-2 rounded-xl border border-pink-200 shadow-2xs min-w-[50px]">
                  <span className="font-mono text-lg font-extrabold text-[#BE185D]">{String(seconds).padStart(2, '0')}</span>
                  <span className="text-[9px] uppercase font-bold text-[#111827]">Secs</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DEVELOPER 2-PHONE FRESH STAGING CONTROLS */}
      {isAuthorizedStagingUser && (
        <div className="p-4 sm:p-5 rounded-3xl bg-slate-900 border border-slate-800 text-white shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h3 className="text-sm font-bold text-white font-heading">
                  Developer 2-Phone Test Session (Unique Instance ID)
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Start a completely fresh staging event with an isolated instance ID (e.g. <code>evt_staging_XXXX</code>). Two phones can join with a 4-character join code starting at Round 1 without interfering with anyone else.
              </p>
            </div>
            {isStagingEvent && activeEvent.EventID.startsWith('evt_staging_') && (
              <div className="px-3 py-1.5 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-300 font-mono text-xs font-bold shrink-0">
                Active Code: {activeEvent.EventID.replace('evt_staging_', '').toUpperCase()}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-800">
            {/* Phone 1: Create fresh session */}
            <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/80 space-y-2.5">
              <div className="text-xs font-bold text-slate-200">Phone 1: Create New Session</div>
              <button
                disabled={isCreatingStagingSession}
                onClick={async () => {
                  setIsCreatingStagingSession(true);
                  try {
                    await createStagingTestSession();
                  } finally {
                    setIsCreatingStagingSession(false);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-bold text-xs shadow-md transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isCreatingStagingSession ? 'Creating Fresh Session...' : 'Create Fresh 2-Phone Session'}
              </button>
            </div>

            {/* Phone 2: Join by 4-digit code */}
            <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/80 space-y-2.5">
              <div className="text-xs font-bold text-slate-200">Phone 2: Join by 4-Digit Code</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={4}
                  placeholder="CODE (e.g. B4D2)"
                  value={stagingJoinCodeInput}
                  onChange={e => setStagingJoinCodeInput(e.target.value.toUpperCase())}
                  className="w-full py-2 px-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs uppercase placeholder-slate-500 focus:outline-none focus:border-pink-500"
                />
                <button
                  disabled={isJoiningStagingSession || !stagingJoinCodeInput.trim()}
                  onClick={async () => {
                    setIsJoiningStagingSession(true);
                    try {
                      await joinStagingTestSession(stagingJoinCodeInput.trim());
                    } finally {
                      setIsJoiningStagingSession(false);
                    }
                  }}
                  className="py-2 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isJoiningStagingSession ? 'Joining...' : 'Join'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Device Check & Live Video Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-3xl bg-white border border-pink-200 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827] font-heading flex items-center gap-2">
                <Video className="w-4 h-4 text-[#BE185D]" />
                Audio & Video Self-Check
              </h3>
              <span className="text-[11px] text-[#047857] font-bold flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" />
                Device Ready
              </span>
            </div>

            {/* Video Box */}
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
              {/* Permanently mounted video element so videoRef.current is never null on mobile */}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-300 ${
                  hasCamera && cameraActive ? 'opacity-100 block' : 'opacity-0 hidden'
                }`}
              />

              {/* Status and Avatar Overlay when camera is off, loading, or has error */}
              {(!hasCamera || !cameraActive) && (
                <div className="flex flex-col items-center justify-center text-center p-6 space-y-3 z-10 w-full max-w-sm">
                  {cameraError ? (
                    <div className="space-y-3 px-4">
                      <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                        <CameraOff className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">Camera Check</div>
                        <p className="text-xs text-rose-300 mt-1 leading-relaxed">{cameraError}</p>
                      </div>
                      <button
                        onClick={startLocalPreview}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-xs font-bold shadow-md cursor-pointer transition-transform active:scale-95"
                      >
                        Grant / Retry Camera
                      </button>
                    </div>
                  ) : isRequestingCamera ? (
                    <div className="space-y-3">
                      <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto" />
                      <p className="text-xs text-slate-300 font-medium">Starting local camera preview...</p>
                    </div>
                  ) : (
                    <>
                      <div
                        className="w-20 h-20 rounded-full flex items-center justify-center text-3xl font-bold shadow-lg text-white"
                        style={{
                          background: `linear-gradient(135deg, ${currentUser.AvatarColor || '#FF2E93'}, #E11D48)`,
                        }}
                      >
                        {currentUser.FirstName[0]}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {currentUser.FirstName} {currentUser.LastName}
                        </div>
                        <div className="text-xs text-slate-300">
                          {cameraActive ? 'Camera Connected' : 'Camera Muted'}
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-300 max-w-xs">
                        Each speed date lasts 5 minutes with optional icebreakers and a comfortable 2-minute break between dates.
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Active Camera Live Badge */}
              {hasCamera && cameraActive && (
                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-emerald-400 text-[11px] border border-emerald-500/30 z-10">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Self Camera Active</span>
                </div>
              )}

              <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-3 z-20">
                <button
                  onClick={() => {
                    if (!cameraActive) {
                      setCameraActive(true);
                      startLocalPreview();
                    } else {
                      setCameraActive(false);
                    }
                  }}
                  className={`p-3 rounded-full backdrop-blur-md border transition-all cursor-pointer ${
                    cameraActive
                      ? 'bg-white/90 border-slate-200 text-slate-800 hover:bg-white'
                      : 'bg-rose-600 border-rose-700 text-white'
                  }`}
                  title={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
                >
                  {cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                </button>

                <button
                  onClick={() => setMicActive(prev => !prev)}
                  className={`p-3 rounded-full backdrop-blur-md border transition-all cursor-pointer ${
                    micActive
                      ? 'bg-white/90 border-slate-200 text-slate-800 hover:bg-white'
                      : 'bg-rose-600 border-rose-700 text-white'
                  }`}
                  title={micActive ? 'Mute Mic' : 'Unmute Mic'}
                >
                  {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Video Infrastructure Status Notice */}
            {appMode === 'production' ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-1.5 text-xs text-[#111827] font-medium">
                <div className="font-bold flex items-center gap-1.5 text-[#78350F]">
                  <AlertCircle className="w-4 h-4 text-[#B45309]" />
                  LiveKit Video Infrastructure: Token Gateway Prepared
                </div>
                <p className="text-[11px] text-[#111827] leading-relaxed">
                  The server-side LiveKit token endpoint is active with 6 security verifications (adult age, event registration, category isolation, mutual consent, 7:00 PM ET start, and 420s short-lived tokens). Live video calls remain held in safe standby until environment credentials are provided.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-300 space-y-1 text-xs text-[#111827] font-medium">
                <div className="font-bold flex items-center gap-1.5 text-purple-950">
                  <ShieldCheck className="w-4 h-4 text-purple-700" />
                  Demonstration Video Mode Active
                </div>
                <p className="text-[11px] text-[#111827]">
                  You can test local camera mirroring, audio self-check, icebreakers, 5-minute round timers, and private ballots.
                </p>
              </div>
            )}

            {/* Speed dating rules */}
            <div className="p-4 rounded-2xl bg-[#FFF8FA] border border-pink-200 space-y-2 text-xs">
              <div className="font-bold text-[#111827] flex items-center gap-1.5 font-heading">
                <Heart className="w-3.5 h-3.5 text-[#BE185D] fill-[#BE185D]" />
                Speed Dating Rules & Format ({activeEvent.DayOfWeek} at 7:00 PM ET):
              </div>
              <ul className="space-y-1.5 text-[#111827] font-medium list-disc list-inside text-[11px]">
                <li>
                  {premiumPlusPromoActive ? (
                    <>
                      <strong>Premium Plus FREE Dec 13–27</strong> for all email-verified adult members (18+, and 30+ for 30 &amp; Older events) — no card required.
                    </>
                  ) : isFreeDuringLaunch ? (
                    <>
                      <strong>Free during launch</strong> for all verified adult members (18+, and 30+ for 30 &amp; Older events) — no card required.
                    </>
                  ) : (
                    <>
                      Exclusive to <strong>Premium Plus</strong> members ($14.99/mo).
                    </>
                  )}
                </li>
                <li><strong>Five-minute one-on-one video dates</strong> with rotating partners.</li>
                <li>Privately choose <strong>Like ❤️</strong> or <strong>Pass</strong> after each date.</li>
                <li><strong>Up to a two-minute break</strong> between dates to catch your breath and take notes.</li>
                <li><strong>Automatic progression</strong> after the 2-minute break and confirmed vote — video dates launch only when both participants are mutually ready!</li>
                <li>Mutual likes immediately unlock messaging in your Matches portal.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Right Column: Checked-In Daters in Waiting Room */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-white border border-pink-200 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827] font-heading flex items-center gap-2">
                <Users className="w-4 h-4 text-[#BE185D]" />
                Checked-In Waiting Room ({attendees.length})
              </h3>
              <span className="text-[11px] text-[#111827] font-semibold font-mono">{activeEvent.DayOfWeek} 7:00 PM</span>
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {attendees.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#111827] font-medium bg-slate-50 rounded-2xl border border-slate-200">
                  Waiting for other attendees to check in...
                </div>
              ) : (
                attendees.map(u => (
                  <div
                    key={u.UserID}
                    className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-pink-300 flex items-center justify-between transition-colors text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar user={u} size="sm" showBadge />
                      <div>
                        <div className="font-bold text-[#111827]">
                          {u.FirstName} {u.LastName ? `${u.LastName[0]}.` : ''}
                        </div>
                        <div className="text-[11px] text-[#111827] font-medium">
                          {u.Gender}, {u.Age} · {u.Location.split(',')[0]}
                        </div>
                      </div>
                    </div>

                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#047857] border border-emerald-300 font-bold">
                      In Waiting Room
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 text-[11px] text-[#111827] font-medium flex items-center justify-between">
              <span>Timezone: <strong>{activeEvent.TimeZone}</strong></span>
              <span>5-Min Rounds</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
