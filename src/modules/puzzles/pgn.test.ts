import { describe, expect, it } from "vitest";
import { parsePuzzlePgn, STANDARD_START_FEN } from "./pgn";

const VALID_GAME = `[Event "Back rank mate"]
[White "Alice"]
[Black "Bob"]
[Result "*"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# *`;

describe("parsePuzzlePgn", () => {
  it("parses a valid game into UCI solution moves and uses Event as title", () => {
    const report = parsePuzzlePgn(VALID_GAME);
    expect(report.totalGames).toBe(1);
    expect(report.rejected).toEqual([]);
    expect(report.accepted).toEqual([
      {
        gameNumber: 1,
        title: "Back rank mate",
        startFen: STANDARD_START_FEN,
        solutionMoves: [
          "e2e4", "e7e5", "f1c4", "b8c6",
          "d1h5", "g8f6", "h5f7",
        ],
      },
    ]);
  });

  it("falls back to White when Event is missing or a placeholder", () => {
    const report = parsePuzzlePgn(`[Event "?"]\n[White "Puzzle Author"]\n\n1. d4 d5 *`);
    expect(report.accepted[0]?.title).toBe("Puzzle Author");

    const noTitle = parsePuzzlePgn(`1. d4 d5 *`);
    expect(noTitle.accepted[0]?.title).toBeNull();
  });

  it("supports a FEN start position with SetUp and starts from the side to move", () => {
    const fen = "4k3/8/8/8/8/8/4r3/4K3 w - - 0 1";
    const report = parsePuzzlePgn(`[Event "FEN puzzle"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n1. Kxe2 *`);
    expect(report.rejected).toEqual([]);
    expect(report.accepted).toHaveLength(1);
    expect(report.accepted[0]?.startFen).toBe(fen);
    expect(report.accepted[0]?.solutionMoves).toEqual(["e1e2"]);
  });

  it("ignores comments and variations, keeping only the main line", () => {
    const report = parsePuzzlePgn(
      `[Event "Main line only"]\n[Result "*"]\n\n1. e4 {best by test} e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *`,
    );
    expect(report.rejected).toEqual([]);
    expect(report.accepted[0]?.solutionMoves).toEqual(["e2e4", "e7e5", "g1f3", "b8c6"]);
  });

  it("parses multiple games and reports bad games by number without blocking good ones", () => {
    const badFen = `[Event "Bad FEN"]\n[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]\n\n1. e4 *`;
    const illegalMove = `[Event "Illegal move"]\n[Result "*"]\n\n1. e4 e5 2. Qh5 Nf6 3. Qh5 *`;
    const noPlayerMove = `[Event "Tags only"]\n\n*`;
    const secondValid = `[Event "Second valid"]\n[White "Carol"]\n[Result "*"]\n\n1. c4 e5 *`;
    const report = parsePuzzlePgn(
      [VALID_GAME, badFen, illegalMove, noPlayerMove, secondValid].join("\n\n"),
    );

    expect(report.totalGames).toBe(5);
    expect(report.accepted.map((puzzle) => [puzzle.gameNumber, puzzle.title])).toEqual([
      [1, "Back rank mate"],
      [5, "Second valid"],
    ]);
    expect(report.accepted[1]?.title).toBe("Second valid");
    expect(report.rejected.map((item) => [item.gameNumber, item.reason])).toEqual([
      [2, "invalidFen"],
      [3, "illegalMove"],
      [4, "noPlayerMove"],
    ]);
  });

  it("reports malformed chunks as parse errors with their game number", () => {
    const report = parsePuzzlePgn(`[Event "Broken"]\n\n1. e4 not-a-move *\n\n[Event "OK"]\n\n1. d4 d5 *`);
    expect(report.totalGames).toBe(2);
    expect(report.accepted.map((puzzle) => puzzle.gameNumber)).toEqual([2]);
    expect(report.rejected[0]).toMatchObject({ gameNumber: 1, reason: "parseError" });
  });

  it("handles a UTF-8 BOM and empty input", () => {
    const bom = `\uFEFF${VALID_GAME}`;
    expect(parsePuzzlePgn(bom).accepted).toHaveLength(1);
    expect(parsePuzzlePgn("   \n\n")).toEqual({ totalGames: 0, accepted: [], rejected: [] });
  });

  it("reports SetUp without FEN as invalid", () => {
    const report = parsePuzzlePgn(`[SetUp "1"]\n[Event "Missing FEN"]\n\n1. e4 *`);
    expect(report.rejected[0]).toMatchObject({ gameNumber: 1, reason: "invalidFen" });
  });
});
