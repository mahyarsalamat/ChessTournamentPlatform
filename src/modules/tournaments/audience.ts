export type AudienceLabel =
  | { kind: "women" }
  | { kind: "seniors"; minAge: number }
  | { kind: "ageGroup"; maxAge: number }
  | { kind: "rating"; min: number | null; max: number | null };

export type AudienceFlagFields = {
  womenOnly: boolean;
  seniorsMinAge: number | null;
  maxAge: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
};

function pushDistinct(labels: AudienceLabel[], label: AudienceLabel): void {
  if (!labels.some((existing) => existing.kind === label.kind)) labels.push(label);
}

/** Eligibility of one section, derived from the section's own limits. */
export function sectionAudienceLabels(section: AudienceFlagFields): AudienceLabel[] {
  const labels: AudienceLabel[] = [];
  if (section.womenOnly) labels.push({ kind: "women" });
  if (section.seniorsMinAge !== null) labels.push({ kind: "seniors", minAge: section.seniorsMinAge });
  if (section.maxAge !== null) labels.push({ kind: "ageGroup", maxAge: section.maxAge });
  if (section.ratingMin !== null || section.ratingMax !== null) {
    labels.push({ kind: "rating", min: section.ratingMin, max: section.ratingMax });
  }
  return labels;
}

/**
 * Audience chips on cards: women, seniors, age groups and rating limits are
 * combined across the tournament flags and its sections so a multi-section
 * event shows every restriction represented in its tables.
 */
export function audienceLabels(
  tournament: AudienceFlagFields,
  sections: readonly AudienceFlagFields[],
): AudienceLabel[] {
  const labels: AudienceLabel[] = [];
  if (tournament.womenOnly || sections.some((section) => section.womenOnly)) {
    labels.push({ kind: "women" });
  }

  const seniorAges = [
    tournament.seniorsMinAge,
    ...sections.map((section) => section.seniorsMinAge),
  ].filter((age): age is number => age !== null);
  if (seniorAges.length > 0) {
    pushDistinct(labels, { kind: "seniors", minAge: Math.min(...seniorAges) });
  }

  const maxAges = [tournament.maxAge, ...sections.map((section) => section.maxAge)].filter(
    (age): age is number => age !== null,
  );
  if (maxAges.length > 0) {
    pushDistinct(labels, { kind: "ageGroup", maxAge: Math.max(...maxAges) });
  }

  if (tournament.ratingMin !== null || tournament.ratingMax !== null) {
    labels.push({ kind: "rating", min: tournament.ratingMin, max: tournament.ratingMax });
  } else {
    const mins = sections.map((section) => section.ratingMin).filter((value): value is number => value !== null);
    const maxs = sections.map((section) => section.ratingMax).filter((value): value is number => value !== null);
    if (mins.length > 0 || maxs.length > 0) {
      labels.push({
        kind: "rating",
        min: mins.length > 0 ? Math.min(...mins) : null,
        max: maxs.length > 0 ? Math.max(...maxs) : null,
      });
    }
  }
  return labels;
}

export type RegistrationState = "not_open" | "open" | "closed";

/** Registration is open from `registrationOpensAt` through `registrationClosesAt` inclusive. */
export function registrationState(
  window: { registrationOpensAt: Date; registrationClosesAt: Date },
  now: Date,
): RegistrationState {
  const current = now.getTime();
  if (current < window.registrationOpensAt.getTime()) return "not_open";
  if (current > window.registrationClosesAt.getTime()) return "closed";
  return "open";
}

/** Whether any audience filter is satisfied by an open section. True when a section has no audience limits. */
export function hasOpenSection(sections: readonly AudienceFlagFields[], tournament: AudienceFlagFields): boolean {
  if (tournament.womenOnly || tournament.seniorsMinAge !== null || tournament.maxAge !== null) return false;
  return sections.some((section) => !section.womenOnly && section.seniorsMinAge === null && section.maxAge === null);
}
