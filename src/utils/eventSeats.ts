import { EventPairing, SpeedEvent, User } from '../types';

export type NormalizedSeatGender = 'Man' | 'Woman' | null;

export function normalizeSeatGender(gender?: string | null): NormalizedSeatGender {
  if (!gender) return null;
  const g = gender.trim().toLowerCase();
  if (g === 'man' || g === 'male') return 'Man';
  if (g === 'woman' || g === 'female') return 'Woman';
  return null;
}

export function normalizeEventPairing(
  eventType?: string | null,
  pairing?: string | null
): EventPairing {
  if (eventType !== 'LGBTQ+') return 'Men + Women';
  if (pairing === 'Men + Men' || pairing === 'Women + Women') return pairing;
  return 'Men + Women';
}

export function getParticipantSideLists(
  evt: SpeedEvent,
  users: User[]
): { pairing: EventPairing; sideA: string[]; sideB: string[] } {
  const pairing = normalizeEventPairing(evt.EventType, evt.Pairing);
  const participantsSet = new Set(evt.ParticipantsList || []);

  if (pairing === 'Men + Women') {
    const sideA: string[] = [];
    const sideB: string[] = [];
    for (const uid of participantsSet) {
      const u = users.find(item => item.UserID === uid);
      const g = normalizeSeatGender(u?.Gender);
      if (g === 'Man') sideA.push(uid);
      else if (g === 'Woman') sideB.push(uid);
    }
    return { pairing, sideA, sideB };
  }

  const rawA = Array.isArray(evt.SideAParticipants) ? evt.SideAParticipants : [];
  const rawB = Array.isArray(evt.SideBParticipants) ? evt.SideBParticipants : [];
  const sideA: string[] = [];
  const sideB: string[] = [];
  const assigned = new Set<string>();

  for (const uid of rawA) {
    if (participantsSet.has(uid) && !assigned.has(uid)) {
      sideA.push(uid);
      assigned.add(uid);
    }
  }
  for (const uid of rawB) {
    if (participantsSet.has(uid) && !assigned.has(uid)) {
      sideB.push(uid);
      assigned.add(uid);
    }
  }

  const sideACap = typeof evt.MenSeats === 'number' && Number.isFinite(evt.MenSeats) ? Math.max(0, Math.floor(evt.MenSeats)) : 0;
  const sideBCap = typeof evt.WomenSeats === 'number' && Number.isFinite(evt.WomenSeats) ? Math.max(0, Math.floor(evt.WomenSeats)) : 0;
  const expectedGender = pairing === 'Men + Men' ? 'Man' : 'Woman';

  for (const uid of participantsSet) {
    if (assigned.has(uid)) continue;
    const u = users.find(item => item.UserID === uid);
    if (u && normalizeSeatGender(u.Gender) !== expectedGender) continue;
    const aHasRoom = sideACap <= 0 || sideA.length < sideACap;
    const bHasRoom = sideBCap <= 0 || sideB.length < sideBCap;
    if (aHasRoom && (!bHasRoom || sideA.length <= sideB.length)) {
      sideA.push(uid);
    } else if (bHasRoom) {
      sideB.push(uid);
    }
    assigned.add(uid);
  }

  return { pairing, sideA, sideB };
}

export interface EventSeatStatus {
  pairing: EventPairing;
  isSameGender: boolean;
  hasGenderSeats: boolean;
  sideASeats: number;
  sideBSeats: number;
  sideARegistered: number;
  sideBRegistered: number;
  sideALabel: 'Men' | 'Women';
  sideBLabel: 'Men' | 'Women';
  sideAFullLabel: string;
  sideBFullLabel: string;
  isSideAFull: boolean;
  isSideBFull: boolean;
  isGenderMismatch: boolean;
  menSeats: number;
  womenSeats: number;
  menRegistered: number;
  womenRegistered: number;
  totalCapacity: number;
  totalRegistered: number;
  isMenFull: boolean;
  isWomenFull: boolean;
  isEventFull: boolean;
  blockReason: string | null;
}

