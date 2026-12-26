import type { TournamentFileRole } from "@prisma/client";

/** Document display order on the tournament page: regulations first, other last. */
export const FILE_ROLE_ORDER: Record<TournamentFileRole, number> = {
  REGULATIONS: 0,
  SCHEDULE: 1,
  PRIZES: 2,
  POSTER: 3,
  OTHER: 4,
};

export function sortTournamentFiles<T extends { role: TournamentFileRole; createdAt: Date; id: string }>(
  files: readonly T[],
): T[] {
  return [...files].sort((left, right) => {
    const roleDifference = FILE_ROLE_ORDER[left.role] - FILE_ROLE_ORDER[right.role];
    if (roleDifference !== 0) return roleDifference;
    const timeDifference = left.createdAt.getTime() - right.createdAt.getTime();
    if (timeDifference !== 0) return timeDifference;
    return left.id.localeCompare(right.id);
  });
}

export function isPdfMime(mime: string): boolean {
  return mime === "application/pdf";
}

export function isImageMime(mime: string): boolean {
  return mime === "image/png" || mime === "image/jpeg" || mime === "image/webp";
}

export function isTextMime(mime: string): boolean {
  return mime === "text/plain";
}
