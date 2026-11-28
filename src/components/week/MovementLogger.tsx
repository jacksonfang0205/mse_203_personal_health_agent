"use client";

import { useState } from "react";
import { getExercise } from "@/lib/catalog";
import {
  estimatedMax,
  formatSets,
  formatTarget,
  sessionsFor,
  suggestTarget,
  usesWeight,
  type Session,
  type Target,
} from "@/lib/progression";
import type { ExerciseLog, IsoDate, LoggedSet, WeightUnit, WorkoutExercise } from "@/lib/schemas";
import { pivot } from "@/lib/store";
import { monthDay } from "@/lib/time";
import { Sparkle } from "../icons";
import { cx } from "../ui";

/** Today's target for a movement, from the user's lift history before `date`. */
export function targetFor(we: WorkoutExercise, lifts: ExerciseLog[], date: IsoDate, unit: WeightUnit): { target: Target; history: Session[] } {
  const history = sessionsFor(lifts, we.exerciseId, date);
  return { target: suggestTarget(we, history, unit), history };
}

/** This movement's log entry for today's workout, if any. */
export function entryFor(lifts: ExerciseLog[], workoutId: string, index: number, exerciseId: string): ExerciseLog | undefined {
  return lifts.find((l) => l.workoutId === workoutId && l.exerciseIndex === index && l.exerciseId === exerciseId);
}

/** The same reps (and optional weight) for every set of a movement. */
export function sameSets(total: number, set: LoggedSet): LoggedSet[] {
  return Array.from({ length: total }, () => ({ ...set }));
}

/**
 * Logging on a Today movement card: one reps (or seconds) field for the whole
 * movement, prefilled with a target built from past sessions. Weight is
 * optional and hidden until the user asks for it. The movement's check marks
 * it done (see MovementCard) and logs the target if nothing was typed.
 */
