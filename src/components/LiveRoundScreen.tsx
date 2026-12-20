import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp, areUsersCompatible } from '../context/AppContext';
import { ICEBREAKER_QUESTIONS } from '../data/initialData';
import { User } from '../types';
import {
  Heart,
  X,
  FastForward,
  RotateCcw,
  Sparkles,
  MessageSquare,
  Clock,
  Mic,
  MicOff,
  Video,
  VideoOff,
  FileText,
  ChevronRight,
  ShieldCheck,
  Zap,
  Lock,
  Crown,
  AlertCircle,
  Ban,
  ShieldAlert,
  ArrowLeft,
  Coffee,
  CheckCircle,
  LogOut,
  Radio,
  UserCheck,
  Smile,
  Pause,
  Play,
  PhoneOff
} from 'lucide-react';
import { Avatar } from './Avatar';
import { LiveKitVideoStage } from './LiveKitVideoStage';
import { AuthGate } from './AuthGate';
import { DisconnectReason } from 'livekit-client';
import confetti from 'canvas-confetti';

type RoundStage = 'call' | 'break' | 'waiting_room';

export const LiveRoundScreen: React.FC = () => {
  const {
    events,
    selectedEventId,
    rounds,
    users,
    currentUser,
    activeRoundIndex,
    setActiveRoundIndex,
    submitRoundDecision,
    skipRound,
    requestReplay,
    setCurrentView,
    canAccessLiveSpeedDating,
    blockUser,
    setReportModalTarget,
    showNotification,
    leaveEvent,
    handlePartnerUnavailable,
    liveSession,
    saveLiveSession,
    clearLiveSession,
    syncLiveSessionFromServer,
    appMode,
    serverTimeOffset,
    isOwner,
    premiumPlusPromoActive,
  } = useApp();

  if (!currentUser) {
    return <AuthGate featureName="Live Speed Dating Video" />;
  }

  const isEligible = canAccessLiveSpeedDating(currentUser);

  const activeEvent = events.find(e => e.EventID === selectedEventId) || events[0];
  const isStaging = activeEvent.EventID === 'evt_staging_dev' || activeEvent.EventID.startsWith('evt_staging_');
  const targetTotalRounds = activeEvent.TotalRounds || 5;

  // Server-assigned partner per round (from /match-queue or /match-status) so pairings match across devices
  const [serverMatchedPartners, setServerMatchedPartners] = useState<Record<number, string>>(() => {
    if (
      liveSession &&
      liveSession.eventId === activeEvent.EventID &&
      typeof liveSession.roundIndex === 'number' &&
      liveSession.partnerId
    ) {
      return { [liveSession.roundIndex]: liveSession.partnerId };
    }
    return {};
  });
  const serverMatchedPartnersRef = useRef<Record<number, string>>(serverMatchedPartners);
  useEffect(() => {
    serverMatchedPartnersRef.current = serverMatchedPartners;
  }, [serverMatchedPartners]);

  useEffect(() => {
    if (
      liveSession &&
      liveSession.eventId === activeEvent.EventID &&
      typeof liveSession.roundIndex === 'number' &&
      liveSession.partnerId
    ) {
      setServerMatchedPartners({ [liveSession.roundIndex]: liveSession.partnerId });
    } else {
      setServerMatchedPartners({});
    }
  }, [activeEvent.EventID]);

  // Find rounds for active event that involve the current user
  const userEventRounds = rounds.filter(
    r => r.EventID === activeEvent.EventID && (r.UserA === currentUser.UserID || r.UserB === currentUser.UserID)
  );
  const rawEventRounds = userEventRounds.length > 0 ? userEventRounds : rounds.filter(r => r.EventID === activeEvent.EventID);

  const eventRounds = rawEventRounds.length > 0
    ? [...rawEventRounds].sort((a, b) => a.RoundNumber - b.RoundNumber).slice(0, targetTotalRounds)
    : [];
  const currentRound = eventRounds[activeRoundIndex] || eventRounds[0];

  const isUserA = currentRound ? currentRound.UserA === currentUser.UserID : true;
  const defaultStagingPartnerId = currentUser.UserID === 'usr_kristy' ? 'usr_me' : 'usr_kristy';
  const serverAssignedPartnerId = serverMatchedPartners[activeRoundIndex] || '';
  const partnerId = serverAssignedPartnerId || (currentRound
    ? (isUserA ? currentRound.UserB : currentRound.UserA)
    : (isStaging ? defaultStagingPartnerId : (appMode === 'demonstration' ? 'usr_02' : '')));

  // In production mode: NEVER invent participants and NEVER pair incompatible partners!
  // Partner must be an actual found user who is either an authorized staging partner or compatible & registered in the event
  const isFoundUser = partnerId ? users.find(u => u.UserID === partnerId) : undefined;
  const isEligibleRegistered = isStaging
    ? Boolean(isFoundUser && ['usr_kristy', 'usr_me', 'usr_01', 'usr_02', 'usr_03'].includes(isFoundUser.UserID))
    : Boolean(isFoundUser && activeEvent.ParticipantsList.includes(isFoundUser.UserID));
  const isPartnerCompatible = isFoundUser
    ? isStaging || appMode !== 'production' || areUsersCompatible(currentUser, isFoundUser, activeEvent)
    : false;

  const hasEligiblePartner = appMode === 'production'
    ? Boolean(isEligibleRegistered && isFoundUser && isPartnerCompatible)
    : true;

  const partner: User = (appMode === 'production' && isEligibleRegistered && isFoundUser)
    ? isFoundUser
    : (isFoundUser || users.find(u => u.UserID === defaultStagingPartnerId) || users[1] || users[0]);

  // 5-minute round (300 seconds)
  const defaultDuration = activeEvent.RoundDurationSeconds || 300;
  // 2-minute break (120 seconds)
  const defaultBreak = activeEvent.BreakDurationSeconds || 120;

  const isSessionForCurrentModeAndEvent = Boolean(
    liveSession &&
    (!liveSession.mode || liveSession.mode === appMode) &&
    liveSession.eventId === activeEvent.EventID
  );

  // Mount wall-clock timestamp reference to guarantee fresh round never prematurely triggers break.
  // On reconnect, prioritize existing roundStartedAt so the original 5-minute round deadline is strictly preserved.
  const callMountTimeRef = useRef<number>(
    liveSession?.roundStartedAt && (Date.now() - liveSession.roundStartedAt < defaultDuration * 1000)
      ? liveSession.roundStartedAt
      : Date.now()
  );

  // Reliable in-memory and storage early exit tracking
  const hasEndedEarlyRef = useRef<boolean>(false);
  const endedEarlySessionKey = `sml_ended_early_${activeEvent.EventID}_${activeRoundIndex}_${currentUser.UserID}`;
  const isLocallyEndedEarly = () => {
    try {
      const completedKey = `sml_round_completed_${activeEvent.EventID}_${activeRoundIndex}_${currentUser.UserID}`;
      if (typeof window !== 'undefined' && window.sessionStorage?.getItem(completedKey) === 'true') {
        return false;
      }
    } catch (e) {}

    if (hasEndedEarlyRef.current) return true;
    try {
      return typeof window !== 'undefined' && window.sessionStorage?.getItem(endedEarlySessionKey) === 'true';
    } catch (e) {
      return false;
    }
  };

  // Duplicate progression guards & safety disconnect refs
  const isAdvancingRef = useRef<boolean>(false);
  const hasAutoAdvancedRoundRef = useRef<number | null>(null);
  const intentionalDisconnectRef = useRef<boolean>(false);
  const disconnectLiveKitRoomRef = useRef<(() => Promise<void>) | null>(null);
  const [moderatorRemovalNotice, setModeratorRemovalNotice] = useState<{
    reason: string;
    removedBy?: string;
    removedAt?: number | null;
  } | null>(null);

  // Reset in-memory early exit, disconnect guard, and ballot flags when round index changes
  useEffect(() => {
    hasEndedEarlyRef.current = false;
    isAdvancingRef.current = false;
    hasAutoAdvancedRoundRef.current = null;
    intentionalDisconnectRef.current = false;
    setModeratorRemovalNotice(null);
    setVoteSaved(false);
    setSelectedDecision(null);
    setPrivateNotes('');
    setEndRoundError(null);
    setVoteError(null);
  }, [activeRoundIndex, activeEvent.EventID]);

  // Initialize stage from active persistent live session or default to 'call'
  const [stage, setStage] = useState<RoundStage>(() => {
    if (isSessionForCurrentModeAndEvent && liveSession?.roundIndex === activeRoundIndex) {
      if (liveSession.stage === 'waiting_room') {
        return 'waiting_room';
      }
      if (liveSession.hasEndedEarly || liveSession.stage === 'break') {
        return 'break';
      }
      if (liveSession.stage === 'call') {
        const isExpired = Date.now() >= liveSession.roundStartedAt + defaultDuration * 1000;
        if (isExpired) return 'break';
        return 'call';
      }
    }
    if (isLocallyEndedEarly()) {
      return 'break';
    }
    return 'call';
  });

  const stageRef = useRef<RoundStage>(stage);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // Reliable state handling for End Round & Vote and Voting
  const [isEndingRound, setIsEndingRound] = useState(false);
  const [endRoundError, setEndRoundError] = useState<string | null>(null);
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteSaved, setVoteSaved] = useState<boolean>(() => {
    if (isSessionForCurrentModeAndEvent && liveSession?.roundIndex === activeRoundIndex) {
      return Boolean(liveSession.vote);
    }
    return isUserA ? currentRound?.UserA_Like !== null : currentRound?.UserB_Like !== null;
  });

  // Calculate actual elapsed wall-clock time - strictly preserves original 5-minute deadline on reconnect
  const [timeLeft, setTimeLeft] = useState<number>(() => {
    if (isSessionForCurrentModeAndEvent && liveSession?.roundIndex === activeRoundIndex) {
      if (liveSession.stage === 'call') {
        const expiresAt = liveSession.roundExpiresAt || (liveSession.roundStartedAt ? liveSession.roundStartedAt + defaultDuration * 1000 : null);
        if (expiresAt) {
          const remaining = Math.floor((expiresAt - Date.now()) / 1000);
          if (remaining > 0 && remaining <= defaultDuration) {
            return remaining;
          }
        }
      }
    }
    return defaultDuration;
  });
  const [isPaused, setIsPaused] = useState(false);
  const [isTimerSyncing, setIsTimerSyncing] = useState<boolean>(true);

  // Authoritative break timer - strictly preserves original 2-minute deadline on reconnect
  const [breakTimeLeft, setBreakTimeLeft] = useState<number>(() => {
    if (isSessionForCurrentModeAndEvent && liveSession?.roundIndex === activeRoundIndex) {
      if (liveSession.stage === 'break') {
        const breakExpiresAt = liveSession.breakExpiresAt || (liveSession.breakStartedAt ? liveSession.breakStartedAt + defaultBreak * 1000 : null);
        if (breakExpiresAt) {
          const remaining = Math.max(0, Math.floor((breakExpiresAt - Date.now()) / 1000));
          return remaining;
        }
      }
    }
    return defaultBreak;
  });
  const [breakPaused, setBreakPaused] = useState(false);

  // Waiting room matchmaking state
  const [waitingCountdown, setWaitingCountdown] = useState<number | null>(null);
  const [foundPartnerName, setFoundPartnerName] = useState<string | null>(null);

  // Leave event confirmation modal
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showSessionInfoModal, setShowSessionInfoModal] = useState(false);

  const [icebreakerIdx, setIcebreakerIdx] = useState(0);

  // Preserve private notes and votes from persistent session or round history
  const [privateNotes, setPrivateNotes] = useState<string>(() => {
    if (liveSession && liveSession.eventId === activeEvent.EventID && liveSession.roundIndex === activeRoundIndex) {
      return liveSession.notes || '';
    }
    return isUserA ? currentRound?.UserA_Notes || '' : currentRound?.UserB_Notes || '';
  });

  const [selectedDecision, setSelectedDecision] = useState<'like' | 'pass' | null>(() => {
    if (liveSession && liveSession.eventId === activeEvent.EventID && liveSession.roundIndex === activeRoundIndex) {
      return liveSession.vote;
    }
    return isUserA
      ? currentRound?.UserA_Like !== null ? (currentRound?.UserA_Like ? 'like' : 'pass') : null
      : currentRound?.UserB_Like !== null ? (currentRound?.UserB_Like ? 'like' : 'pass') : null;
  });

  const [replayRequested, setReplayRequested] = useState(false);

  // LiveKit Server Gateway Status & Token State
  const [liveKitStatus, setLiveKitStatus] = useState<{
    configured: boolean;
    liveKitUrl: string | null;
    tokenGatewayReady: boolean;
  } | null>(null);

  const [liveKitToken, setLiveKitToken] = useState<string | null>(null);
  const [liveKitServerUrl, setLiveKitServerUrl] = useState<string | null>(null);
  const [liveKitError, setLiveKitError] = useState<string | null>(null);
  const [isRequestingToken, setIsRequestingToken] = useState<boolean>(false);

  // Real-time floating hearts state (non-verbal expressions of interest)
  const [floatingHearts, setFloatingHearts] = useState<Array<{ id: string; x: number; emoji: string }>>([]);
  const [isSendingHeart, setIsSendingHeart] = useState(false);
  const lastHeartIdRef = useRef<string | null>(null);

  // Server-authoritative round timer reference (shared, persisted, and tamper-proof)
  const serverRoundRef = useRef<{
    roundId: string;
    roundStartedAt: number;
    roundExpiresAt: number;
    breakStartedAt: number | null;
    breakExpiresAt: number | null;
    status: 'call' | 'break' | 'completed';
  } | null>(null);

  useEffect(() => {
    fetch('/api/livekit/status')
      .then(res => res.json())
      .then(data => setLiveKitStatus(data))
      .catch(() => {});
  }, []);

  // Restore server-recorded vote for this round on mount or round index change
  useEffect(() => {
    if (!currentUser.UserID || !activeEvent.EventID) return;
    fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/vote?userId=${currentUser.UserID}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.vote) {
          setSelectedDecision(data.vote.decision);
          setVoteSaved(true);
          if (data.vote.notes) {
            setPrivateNotes(data.vote.notes);
          }
        }
      })
      .catch(() => {});
  }, [activeEvent.EventID, activeRoundIndex, currentUser.UserID]);

  // Restore server-recorded consent and ready status for this round on mount or round index change
  useEffect(() => {
    if (!currentUser.UserID || !activeEvent.EventID) return;
    fetch(`/api/events/${activeEvent.EventID}/consent?userId=${currentUser.UserID}&roundIndex=${activeRoundIndex}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.isReady) {
          // If member is already marked ready for this round, ensure waiting room stage is active
          if (stageRef.current !== 'call') {
            stageRef.current = 'waiting_room';
            setStage('waiting_room');
          }
        }
      })
      .catch(() => {});
  }, [activeEvent.EventID, activeRoundIndex, currentUser.UserID]);

  // In Production Mode, acquire secure LiveKit room token when entering call stage with a compatible partner
  const fetchLiveKitRoomToken = useCallback(async () => {
    if (
      appMode !== 'production' ||
      stage !== 'call' ||
      !liveKitStatus?.configured ||
      !hasEligiblePartner ||
      intentionalDisconnectRef.current ||
      Boolean(moderatorRemovalNotice) ||
      hasEndedEarlyRef.current
    ) {
      return;
    }

    setIsRequestingToken(true);
    setLiveKitError(null);

    try {
      const isRegistered =
        activeEvent.ParticipantsList.includes(currentUser.UserID) ||
        activeEvent.EventID === 'evt_staging_dev';

      const res = await fetch('/api/livekit/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.UserID,
          userName: currentUser.FirstName,
          userAge: currentUser.Age,
          tier: currentUser.SubscriptionTier,
          isRegistered,
          partnerId: partner.UserID,
          partnerName: partner.FirstName,
          partnerAge: partner.Age,
          eventId: activeEvent.EventID,
          eventDate: activeEvent.EventDate,
          eventStartTime: activeEvent.EventStartTime,
          eventEndTime: activeEvent.EventEndTime,
          eventType: activeEvent.EventType,
          roundIndex: activeRoundIndex,
          userConsent: true,
          partnerConsent: true,
          mode: appMode,
          isStagingTest: activeEvent.EventID === 'evt_staging_dev',
        }),
      });

      const data = await res.json();
      if (data.success && data.token) {
        if (!intentionalDisconnectRef.current && stageRef.current === 'call') {
          setLiveKitToken(data.token);
          setLiveKitServerUrl(data.liveKitUrl);
          setLiveKitError(null);
        }
      } else {
        if (data.code === 'MODERATOR_REMOVED') {
          intentionalDisconnectRef.current = true;
          setLiveKitToken(null);
          setLiveKitServerUrl(null);
          setModeratorRemovalNotice({
            reason: data.error || 'A moderator removed you from this active round for safety review.',
          });
          return;
        }
        if (data.code === 'CALL_TERMINATED') {
          intentionalDisconnectRef.current = true;
          setLiveKitToken(null);
          setLiveKitServerUrl(null);
          setStage('break');
          return;
        }
        // Do NOT automatically exit the video call room on token acquisition delay or reconnection
        setLiveKitError(data.error || 'Waiting for mutual consent from partner...');
      }
    } catch (err: any) {
      setLiveKitError('LiveKit connection service error.');
    } finally {
      setIsRequestingToken(false);
    }
  }, [
    appMode,
    stage,
    liveKitStatus?.configured,
    hasEligiblePartner,
    moderatorRemovalNotice,
    activeEvent.EventID,
    currentUser.UserID,
    partner.UserID,
    activeRoundIndex,
  ]);

  useEffect(() => {
    fetchLiveKitRoomToken();
  }, [fetchLiveKitRoomToken]);

  const handleLiveKitDisconnect = useCallback((reason?: any) => {
    console.warn('LiveKit room disconnected in LiveRoundScreen, reason:', reason);
    setLiveKitToken(null);
    if (
      intentionalDisconnectRef.current ||
      Boolean(moderatorRemovalNotice) ||
      hasEndedEarlyRef.current ||
      stageRef.current !== 'call' ||
      timeLeft <= 0 ||
      reason === DisconnectReason.CLIENT_INITIATED ||
      reason === DisconnectReason.PARTICIPANT_REMOVED ||
      reason === DisconnectReason.ROOM_DELETED
    ) {
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        setModeratorRemovalNotice({
          reason: 'A moderator removed you from this active video round.',
        });
      }
      return;
    }
    // Only auto-reconnect on transient network drop during an active unbroken round
    showNotification('Video signal reconnecting...', 'pink');
    setTimeout(() => {
      if (
        !intentionalDisconnectRef.current &&
        !hasEndedEarlyRef.current &&
        stageRef.current === 'call' &&
        timeLeft > 0
      ) {
        fetchLiveKitRoomToken();
      }
    }, 1500);
  }, [timeLeft, moderatorRemovalNotice, fetchLiveKitRoomToken, showNotification]);

  const handleLiveKitError = useCallback((err: Error) => {
    console.warn('LiveKit signal stream error caught in LiveRoundScreen:', err);
    if (
      intentionalDisconnectRef.current ||
      Boolean(moderatorRemovalNotice) ||
      hasEndedEarlyRef.current ||
      stageRef.current !== 'call' ||
      timeLeft <= 0
    ) {
      return;
    }
    setTimeout(() => {
      if (!intentionalDisconnectRef.current && stageRef.current === 'call' && timeLeft > 0) {
        fetchLiveKitRoomToken();
      }
    }, 2000);
  }, [timeLeft, moderatorRemovalNotice, fetchLiveKitRoomToken]);

  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Camera preview setup
  useEffect(() => {
    let isMounted = true;
    async function setupCamera() {
      // In production mode with LiveKit, release any active stream immediately so LiveKit WebRTC has exclusive hardware camera access on Android/iOS
      if (appMode === 'production' && (liveKitToken || isRequestingToken)) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(t => t.stop());
          streamRef.current = null;
        }
        return;
      }

      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && cameraOn) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 } },
            audio: false,
          });
          if (isMounted) {
            streamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
              localVideoRef.current.playsInline = true;
              localVideoRef.current.muted = true;
              localVideoRef.current.play().catch(e => console.warn('Local video play warning:', e));
            }
          } else {
            stream.getTracks().forEach(t => t.stop());
          }
        }
      } catch (e) {
        console.warn('LiveRoundScreen preview error:', e);
      }
    }

    if (isEligible) {
      setupCamera();
    }

    return () => {
      isMounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOn, isEligible, appMode, liveKitToken, isRequestingToken]);

  // Ensure local video element attaches preview stream when mounted
  useEffect(() => {
    if (localVideoRef.current && streamRef.current && cameraOn) {
      localVideoRef.current.srcObject = streamRef.current;
      localVideoRef.current.playsInline = true;
      localVideoRef.current.muted = true;
      localVideoRef.current.play().catch(e => console.warn('Local video play warning:', e));
    }
  }, [cameraOn]);

  // Synchronize server-authoritative shared round timer
  const syncServerRoundTimer = useCallback(async (createIfMissing = false) => {
    setIsTimerSyncing(true);
    try {
      // If user has explicitly advanced to waiting room, never let round timer override it
      if (stageRef.current === 'waiting_room') {
        return null;
      }

      const partnerIdParam = partner?.UserID || '';
      const url = `/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/timer?userId=${currentUser.UserID}&partnerId=${partnerIdParam}`;
      let res = await fetch(url);

      if (!res.ok && createIfMissing) {
        res = await fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/timer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.UserID,
            partnerId: partnerIdParam,
            roundDurationSeconds: defaultDuration,
            breakDurationSeconds: defaultBreak,
            mode: appMode,
            forceFresh: false,
          }),
        });
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.round) {
          const round = data.round;
          const now = Date.now();

          // CRITICAL: If current member was removed from this active round by a moderator, immediately disconnect & block re-entry
          if (round.userRemovedByModerator) {
            intentionalDisconnectRef.current = true;
            if (disconnectLiveKitRoomRef.current) {
              disconnectLiveKitRoomRef.current().catch(() => {});
            }
            setLiveKitToken(null);
            setLiveKitServerUrl(null);
            if (streamRef.current) {
              streamRef.current.getTracks().forEach(t => {
                try {
                  t.stop();
                } catch (e) {}
              });
              streamRef.current = null;
            }
            clearLiveSession();
            setModeratorRemovalNotice({
              reason: round.removalReason || 'A moderator removed you from this active round for safety review.',
              removedBy: round.removedBy,
              removedAt: round.removedAt,
            });
            return round;
          }

          // CRITICAL: If client is currently in waiting room, NEVER hijack stage back to 'break' or 'call'!
          if ((stageRef.current as string) === 'waiting_room') {
            return round;
          }

          const userEndedEarly = Boolean(round.userEndedEarly || round.callTerminated || isLocallyEndedEarly() || hasEndedEarlyRef.current);

          // If current user ended early or call terminated or is in break, keep them in break stage strictly (never bounce back to call)
          if (userEndedEarly || round.userStage === 'break' || stageRef.current === 'break') {
            intentionalDisconnectRef.current = true;
            if (disconnectLiveKitRoomRef.current) {
              disconnectLiveKitRoomRef.current().catch(() => {});
            }
            serverRoundRef.current = {
              roundId: round.roundId,
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: round.breakStartedAt,
              breakExpiresAt: round.breakExpiresAt,
              status: round.status,
            };

            setStage('break');
            setTimeLeft(0);
            setLiveKitToken(null);
            setLiveKitServerUrl(null);
            if (streamRef.current) {
              streamRef.current.getTracks().forEach(t => t.stop());
              streamRef.current = null;
            }
            if (round.remainingBreakSeconds !== undefined) {
              setBreakTimeLeft(round.remainingBreakSeconds);
            }

            saveLiveSession({
              stage: 'break',
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: round.breakStartedAt || now,
              breakExpiresAt: round.breakExpiresAt,
              roundDurationSeconds: round.roundDurationSeconds,
              breakDurationSeconds: round.breakDurationSeconds,
              hasEndedEarly: userEndedEarly,
              lastActive: now,
              mode: appMode,
            });
            return round;
          }

          // Active 5-minute video call in progress for this participant
          if (round.status === 'call' && !round.isExpired && !userEndedEarly) {
            serverRoundRef.current = {
              roundId: round.roundId,
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: round.breakStartedAt,
              breakExpiresAt: round.breakExpiresAt,
              status: round.status,
            };

            if (stageRef.current === 'call') {
              setStage('call');
            }
            setTimeLeft(round.remainingSeconds);
            saveLiveSession({
              stage: 'call',
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: null,
              breakExpiresAt: null,
              roundDurationSeconds: round.roundDurationSeconds,
              breakDurationSeconds: round.breakDurationSeconds,
              lastActive: now,
              mode: appMode,
            });
            return round;
          }

          // Both participants moved to break when 5-minute round has expired on server or marked completed
          if (round.status === 'break' || round.isExpired || round.status === 'completed') {
            serverRoundRef.current = {
              roundId: round.roundId,
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: round.breakStartedAt,
              breakExpiresAt: round.breakExpiresAt,
              status: round.status,
            };

            setStage('break');
            setTimeLeft(0);
            setLiveKitToken(null);
            if (streamRef.current) {
              streamRef.current.getTracks().forEach(t => t.stop());
              streamRef.current = null;
            }
            if (round.remainingBreakSeconds !== undefined) {
              setBreakTimeLeft(round.remainingBreakSeconds);
            }

            saveLiveSession({
              stage: 'break',
              roundStartedAt: round.roundStartedAt,
              roundExpiresAt: round.roundExpiresAt,
              breakStartedAt: round.breakStartedAt || now,
              breakExpiresAt: round.breakExpiresAt,
              roundDurationSeconds: round.roundDurationSeconds,
              breakDurationSeconds: round.breakDurationSeconds,
              lastActive: now,
              mode: appMode,
            });
            return round;
          }
        }
      }
    } catch (err) {
      console.warn('Server round timer sync failed:', err);
    } finally {
      setIsTimerSyncing(false);
    }
    return null;
  }, [activeEvent.EventID, activeRoundIndex, currentUser.UserID, partner?.UserID, defaultDuration, defaultBreak, appMode, saveLiveSession, clearLiveSession]);

  // Initial synchronization upon entering round or changing index
  useEffect(() => {
    syncServerRoundTimer(true);
  }, [activeRoundIndex, activeEvent.EventID, syncServerRoundTimer]);

  // Real-Time 1-Second Wall-Clock Interval bound to server expiration timestamp
  useEffect(() => {
    if (!isEligible) return;

    const timer = setInterval(() => {
      const now = Date.now();
      const synchronizedNow = now + (serverTimeOffset || 0);
      const serverRound = serverRoundRef.current;

      // While initial timer sync is in flight and we don't have authoritative server round yet,
      // pause local decrement to prevent premature expiry or desynchronization
      if (isTimerSyncing && !serverRound) {
        return;
      }

      if (stage === 'call' && !isPaused) {
        // Authoritative expiration calculation:
        // Prioritize server expiration timestamp.
        // Fall back to clean round timer starting from callMountTimeRef so fresh calls start at 5:00.
        let expiresAt = serverRound?.roundExpiresAt;
        if (!expiresAt) {
          const isRecent = Boolean(liveSession?.roundStartedAt && (now - liveSession.roundStartedAt < defaultDuration * 1000));
          expiresAt = isRecent ? (liveSession!.roundStartedAt + defaultDuration * 1000) : (callMountTimeRef.current + defaultDuration * 1000);
        }

        const remaining = Math.max(0, Math.floor((expiresAt - synchronizedNow) / 1000));
        setTimeLeft(remaining);

        // Transition to break immediately when server expiration has passed;
        // require 8s only for freshly initialized fallback timers without server confirmation
        const screenElapsedMs = now - callMountTimeRef.current;
        const canTransitionExpired = serverRound ? (remaining <= 0) : (remaining <= 0 && screenElapsedMs >= 8000);
        if (canTransitionExpired) {
          // Exactly 5 minutes have elapsed!
          // Server and client automatically end video round, disconnect LiveKit, and show voting screen
          setStage('break');
          setTimeLeft(0);
          setLiveKitToken(null);
          if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop());
            streamRef.current = null;
          }
          setBreakTimeLeft(defaultBreak);

          if (serverRound) {
            serverRound.status = 'break';
            serverRound.breakStartedAt = expiresAt;
            serverRound.breakExpiresAt = expiresAt + defaultBreak * 1000;
          }

          saveLiveSession({
            stage: 'break',
            breakStartedAt: expiresAt,
            lastActive: now,
            mode: appMode,
          });

          // Enforce server-side round status transition to break
          fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/timer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: currentUser.UserID,
              partnerId: partner?.UserID || '',
              action: 'end_round',
              mode: appMode,
            }),
          }).catch(() => {});

          showNotification('5-minute round concluded! Video date ended. Please cast your confidential vote.', 'pink');
        }
      } else if (stage === 'break' && !breakPaused) {
        const userBreakStarted = serverRound?.breakStartedAt || liveSession?.breakStartedAt;
        let breakExpiresAt = serverRound?.breakExpiresAt || (userBreakStarted ? userBreakStarted + defaultBreak * 1000 : synchronizedNow + defaultBreak * 1000);
        if (userBreakStarted && breakExpiresAt > userBreakStarted + defaultBreak * 1000) {
          breakExpiresAt = userBreakStarted + defaultBreak * 1000;
        }
        const remainingBreak = Math.max(0, Math.min(defaultBreak, Math.floor((breakExpiresAt - synchronizedNow) / 1000)));
        setBreakTimeLeft(remainingBreak);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [stage, isPaused, breakPaused, isTimerSyncing, liveSession, isEligible, activeEvent.EventID, activeRoundIndex, currentUser.UserID, partner?.UserID, defaultDuration, defaultBreak, appMode, saveLiveSession, showNotification, serverTimeOffset]);

  // Periodic server timer resync every 2.5 seconds during active calls to enforce timer & moderator/safety disconnects
  useEffect(() => {
    if (!isEligible || stage === 'waiting_room' || Boolean(moderatorRemovalNotice)) return;

    const syncInterval = setInterval(() => {
      syncServerRoundTimer(false);
    }, stage === 'call' ? 2500 : 3500);

    return () => clearInterval(syncInterval);
  }, [isEligible, stage, moderatorRemovalNotice, syncServerRoundTimer]);

  // Tab switching, browser backgrounding, and phone sleep recovery listener
  useEffect(() => {
    const handleVisibilityOrResume = () => {
      if (document.visibilityState === 'visible') {
        syncServerRoundTimer(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrResume);
    window.addEventListener('focus', handleVisibilityOrResume);
    window.addEventListener('pageshow', handleVisibilityOrResume);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrResume);
      window.removeEventListener('focus', handleVisibilityOrResume);
      window.removeEventListener('pageshow', handleVisibilityOrResume);
    };
  }, [syncServerRoundTimer]);

  // Send real-time heart reaction to speed dating partner
  const sendHeartReaction = async () => {
    if (isSendingHeart) return;
    setIsSendingHeart(true);

    const heartId = `rx_${Date.now()}`;
    const emojis = ['❤️', '💖', '💕', '💓', '💗'];
    const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
    const randomX = Math.floor(Math.random() * 60) + 20;

    setFloatingHearts(prev => [...prev, { id: heartId, x: randomX, emoji: randomEmoji }]);
    setTimeout(() => {
      setFloatingHearts(prev => prev.filter(h => h.id !== heartId));
    }, 2400);

    try {
      confetti({
        particleCount: 25,
        spread: 55,
        origin: { y: 0.8 },
        colors: ['#FF2E93', '#FF147E', '#E11D48'],
      });
    } catch (e) {}

    showNotification(`You sent a heart to ${partner.FirstName}! 💕`, 'pink');

    try {
      await fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/reaction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.UserID,
          userName: currentUser.FirstName,
          partnerId: partner.UserID,
        }),
      });
    } catch (e) {
      console.warn('Failed to send heart reaction:', e);
    } finally {
      setTimeout(() => setIsSendingHeart(false), 800);
    }
  };

  // Poll for partner's heart reactions every 2.5 seconds during live video call
  useEffect(() => {
    if (stage !== 'call' || !isEligible) return;

    const pollInterval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/reactions?userId=${currentUser.UserID}&partnerId=${partner.UserID}&since=${Date.now() - 4000}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.reactions)) {
            for (const rx of data.reactions) {
              if (rx.senderId !== currentUser.UserID && rx.id !== lastHeartIdRef.current) {
                lastHeartIdRef.current = rx.id;
                const emojis = ['❤️', '💖', '💕', '💓', '💗'];
                const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
                const randomX = Math.floor(Math.random() * 60) + 20;

                setFloatingHearts(prev => [...prev, { id: rx.id, x: randomX, emoji: randomEmoji }]);
                setTimeout(() => {
                  setFloatingHearts(prev => prev.filter(h => h.id !== rx.id));
                }, 2400);

                showNotification(`${partner.FirstName} sent you a heart! 💕`, 'pink');
              }
            }
          }
        }
      } catch (e) {}
    }, 2500);

    return () => clearInterval(pollInterval);
  }, [stage, isEligible, activeEvent.EventID, activeRoundIndex, currentUser.UserID, partner.UserID, partner.FirstName, showNotification]);

  // Waiting room matchmaking pulse
  useEffect(() => {
    if (stage !== 'waiting_room' || !isEligible) return;

    let isMounted = true;
    const currentRoundIdx = activeRoundIndex;
    const totalEventRounds = targetTotalRounds;

    if (currentRoundIdx >= totalEventRounds) {
      clearLiveSession();
      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#FF2E93', '#FF147E', '#E11D48'],
        });
      } catch (e) {}
      setCurrentView('results');
      return;
    }

    const currentTargetRound = eventRounds[currentRoundIdx];
    const targetPartnerId = serverMatchedPartnersRef.current[currentRoundIdx] || (currentTargetRound ? (currentTargetRound.UserA === currentUser.UserID ? currentTargetRound.UserB : currentTargetRound.UserA) : '');
    const targetPartner = users.find(u => u.UserID === targetPartnerId);

    // Poll server matchmaking / consent
    let hasTriggeredMatch = false;
    const checkInterval = setInterval(async () => {
      if (hasTriggeredMatch) return;
      try {
        const res = await fetch(`/api/events/${activeEvent.EventID}/match-status/${currentUser.UserID}?roundIndex=${currentRoundIdx}`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'matched') {
            if (isMounted && !hasTriggeredMatch) {
              hasTriggeredMatch = true;
              if (data.partner?.userId) {
                const matchedId = String(data.partner.userId);
                setServerMatchedPartners(prev =>
                  prev[currentRoundIdx] === matchedId ? prev : { ...prev, [currentRoundIdx]: matchedId }
                );
              }
              setFoundPartnerName(data.partner?.userName || targetPartner?.FirstName || 'Next Partner');
              setWaitingCountdown(prev => (prev !== null ? prev : 3));
              clearInterval(checkInterval);
            }
            return;
          }
        }
      } catch (e) {}
    }, 2000);

    return () => {
      isMounted = false;
      clearInterval(checkInterval);
    };
  }, [stage, activeRoundIndex, targetTotalRounds, eventRounds, isEligible, activeEvent.EventID, currentUser.UserID, users, setCurrentView, clearLiveSession]);

  // Waiting room 3-2-1 countdown into call
  useEffect(() => {
    if (waitingCountdown === null) return;
    if (waitingCountdown <= 0) {
      const targetIdx = activeRoundIndex;
      const now = Date.now();
      callMountTimeRef.current = now;
      hasEndedEarlyRef.current = false;
      stageRef.current = 'call';
      setStage('call');
      setTimeLeft(defaultDuration);
      setBreakTimeLeft(defaultBreak);
      setSelectedDecision(null);
      setPrivateNotes('');
      setVoteSaved(false);
      setWaitingCountdown(null);
      setFoundPartnerName(null);

      const nextRound = eventRounds[targetIdx];
      const nextPartnerId = serverMatchedPartners[targetIdx] || (nextRound ? (nextRound.UserA === currentUser.UserID ? nextRound.UserB : nextRound.UserA) : '');

      // Clear sessionStorage for this round
      try {
        const endedEarlyKey = `sml_ended_early_${activeEvent.EventID}_${targetIdx}_${currentUser.UserID}`;
        window.sessionStorage?.removeItem(endedEarlyKey);
      } catch (e) {}

      // Initialize fresh 5-minute round on server for this next date
      fetch(`/api/events/${activeEvent.EventID}/rounds/${targetIdx}/timer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.UserID,
          partnerId: nextPartnerId,
          roundDurationSeconds: defaultDuration,
          breakDurationSeconds: defaultBreak,
          mode: appMode,
          forceFresh: false,
        }),
      })
        .then(r => r.json())
        .then(data => {
          if (data.success && data.round) {
            serverRoundRef.current = data.round;
            setTimeLeft(data.round.remainingSeconds);
          }
        })
        .catch(err => console.warn('Failed to start next round timer on server:', err));

      saveLiveSession({
        roundIndex: targetIdx,
        stage: 'call',
        roundStartedAt: now,
        breakStartedAt: null,
        vote: null,
        notes: '',
        partnerId: nextPartnerId,
        lastActive: now,
        hasEndedEarly: false,
      });
      return;
    }

    const timer = setTimeout(() => {
      setWaitingCountdown(prev => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [waitingCountdown, activeRoundIndex, eventRounds, serverMatchedPartners, activeEvent.EventID, currentUser.UserID, defaultDuration, defaultBreak, appMode, saveLiveSession, setActiveRoundIndex]);

  // Immediately & genuinely disconnect active video call (hardware tracks + LiveKit SFU room + server session)
  const performRealCallDisconnect = useCallback(async (opts?: {
    reason?: string;
    endForBoth?: boolean;
  }) => {
    if (isEndingRound) return;
    setIsEndingRound(true);
    setEndRoundError(null);

    const now = Date.now();
    intentionalDisconnectRef.current = true;
    hasEndedEarlyRef.current = true;
    stageRef.current = 'break';

    // 1. Disconnect LiveKit WebRTC room first if active
    try {
      if (disconnectLiveKitRoomRef.current) {
        await disconnectLiveKitRoomRef.current();
      }
    } catch (e) {
      console.warn('Error disconnecting LiveKit room:', e);
    }

    // 2. Immediately terminate local camera/mic hardware tracks
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => {
          try {
            track.stop();
          } catch (e) {}
        });
        streamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    } catch (e) {
      console.warn('Error stopping local media tracks:', e);
    }
    setLiveKitToken(null);
    setLiveKitServerUrl(null);

    // 3. Immediately move client to break screen and lock re-entry for this round
    setStage('break');
    setTimeLeft(0);
    setBreakTimeLeft(defaultBreak);

    const endedEarlyKey = `sml_ended_early_${activeEvent.EventID}_${activeRoundIndex}_${currentUser.UserID}`;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(endedEarlyKey, 'true');
      }
    } catch (e) {}

    if (serverRoundRef.current) {
      serverRoundRef.current.status = 'break';
      serverRoundRef.current.breakStartedAt = now;
      serverRoundRef.current.breakExpiresAt = now + defaultBreak * 1000;
    }

    saveLiveSession({
      roundIndex: activeRoundIndex,
      stage: 'break',
      breakStartedAt: now,
      hasEndedEarly: true,
      lastActive: now,
      mode: appMode,
      partnerId: partner.UserID,
    });

    showNotification(`Video call with ${partner.FirstName} disconnected.`, 'pink');

    // 4. Disconnect server-side session & LiveKit SFU participant via /end-call
    try {
      const res = await fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/end-call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.UserID,
          partnerId: partner?.UserID || '',
          reason: opts?.reason || 'user_ended_call',
          endForBoth: Boolean(opts?.endForBoth),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.remainingBreakSeconds !== undefined) {
        setBreakTimeLeft(data.remainingBreakSeconds);
      }
    } catch (err: any) {
      console.warn('Server end-call disconnect failed:', err);
      setEndRoundError(err.message || 'Local call disconnected, but server sync encountered an error. Tap Retry Sync below.');
    } finally {
      setIsEndingRound(false);
    }
  }, [
    isEndingRound,
    defaultBreak,
    activeEvent.EventID,
    activeRoundIndex,
    currentUser.UserID,
    partner?.UserID,
    partner?.FirstName,
    appMode,
    saveLiveSession,
    showNotification,
  ]);

  const handleEndRoundAndVote = async () => {
    await performRealCallDisconnect({ reason: 'user_ended_early', endForBoth: false });
  };

  const enterBreakStage = () => {
    handleEndRoundAndVote();
  };

  const openLiveRoundReportModal = useCallback(() => {
    if (!partner) return;
    setReportModalTarget(partner, {
      source: 'live_video_round',
      eventId: activeEvent.EventID,
      eventName: activeEvent.EventName,
      roundIndex: activeRoundIndex,
      roundNumber: activeRoundIndex + 1,
      roundId: serverRoundRef.current?.roundId || currentRound?.RoundID,
      participants: [
        {
          userId: currentUser.UserID,
          name: `${currentUser.FirstName} ${currentUser.LastName}`.trim(),
          role: 'reporter',
        },
        {
          userId: partner.UserID,
          name: `${partner.FirstName} ${partner.LastName}`.trim(),
          role: 'reported',
        },
      ],
      onAfterSubmitEndCall: async () => {
        await performRealCallDisconnect({ reason: 'safety_report', endForBoth: false });
      },
    });
  }, [
    partner,
    setReportModalTarget,
    activeEvent.EventID,
    activeEvent.EventName,
    activeRoundIndex,
    currentRound?.RoundID,
    currentUser.UserID,
    currentUser.FirstName,
    currentUser.LastName,
    performRealCallDisconnect,
  ]);

  const handleDecision = async (decision: 'like' | 'pass') => {
    if (isSubmittingVote || isAdvancing) return;
    setIsSubmittingVote(true);
    setVoteError(null);
    setVoteSaved(false);
    setSelectedDecision(decision);

    try {
      // Do not claim a vote is saved until the server confirms it.
      const res = await fetch(`/api/events/${activeEvent.EventID}/rounds/${activeRoundIndex}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.UserID,
          partnerId: partner.UserID,
          decision,
          notes: privateNotes,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to record vote (HTTP ${res.status})`);
      }

      if (currentRound) {
        submitRoundDecision(currentRound.RoundID, decision === 'like', privateNotes);
      }
      saveLiveSession({ vote: decision, notes: privateNotes, votedAt: Date.now() });
      setVoteSaved(true);

      // If the break has already expired when the vote saves, immediately advance automatically!
      if (breakTimeLeft <= 0) {
        setTimeout(() => {
          handleNextDateClick();
        }, 150);
      }

      if (decision === 'like') {
        try {
          confetti({
            particleCount: 40,
            spread: 60,
            origin: { y: 0.8 },
            colors: ['#FF2E93', '#FFE600'],
          });
        } catch (e) {}

        if (data.isMutualMatch) {
          showNotification(`It's a Mutual Match with ${partner.FirstName}! Mutual likes unlock messaging in Matches. ❤️⚡`, 'pink');
        } else {
          showNotification(`You liked ${partner.FirstName}! Mutual likes unlock messaging in Matches.`, 'pink');
        }
      } else {
        showNotification('Pass recorded privately. Your choices remain strictly confidential.', 'info');
      }
    } catch (err: any) {
      console.warn('Failed to submit confidential vote:', err);
      setVoteSaved(false);
      setVoteError(err.message || 'Failed to record vote. Please retry.');
    } finally {
      setIsSubmittingVote(false);
    }
  };

  const handleNotesChange = (text: string) => {
    setPrivateNotes(text);
    // Notes must never submit a Like/Pass ballot; only the vote buttons can.
    saveLiveSession({ notes: text });
  };

  const handleNextDateClick = useCallback(async () => {
    if (isAdvancing || isAdvancingRef.current || isSubmittingVote) return;

    // A locally selected ballot is not enough: the server must confirm the save.
    // If there is an eligible partner, vote must be confirmed by server before advancing.
    if (hasEligiblePartner && partner) {
      if (!selectedDecision || !voteSaved) {
        setVoteError(`Please select and save a Like or Pass vote for ${partner.FirstName} before advancing.`);
        return;
      }
    }

    const nextIndex = activeRoundIndex + 1;
    const totalEventRounds = targetTotalRounds;

    // Prevent duplicate advancement
    if (hasAutoAdvancedRoundRef.current === activeRoundIndex) return;
    hasAutoAdvancedRoundRef.current = activeRoundIndex;
    isAdvancingRef.current = true;
    setIsAdvancing(true);
    setVoteError(null);

    if (nextIndex < totalEventRounds) {
      const nextRound = eventRounds[nextIndex];
      const nextPartnerId = nextRound ? (nextRound.UserA === currentUser.UserID ? nextRound.UserB : nextRound.UserA) : '';

      try {
        // Register consent and queue presence *before* leaving the ballot.
        // The member must be able to retry if matchmaking rejects or fails.
        if (nextPartnerId) {
          const consentRes = await fetch(`/api/events/${activeEvent.EventID}/consent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: currentUser.UserID,
              partnerId: nextPartnerId,
              roundIndex: nextIndex,
              isReady: true,
            }),
          });
          const consentData = await consentRes.json().catch(() => ({}));
          if (!consentRes.ok || !consentData.success) {
            throw new Error(consentData.error || 'Unable to register readiness.');
          }
        }

        const queueRes = await fetch(`/api/events/${activeEvent.EventID}/match-queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.UserID,
            userName: currentUser.FirstName,
            userAge: currentUser.Age,
            gender: currentUser.Gender,
            interestedIn: currentUser.InterestedIn,
            tier: currentUser.SubscriptionTier,
            isRegistered: activeEvent.ParticipantsList.includes(currentUser.UserID),
            roundIndex: nextIndex,
            isReady: true,
            eventId: activeEvent.EventID,
          }),
        });
        const queueData = await queueRes.json().catch(() => ({}));
        if (!queueRes.ok || !queueData.success) {
          throw new Error(queueData.error || 'Unable to join the next date waiting room.');
        }

        try {
          const endedEarlyKey = `sml_ended_early_${activeEvent.EventID}_${activeRoundIndex}_${currentUser.UserID}`;
          window.sessionStorage?.removeItem(endedEarlyKey);
          const completedKey = `sml_round_completed_${activeEvent.EventID}_${activeRoundIndex}_${currentUser.UserID}`;
          window.sessionStorage?.setItem(completedKey, 'true');
        } catch (e) {}

        const matchedServerPartnerId =
          queueData.status === 'matched' && queueData.partner?.userId
            ? String(queueData.partner.userId)
            : '';
        if (matchedServerPartnerId) {
          setServerMatchedPartners(prev =>
            prev[nextIndex] === matchedServerPartnerId ? prev : { ...prev, [nextIndex]: matchedServerPartnerId }
          );
        }

        hasEndedEarlyRef.current = false;
        stageRef.current = 'waiting_room';
        setStage('waiting_room');
        setSelectedDecision(null);
        setPrivateNotes('');
        setVoteSaved(false);
        serverRoundRef.current = null;
        setWaitingCountdown(matchedServerPartnerId ? 3 : null);
        setFoundPartnerName(matchedServerPartnerId ? (queueData.partner?.userName || 'Next Partner') : null);
        setActiveRoundIndex(nextIndex);
        saveLiveSession({
          roundIndex: nextIndex,
          stage: 'waiting_room',
          vote: null,
          notes: '',
          hasEndedEarly: false,
          isReady: true,
          partnerId: matchedServerPartnerId || nextPartnerId,
        });
        showNotification('Waiting for your next date...', 'info');
      } catch (err: any) {
        console.warn('Failed to enter next date queue:', err);
        // Reset auto-advance ref on queue failure so member can retry, while preserving their saved vote
        hasAutoAdvancedRoundRef.current = null;
        isAdvancingRef.current = false;
        setVoteError(err.message || 'Unable to join the next date waiting room. Your vote is securely saved.');
        showNotification('Could not join next date. Your vote is still saved. Tap Retry to proceed.', 'info');
      } finally {
        setIsAdvancing(false);
        isAdvancingRef.current = false;
      }
    } else {
      // No more scheduled rounds: automatically reveal results rather than waiting forever.
      clearLiveSession();
      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#FF2E93', '#FF147E', '#E11D48'],
        });
      } catch (e) {}
      setCurrentView('results');
      showNotification('Your speed dating rounds are complete! Revealing mutual matches...', 'pink');
      setIsAdvancing(false);
      isAdvancingRef.current = false;
    }
  }, [
    isAdvancing,
    isSubmittingVote,
    hasEligiblePartner,
    partner,
    selectedDecision,
    voteSaved,
    activeRoundIndex,
    targetTotalRounds,
    activeEvent,
    eventRounds,
    currentUser,
    saveLiveSession,
    clearLiveSession,
    setCurrentView,
    showNotification,
    setActiveRoundIndex,
  ]);

  // Automatic progression: When break reaches 0 and vote is saved (or no partner), advance automatically!
  useEffect(() => {
    if (stage !== 'break') return;
    if (breakTimeLeft > 0) return;
    if (isAdvancing || isAdvancingRef.current || isSubmittingVote) return;
    if (hasAutoAdvancedRoundRef.current === activeRoundIndex) return;

    if (hasEligiblePartner && partner) {
      if (!selectedDecision || !voteSaved) {
        // Vote not yet cast or saved - stay on voting screen with clear prompt
        return;
      }
    }

    // Both conditions met: break is at 0 and vote is saved (or no partner to vote on)
    handleNextDateClick();
  }, [
    stage,
    breakTimeLeft,
    voteSaved,
    selectedDecision,
    hasEligiblePartner,
    partner,
    isAdvancing,
    isSubmittingVote,
    activeRoundIndex,
    handleNextDateClick,
  ]);

  const handleSkipRound = () => {
    if (currentRound) {
      skipRound(currentRound.RoundID);
    }
    enterBreakStage();
  };

  const handleSimulatePartnerUnavailable = () => {
    if (currentRound) {
      handlePartnerUnavailable(currentRound.RoundID);
    }
  };

  const handleConfirmLeaveEvent = () => {
    setShowLeaveModal(false);
    leaveEvent(activeEvent.EventID);
  };

  const formatMinutes = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const currentIcebreaker = ICEBREAKER_QUESTIONS[icebreakerIdx % ICEBREAKER_QUESTIONS.length];

  // Gating for non-Premium Plus
  if (!isEligible) {
    return (
      <div className="max-w-xl mx-auto p-8 sm:p-10 rounded-3xl bg-white border border-pink-200 shadow-xl text-center space-y-5 my-8">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-300 mx-auto flex items-center justify-center text-[#B45309] shadow-sm">
          <Crown className="w-8 h-8" />
        </div>

        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#92400E] font-heading">
            Event Access Notice
          </span>
          <h2 className="text-2xl font-bold text-[#111827] font-heading mt-1">
            {premiumPlusPromoActive && currentUser.EmailVerified !== true
              ? 'Verify your email for Free Dec 13–27 Premium Plus'
              : 'Premium Plus Required'}
          </h2>
          <p className="text-xs sm:text-sm text-[#111827] font-medium mt-2">
            {premiumPlusPromoActive && currentUser.EmailVerified !== true
              ? 'Premium Plus is FREE for 14 days (December 13–27, 2026) for email-verified members — including nightly 7 PM ET events with no card required.'
              : 'Live speed-dating events require an active Premium Plus ($14.99/mo) membership.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => setCurrentView('friday')}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl btn-pink-gradient text-xs font-bold cursor-pointer"
          >
            Back to Events &amp; Waiting List
          </button>
          <button
            onClick={() => setCurrentView('pricing')}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 text-[#111827] hover:bg-slate-200 text-xs font-bold cursor-pointer"
          >
            View Membership Plans
          </button>
        </div>
      </div>
    );
  }

  // Moderator removal block screen
  if (moderatorRemovalNotice) {
    return (
      <div className="max-w-xl mx-auto p-8 sm:p-10 rounded-3xl bg-white border-2 border-red-300 shadow-xl text-center space-y-5 my-8">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-300 mx-auto flex items-center justify-center text-[#B91C1C] shadow-sm">
          <Ban className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B] font-heading">
            Active Round Disconnected · Moderator Action
          </span>
          <h2 className="text-2xl font-bold text-[#111827] font-heading">
            Removed from Active Video Round
          </h2>
          <p className="text-xs sm:text-sm text-[#111827] font-medium max-w-md mx-auto leading-relaxed">
            {moderatorRemovalNotice.reason}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setModeratorRemovalNotice(null);
              leaveEvent(activeEvent.EventID);
            }}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold cursor-pointer"
          >
            Leave Event &amp; Return
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Top Banner Notice */}
      {isOwner ? (
        <div className={`px-4 py-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
          appMode === 'demonstration'
            ? 'bg-purple-50/80 border-purple-200 text-purple-900'
            : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
        }`}>
          <div className="flex items-center gap-2 font-medium">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${appMode === 'demonstration' ? 'text-purple-800' : 'text-[#047857]'}`} />
            <span className="text-[#111827]">
              {appMode === 'demonstration' ? (
                <>
                  <strong>Simulated Demonstration Sandbox:</strong> Real video signaling is in simulation mode. 5-min rounds, private secret ballots, 2-min breaks, and consent-based Next Date operate in real time with simulated partner audio.
                </>
              ) : (
                <>
                  <strong>Live Production Speed Dating:</strong> Real consenting members connected via LiveKit WebRTC SFU. End-to-end encrypted video, 5-min speed date rounds, and mutual consent Next Date matching.
                </>
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setShowSessionInfoModal(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#065F46] border border-emerald-300 font-bold transition-colors cursor-pointer text-[11px]"
              title="View persistent session state and backend services checklist"
            >
              <span className="w-2 h-2 rounded-full bg-[#047857] animate-pulse" />
              <span>Persistent Session Active</span>
            </button>
            <span className="font-bold text-[#111827] bg-white px-2.5 py-1 rounded-xl border border-pink-300 text-[11px]">
              {activeEvent.DayOfWeek} at {activeEvent.TimeZone}
            </span>
            <button
              onClick={() => setShowLeaveModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-rose-50 text-[#BE123C] border border-rose-300 font-bold transition-colors cursor-pointer text-[11px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave Event</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-4 py-2.5 rounded-2xl border border-pink-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-[#111827]">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#BE185D]" />
            <span>{activeEvent.EventName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="font-bold text-[#111827] bg-pink-50 px-2.5 py-1 rounded-xl border border-pink-300 text-[11px]">
              {activeEvent.DayOfWeek} at {activeEvent.TimeZone}
            </span>
            <button
              onClick={() => setShowLeaveModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-rose-50 text-[#BE123C] border border-rose-300 font-bold transition-colors cursor-pointer text-[11px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave Event</span>
            </button>
          </div>
        </div>
      )}

      {/* STAGE 1: ACTIVE 5-MINUTE VIDEO ROUND */}
      {stage === 'call' && (
        <div className="space-y-4">
          {/* Status Header */}
          <div className="p-4 rounded-3xl bg-white border border-pink-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowLeaveModal(true)}
                className="w-9 h-9 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#111827] flex items-center justify-center transition-colors"
                title="Leave event"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-pink-50 text-[#BE185D] border border-pink-300 font-heading">
                    Round {activeRoundIndex + 1} of {targetTotalRounds}
                  </span>
                  <span className="text-xs text-[#111827] font-bold">·</span>
                  <span className="text-xs font-semibold text-[#111827]">
                    5-Minute One-on-One Speed Date
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#111827] font-heading mt-0.5">
                  Dating with {partner?.FirstName || 'Your Speed Dating Match'}
                </h1>
              </div>
            </div>

            {/* Countdown Clock & Live Reaction Controls */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {isTimerSyncing && !serverRoundRef.current ? (
                <div
                  className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl border font-mono font-bold text-xs sm:text-sm bg-pink-50 border-pink-300 text-[#BE185D] shadow-2xs"
                  title="Synchronizing authoritative round timer with server..."
                >
                  <span className="w-3.5 h-3.5 border-2 border-[#BE185D] border-t-transparent rounded-full animate-spin" />
                  <span className="tracking-tight font-sans font-bold">Reconnecting…</span>
                </div>
              ) : (
                <div
                  className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl border font-mono font-black text-base sm:text-lg transition-colors shadow-2xs ${
                    timeLeft < 60
                      ? 'bg-rose-50 border-rose-400 text-[#BE123C] animate-pulse'
                      : 'bg-pink-50 border-pink-300 text-[#BE185D]'
                  }`}
                  title="Shared server-authoritative 5-minute round timer"
                >
                  <Clock className="w-4 h-4 text-[#BE185D]" />
                  <span className="tracking-tight">{formatMinutes(timeLeft)}</span>
                  <span className="w-2 h-2 rounded-full bg-[#047857] animate-pulse" title="Server Synced Timer" />
                </div>
              )}

              {/* Real-time Heart Reaction Button */}
              <button
                onClick={sendHeartReaction}
                disabled={isSendingHeart || !hasEligiblePartner}
                className="px-3 sm:px-4 py-2 rounded-2xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-pink-500/25 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                title="Send a real-time heart reaction to express interest non-verbally"
              >
                <Heart className="w-4 h-4 fill-white" />
                <span className="hidden sm:inline">Send Heart</span>
              </button>

              {/* Quick Live Safety & End Call Actions in Header */}
              <button
                type="button"
                onClick={openLiveRoundReportModal}
                disabled={!hasEligiblePartner}
                className="px-3 sm:px-3.5 py-2 min-h-[42px] rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-[#92400E] transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                title="Report inappropriate behavior during this round"
              >
                <ShieldAlert className="w-4 h-4 text-[#B45309]" />
                <span>Report</span>
              </button>

              {/* End Call & Disconnect Button */}
              <button
                type="button"
                onClick={handleEndRoundAndVote}
                disabled={isEndingRound}
                className="px-3.5 sm:px-4 py-2 min-h-[42px] rounded-2xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-xs font-bold text-white transition-all shadow-sm hover:shadow active:scale-95 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
                title="Disconnect video call and leave this round immediately"
              >
                {isEndingRound ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Disconnecting...</span>
                  </>
                ) : (
                  <>
                    <PhoneOff className="w-3.5 h-3.5" />
                    <span>End Call</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Main Area: NEVER send someone into a video date without a compatible partner */}
          {!hasEligiblePartner && appMode === 'production' ? (
            <div className="p-8 sm:p-10 rounded-3xl bg-white border border-amber-300 shadow-xl text-center space-y-5 my-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-300 mx-auto flex items-center justify-center text-[#B45309] shadow-sm">
                <UserCheck className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#92400E] font-heading">
                  Round {activeRoundIndex + 1} of {targetTotalRounds} · Partner Compatibility Check
                </span>
                <h2 className="text-2xl font-bold text-[#111827] font-heading">
                  Waiting for a compatible participant
                </h2>
                <p className="text-xs sm:text-sm text-[#111827] font-medium max-w-md mx-auto">
                  Video dates only start once you are matched with a compatible participant. You can wait in the queue or leave anytime.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStage('waiting_room');
                    saveLiveSession({ stage: 'waiting_room', roundIndex: activeRoundIndex });
                  }}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl btn-pink-gradient font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Radio className="w-4 h-4" />
                  <span>Enter Waiting Room</span>
                </button>
                <button
                  type="button"
                  onClick={() => leaveEvent(activeEvent.EventID)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#BE123C] border border-rose-300 font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 8 Cols: Video Stage */}
            <div className="lg:col-span-8 space-y-4 relative">
              {/* Real-time floating hearts overlay */}
              {floatingHearts.length > 0 && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden z-50">
                  {floatingHearts.map(h => (
                    <div
                      key={h.id}
                      className="absolute bottom-16 animate-float-heart select-none text-4xl drop-shadow-lg"
                      style={{ left: `${h.x}%` }}
                    >
                      {h.emoji}
                    </div>
                  ))}
                </div>
              )}
              {appMode === 'production' && liveKitToken && liveKitServerUrl ? (
                <LiveKitVideoStage
                  token={liveKitToken}
                  serverUrl={liveKitServerUrl}
                  partner={partner}
                  currentUser={currentUser}
                  cameraOn={cameraOn}
                  micOn={micOn}
                  onDisconnect={handleLiveKitDisconnect}
                  onError={handleLiveKitError}
                  onReconnectRequest={fetchLiveKitRoomToken}
                  onToggleMic={() => setMicOn(prev => !prev)}
                  onToggleCamera={() => setCameraOn(prev => !prev)}
                  onReportPartner={openLiveRoundReportModal}
                  onEndCall={() => performRealCallDisconnect({ reason: 'user_ended_call', endForBoth: false })}
                  onRegisterDisconnect={(fn) => {
                    disconnectLiveKitRoomRef.current = fn;
                  }}
                  isEndingCall={isEndingRound}
                  appMode={appMode}
                />
              ) : (
                <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Partner Screen (Simulated WebRTC or Connection Standby) */}
                  <div className="relative aspect-4/3 rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 shadow-lg flex flex-col justify-between p-4 group">
                    <div className="absolute inset-0 bg-gradient-to-tr from-slate-950 via-slate-900 to-slate-800 opacity-90" />
                    <div
                      className="absolute inset-0 opacity-20 bg-cover bg-center blur-sm"
                      style={{ backgroundColor: partner.AvatarColor }}
                    />

                    {/* Top dater tag */}
                    <div className="relative z-10 flex items-center justify-between">
                      <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs border border-white/10">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        <span className="font-bold">
                          {appMode === 'demonstration' ? 'Simulated Partner: ' : 'Consenting Member: '}
                          {partner.FirstName}, {partner.Age}
                        </span>
                        <span className="text-slate-400 text-[10px]">· {partner.Location.split(',')[0]}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {appMode === 'demonstration' && (
                          <button
                            onClick={handleSimulatePartnerUnavailable}
                            className="text-[10px] bg-slate-800/80 hover:bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full border border-white/10 cursor-pointer"
                            title="Simulate partner dropped / unavailable to test graceful recovery"
                          >
                            Simulate Drop
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={openLiveRoundReportModal}
                          className="p-1.5 rounded-full bg-slate-900/80 hover:bg-rose-900/60 text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
                          title="Report partner"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Center Avatar & Status */}
                    <div className="relative z-10 flex flex-col items-center justify-center space-y-3 my-auto">
                      <Avatar user={partner} size="xl" showBadge />
                      <div className="text-center">
                        <p className="text-white font-bold text-sm">{partner.FirstName}, {partner.Age}</p>
                        <p className="text-pink-300 text-xs italic">{partner.Occupation}</p>
                      </div>

                      {appMode === 'production' ? (
                        <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-pink-500/30 text-white text-xs max-w-xs text-center space-y-2">
                          <div className="font-bold flex items-center justify-center gap-1.5 text-pink-400 text-[11px]">
                            <Radio className="w-3.5 h-3.5 animate-pulse text-[#FF2E93]" />
                            <span>
                              {isRequestingToken
                                ? 'Connecting to LiveKit SFU...'
                                : liveKitError
                                ? 'LiveKit Token Standby'
                                : 'Ready to Connect LiveKit'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-300 space-y-1 text-left bg-slate-900/80 p-2 rounded-xl border border-white/10">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Endpoint:</span>
                              <span className="font-mono text-pink-300">/api/livekit/token</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Mutual Consent:</span>
                              <span className="text-emerald-400 font-bold">Enforced (Mutual Readiness)</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Status:</span>
                              <span className="text-amber-400 font-bold">
                                {liveKitError || 'Acquiring token...'}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setIsRequestingToken(true);
                              setLiveKitError(null);
                              fetch('/api/livekit/token', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  userId: currentUser.UserID,
                                  userName: currentUser.FirstName,
                                  userAge: currentUser.Age,
                                  tier: currentUser.SubscriptionTier,
                                  isRegistered: true,
                                  partnerId: partner.UserID,
                                  partnerName: partner.FirstName,
                                  partnerAge: partner.Age,
                                  eventId: activeEvent.EventID,
                                  eventDate: activeEvent.EventDate,
                                  eventStartTime: activeEvent.EventStartTime,
                                  eventEndTime: activeEvent.EventEndTime,
                                  eventType: activeEvent.EventType,
                                  roundIndex: activeRoundIndex,
                                  userConsent: true,
                                  partnerConsent: true,
                                  mode: appMode,
                                  isStagingTest: activeEvent.EventID === 'evt_staging_dev',
                                }),
                              })
                                .then(r => r.json())
                                .then(d => {
                                  if (d.success && d.token) {
                                    setLiveKitToken(d.token);
                                    setLiveKitServerUrl(d.liveKitUrl);
                                  } else {
                                    setLiveKitError(d.error || 'Waiting for mutual consent from partner.');
                                  }
                                })
                                .catch(() => setLiveKitError('Connection check failed.'))
                                .finally(() => setIsRequestingToken(false));
                            }}
                            className="w-full py-1.5 rounded-lg btn-pink-gradient font-bold text-[10px] cursor-pointer"
                          >
                            Connect / Retry LiveKit Video
                          </button>
                        </div>
                      ) : (
                        /* Simulated Voice Waveform */
                        <div className="flex items-center gap-1 pt-1">
                          <span className="w-1 h-3 bg-pink-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                          <span className="w-1 h-5 bg-[#FF2E93] rounded-full animate-bounce [animation-delay:-0.15s]" />
                          <span className="w-1 h-2 bg-pink-400 rounded-full animate-bounce [animation-delay:-0.4s]" />
                          <span className="w-1 h-4 bg-[#FF2E93] rounded-full animate-bounce" />
                        </div>
                      )}
                    </div>

                    {/* Bottom bar */}
                    <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
                      <span className="bg-black/50 px-2.5 py-1 rounded-xl backdrop-blur-xs text-[11px]">
                        {appMode === 'production'
                          ? liveKitToken
                            ? 'LiveKit SFU: Streaming Active'
                            : 'LiveKit SFU: Ready (Standby)'
                          : 'Partner Audio: Simulated Active'}
                      </span>
                      <span className={`text-[10px] font-mono ${appMode === 'production' ? 'text-pink-400' : 'text-emerald-400'}`}>
                        {appMode === 'production' ? 'LiveKit Gateway' : 'HD Simulation · 60fps'}
                      </span>
                    </div>
                  </div>

                  {/* Self Screen (Live Camera Mirror or Avatar) */}
                  <div className="relative aspect-4/3 rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 shadow-lg flex flex-col justify-between p-4">
                    {cameraOn ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="absolute inset-0 w-full h-full object-cover transform -scale-x-100"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900">
                        <Avatar user={currentUser} size="xl" />
                        <p className="text-slate-400 text-xs mt-3">Camera is turned off</p>
                      </div>
                    )}

                    {/* Self header overlay */}
                    <div className="relative z-10 flex items-center justify-between">
                      <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs border border-white/10">
                        <span className="font-bold">You ({currentUser.FirstName})</span>
                        <span className="text-[10px] text-pink-300">Local Camera Preview</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setMicOn(prev => !prev);
                            if (!micOn) {
                              showNotification('Microphone unmuted. Video session continues active.', 'pink');
                            }
                          }}
                          className={`px-2 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-bold ${
                            micOn ? 'bg-slate-900/80 text-white hover:bg-slate-800' : 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'
                          }`}
                          title={micOn ? 'Mute Microphone' : 'Unmute / Retry Microphone'}
                        >
                          {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                          {!micOn && <span>Retry Mic</span>}
                        </button>

                        <button
                          onClick={() => setCameraOn(prev => !prev)}
                          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                            cameraOn ? 'bg-slate-900/80 text-white hover:bg-slate-800' : 'bg-rose-600 text-white'
                          }`}
                          title={cameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
                        >
                          {cameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Self bottom info */}
                    <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-300">
                      <span className="bg-black/50 px-2.5 py-1 rounded-xl backdrop-blur-xs flex items-center gap-1">
                        <span>Mic: {micOn ? 'Active' : 'Muted'}</span>
                        {!micOn && (
                          <button
                            onClick={() => setMicOn(true)}
                            className="ml-1 text-[10px] text-pink-300 underline font-bold cursor-pointer hover:text-white"
                          >
                            Retry
                          </button>
                        )}
                      </span>
                      <span className="bg-black/50 px-2.5 py-1 rounded-xl backdrop-blur-xs font-mono text-[#FF2E93]">
                        Tier: {currentUser.SubscriptionTier}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Explicit In-Call Safety & Disconnect Bar for Sandbox / Token Standby Mode */}
                <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMicOn(prev => !prev)}
                      className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        micOn ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'
                      }`}
                    >
                      {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{micOn ? 'Mute Mic' : 'Unmute Mic'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraOn(prev => !prev)}
                      className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        cameraOn ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'
                      }`}
                    >
                      {cameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                      <span>{cameraOn ? 'Camera Off' : 'Camera On'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={openLiveRoundReportModal}
                      className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ShieldAlert className="w-4 h-4 text-amber-300" />
                      <span>Report Participant</span>
                    </button>
                    <button
                      type="button"
                      disabled={isEndingRound}
                      onClick={() => performRealCallDisconnect({ reason: 'user_ended_call', endForBoth: false })}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <PhoneOff className="w-4 h-4" />
                      <span>{isEndingRound ? 'Disconnecting...' : 'End Call'}</span>
                    </button>
                  </div>
                </div>
                </>
              )}

              {/* Honest Live-Round Safety Notice */}
              <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-[#111827] font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#047857] shrink-0" />
                <span>
                  Calls are private and are not continuously monitored or automatically scanned. Tap <strong>Report Participant</strong> or <strong>End Call</strong> anytime to immediately disconnect this session.
                </span>
              </div>

              {/* In-Call Chemistry Spark / Icebreaker prompt */}
              <div className="p-4 rounded-3xl bg-white border border-pink-200 shadow-xs flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-pink-50 border border-pink-300 flex items-center justify-center text-[#BE185D] shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#111827] font-heading">
                        Conversation Spark #{icebreakerIdx + 1}
                      </span>
                      <span className="text-[10px] font-bold text-[#BE185D] bg-pink-50 border border-pink-200 px-2 py-0.5 rounded-full">
                        {currentIcebreaker.category}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-[#111827] mt-0.5">
                      “{currentIcebreaker.question}”
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIcebreakerIdx(prev => prev + 1)}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#111827] shrink-0 transition-colors"
                >
                  Next Question
                </button>
              </div>
            </div>

            {/* Right 4 Cols: Partner Profile & Private Notes */}
            <div className="lg:col-span-4 space-y-4">
              {/* Partner Quick Bio */}
              <div className="p-5 rounded-3xl bg-white border border-pink-200 shadow-xs space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar user={partner} size="md" showBadge />
                  <div>
                    <h3 className="font-bold text-[#111827] font-heading text-base">
                      {partner.FirstName} {partner.LastName}
                    </h3>
                    <p className="text-xs text-[#111827] font-medium">{partner.Occupation} · {partner.Age}</p>
                  </div>
                </div>

                <div className="text-xs text-[#111827] font-medium bg-pink-50/50 p-3 rounded-2xl border border-pink-200 leading-relaxed">
                  {partner?.Bio}
                </div>

                <div>
                  <div className="text-[10px] font-bold text-[#111827] uppercase tracking-wider mb-1.5 font-heading">
                    Shared Interests
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {partner?.Interests?.map((interest: string) => {
                      const isShared = currentUser.Interests.includes(interest);
                      return (
                        <span
                          key={interest}
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${
                            isShared
                              ? 'bg-pink-100 text-[#9D174D] font-bold border border-pink-300'
                              : 'bg-slate-100 text-[#111827] border border-slate-200'
                          }`}
                        >
                          {interest} {isShared && '✨'}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {partner?.IcebreakerAnswer && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-[#111827] font-medium">
                    <span className="font-bold text-[#111827]">Fun Fact: </span>
                    <span>{partner.IcebreakerAnswer}</span>
                  </div>
                )}
              </div>

              {/* Private In-Round Notes */}
              <div className="p-5 rounded-3xl bg-white border border-pink-200 shadow-xs space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#111827]">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#BE185D]" />
                    Private Notes (Confidential)
                  </span>
                  <span className="text-[10px] text-[#111827] font-medium">Only you see this</span>
                </div>
                <textarea
                  rows={3}
                  value={privateNotes}
                  onChange={e => handleNotesChange(e.target.value)}
                  placeholder="Notes on energy, shared hobbies, humor, vibe..."
                  className="w-full p-3 rounded-2xl bg-white border border-slate-300 text-xs text-[#111827] font-medium placeholder-slate-500 focus:outline-none focus:border-[#BE185D] focus:ring-1 focus:ring-[#BE185D]"
                />
              </div>

              {/* Skip / Report Safety & End Round Controls */}
              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={handleEndRoundAndVote}
                  disabled={isEndingRound}
                  className="text-[#BE185D] hover:text-[#9D174D] flex items-center gap-1 font-bold cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5 fill-current" />
                  <span>{isEndingRound ? 'Ending...' : 'End Round & Vote'}</span>
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSkipRound}
                    className="text-[#111827] hover:text-[#BE185D] flex items-center gap-1 font-bold cursor-pointer"
                  >
                    <span>Skip to Break</span>
                  </button>
                  <button
                    type="button"
                    onClick={openLiveRoundReportModal}
                    className="text-[#BE123C] hover:text-[#9F1239] flex items-center gap-1 font-bold cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* STAGE 2: POST-ROUND BREAK & SECRET BALLOT (Up to 2 Minutes) */}
      {stage === 'break' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-pink-200 shadow-md space-y-6 text-center animate-in fade-in duration-200">
            
            {/* Header & Break Timer */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-50 border border-pink-300 text-xs font-bold text-[#BE185D] uppercase tracking-wider font-heading">
                <Coffee className="w-3.5 h-3.5" />
                <span>Round {activeRoundIndex + 1} Concluded · 2-Minute Break</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] font-heading">
                How did you feel about {partner?.FirstName || 'this dater'}?
              </h2>
              <p className="text-xs sm:text-sm text-[#111827] font-medium max-w-md mx-auto">
                Cast your confidential vote below. Neither dater will know the other’s choice unless it’s a mutual like!
              </p>
            </div>

            {/* Break Countdown Bar */}
            <div className="p-4 rounded-2xl bg-pink-50/70 border border-pink-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-xs font-bold text-[#111827] text-left">
                <Clock className="w-4 h-4 text-[#BE185D] shrink-0" />
                <div>
                  {breakTimeLeft > 0 ? (
                    <div>Break Timer: <span className="font-mono text-[#BE185D] text-sm">{formatMinutes(breakTimeLeft)}</span> remaining</div>
                  ) : (
                    <div className="text-[#BE185D] font-bold flex items-center gap-1">
                      <span>Break Concluded</span>
                      {voteSaved ? (
                        <span>
                          {activeRoundIndex + 1 >= targetTotalRounds
                            ? '· Automatically revealing match results...'
                            : '· Automatically advancing to next date...'}
                        </span>
                      ) : (
                        <span>· Cast your confidential vote above to advance</span>
                      )}
                    </div>
                  )}
                  <div className="text-[10px] text-[#111827] font-medium">
                    {breakTimeLeft > 0
                      ? 'Grab water, take a breath, or write notes. You will automatically advance when the break ends.'
                      : voteSaved
                      ? activeRoundIndex + 1 >= targetTotalRounds
                        ? 'Your vote is confirmed saved! Revealing your match results...'
                        : 'Your vote is confirmed saved! Advancing to the next date waiting room...'
                      : `Break has ended! Select Like or Pass for ${partner?.FirstName || 'this dater'} above to automatically advance.`}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setBreakPaused(prev => !prev)}
                className="px-2.5 py-1 rounded-xl bg-white border border-slate-300 text-[11px] font-bold text-[#111827] hover:bg-slate-50 flex items-center gap-1"
              >
                {breakPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span>{breakPaused ? 'Resume' : 'Pause'}</span>
              </button>
            </div>

            {/* Partner Snapshot */}
            {partner ? (
              <div className="flex items-center justify-center gap-4 py-2">
                <Avatar user={partner} size="lg" showBadge />
                <div className="text-left">
                  <div className="font-bold text-[#111827] text-lg font-heading">
                    {partner.FirstName} {partner.LastName}, {partner.Age}
                  </div>
                  <div className="text-xs text-[#111827] font-medium">{partner.Occupation} · {partner.Location}</div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 text-[#78350F] text-xs text-center space-y-1 my-2">
                <div className="font-bold">No Partner Paired for Round {activeRoundIndex + 1}</div>
                <div className="text-[11px] text-[#92400E] font-medium">
                  {activeRoundIndex + 1 >= targetTotalRounds
                    ? 'No confidential ballot required. Match results will reveal when the timer ends, or advance now.'
                    : 'No confidential ballot required. You will automatically advance to the Waiting Room when the timer ends, or advance now.'}
                </div>
              </div>
            )}

            {/* Error notifications with immediate retry options */}
            {endRoundError && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-[#78350F] font-medium text-xs flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0" />
                  <span>{endRoundError}</span>
                </div>
                <button
                  type="button"
                  onClick={handleEndRoundAndVote}
                  className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 active:bg-amber-900 text-white font-bold rounded-xl text-[11px] shrink-0 cursor-pointer shadow-xs"
                >
                  Retry Sync
                </button>
              </div>
            )}

            {voteError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-[#9F1239] font-medium text-xs flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#BE123C] shrink-0" />
                  <span>{voteError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => voteSaved ? handleNextDateClick() : selectedDecision && handleDecision(selectedDecision)}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 active:bg-rose-900 text-white font-bold rounded-xl text-[11px] shrink-0 cursor-pointer shadow-xs"
                >
                  {voteSaved ? 'Retry Next Date' : 'Retry Vote'}
                </button>
              </div>
            )}

            {/* The Private Like or Pass Ballot */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-[#111827] uppercase tracking-wider font-heading">
                Confidential Secret Ballot
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={isSubmittingVote || !hasEligiblePartner}
                  onClick={() => handleDecision('pass')}
                  className={`py-4 px-6 min-h-[52px] rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selectedDecision === 'pass'
                      ? 'bg-slate-900 text-white shadow-md ring-4 ring-slate-400 scale-[1.02]'
                      : 'bg-slate-100 text-[#111827] hover:bg-slate-200 border border-slate-300 active:scale-98'
                  }`}
                >
                  <X className="w-5 h-5 stroke-[2.5]" />
                  <span>{isSubmittingVote && selectedDecision === 'pass' ? 'Saving...' : 'Pass'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmittingVote || !hasEligiblePartner}
                  onClick={() => handleDecision('like')}
                  className={`py-4 px-6 min-h-[52px] rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selectedDecision === 'like'
                      ? 'btn-pink-gradient text-white shadow-lg shadow-pink-500/30 ring-4 ring-pink-300 scale-[1.02]'
                      : 'bg-pink-50 hover:bg-pink-100 text-[#BE185D] border-2 border-pink-400 active:scale-98'
                  }`}
                >
                  <Heart className="w-5 h-5 fill-current" />
                  <span>{isSubmittingVote && selectedDecision === 'like' ? 'Saving...' : `Like ${partner?.FirstName || 'Partner'}`}</span>
                </button>
              </div>

              {voteSaved && (
                <div className="text-xs text-[#065F46] font-bold flex items-center justify-center gap-1.5 pt-1.5 bg-emerald-50 p-2.5 rounded-xl border border-emerald-300">
                  <CheckCircle className="w-4 h-4 text-[#047857] shrink-0" />
                  <span>Your confidential choice is securely recorded. Neither dater sees this unless it's a mutual match!</span>
                </div>
              )}
            </div>

            {/* Notes edit */}
            <div className="text-left space-y-1.5">
              <label className="text-xs font-bold text-[#111827]">
                Update Private Notes
              </label>
              <textarea
                rows={2}
                value={privateNotes}
                onChange={e => handleNotesChange(e.target.value)}
                placeholder="What did you connect on? Add private memory triggers..."
                className="w-full p-3 rounded-2xl bg-white border border-slate-300 text-xs text-[#111827] font-medium placeholder-slate-500 focus:outline-none focus:border-[#BE185D] focus:ring-1 focus:ring-[#BE185D]"
              />
            </div>

            {/* Automatic Progression & Next Date Button */}
            <div className="pt-4 border-t border-pink-100 space-y-3">
              <button
                type="button"
                onClick={() => handleNextDateClick()}
                disabled={Boolean(hasEligiblePartner && !voteSaved) || isSubmittingVote || isAdvancing}
                className={`w-full py-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  hasEligiblePartner && !selectedDecision
                    ? 'bg-pink-100 text-[#9D174D] border border-pink-300 hover:bg-pink-200 shadow-sm'
                    : 'btn-pink-gradient text-white shadow-lg shadow-pink-500/20 hover:scale-[1.01] active:scale-98'
                }`}
              >
                <span>
                  {isAdvancing
                    ? (activeRoundIndex + 1 >= targetTotalRounds ? 'Revealing Match Results...' : 'Joining Next Date...')
                    : !hasEligiblePartner
                    ? activeRoundIndex + 1 >= targetTotalRounds
                      ? (breakTimeLeft > 0 ? `View Match Results Now (${breakTimeLeft}s remaining)` : 'View Match Results Now')
                      : (breakTimeLeft > 0 ? `Advance to Next Date Now (${breakTimeLeft}s remaining)` : 'Advance to Next Date Now')
                    : !voteSaved
                    ? `Save your vote for ${partner?.FirstName || 'partner'} to continue`
                    : activeRoundIndex + 1 >= targetTotalRounds
                    ? (breakTimeLeft > 0 ? `View Match Results Now (${breakTimeLeft}s or tap)` : 'Revealing Match Results...')
                    : (breakTimeLeft > 0 ? `Advance to Next Date Now (${breakTimeLeft}s or tap)` : 'Joining Next Date...')}
                </span>
                <ChevronRight className="w-5 h-5" />
              </button>
              <p className="text-[11px] text-[#111827] font-medium">
                {!hasEligiblePartner
                  ? 'No ballot required for this slot. You will automatically advance when the break ends, or tap above to advance now.'
                  : !voteSaved
                  ? `Please select Like or Pass above for ${partner?.FirstName || 'this dater'}. You will automatically advance once your vote is recorded and the break concludes.`
                  : breakTimeLeft > 0
                  ? `Your vote is securely recorded. You will automatically advance when the break timer reaches zero, or tap above to advance immediately.`
                  : activeRoundIndex + 1 >= targetTotalRounds
                  ? `Your vote is recorded! Automatically revealing your match results...`
                  : `Your vote is recorded! Automatically advancing to the next date waiting room...`}
              </p>
            </div>

          </div>
        </div>
      )}

      {/* STAGE 3: WAITING ROOM SCREEN */}
      {stage === 'waiting_room' && (
        <div className="max-w-xl mx-auto space-y-6">
          <div className="p-8 sm:p-10 rounded-3xl bg-white border border-pink-200 shadow-xl text-center space-y-6 animate-in zoom-in-95 duration-200">
            
            {/* Radar matchmaking pulse */}
            <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-pink-400/20 animate-ping" />
              <div className="absolute inset-2 rounded-full bg-pink-500/10 animate-pulse" />
              <div className="w-20 h-20 rounded-full btn-pink-gradient flex items-center justify-center text-white shadow-xl shadow-pink-500/30 relative z-10">
                <Radio className="w-9 h-9 animate-spin [animation-duration:8s]" />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#BE185D] font-heading">
                Speed Meet Love Waiting Room
              </span>
              <h2 className="text-2xl font-bold text-[#111827] font-heading">
                {foundPartnerName ? `Found Your Next Date!` : `Waiting for a compatible participant`}
              </h2>
              <p className="text-xs sm:text-sm text-[#111827] font-medium max-w-sm mx-auto">
                {foundPartnerName
                  ? `Paired with ${foundPartnerName}. Initializing 5-minute video round...`
                  : `You’ll enter a live video date only once a compatible participant joins and is ready.`}
              </p>
            </div>

            {/* Countdown Badge if match found */}
            {waitingCountdown !== null && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-[#065F46] text-sm font-bold flex items-center justify-center gap-2 animate-bounce">
                <CheckCircle className="w-5 h-5 text-[#047857]" />
                <span>Starting video round in {waitingCountdown} seconds...</span>
              </div>
            )}

            {/* Waiting room controls */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setStage('break');
                  saveLiveSession({ stage: 'break', breakStartedAt: Date.now() });
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>Pause & Take More Break</span>
              </button>

              <button
                type="button"
                onClick={() => leaveEvent(activeEvent.EventID)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#BE123C] border border-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave</span>
              </button>

              {/* DEMO SHORTCUT: Isolated strictly to owner demonstration mode, NO double increment */}
              {isOwner && appMode === 'demonstration' && (
                <button
                  onClick={() => {
                    // Connect to the already queued activeRoundIndex (NO double increment!)
                    const targetIdx = activeRoundIndex;
                    const totalEventRounds = targetTotalRounds;
                    if (targetIdx < totalEventRounds) {
                      const now = Date.now();
                      callMountTimeRef.current = now;
                      hasEndedEarlyRef.current = false;
                      stageRef.current = 'call';
                      setStage('call');
                      setTimeLeft(defaultDuration);
                      setBreakTimeLeft(defaultBreak);
                      setSelectedDecision(null);
                      setPrivateNotes('');
                      setVoteSaved(false);
                      setWaitingCountdown(null);
                      setFoundPartnerName(null);

                      const targetRound = eventRounds[targetIdx];
                      const targetPartnerId = targetRound ? (targetRound.UserA === currentUser.UserID ? targetRound.UserB : targetRound.UserA) : '';

                      fetch(`/api/events/${activeEvent.EventID}/rounds/${targetIdx}/timer`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          userId: currentUser.UserID,
                          partnerId: targetPartnerId,
                          roundDurationSeconds: defaultDuration,
                          breakDurationSeconds: defaultBreak,
                          mode: appMode,
                          forceFresh: false,
                        }),
                      }).catch(() => {});

                      saveLiveSession({
                        roundIndex: targetIdx,
                        stage: 'call',
                        roundStartedAt: now,
                        breakStartedAt: null,
                        vote: null,
                        notes: '',
                        partnerId: targetPartnerId,
                        lastActive: now,
                        hasEndedEarly: false,
                      });
                    } else {
                      clearLiveSession();
                      try {
                        confetti({
                          particleCount: 90,
                          spread: 80,
                          origin: { y: 0.6 },
                          colors: ['#FF2E93', '#FF147E', '#E11D48'],
                        });
                      } catch (e) {}
                      setCurrentView('results');
                    }
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-pink-50 hover:bg-pink-100 text-[#BE185D] border border-pink-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  Connect Now (Demo)
                </button>
              )}
            </div>

            <p className="text-[11px] text-[#111827] font-medium">
              You maintain full control and can leave anytime. Video dates never launch unless a compatible partner is paired.
            </p>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: LEAVE EVENT */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl bg-white border border-pink-200 shadow-2xl p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-150 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-300 text-[#BE123C] flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-bold text-[#111827] font-heading">
                Leave Speed Dating Session?
              </h3>
              <p className="text-xs text-[#111827] font-medium leading-relaxed">
                You can gracefully leave at any time. All private votes you’ve cast for completed rounds will remain safely saved, and any mutual matches will still unlock in your Matches tab!
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setShowLeaveModal(false)}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] font-bold text-xs transition-colors"
              >
                Stay in Event
              </button>
              <button
                onClick={handleConfirmLeaveEvent}
                className="py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition-colors shadow-sm"
              >
                Leave Gracefully
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARCHITECTURE & SERVICE BOUNDARY MODAL */}
      {showSessionInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-pink-200 shadow-2xl p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-center text-[#047857]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111827] font-heading">
                    Session Persistence & Architecture
                  </h3>
                  <span className="text-[11px] text-[#065F46] font-bold">Demonstration Mode + Production Checklist</span>
                </div>
              </div>
              <button
                onClick={() => setShowSessionInfoModal(false)}
                className="text-[#111827] hover:text-[#BE185D] font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-[#111827] font-medium max-h-[60vh] overflow-y-auto pr-1">
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-300 space-y-1.5">
                <div className="font-bold text-[#064E3B] flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-[#047857]" />
                  Currently Implemented & Active
                </div>
                <ul className="list-disc list-inside space-y-1 text-[#064E3B] font-medium text-[11px]">
                  <li><strong>Real Elapsed Wall-Clock Timers:</strong> Timers calculate true elapsed time via epoch timestamps (`roundStartedAt`), eliminating timer drift when mobile phones sleep or tabs are backgrounded.</li>
                  <li><strong>Automatic Screen Restoration:</strong> Leaving the tab or refreshing immediately restores your exact stage (active call, 2-minute break, or waiting room) rather than dumping you into the lobby.</li>
                  <li><strong>Private Ballot & Notes Persistence:</strong> Your private votes and notes are safely committed to memory, localStorage, and the Express `/api/session/:userId` store.</li>
                  <li><strong>Automatic Progression & Mutual Consent:</strong> Rounds advance automatically once your confidential vote is confirmed saved and the 2-minute break completes. Video dates launch only when both participants are mutually ready.</li>
                  <li><strong>Graceful Waiting Room:</strong> If placed in the waiting room while an eligible partner finishes their break, refreshing keeps you in the queue.</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-300 space-y-1.5">
                <div className="font-bold text-[#78350F] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-[#B45309]" />
                  Demonstration Boundaries (Production Integration Steps)
                </div>
                <ul className="list-disc list-inside space-y-1 text-[#78350F] font-medium text-[11px]">
                  <li><strong>Live Video WebRTC Infrastructure:</strong> Currently using local camera mirroring and simulated remote video streams. Production requires integrating a WebRTC Selective Forwarding Unit (SFU) service (such as LiveKit, Daily.co, Twilio Video, or Agora RTC) for peer streaming, STUN/TURN relays, and noise suppression.</li>
                  <li><strong>Production WebSocket Mesh:</strong> Real-time cross-client event synchronization currently runs via the demo server. Production deployment requires Socket.io, Ably, or Pusher clustering across load-balanced instances.</li>
                  <li><strong>Payment &amp; Memberships:</strong> Subscriptions ($9.99/month Premium, $14.99/month Premium Plus) integrate with Stripe web checkout and Customer Billing Portal, with sandbox testing fallback when server Stripe keys are not active.</li>
                </ul>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setShowSessionInfoModal(false)}
                className="w-full py-2.5 rounded-xl btn-pink-gradient font-bold text-xs"
              >
                Close & Continue Date
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
