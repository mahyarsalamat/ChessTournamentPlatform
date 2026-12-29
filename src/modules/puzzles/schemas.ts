import { z } from "zod";
import { PUZZLE_DURATION_UNITS } from "./schedule";
import { UCI_MOVE_PATTERN } from "./solver";

const dateTimeString = z
  .string()
  .trim()
  .min(1, "required")
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "invalidDateTime" });

const durationValueSchema = z
  .number()
  .refine((value) => Number.isInteger(value) && value >= 1 && value <= 8760, {
    message: "invalidDuration",
  });

const durationUnitSchema = z.enum(PUZZLE_DURATION_UNITS);

export const puzzleMoveInputSchema = z.object({
  move: z
    .string()
    .trim()
    .transform((value) => value.toLowerCase())
    .refine((value) => UCI_MOVE_PATTERN.test(value), { message: "invalidMove" }),
});

export type PuzzleMoveInput = z.infer<typeof puzzleMoveInputSchema>;

export const puzzleScheduleInputSchema = z.object({
  activeFrom: dateTimeString,
  durationValue: durationValueSchema,
  durationUnit: durationUnitSchema,
});

export type PuzzleScheduleInput = z.infer<typeof puzzleScheduleInputSchema>;

export const puzzleReorderSchema = z.object({
  ids: z
    .array(z.string().trim().min(1, "required").max(64))
    .min(1, "required")
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: "duplicateItems" }),
});

export type PuzzleReorderInput = z.infer<typeof puzzleReorderSchema>;
