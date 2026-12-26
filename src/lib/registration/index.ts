import { prisma } from "@/lib/db";
import { isValidIranianNationalId, normalizeNationalId } from "@/modules/profiles/national-id";
import { registrationState } from "@/modules/tournaments/audience";
import { activeRegistrationWhere, seatsLeft } from "@/modules/tournaments/capacity";
import { quoteRegistration, RegistrationError, reservationExpiresAt, type Participant } from "./quote";

export * from "./quote";

export type ReserveInput = {
  userId: string;
  tournamentId: string;
  sectionId: string;
  dormTypeId?: string | null;
  participant: Participant;
};

function snapshot(participant: Participant, requiresId: boolean) {
  const { nationalId, nationalIdConsent, ...fields } = participant;
  if (!requiresId) return { ...fields, nationalIdConsent: false };
  if (typeof nationalId !== "string" || !isValidIranianNationalId(nationalId)) {
    throw new RegistrationError("INVALID_NATIONAL_ID");
  }
  if (nationalIdConsent !== true) throw new RegistrationError("CONSENT_REQUIRED");
  return { ...fields, nationalId: normalizeNationalId(nationalId), nationalIdConsent };
}

export async function reserveRegistration(input: ReserveInput) {
  const { userId, tournamentId, sectionId, participant } = input;
  const dormTypeId = input.dormTypeId ?? null;
  return prisma.$transaction(async tx => {
    // Serialize retries even if a second request selects a different section.
    const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (!users.length) throw new RegistrationError("USER_NOT_FOUND");
    await tx.$queryRaw`SELECT id FROM "TournamentSection" WHERE id = ${sectionId} AND "tournamentId" = ${tournamentId} FOR UPDATE`;
    if (dormTypeId !== null) {
      await tx.$queryRaw`SELECT id FROM "DormType" WHERE id = ${dormTypeId} AND "tournamentId" = ${tournamentId} FOR UPDATE`;
    }

    const now = new Date();
    const tournament = await tx.tournament.findUnique({ where: { id: tournamentId } });
    if (tournament?.status !== "PUBLISHED") throw new RegistrationError("NOT_PUBLISHED");
    const state = registrationState(tournament, now);
    if (state === "not_open") throw new RegistrationError("REGISTRATION_CLOSED");
    if (state === "closed") throw new RegistrationError("DEADLINE_PASSED");

    // The Prisma enum maps PENDING_PAYMENT to PostgreSQL RESERVED.
    await tx.registration.updateMany({
      where: { tournamentId, status: "PENDING_PAYMENT", OR: [{ reservedUntil: null }, { reservedUntil: { lte: now } }] },
      data: { status: "EXPIRED" },
    });
    const active = activeRegistrationWhere(now);
    const existing = await tx.registration.findFirst({ where: { userId, tournamentId, ...active } });
    if (existing?.status === "CONFIRMED") throw new RegistrationError("ALREADY_REGISTERED");
    if (existing) return existing;

    const section = await tx.tournamentSection.findUnique({ where: { id: sectionId, tournamentId }, include: { feeRules: true } });
    if (!section) throw new RegistrationError("INVALID_SECTION");
    const dormType = dormTypeId === null ? null : await tx.dormType.findUnique({ where: { id: dormTypeId, tournamentId } });
    if (dormTypeId !== null && !dormType) throw new RegistrationError("INVALID_DORM");
    const formSnapshot = snapshot(participant, tournament.requiredFields.includes("nationalId"));
    const quote = quoteRegistration({ tournament, section, participant, dormType });
    if (quote.code === "NOT_ELIGIBLE") throw new RegistrationError(quote.code, quote.reason);
    if (await tx.registration.count({ where: { sectionId, ...active } }) >= section.capacity) {
      throw new RegistrationError("SECTION_FULL");
    }
    if (dormType && await tx.registration.count({ where: { dormTypeId, ...active } }) >= dormType.capacity) {
      throw new RegistrationError("DORM_FULL");
    }
    return tx.registration.create({ data: {
      userId, tournamentId, sectionId, dormTypeId, formSnapshot,
      nationalIdConsent: formSnapshot.nationalIdConsent,
      status: "PENDING_PAYMENT", reservedUntil: reservationExpiresAt(now), createdAt: now,
      feeRuleId: quote.feeRuleId, feeBreakdown: quote.breakdown,
      entryFeeToman: quote.entryFee, dormFeeToman: quote.dormFee, totalToman: quote.total,
    } });
  });
}

export async function cancelReservation(registrationId: string, userId: string) {
  const result = await prisma.registration.updateMany({
    where: { id: registrationId, userId, status: "PENDING_PAYMENT", reservedUntil: { gt: new Date() } },
    data: { status: "CANCELED", reservedUntil: null },
  });
  if (!result.count) throw new RegistrationError("RESERVATION_NOT_FOUND");
}

export async function getAvailability(tournamentId: string) {
  const select = {
    id: true, capacity: true,
    _count: { select: { registrations: { where: activeRegistrationWhere(new Date()) } } },
  } as const;
  const [sections, dormTypes] = await prisma.$transaction([
    prisma.tournamentSection.findMany({ where: { tournamentId }, select }),
    prisma.dormType.findMany({ where: { tournamentId }, select }),
  ], { isolationLevel: "RepeatableRead" });
  const remaining = ({ id, capacity, _count }: (typeof sections)[number]) => ({
    id, remaining: seatsLeft(capacity, _count.registrations),
  });
  return { sections: sections.map(remaining), dormTypes: dormTypes.map(remaining) };
}
