import { z } from "zod";
import { FEATURED_KINDS } from "./rules";

const dateTimeString = z
  .string()
  .trim()
  .min(1, "required")
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "invalidDateTime" });

export const featuredKindSchema = z.enum(FEATURED_KINDS);

export const featuredItemInputSchema = z
  .object({
    tournamentId: z.string().trim().min(1, "required").max(64),
    kind: featuredKindSchema.default("FEATURED"),
    startsAt: dateTimeString,
    endsAt: dateTimeString,
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.startsAt) >= Date.parse(value.endsAt)) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "windowOutOfOrder" });
    }
  });

export type FeaturedItemInput = z.infer<typeof featuredItemInputSchema>;

export const featuredReorderSchema = z.object({
  ids: z
    .array(z.string().trim().min(1, "required").max(64))
    .min(1, "required")
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: "duplicateItems" }),
});

export type FeaturedReorderInput = z.infer<typeof featuredReorderSchema>;