export function getEventSeatStatus(
  evt: SpeedEvent,
  users: User[],
  viewerGender?: string | null
): EventSeatStatus {
  const pairing = normalizeEventPairing(evt.EventType, evt.Pairing);
  const isSameGender = pairing === 'Men + Men' || pairing === 'Women + Women';
  const hasGenderSeats =
    typeof evt.MenSeats === 'number' &&
    Number.isFinite(evt.MenSeats) &&
    typeof evt.WomenSeats === 'number' &&
    Number.isFinite(evt.WomenSeats);

  const sideASeats = hasGenderSeats ? Math.max(0, Math.floor(evt.MenSeats!)) : 0;
  const sideBSeats = hasGenderSeats ? Math.max(0, Math.floor(evt.WomenSeats!)) : 0;

  let sideARegistered = 0;
  let sideBRegistered = 0;

  if (isSameGender) {
    const computed = getParticipantSideLists(evt, users);
    sideARegistered =
      typeof evt.SideARegisteredCount === 'number' && Number.isFinite(evt.SideARegisteredCount)
        ? Math.max(0, Math.floor(evt.SideARegisteredCount))
        : computed.sideA.length;
    sideBRegistered =
      typeof evt.SideBRegisteredCount === 'number' && Number.isFinite(evt.SideBRegisteredCount)
        ? Math.max(0, Math.floor(evt.SideBRegisteredCount))
        : computed.sideB.length;
  } else {
    if (typeof evt.MenRegisteredCount === 'number' && Number.isFinite(evt.MenRegisteredCount)) {
      sideARegistered = Math.max(0, Math.floor(evt.MenRegisteredCount));
    } else if (typeof evt.SideARegisteredCount === 'number' && Number.isFinite(evt.SideARegisteredCount)) {
      sideARegistered = Math.max(0, Math.floor(evt.SideARegisteredCount));
    } else {
      for (const uid of evt.ParticipantsList) {
        const u = users.find(item => item.UserID === uid);
        if (normalizeSeatGender(u?.Gender) === 'Man') sideARegistered++;
      }
    }

    if (typeof evt.WomenRegisteredCount === 'number' && Number.isFinite(evt.WomenRegisteredCount)) {
      sideBRegistered = Math.max(0, Math.floor(evt.WomenRegisteredCount));
    } else if (typeof evt.SideBRegisteredCount === 'number' && Number.isFinite(evt.SideBRegisteredCount)) {
      sideBRegistered = Math.max(0, Math.floor(evt.SideBRegisteredCount));
    } else {
      for (const uid of evt.ParticipantsList) {
        const u = users.find(item => item.UserID === uid);
        if (normalizeSeatGender(u?.Gender) === 'Woman') sideBRegistered++;
      }
    }
  }

  const sideALabel: 'Men' | 'Women' = pairing === 'Women + Women' ? 'Women' : 'Men';
  const sideBLabel: 'Men' | 'Women' = pairing === 'Men + Men' ? 'Men' : 'Women';
  const sideAFullLabel =
    pairing === 'Men + Men'
      ? "Men's seats (Side A) full"
      : pairing === 'Women + Women'
      ? "Women's seats (Side A) full"
      : "Men's seats full";
  const sideBFullLabel =
    pairing === 'Men + Men'
      ? "Men's seats (Side B) full"
      : pairing === 'Women + Women'
      ? "Women's seats (Side B) full"
      : "Women's seats full";

  const menRegistered =
    pairing === 'Men + Men'
      ? sideARegistered + sideBRegistered
      : pairing === 'Women + Women'
      ? 0
      : sideARegistered;
  const womenRegistered =
    pairing === 'Women + Women'
      ? sideARegistered + sideBRegistered
      : pairing === 'Men + Men'
      ? 0
      : sideBRegistered;

  const totalCapacity = hasGenderSeats ? sideASeats + sideBSeats : evt.MaxParticipants;
  const totalRegistered = evt.ParticipantsList.length;
  const isSideAFull = hasGenderSeats && sideARegistered >= sideASeats;
  const isSideBFull = hasGenderSeats && sideBRegistered >= sideBSeats;
  const isMenFull = !isSameGender && isSideAFull;
  const isWomenFull = !isSameGender && isSideBFull;
  const isEventFull = hasGenderSeats
    ? (isSideAFull && isSideBFull) || totalRegistered >= totalCapacity
    : totalRegistered >= totalCapacity;

  const normalizedViewer = normalizeSeatGender(viewerGender);
  const isGenderMismatch =
    Boolean(viewerGender) &&
    ((pairing === 'Men + Men' && normalizedViewer !== 'Man') ||
      (pairing === 'Women + Women' && normalizedViewer !== 'Woman'));

  let blockReason: string | null = null;
  if (isEventFull) {
    blockReason = 'This event is full';
  } else if (pairing === 'Men + Men' && isGenderMismatch) {
    blockReason = 'Men only (Men + Men)';
  } else if (pairing === 'Women + Women' && isGenderMismatch) {
    blockReason = 'Women only (Women + Women)';
  } else if (hasGenderSeats && !isSameGender && normalizedViewer === 'Man' && isSideAFull) {
    blockReason = "Men's seats full";
  } else if (hasGenderSeats && !isSameGender && normalizedViewer === 'Woman' && isSideBFull) {
    blockReason = "Women's seats full";
  }

  return {
    pairing,
    isSameGender,
    hasGenderSeats,
    sideASeats,
    sideBSeats,
    sideARegistered,
    sideBRegistered,
    sideALabel,
    sideBLabel,
    sideAFullLabel,
    sideBFullLabel,
    isSideAFull,
    isSideBFull,
    isGenderMismatch,
    menSeats: sideASeats,
    womenSeats: sideBSeats,
    menRegistered,
    womenRegistered,
    totalCapacity,
    totalRegistered,
    isMenFull,
    isWomenFull,
    isEventFull,
    blockReason,
  };
}

export function formatEventSeatPairSummary(seatStatus: EventSeatStatus): string {
  return `${seatStatus.sideALabel} ${seatStatus.sideARegistered}/${seatStatus.sideASeats} · ${seatStatus.sideBLabel} ${seatStatus.sideBRegistered}/${seatStatus.sideBSeats}`;
}
