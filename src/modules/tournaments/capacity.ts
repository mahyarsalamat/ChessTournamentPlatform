import type { Prisma, RegistrationStatus } from "@prisma/client";

export type CapacityRegistration = {
  status: RegistrationStatus;
  reservedUntil: Date | null;
};

/**
 * A seat is taken by a CONFIRMED registration, or by a PENDING_PAYMENT
 * registration whose 15-minute reservation has not expired. Expired
 * reservations are ignored lazily, without background jobs.
 */
export function isActiveRegistration(registration: CapacityRegistration, now: Date): boolean {
  if (registration.status === "CONFIRMED") return true;
  if (registration.status === "PENDING_PAYMENT") {
    return registration.reservedUntil !== null && registration.reservedUntil.getTime() > now.getTime();
  }
  return false;
}

/** Prisma filter matching the same active registrations as `isActiveRegistration`. */
export function activeRegistrationWhere(now: Date): Prisma.RegistrationWhereInput {
  return {
    OR: [
      { status: "CONFIRMED" },
      { status: "PENDING_PAYMENT", reservedUntil: { gt: now } },
    ],
  };
}

export function seatsLeft(capacity: number, activeCount: number): number {
  const safeCapacity = Number.isFinite(capacity) ? Math.max(0, Math.trunc(capacity)) : 0;
  const safeCount = Number.isFinite(activeCount) ? Math.max(0, Math.trunc(activeCount)) : 0;
  return Math.max(0, safeCapacity - safeCount);
}

export type SeatsSummary = {
  capacity: number;
  taken: number;
  left: number;
  isFull: boolean;
  /** Rounded 0–100 fill percentage for progress bars. */
  fillPercent: number;
};

export function seatsSummary(capacity: number, activeCount: number): SeatsSummary {
  const safeCapacity = Number.isFinite(capacity) ? Math.max(0, Math.trunc(capacity)) : 0;
  const safeCount = Number.isFinite(activeCount) ? Math.max(0, Math.trunc(activeCount)) : 0;
  const left = seatsLeft(safeCapacity, safeCount);
  const taken = safeCapacity - left;
  const fillPercent = safeCapacity === 0 ? 100 : Math.min(100, Math.round((taken / safeCapacity) * 100));
  return { capacity: safeCapacity, taken, left, isFull: left === 0, fillPercent };
}

export type SectionCapacity = { capacity: number; activeCount: number };

/** Remaining seats across every section of a tournament. */
export function totalSeatsSummary(sections: readonly SectionCapacity[]): SeatsSummary {
  let capacity = 0;
  let activeCount = 0;
  for (const section of sections) {
    capacity += Math.max(0, Math.trunc(section.capacity));
    activeCount += Math.max(0, Math.trunc(section.activeCount));
  }
  return seatsSummary(capacity, activeCount);
}
