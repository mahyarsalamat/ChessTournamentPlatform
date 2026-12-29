"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Chess } from "chess.js";
import type { Api } from "chessground/api";
import type { Config } from "chessground/config";
import type { Key } from "chessground/types";
import { Lightbulb } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { formatNumber, localizeDigits } from "@/lib/numbers";
import { cn } from "@/lib/utils";

export type PuzzleWidgetData = {
  id: string;
  title: string | null;
  fen: string;
  playerColor: "w" | "b";
  sideToMove: "w" | "b";
  solved: boolean;
  mistakes: number;
  hints: number;
  hintFrom: string | null;
  solvedCount: number;
  countdownUntil: string | null;
};

type PuzzleWidgetProps = {
  puzzle: PuzzleWidgetData;
  preview?: boolean;
};

type PromotionPiece = "q" | "r" | "b" | "n";

type LocalState = {
  fen: string;
  sideToMove: "w" | "b";
  solved: boolean;
  mistakes: number;
  hints: number;
  hintFrom: string | null;
  solvedCount: number;
  phase: "idle" | "checking" | "tryAgain" | "solved";
  lastMove: [string, string] | null;
  promotion: { from: string; to: string } | null;
};

const PROMOTION_PIECES: PromotionPiece[] = ["q", "r", "b", "n"];

const PROMOTION_GLYPHS: Record<"w" | "b", Record<PromotionPiece, string>> = {
  w: { q: "♕", r: "♖", b: "♗", n: "♘" },
  b: { q: "♛", r: "♜", b: "♝", n: "♞" },
};

function sideName(side: "w" | "b"): "white" | "black" {
  return side === "w" ? "white" : "black";
}

function buildConfig(
  playerColor: "w" | "b",
  snapshot: LocalState,
  onMove: (orig: string, dest: string) => void,
): Config {
  const locked = snapshot.solved || snapshot.phase === "checking" || snapshot.promotion !== null;
  const chess = new Chess(snapshot.fen);
  const dests = new Map<Key, Key[]>();
  for (const move of chess.moves({ verbose: true })) {
    const from = move.from as Key;
    const to = move.to as Key;
    const existing = dests.get(from);
    if (existing) {
      if (!existing.includes(to)) existing.push(to);
    } else {
      dests.set(from, [to]);
    }
  }
  const custom = new Map<Key, string>();
  if (snapshot.hintFrom) custom.set(snapshot.hintFrom as Key, "puzzle-hint");

  return {
    fen: snapshot.fen,
    orientation: sideName(playerColor),
    turnColor: sideName(snapshot.sideToMove),
    coordinates: true,
    animation: { enabled: true, duration: 220 },
    check: chess.inCheck() ? sideName(snapshot.sideToMove) : false,
    lastMove: snapshot.lastMove
      ? ([snapshot.lastMove[0] as Key, snapshot.lastMove[1] as Key] satisfies Key[])
      : undefined,
    highlight: { lastMove: true, check: true, custom },
    movable: {
      free: false,
      color: locked ? undefined : sideName(snapshot.sideToMove),
      dests: locked ? new Map<Key, Key[]>() : dests,
      showDests: true,
      rookCastle: true,
      events: { after: (orig, dest) => onMove(orig, dest) },
    },
    premovable: { enabled: false },
    predroppable: { enabled: false },
    draggable: { enabled: !locked, showGhost: true },
    selectable: { enabled: !locked },
    drawable: { enabled: false },
  };
}

function legalMovesFor(fen: string, from: string, to: string) {
  const chess = new Chess(fen);
  return chess.moves({ verbose: true }).filter((move) => move.from === from && move.to === to);
}

function formatCountdown(ms: number, locale: Locale): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => localizeDigits(String(part).padStart(2, "0"), locale))
    .join(":");
}

function postedNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function postedSide(value: unknown, fallback: "w" | "b"): "w" | "b" {
  return value === "w" || value === "b" ? value : fallback;
}

