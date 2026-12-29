import { Chess } from "chess.js";

export type BoardColor = "w" | "b";

export type PuzzleSolution = {
  startFen: string;
  solutionMoves: string[];
};

export type AttemptState = {
  currentStep: number;
  mistakes: number;
  hints: number;
  hintStep: number | null;
  solvedAt: Date | null;
};

export type PuzzleViewState = {
  fen: string;
  sideToMove: BoardColor;
  playerColor: BoardColor;
  hintFrom: string | null;
  solved: boolean;
};

export const UCI_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** Lowercases and validates a UCI move string; returns null when malformed. */
export function normalizeUciMove(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  return UCI_MOVE_PATTERN.test(normalized) ? normalized : null;
}

export function initialAttemptState(): AttemptState {
  return { currentStep: 0, mistakes: 0, hints: 0, hintStep: null, solvedAt: null };
}

function chessAtStep(solution: PuzzleSolution, step: number): Chess {
  const chess = new Chess(solution.startFen);
  const limit = Math.min(Math.max(0, step), solution.solutionMoves.length);
  for (let index = 0; index < limit; index += 1) {
    chess.move(solution.solutionMoves[index]);
  }
  return chess;
}

/** FEN of the position after the first `step` solution plies. */
export function positionFen(solution: PuzzleSolution, step: number): string {
  return chessAtStep(solution, step).fen();
}

/** The side that moves first in the puzzle; this is the player's color. */
export function playerColorFor(startFen: string): BoardColor {
  return new Chess(startFen).turn() === "b" ? "b" : "w";
}

function sideToMoveOf(fen: string): BoardColor {
  return fen.trim().split(/\s+/)[1] === "b" ? "b" : "w";
}

function isSolved(attempt: AttemptState, solution: PuzzleSolution): boolean {
  return attempt.solvedAt !== null || attempt.currentStep >= solution.solutionMoves.length;
}

/** The currently active hint square (first square of the expected player move), if any. */
export function hintFromFor(solution: PuzzleSolution, attempt: AttemptState): string | null {
  if (isSolved(attempt, solution)) return null;
  if (attempt.hintStep !== attempt.currentStep) return null;
  const expected = solution.solutionMoves[attempt.currentStep];
  return expected ? expected.slice(0, 2) : null;
}

/**
 * Safe view of a puzzle attempt for the browser: current FEN, side to move and
 * the player's color. Never includes the solution moves.
 */
export function puzzleViewState(solution: PuzzleSolution, attempt: AttemptState): PuzzleViewState {
  const step = Math.min(Math.max(0, attempt.currentStep), solution.solutionMoves.length);
  const fen = positionFen(solution, step);
  return {
    fen,
    sideToMove: sideToMoveOf(fen),
    playerColor: playerColorFor(solution.startFen),
    hintFrom: hintFromFor(solution, attempt),
    solved: isSolved(attempt, solution),
  };
}

export type PuzzleMoveOutcome =
  | {
      status: "alreadySolved";
      attempt: AttemptState;
      fen: string;
      sideToMove: BoardColor;
    }
  | { status: "illegalMove" }
  | {
      status: "wrong";
      correct: false;
      attempt: AttemptState;
      fen: string;
      sideToMove: BoardColor;
      hintFrom: string | null;
    }
  | {
      status: "correct";
      correct: true;
      attempt: AttemptState;
      opponentReply: string | null;
      solved: boolean;
      fen: string;
      sideToMove: BoardColor;
      hintFrom: string | null;
    };

/**
 * Checks a player's UCI move against the stored solution. Only the player's
 * expected move at the current step is compared; an opponent reply is applied
 * automatically after each correct player move.
 */
export function checkPuzzleMove(
  solution: PuzzleSolution,
  attempt: AttemptState,
  rawMove: string,
  now: Date = new Date(),
): PuzzleMoveOutcome {
  if (attempt.solvedAt !== null) {
    const step = Math.min(attempt.currentStep, solution.solutionMoves.length);
    const fen = positionFen(solution, step);
    return { status: "alreadySolved", attempt, fen, sideToMove: sideToMoveOf(fen) };
  }
  if (attempt.currentStep >= solution.solutionMoves.length) {
    const fen = positionFen(solution, solution.solutionMoves.length);
    return {
      status: "alreadySolved",
      attempt: { ...attempt, solvedAt: now },
      fen,
      sideToMove: sideToMoveOf(fen),
    };
  }

  const move = normalizeUciMove(rawMove);
  if (!move) return { status: "illegalMove" };

  const chess = chessAtStep(solution, attempt.currentStep);
  const baseFen = chess.fen();
  const from = move.slice(0, 2);
  const to = move.slice(2, 4);
  const promotion = move.slice(4);
  const piece = chess.get(from as Parameters<Chess["get"]>[0]);
  if (!piece || piece.color !== chess.turn()) return { status: "illegalMove" };

  // chess.js otherwise auto-promotes to a knight when the suffix is missing;
  // a promotion move in this API must name the piece explicitly.
  const targetRank = to[1];
  const isPromotionSquare = piece.type === "p" && (targetRank === "1" || targetRank === "8");
  if (isPromotionSquare && promotion.length === 0) return { status: "illegalMove" };

  let played;
  try {
    played = chess.move(move);
  } catch {
    return { status: "illegalMove" };
  }
  if (!played) return { status: "illegalMove" };

  const expected = solution.solutionMoves[attempt.currentStep]?.toLowerCase();
  if (played.lan.toLowerCase() !== expected) {
    const nextAttempt: AttemptState = { ...attempt, mistakes: attempt.mistakes + 1 };
    return {
      status: "wrong",
      correct: false,
      attempt: nextAttempt,
      fen: baseFen,
      sideToMove: sideToMoveOf(baseFen),
      hintFrom: hintFromFor(solution, nextAttempt),
    };
  }

  let nextStep = attempt.currentStep + 1;
  let opponentReply: string | null = null;
  if (nextStep < solution.solutionMoves.length) {
    const reply = solution.solutionMoves[nextStep];
    const replyMove = chess.move(reply);
    opponentReply = replyMove.lan.toLowerCase();
    nextStep += 1;
  }

  const solved = nextStep >= solution.solutionMoves.length;
  const nextAttempt: AttemptState = {
    ...attempt,
    currentStep: nextStep,
    hintStep: solved ? null : attempt.hintStep,
    solvedAt: solved ? now : null,
  };
  const fen = chess.fen();
  return {
    status: "correct",
    correct: true,
    attempt: nextAttempt,
    opponentReply,
    solved,
    fen,
    sideToMove: sideToMoveOf(fen),
    hintFrom: hintFromFor(solution, nextAttempt),
  };
}

export type PuzzleHintOutcome =
  | { status: "alreadySolved"; attempt: AttemptState }
  | { status: "hint"; attempt: AttemptState; from: string | null };

/**
 * Reveals the `from` square of the player's expected move. A hint counts once
 * per step: asking again for the same step returns the same square without
 * incrementing the counter.
 */
export function computePuzzleHint(solution: PuzzleSolution, attempt: AttemptState): PuzzleHintOutcome {
  if (isSolved(attempt, solution)) {
    return { status: "alreadySolved", attempt };
  }
  const expected = solution.solutionMoves[attempt.currentStep];
  const from = expected ? expected.slice(0, 2) : null;
  if (!from) return { status: "alreadySolved", attempt };

  if (attempt.hintStep === attempt.currentStep) {
    return { status: "hint", attempt, from };
  }
  return {
    status: "hint",
    attempt: { ...attempt, hints: attempt.hints + 1, hintStep: attempt.currentStep },
    from,
  };
}
