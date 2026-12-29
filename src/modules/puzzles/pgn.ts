import { parseGame, split } from "@mliebelt/pgn-parser";
import { Chess, validateFen } from "chess.js";

/**
 * PGN puzzle import (self-contained so the seed script can import it with
 * Node's type stripping; keep local imports free of `@/` aliases).
 *
 * Each game is one puzzle:
 * - an optional `[FEN "..."]` (with or without `[SetUp "1"]`) sets the start
 *   position; otherwise the standard initial position is used;
 * - the side to move at the start is the player;
 * - the main line alternates player move / opponent reply; comments and
 *   variations are ignored;
 * - `[Event]` (falling back to `[White]`) supplies the optional title.
 */

export const STANDARD_START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Admin PGN upload limit (2 MB). */
export const MAX_PGN_UPLOAD_BYTES = 2 * 1024 * 1024;

export type PuzzleRejectionReason = "parseError" | "invalidFen" | "illegalMove" | "noPlayerMove";

export type ParsedPuzzle = {
  gameNumber: number;
  title: string | null;
  startFen: string;
  solutionMoves: string[];
};

export type PuzzleRejection = {
  gameNumber: number;
  reason: PuzzleRejectionReason;
  /** Optional short, language-neutral detail (for example the offending SAN). */
  detail?: string;
};

export type PuzzlePgnReport = {
  totalGames: number;
  accepted: ParsedPuzzle[];
  rejected: PuzzleRejection[];
};

type PgnTags = Record<string, unknown>;

function tagText(tags: PgnTags | undefined, key: string): string | null {
  if (!tags) return null;
  const value = tags[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function titleFromTags(tags: PgnTags | undefined): string | null {
  const event = tagText(tags, "Event");
  const white = tagText(tags, "White");
  const candidate = event && event !== "?" ? event : white && white !== "?" ? white : null;
  if (!candidate) return null;
  return candidate.slice(0, 200);
}

function cleanSan(notation: string): string {
  // The parser keeps check/mate markers and annotations in the notation
  // string; chess.js accepts plain SAN (without those suffixes).
  return notation.trim().replace(/[+#!?]+$/g, "");
}

function parseSingleGame(part: string, gameNumber: number): { puzzle: ParsedPuzzle } | { rejection: PuzzleRejection } {
  let tree;
  try {
    tree = parseGame(part);
  } catch (error) {
    return {
      rejection: {
        gameNumber,
        reason: "parseError",
        detail: error instanceof Error ? error.message : undefined,
      },
    };
  }

  const tags = tree.tags as PgnTags | undefined;
  const fenTag = tagText(tags, "FEN");
  const setUpTag = tagText(tags, "SetUp");

  let startFen = STANDARD_START_FEN;
  if (setUpTag !== "0") {
    if (fenTag) {
      const check = validateFen(fenTag);
      if (!check.ok) {
        return { rejection: { gameNumber, reason: "invalidFen", detail: check.error } };
      }
      startFen = fenTag;
    } else if (setUpTag === "1") {
      return { rejection: { gameNumber, reason: "invalidFen", detail: "SetUp without FEN" } };
    }
  }

  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch (error) {
    return {
      rejection: {
        gameNumber,
        reason: "invalidFen",
        detail: error instanceof Error ? error.message : undefined,
      },
    };
  }

  const mainLine = Array.isArray(tree.moves) ? tree.moves : [];
  const solutionMoves: string[] = [];

  for (const [index, move] of mainLine.entries()) {
    const rawNotation = typeof move?.notation?.notation === "string" ? move.notation.notation : "";
    const san = cleanSan(rawNotation);
    if (!san) {
      return { rejection: { gameNumber, reason: "illegalMove", detail: `Move ${index + 1}` } };
    }
    try {
      const played = chess.move(san, { strict: false });
      solutionMoves.push(played.lan.toLowerCase());
    } catch {
      return { rejection: { gameNumber, reason: "illegalMove", detail: san } };
    }
  }

  if (solutionMoves.length === 0) {
    return { rejection: { gameNumber, reason: "noPlayerMove" } };
  }

  return {
    puzzle: {
      gameNumber,
      title: titleFromTags(tags),
      startFen,
      solutionMoves,
    },
  };
}

/**
 * Splits a multi-game PGN and validates every game independently with
 * chess.js. Malformed games are reported with their 1-based game number and
 * never block the accepted games in the same file.
 */
export function parsePuzzlePgn(input: string): PuzzlePgnReport {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (text.trim().length === 0) {
    return { totalGames: 0, accepted: [], rejected: [] };
  }

  let parts;
  try {
    parts = split(text);
  } catch (error) {
    return {
      totalGames: 1,
      accepted: [],
      rejected: [
        {
          gameNumber: 1,
          reason: "parseError",
          detail: error instanceof Error ? error.message : undefined,
        },
      ],
    };
  }

  const games = parts.map((part) => part.all).filter((part) => part.trim().length > 0);

  const accepted: ParsedPuzzle[] = [];
  const rejected: PuzzleRejection[] = [];

  for (const [index, game] of games.entries()) {
    const gameNumber = index + 1;
    const result = parseSingleGame(game, gameNumber);
    if ("puzzle" in result) accepted.push(result.puzzle);
    else rejected.push(result.rejection);
  }

  return { totalGames: games.length, accepted, rejected };
}
