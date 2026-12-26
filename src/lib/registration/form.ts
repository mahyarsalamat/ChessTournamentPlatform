import { z } from "zod";
import { chessSchema, identitySchema, locationSchema } from "@/modules/profiles/schemas";

const id = z.string().min(1).max(128);
export const quoteSchema = z.object({
  tournamentId: id,
  sectionId: id,
  dormTypeId: z.string().max(128),
  ...identitySchema.pick({ gender: true, birthDate: true }).shape,
  ...chessSchema.omit({ clubs: true, fideId: true }).shape,
  cityId: locationSchema.shape.cityId,
});

export function registrationSchema(needsId: boolean) {
  return z.object({
    ...quoteSchema.shape, ...identitySchema.shape, ...chessSchema.shape, ...locationSchema.shape,
    phone: z.string().trim().regex(/^\+?[0-9۰-۹٠-٩]{7,15}$/),
    accommodation: z.boolean(), nationalIdConsent: z.boolean(),
  }).superRefine((data, ctx) => {
    for (const key of ["firstName", "lastName", "birthDate", "gender"] as const) {
      if (!data[key]) ctx.addIssue({ code: "custom", path: [key], message: "required" });
    }
    if (needsId && !data.nationalId) ctx.addIssue({ code: "custom", path: ["nationalId"], message: "required" });
    if (needsId && !data.nationalIdConsent) ctx.addIssue({ code: "custom", path: ["nationalIdConsent"], message: "required" });
    if (data.accommodation && !data.dormTypeId) ctx.addIssue({ code: "custom", path: ["dormTypeId"], message: "required" });
    if (data.cityId && !data.provinceId) ctx.addIssue({ code: "custom", path: ["provinceId"], message: "required" });
  });
}

export type EntryForm = z.input<ReturnType<typeof registrationSchema>>;