export function MovementLogger(props: {
  workoutId: string;
  date: IsoDate;
  index: number;
  we: WorkoutExercise;
  total: number;
  done: number;
  disabled: boolean;
  lifts: ExerciseLog[];
  unit: WeightUnit;
}) {
  const ex = getExercise(props.we.exerciseId);
  const name = ex?.name ?? props.we.exerciseId;
  const weighted = usesWeight(ex);
  const { target, history } = targetFor(props.we, props.lifts, props.date, props.unit);
  const entry = entryFor(props.lifts, props.workoutId, props.index, props.we.exerciseId);
  const logged = entry?.sets.find((x): x is LoggedSet => !!x) ?? null;

  const [reps, setReps] = useState(logged ? String(logged.reps) : "");
  const [weight, setWeight] = useState(logged?.weight != null ? String(logged.weight) : "");
  // Weight shows only once asked for, or when the user has tracked it before.
  const [showWeight, setShowWeight] = useState(weighted && (logged?.weight != null || target.weight != null));
  const [showHistory, setShowHistory] = useState(false);

  // Checking the movement logs the target; show it in the fields too.
  const [seen, setSeen] = useState(logged);
  if (logged !== seen) {
    setSeen(logged);
    if (logged && !reps.trim() && !weight.trim()) {
      setReps(String(logged.reps));
      setWeight(logged.weight != null ? String(logged.weight) : "");
    }
  }

  const commit = (r: string, w: string) => {
    const at = { workoutId: props.workoutId, exerciseIndex: props.index, exerciseId: props.we.exerciseId, date: props.date };
    if (!r.trim() && !w.trim()) return pivot.logMovement({ ...at, sets: [] });
    const repsN = Number.parseInt(r, 10);
    const weightN = Number.parseFloat(w);
    pivot.logMovement({
      ...at,
      sets: sameSets(props.total, {
        reps: Number.isFinite(repsN) && repsN >= 0 ? Math.min(999, repsN) : target.reps,
        weight: weighted && Number.isFinite(weightN) && weightN > 0 ? Math.min(2000, weightN) : null,
      }),
    });
  };

  const input =
    "h-8 w-16 rounded-lg border border-line-strong bg-card px-2 text-center font-mono text-sm tabular-nums placeholder:text-ink-faint/70 focus:border-coral focus:outline-none disabled:opacity-50";
  const per = target.timed ? "seconds per set" : "reps per set";

  return (
    <div className="mt-auto flex flex-col gap-2 pt-1">
      <p className="flex items-center gap-1.5 text-xs text-ink-soft" title={target.reason}>
        <Sparkle width={12} height={12} className="shrink-0 text-coral-deep" />
        <span className="font-semibold text-ink">{target.kind === "first" ? "Start with" : "Today's target"}</span>
        <span className="font-mono">{formatTarget(target)}</span>
      </p>

      <div className={cx("flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5", props.done >= props.total ? "bg-sage-soft/70" : "bg-paper-deep")}>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          className={input}
          value={reps}
          placeholder={String(target.reps)}
          disabled={props.disabled}
          aria-label={`${name} ${per}`}
          onChange={(e) => {
            setReps(e.target.value);
            commit(e.target.value, weight);
          }}
        />
        <span className="text-xs text-ink-soft">{per}</span>
        {weighted &&
          (showWeight ? (
            <span className="flex items-center gap-1.5">
              <span className="text-xs text-ink-faint">@</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                className={input}
                value={weight}
                placeholder={target.weight ? String(target.weight) : props.unit}
                disabled={props.disabled}
                aria-label={`${name} weight`}
                onChange={(e) => {
                  setWeight(e.target.value);
                  commit(reps, e.target.value);
                }}
              />
              <span className="inline-flex overflow-hidden rounded-full border border-line-strong text-[11px]" role="group" aria-label="Weight unit">
                {(["lb", "kg"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={props.unit === u}
                    onClick={() => pivot.setWeightUnit(u)}
                    className={cx("px-2 py-0.5", props.unit === u ? "bg-ink text-paper" : "bg-card text-ink-soft")}
                  >
                    {u}
                  </button>
                ))}
              </span>
            </span>
          ) : (
            <button
              type="button"
              disabled={props.disabled}
              onClick={() => setShowWeight(true)}
              className="text-xs font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline disabled:opacity-50"
            >
              + Add weight
            </button>
          ))}
      </div>

      {history.length > 0 && (
        <div className="text-xs">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="font-semibold text-ink-soft underline-offset-4 hover:underline"
          >
            {showHistory ? "Hide history" : `History (${history.length})`}
          </button>
          {showHistory && <History sessions={history} unit={props.unit} timed={target.timed} />}
        </div>
      )}
    </div>
  );
}

function History({ sessions, unit, timed }: { sessions: Session[]; unit: WeightUnit; timed: boolean }) {
  const shown = sessions.slice(0, 6);
  const maxes = sessions.map((s) => {
    const m = estimatedMax(s.sets);
    return m === null ? null : s.unit === unit ? m : s.unit === "kg" ? m * 2.20462 : m / 2.20462;
  });
  const newest = maxes[0];
  const oldestIdx = maxes.findLastIndex((m) => m !== null);
  const oldest = oldestIdx > 0 ? maxes[oldestIdx] : null;
  const change = newest != null && oldest != null ? Math.round(((newest - oldest) / oldest) * 100) : null;

  return (
    <div className="mt-1.5 flex flex-col gap-1">
      {change !== null && (
        <p className="font-semibold text-sage-ink">
          Estimated max {change >= 0 ? "up" : "down"} {Math.abs(change)}% since {monthDay(sessions[oldestIdx].date)}
        </p>
      )}
      <ul className="flex flex-col gap-0.5 text-ink-soft">
        {shown.map((s, i) => (
          <li key={`${s.date}-${i}`} className="flex justify-between gap-2">
            <span>{monthDay(s.date)}</span>
            <span className="font-mono">{formatSets(s.sets, s.unit, timed)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