export function PuzzleWidget({ puzzle, preview = false }: PuzzleWidgetProps) {
  const t = useTranslations("puzzle");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const inputId = useId();

  const [state, setState] = useState<LocalState>(() => ({
    fen: puzzle.fen,
    sideToMove: puzzle.sideToMove,
    solved: puzzle.solved,
    mistakes: puzzle.mistakes,
    hints: puzzle.hints,
    hintFrom: puzzle.hintFrom,
    solvedCount: puzzle.solvedCount,
    phase: puzzle.solved ? "solved" : "idle",
    lastMove: null,
    promotion: null,
  }));
  const stateRef = useRef(state);
  const [inputValue, setInputValue] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const hintBusyRef = useRef(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const refreshedForRef = useRef<string | null>(null);

  const mountedRef = useRef(true);
  const boardElRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const boardMoveRef = useRef<(orig: string, dest: string) => void>(() => {});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (preview || !puzzle.countdownUntil) return;
    const target = new Date(puzzle.countdownUntil).getTime();
    if (Number.isNaN(target)) return;
    const tick = () => {
      const diff = target - Date.now();
      setRemainingMs(Math.max(0, diff));
      if (diff <= 0 && refreshedForRef.current !== puzzle.countdownUntil) {
        refreshedForRef.current = puzzle.countdownUntil;
        router.refresh();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [preview, puzzle.countdownUntil, router]);

  useEffect(() => {
    let cancelled = false;
    let api: Api | null = null;
    void import("chessground").then(({ Chessground }) => {
      if (cancelled || !boardElRef.current) return;
      api = Chessground(
        boardElRef.current,
        buildConfig(puzzle.playerColor, stateRef.current, (orig, dest) => boardMoveRef.current(orig, dest)),
      );
      apiRef.current = api;
    });
    return () => {
      cancelled = true;
      if (api) api.destroy();
      if (apiRef.current === api) apiRef.current = null;
    };
  }, [puzzle.playerColor]);

  function commit(next: LocalState) {
    stateRef.current = next;
    setState(next);
  }

  function renderBoard(next: LocalState) {
    apiRef.current?.set(
      buildConfig(puzzle.playerColor, next, (orig, dest) => boardMoveRef.current(orig, dest)),
    );
  }

  function commitAndRenderBoard(next: LocalState) {
    commit(next);
    renderBoard(next);
  }

  function lockBoard() {
    apiRef.current?.set({
      movable: { free: false, color: undefined, dests: new Map<Key, Key[]>() },
      draggable: { enabled: false },
      selectable: { enabled: false },
    });
  }

  async function submitMove(rawMove: string) {
    const current = stateRef.current;
    if (current.solved || current.phase === "checking" || current.promotion) return;
    const move = rawMove.trim().toLowerCase();
    commit({ ...current, phase: "checking" });
    lockBoard();
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/puzzle/${puzzle.id}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ move }),
      });
      const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!mountedRef.current) return;

      if (response.ok && body?.ok === true) {
        const latest = stateRef.current;
        if (body.correct === true) {
          const reply = typeof body.opponentReply === "string" ? body.opponentReply : null;
          const lastMove: [string, string] =
            reply && reply.length >= 4
              ? [reply.slice(0, 2), reply.slice(2, 4)]
              : [move.slice(0, 2), move.slice(2, 4)];
          const solved = body.solved === true;
          commitAndRenderBoard({
            ...latest,
            fen: typeof body.fen === "string" ? body.fen : latest.fen,
            sideToMove: postedSide(body.sideToMove, latest.sideToMove),
            solved,
            mistakes: postedNumber(body.mistakes, latest.mistakes),
            hints: postedNumber(body.hints, latest.hints),
            hintFrom: typeof body.hintFrom === "string" ? body.hintFrom : null,
            solvedCount: postedNumber(body.solvedCount, latest.solvedCount),
            phase: solved ? "solved" : "idle",
            lastMove,
            promotion: null,
          });
          setInputValue("");
          return;
        }

        commitAndRenderBoard({
          ...latest,
          fen: typeof body.fen === "string" ? body.fen : latest.fen,
          sideToMove: postedSide(body.sideToMove, latest.sideToMove),
          solved: false,
          mistakes: postedNumber(body.mistakes, latest.mistakes),
          hints: postedNumber(body.hints, latest.hints),
          hintFrom: typeof body.hintFrom === "string" ? body.hintFrom : null,
          solvedCount: postedNumber(body.solvedCount, latest.solvedCount),
          phase: "tryAgain",
          lastMove: null,
          promotion: null,
        });
        return;
      }

      const latest = stateRef.current;
      if (response.status === 409 && body?.error === "alreadySolved") {
        commitAndRenderBoard({ ...latest, solved: true, phase: "solved", hintFrom: null, promotion: null });
        router.refresh();
        return;
      }
      const message = response.status === 400 ? t("invalidMove") : t("networkError");
      commitAndRenderBoard({ ...latest, phase: "idle", lastMove: null, promotion: null });
      setErrorMessage(message);
    } catch {
      if (!mountedRef.current) return;
      const latest = stateRef.current;
      commitAndRenderBoard({ ...latest, phase: "idle", lastMove: null, promotion: null });
      setErrorMessage(t("networkError"));
    }
  }

  function handleBoardMove(orig: string, dest: string) {
    const current = stateRef.current;
    if (current.solved || current.phase === "checking" || current.promotion) {
      renderBoard(current);
      return;
    }
    let moves;
    try {
      moves = legalMovesFor(current.fen, orig, dest);
    } catch {
      renderBoard(current);
      return;
    }
    if (moves.length === 0) {
      renderBoard(current);
      return;
    }
    if (moves.some((move) => Boolean(move.promotion))) {
      setErrorMessage(null);
      commitAndRenderBoard({ ...current, promotion: { from: orig, to: dest }, lastMove: null });
      return;
    }
    void submitMove(`${orig}${dest}`);
  }

  useEffect(() => {
    boardMoveRef.current = (orig, dest) => {
      handleBoardMove(orig, dest);
    };
  });

  function choosePromotion(piece: PromotionPiece) {
    const current = stateRef.current;
    if (!current.promotion) return;
    const { from, to } = current.promotion;
    commit({ ...current, promotion: null });
    void submitMove(`${from}${to}${piece}`);
  }

  function cancelPromotion() {
    const current = stateRef.current;
    if (!current.promotion) return;
    commitAndRenderBoard({ ...current, promotion: null });
  }

  function handleTextSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = stateRef.current;
    if (current.solved || current.phase === "checking" || current.promotion) return;
    const raw = inputValue.trim().toLowerCase();
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(raw)) {
      setErrorMessage(t("invalidMove"));
      return;
    }
    const from = raw.slice(0, 2);
    const to = raw.slice(2, 4);
    const promotion = raw.slice(4);
    let moves;
    try {
      moves = legalMovesFor(current.fen, from, to);
    } catch {
      setErrorMessage(t("invalidMove"));
      return;
    }
    if (moves.length === 0) {
      setErrorMessage(t("invalidMove"));
      return;
    }
    const needsPromotion = moves.some((move) => Boolean(move.promotion));
    if (needsPromotion && !promotion) {
      setErrorMessage(null);
      setInputValue("");
      commitAndRenderBoard({ ...current, promotion: { from, to } });
      return;
    }
    const legal = promotion
      ? needsPromotion && moves.some((move) => move.promotion === promotion)
      : moves.some((move) => !move.promotion);
    if (!legal) {
      setErrorMessage(t("invalidMove"));
      return;
    }
    setErrorMessage(null);
    setInputValue("");
    void submitMove(raw);
  }

  async function requestHint() {
    const current = stateRef.current;
    if (hintBusyRef.current || current.solved || current.phase === "checking" || current.promotion) return;
    hintBusyRef.current = true;
    setHintBusy(true);
    setErrorMessage(null);
    try {
      const response = await fetch(`/api/puzzle/${puzzle.id}/hint`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!mountedRef.current) return;
      if (response.ok && body?.ok === true) {
        const latest = stateRef.current;
        commitAndRenderBoard({
          ...latest,
          hints: postedNumber(body.hints, latest.hints),
          hintFrom: typeof body.from === "string" ? body.from : latest.hintFrom,
          phase: latest.solved ? "solved" : "idle",
        });
        return;
      }
      const latest = stateRef.current;
      if (response.status === 409) {
        commitAndRenderBoard({ ...latest, solved: true, phase: "solved", hintFrom: null });
        router.refresh();
        return;
      }
      setErrorMessage(t("networkError"));
    } catch {
      if (mountedRef.current) setErrorMessage(t("networkError"));
    } finally {
      hintBusyRef.current = false;
      if (mountedRef.current) setHintBusy(false);
    }
  }

  const locked = state.solved || state.phase === "checking" || state.promotion !== null;
  const statusText = state.solved
    ? t("solvedMessage", { mistakes: state.mistakes })
    : state.phase === "checking"
      ? t("status.checking")
      : state.phase === "tryAgain"
        ? t("status.tryAgain")
        : t("status.yourTurn", { color: t(`colors.${state.sideToMove}`) });

  const days = remainingMs === null ? 0 : Math.floor(remainingMs / 86_400_000);
  const countdownText =
    remainingMs === null
      ? "…"
      : remainingMs <= 0
        ? t("countdownSoon")
        : `${days > 0 ? `${t("countdownDays", { days: formatNumber(days, locale) })} ` : ""}${formatCountdown(remainingMs, locale)}`;
  const displayTitle = puzzle.title?.trim() || t("titleFallback");

  return (
    <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">{displayTitle}</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex min-h-7 items-center rounded-full border bg-background px-2.5 py-0.5 font-bold">
                {t("mistakes", { count: formatNumber(state.mistakes, locale) })}
              </span>
              <span className="inline-flex min-h-7 items-center rounded-full border bg-background px-2.5 py-0.5 font-bold">
                {t("hints", { count: formatNumber(state.hints, locale) })}
              </span>
              <span className="inline-flex min-h-7 items-center rounded-full border bg-background px-2.5 py-0.5 font-bold">
                {t("solvedCount", { count: formatNumber(state.solvedCount, locale) })}
              </span>
            </div>
          </div>

          <div
            dir="ltr"
            role="group"
            aria-label={t("boardLabel")}
            className="puzzle-board relative mx-auto w-full"
          >
            <div ref={boardElRef} className="cg-wrap" />
            {state.promotion && (
              <div className="absolute inset-0 z-10 grid place-items-center rounded-[var(--radius-md)] bg-black/45 p-4">
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={t("promotionTitle")}
                  className="w-full max-w-xs rounded-xl border bg-card p-4 text-foreground shadow-lg"
                >
                  <p className="text-center text-sm font-bold">{t("promotionTitle")}</p>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {PROMOTION_PIECES.map((piece) => (
                      <button
                        key={piece}
                        type="button"
                        className="flex flex-col items-center gap-1 rounded-lg border bg-background p-2 text-2xl hover:bg-soft"
                        aria-label={t(`promotion.${piece}`)}
                        onClick={() => choosePromotion(piece)}
                      >
                        <span aria-hidden>{PROMOTION_GLYPHS[puzzle.playerColor][piece]}</span>
                        <span className="text-[10px] font-bold text-muted-foreground">
                          {t(`promotion.${piece}`)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="action-outline mt-3 w-full" onClick={cancelPromotion}>
                    {t("promotionCancel")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div
            className={cn(
              "rounded-lg border p-3 text-sm",
              state.solved
                ? "border-primary/30 bg-soft text-primary"
                : state.phase === "tryAgain"
                  ? "border-amber-400/70 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
                  : "border-border bg-background",
            )}
          >
            <p role="status" className={cn(state.solved && "font-bold")}>
              {statusText}
            </p>
            {!state.solved && state.hintFrom && (
              <p className="mt-1 font-bold text-primary">{t("hintFrom", { square: state.hintFrom })}</p>
            )}
            {errorMessage && (
              <p role="alert" className="mt-1 font-bold text-red-700 dark:text-red-400">
                {errorMessage}
              </p>
            )}
          </div>

          <button
            type="button"
            className="action-outline w-full"
            disabled={locked || hintBusy}
            onClick={() => void requestHint()}
          >
            <Lightbulb size={18} aria-hidden />
            {hintBusy ? t("hintLoading") : t("hintButton")}
          </button>

          <form className="space-y-2" onSubmit={handleTextSubmit} noValidate>
            <label htmlFor={inputId} className="field-label">
              {t("moveInputLabel")}
            </label>
            <div className="flex gap-2">
              <input
                id={inputId}
                dir="ltr"
                className="field font-mono"
                value={inputValue}
                onChange={(event) => {
                  setInputValue(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={t("moveInputPlaceholder")}
                disabled={locked}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-invalid={errorMessage ? true : undefined}
              />
              <button
                type="submit"
                className="action shrink-0"
                disabled={locked || inputValue.trim().length === 0}
              >
                {t("moveSubmit")}
              </button>
            </div>
          </form>

          {preview ? (
            <p className="rounded-lg border border-highlight/60 bg-highlight/20 p-3 text-xs font-bold">
              {t("previewNotice")}
            </p>
          ) : (
            puzzle.countdownUntil && (
              <div className="rounded-lg border bg-background p-3">
                <p className="text-xs text-muted-foreground">{t("countdownLabel")}</p>
                <p dir="ltr" className="mt-1 text-base font-bold tabular-nums">
                  {countdownText}
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
