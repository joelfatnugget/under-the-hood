"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FlaskConical,
  Lightbulb,
  Sigma,
  Target,
} from "lucide-react";
import type { TutorialMeta } from "@/lib/tutorials";

export interface StepGuideContent {
  summary: string;
  challengePrompt: string;
  challengeDone: boolean;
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
  children: ReactNode;
}

type InspectorTab = "math" | "code" | "insight";

export function TutorialShell({
  tutorial,
  activeStep,
  onSelectStep,
  completedStepIds,
  guide,
  sandboxMode,
  onToggleSandbox,
  children,
}: TutorialShellProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("math");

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
        onSelectStep(activeStep + 1);
      } else if (event.key === "ArrowLeft" && activeStep > 0) {
        onSelectStep(activeStep - 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeStep, onSelectStep, tutorial.steps.length]);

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
        <div className="max-w-3xl space-y-2">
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
          <p className="text-sm sm:text-base leading-relaxed text-[var(--ink-muted)]">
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
            Free Sandbox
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
                onClick={() => onSelectStep(idx)}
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
            onClick={() => onSelectStep(activeStep - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--inset)] disabled:opacity-40 disabled:pointer-events-none"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={activeStep === tutorial.steps.length - 1}
            onClick={() => onSelectStep(activeStep + 1)}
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
            {/* Narrative Card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs">
              <div className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                Step {activeStep + 1} of {tutorial.steps.length}
              </div>
              <h2 className="font-editorial text-2xl font-medium text-[var(--ink)]">
                {currentStepMeta.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                {guide.summary}
              </p>

              {/* Interactive Challenge Card */}
              <div
                className={`mt-4 rounded-lg border p-3.5 transition-colors ${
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
                  <div className="space-y-1">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink)]">
                      {guide.challengeDone ? "Experiment Completed" : "Try This Experiment"}
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      {guide.challengePrompt}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Under The Hood Technical Inspector */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xs">
              <div className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--inset)] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setInspectorTab("math")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "math"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Sigma className="h-3.5 w-3.5" />
                  Math
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("code")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "code"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Wire / Code
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("insight")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    inspectorTab === "insight"
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Insight
                </button>
              </div>
              <div className="p-4 text-xs leading-relaxed text-[var(--ink)]">
                {inspectorTab === "math" && guide.mathContent}
                {inspectorTab === "code" && guide.codeContent}
                {inspectorTab === "insight" && guide.insightContent}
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
          <div className="rounded-xl border border-[var(--border)] lab-grid p-4 sm:p-6 shadow-2xs">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
