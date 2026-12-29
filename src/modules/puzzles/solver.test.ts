import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  checkPuzzleMove,
  computePuzzleHint,
  hintFromFor,
  initialAttemptState,
  normalizeUciMove,
  playerColorFor,
  positionFen,
  puzzleViewState,
  type AttemptState,
  type PuzzleSolution,
} from "./solver";

const standardSolution: PuzzleSolution = {
  startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  solutionMoves: ["e2e4", "e7e5", "g1f3"],
};

const now = new Date("2026-12-30T12:00:00.000Z");

function attempt(overrides: Partial<AttemptState> = {}): AttemptState {
  return { ...initialAttemptState(), ...overrides };
}

describe("move checking", () => {
  it("accepts the correct player move and the forced opponent reply", () => {
    const result = checkPuzzleMove(standardSolution, attempt(), "e2e4", now);
    expect(result.status).toBe("correct");
    if (result.status !== "correct") return;
    expect(result.correct).toBe(true);
    expect(result.opponentReply).toBe("e7e5");
    expect(result.solved).toBe(false);
    expect(result.attempt.currentStep).toBe(2);
    expect(result.fen).toBe(positionFen(standardSolution, 2));
    expect(result.sideToMove).toBe("w");
  });

  it("solves after the final player move even with an odd number of plies", () => {
    const solvedState = attempt({ currentStep: 2 });
    const result = checkPuzzleMove(standardSolution, solvedState, "g1f3", now);
    expect(result.status).toBe("correct");
    if (result.status !== "correct") return;
    expect(result.solved).toBe(true);
    expect(result.opponentReply).toBeNull();
    expect(result.attempt.solvedAt).toEqual(now);
    expect(result.attempt.currentStep).toBe(3);
  });

  it("solves when the solution ends with an opponent reply", () => {
    const solution: PuzzleSolution = { ...standardSolution, solutionMoves: ["e2e4", "e7e5"] };
    const result = checkPuzzleMove(solution, attempt(), "e2e4", now);
    expect(result.status).toBe("correct");
    if (result.status !== "correct") return;
    expect(result.opponentReply).toBe("e7e5");
    expect(result.solved).toBe(true);
    expect(result.attempt.solvedAt).toEqual(now);
  });

  it("rejects legal but wrong moves, increments mistakes and keeps the position", () => {
    const result = checkPuzzleMove(standardSolution, attempt({ hints: 1, hintStep: 0 }), "d2d4", now);
    expect(result.status).toBe("wrong");
    if (result.status !== "wrong") return;
    expect(result.correct).toBe(false);
    expect(result.attempt.mistakes).toBe(1);
    expect(result.attempt.currentStep).toBe(0);
    expect(result.fen).toBe(positionFen(standardSolution, 0));
    expect(result.hintFrom).toBe("e2");
  });

  it("treats malformed and illegal chess moves as illegal without touching the attempt", () => {
    expect(checkPuzzleMove(standardSolution, attempt(), "e2e5", now)).toEqual({ status: "illegalMove" });
    expect(checkPuzzleMove(standardSolution, attempt(), "not-a-move", now)).toEqual({ status: "illegalMove" });
    expect(checkPuzzleMove(standardSolution, attempt(), "e7e5", now)).toEqual({ status: "illegalMove" });
    expect(checkPuzzleMove(standardSolution, attempt(), "e2", now)).toEqual({ status: "illegalMove" });
  });

  it("handles promotion moves including the required piece suffix", () => {
    const solution: PuzzleSolution = {
      startFen: "8/P7/8/8/8/8/8/K6k w - - 0 1",
      solutionMoves: ["a7a8q"],
    };
    expect(checkPuzzleMove(solution, attempt(), "a7a8", now)).toEqual({ status: "illegalMove" });
    expect(checkPuzzleMove(solution, attempt(), "a7a8r", now).status).toBe("wrong");
    const result = checkPuzzleMove(solution, attempt(), "a7a8Q", now);
    expect(result.status).toBe("correct");
    if (result.status !== "correct") return;
    expect(result.solved).toBe(true);
    expect(result.fen.startsWith("Q7/")).toBe(true);
  });

  it("supports a black-to-move start position and black promotion", () => {
    const solution: PuzzleSolution = {
      startFen: "7k/8/8/8/8/8/p7/7K b - - 0 1",
      solutionMoves: ["a2a1q"],
    };
    expect(playerColorFor(solution.startFen)).toBe("b");
    const result = checkPuzzleMove(solution, attempt(), "a2a1q", now);
    expect(result.status).toBe("correct");
    if (result.status !== "correct") return;
    expect(result.solved).toBe(true);
    expect(result.sideToMove).toBe("w");
    expect(new Chess(result.fen).get("a1")?.color).toBe("b");
  });

  it("recognises castling in UCI form", () => {
    const solution: PuzzleSolution = {
      startFen: "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
      solutionMoves: ["e1g1"],
    };
    expect(checkPuzzleMove(solution, attempt(), "e1h1", now)).toEqual({ status: "illegalMove" });
    expect(checkPuzzleMove(solution, attempt(), "e1g1", now).status).toBe("correct");
  });

  it("reports already solved attempts without changing state", () => {
    const solved = attempt({ currentStep: 3, solvedAt: now });
    const result = checkPuzzleMove(standardSolution, solved, "e2e4", now);
    expect(result.status).toBe("alreadySolved");
    if (result.status !== "alreadySolved") return;
    expect(result.attempt).toEqual(solved);
  });

  it("normalizes UCI strings", () => {
    expect(normalizeUciMove(" E2E4 ")).toBe("e2e4");
    expect(normalizeUciMove("e7e8Q")).toBe("e7e8q");
    expect(normalizeUciMove("e2e9")).toBeNull();
    expect(normalizeUciMove("e2e4k")).toBeNull();
  });
});

describe("hints and view state", () => {
  it("counts a hint once per step and returns the from square", () => {
    const first = computePuzzleHint(standardSolution, attempt());
    expect(first.status).toBe("hint");
    if (first.status !== "hint") return;
    expect(first.from).toBe("e2");
    expect(first.attempt.hints).toBe(1);
    expect(first.attempt.hintStep).toBe(0);

    const repeated = computePuzzleHint(standardSolution, first.attempt);
    expect(repeated.status).toBe("hint");
    if (repeated.status !== "hint") return;
    expect(repeated.attempt.hints).toBe(1);
    expect(repeated.from).toBe("e2");
  });

  it("counts a new hint after advancing to the next step", () => {
    const advanced = attempt({ currentStep: 2, hints: 1, hintStep: 0 });
    expect(hintFromFor(standardSolution, advanced)).toBeNull();
    const hint = computePuzzleHint(standardSolution, advanced);
    expect(hint.status).toBe("hint");
    if (hint.status !== "hint") return;
    expect(hint.from).toBe("g1");
    expect(hint.attempt.hints).toBe(2);
    expect(hint.attempt.hintStep).toBe(2);
  });

  it("rejects hints on solved puzzles", () => {
    expect(computePuzzleHint(standardSolution, attempt({ solvedAt: now })).status).toBe("alreadySolved");
  });

  it("produces a safe view without solution moves", () => {
    const view = puzzleViewState(standardSolution, attempt({ currentStep: 2, hints: 1, hintStep: 2 }));
    expect(view.fen).toBe(positionFen(standardSolution, 2));
    expect(view.sideToMove).toBe("w");
    expect(view.playerColor).toBe("w");
    expect(view.hintFrom).toBe("g1");
    expect(view.solved).toBe(false);
    expect(JSON.stringify(view)).not.toContain("solutionMoves");
  });
});
