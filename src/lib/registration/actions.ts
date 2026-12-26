"use server";

import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getAvailability, quoteRegistration, RegistrationError, reserveRegistration } from "@/lib/registration";
import { quoteSchema, registrationSchema } from "./form";

function failure(error: unknown) {
  if (error instanceof RegistrationError) return { error: error.code, reason: error.reason } as const;
  throw error;
}

export async function quoteAction(input: unknown) {
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { error: "INVALID_FORM" } as const;
  const { tournamentId, sectionId, dormTypeId, ...participant } = parsed.data;
  const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId, status: "PUBLISHED" } });
  if (!tournament) return { error: "NOT_PUBLISHED" } as const;
  const section = await prisma.tournamentSection.findUnique({ where: { id: sectionId, tournamentId }, include: { feeRules: true } });
  if (!section) return { error: "INVALID_SECTION" } as const;
  const dormType = dormTypeId ? await prisma.dormType.findUnique({ where: { id: dormTypeId, tournamentId } }) : null;
  if (dormTypeId && !dormType) return { error: "INVALID_DORM" } as const;
  try {
    const result = quoteRegistration({ tournament, section, dormType, participant });
    return result.code ? { error: result.code, reason: result.reason } as const : { quote: result };
  } catch (error) { return failure(error); }
}

export async function reserveAction(input: unknown) {
  const user = await requireUser();
  const target = quoteSchema.safeParse(input);
  if (!target.success) return { error: "INVALID_FORM" } as const;
  const tournament = await prisma.tournament.findUnique({
    where: { id: target.data.tournamentId, status: "PUBLISHED" }, select: { requiredFields: true },
  });
  if (!tournament) return { error: "NOT_PUBLISHED" } as const;
  const parsed = registrationSchema(tournament.requiredFields.includes("nationalId")).safeParse(input);
  if (!parsed.success) return { error: "INVALID_FORM" } as const;
  const { tournamentId, sectionId, accommodation, dormTypeId, ...participant } = parsed.data;
  try {
    const result = await reserveRegistration({ userId: user.id, tournamentId, sectionId, dormTypeId: accommodation ? dormTypeId : null, participant });
    return { registrationId: result.id } as const;
  } catch (error) {
    if (error instanceof RegistrationError && (error.code === "SECTION_FULL" || error.code === "DORM_FULL")) {
      return { error: error.code, availability: await getAvailability(tournamentId) } as const;
    }
    return failure(error);
  }
}
