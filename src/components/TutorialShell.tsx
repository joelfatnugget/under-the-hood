"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FlaskConical,
  HelpCircle,
  MessageSquareText,
  Sigma,
  Sparkles,
  Target,
} from "lucide-react";
import type { LearningLevel, TutorialMeta } from "@/lib/tutorials";

export interface JargonTerm {
  term: string;
  plainEnglish: string;
}

export interface StepGuideContent {
  summary: string;
  everydayAnalogy: {
    title: string;
    text: string;
  };
  jargonBuster: JargonTerm[];
  challengePrompt: string;
  challengeHint: string;
  challengeDone: boolean;
  liveNarration: string;
  mathContent: ReactNode;
  codeContent: ReactNode;
  insightContent: ReactNode;
}

interface TutorialShellProps {
  tutorial: TutorialMeta;
  activeStep: number;
  onSelectStep: (stepIndex: number) => void;
  completedStepIds: Set<string>;
  guide: StepGuideContent;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
  learningLevel: LearningLevel;
  children: ReactNode;
}

type InspectorTab = "terms" | "math" | "code";

export function TutorialShell({
  tutorial,
  activeStep,
  onSelectStep,
  completedStepIds,
  guide,
  sandboxMode,
  onToggleSandbox,
  learningLevel,
  children,
}: TutorialShellProps) {
  const [userTabChoice, setUserTabChoice] = useState<InspectorTab | null>(null);
  const [showHint, setShowHint] = useState(false);

  const inspectorTab: InspectorTab =
    userTabChoice ?? (learningLevel === "beginner" ? "terms" : "math");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowRight" && activeStep < tutorial.steps.length - 1) {
        setShowHint(false);
        onSelectStep(activeStep + 1);
      } else if (event.key === "ArrowLeft" && activeStep > 0) {
        setShowHint(false);
        onSelectStep(activeStep - 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeStep, onSelectStep, tutorial.steps.length]);

  const handleStepChange = (idx: number) => {
    setShowHint(false);
    onSelectStep(idx);
  };

  const currentStepMeta = tutorial.steps[activeStep];

  return (
    <section
      style={
        {
          "--accent": tutorial.accentVar,
          "--accent-soft": tutorial.accentSoftVar,
        } as React.CSSProperties
      }
      className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
    >
      {/* Editorial Hero Strip */}
      <div className="mb-6 flex flex-col gap-4 border-b border-[var(--border)] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
              Module {tutorial.number}
            </span>
            <span className="text-[var(--border-strong)]">/</span>
            {tutorial.disciplines.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]"
              >
                {tag}
              </span>
            ))}
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight text-[var(--ink)]">
            {tutorial.title}
          </h1>
          <p className="text-sm sm:text-base font-medium text-[var(--ink)]">
            {tutorial.everydayQuestion}
          </p>
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-muted)]">
            {tutorial.thesis}
          </p>
        </div>

        {/* Guided vs Sandbox Mode Switcher */}
        <div className="inline-flex self-start rounded-lg border border-[var(--border)] bg-[var(--inset)] p-1">
          <button
            type="button"
            onClick={() => onToggleSandbox(false)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              !sandboxMode
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Guided Walkthrough
          </button>
          <button
            type="button"
            onClick={() => onToggleSandbox(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              sandboxMode
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Full-Width Sandbox
          </button>
        </div>
      </div>

      {/* Interactive Stepper */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav
          aria-label="Tutorial steps"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
        >
          {tutorial.steps.map((step, idx) => {
            const isActive = idx === activeStep;
            const isDone = completedStepIds.has(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => handleStepChange(idx)}
                className={`group inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] ${
                    isDone
                      ? "bg-[var(--accent-payments)] text-white"
                      : isActive
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--inset)] text-[var(--ink-muted)]"
                  }`}
                >
                  {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span>{step.shortTitle}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={activeStep === 0}
            onClick={() => handleStepChange(activeStep - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--inset)] disabled:opacity-40 disabled:pointer-events-none"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={activeStep === tutorial.steps.length - 1}
            onClick={() => handleStepChange(activeStep + 1)}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 disabled:pointer-events-none"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {!sandboxMode ? (
          <aside className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-20">
            {/* Narrative & Analogy Card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs space-y-4">
              <div>
                <div className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                  Step {activeStep + 1} of {tutorial.steps.length}
                </div>
                <h2 className="font-editorial text-2xl font-medium text-[var(--ink)]">
                  {currentStepMeta.title}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {guide.summary}
                </p>
              </div>

              {/* Everyday Analogy Box (always prominent in Beginner mode) */}
              {learningLevel === "beginner" && (
                <div className="rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-3.5">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Everyday Analogy: {guide.everydayAnalogy.title}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink)]">
                    {guide.everydayAnalogy.text}
                  </p>
                </div>
              )}

              {/* Interactive Challenge Card with Optional Hint */}
              <div
                className={`rounded-lg border p-3.5 transition-colors ${
                  guide.challengeDone
                    ? "border-[var(--accent-payments)] bg-[var(--accent-payments-soft)]"
                    : "border-[var(--border)] bg-[var(--inset)]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {guide.challengeDone ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-payments)]" />
                  ) : (
                    <Target className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                  )}
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink)]">
                        {guide.challengeDone ? "Experiment Completed" : "Try It Yourself"}
                      </span>
                      {!guide.challengeDone && (
                        <button
                          type="button"
                          onClick={() => setShowHint((v) => !v)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--accent)] hover:underline"
                        >
                          <HelpCircle className="h-3 w-3" />
                          {showHint ? "Hide hint" : "Need a hint?"}
                        </button>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      {guide.challengePrompt}
                    </p>
                    {showHint && !guide.challengeDone && (
                      <p className="rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--ink)]">
                        <strong className="font-mono uppercase text-[10px] text-[var(--accent)]">
                          Hint:{" "}
                        </strong>
                        {guide.challengeHint}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Layered Inspector: Plain Terms -> The Math -> Code & Wire */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xs">
              <div className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--inset)] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setUserTabChoice("terms")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "terms"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Plain Terms
                </button>
                <button
                  type="button"
                  onClick={() => setUserTabChoice("math")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "math"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Sigma className="h-3.5 w-3.5" />
                  The Math
                </button>
                <button
                  type="button"
                  onClick={() => setUserTabChoice("code")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "code"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code &amp; Wire
                </button>
              </div>
              <div className="p-4 text-xs leading-relaxed text-[var(--ink)] space-y-3">
                {inspectorTab === "terms" && (
                  <>
                    <div className="space-y-2">
                      {guide.jargonBuster.map((item) => (
                        <div
                          key={item.term}
                          className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-2.5"
                        >
                          <div className="font-mono text-[11px] font-semibold text-[var(--ink)]">
                            {item.term}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                            {item.plainEnglish}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-[var(--border)] pt-3">
                      <div className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        Why This Matters
                      </div>
                      {guide.insightContent}
                    </div>
                  </>
                )}
                {inspectorTab === "math" && guide.mathContent}
                {inspectorTab === "code" && guide.codeContent}
              </div>
            </div>
          </aside>
        ) : null}

        {/* Interactive Workbench Canvas */}
        <div
          className={
            sandboxMode ? "lg:col-span-12" : "lg:col-span-7 xl:col-span-8"
          }
        >
          <div className="rounded-xl border border-[var(--border)] lab-grid p-4 sm:p-6 shadow-2xs space-y-5">
            {/* Plain-English Live Narrator */}
            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div className="text-xs sm:text-sm leading-relaxed text-[var(--ink)]">
                <span className="mr-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  What is happening:
                </span>
                {guide.liveNarration}
              </div>
            </div>

            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
