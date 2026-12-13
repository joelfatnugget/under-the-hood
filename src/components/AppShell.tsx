"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Cpu,
  CreditCard,
  Github,
  Globe,
  Layers,
  Moon,
  Sun,
  X,
} from "lucide-react";
import {
  TOTAL_STEPS,
  TUTORIALS,
  UPCOMING_MODULES,
  type LearningLevel,
  type TutorialId,
} from "@/lib/tutorials";
import { InternetTutorial } from "@/components/tutorials/InternetTutorial";
import { ComputerTutorial } from "@/components/tutorials/ComputerTutorial";
import { PaymentsTutorial } from "@/components/tutorials/PaymentsTutorial";

function isValidTutorialId(value: string | null): value is TutorialId {
  return value === "internet" || value === "computer" || value === "payments";
}

function getTabIcon(id: TutorialId) {
  switch (id) {
    case "internet":
      return <Globe className="h-4 w-4" />;
    case "computer":
      return <Cpu className="h-4 w-4" />;
    case "payments":
      return <CreditCard className="h-4 w-4" />;
  }
}

const THEME_EVENT = "uth-theme-change";
const PROGRESS_EVENT = "uth-progress-change";
const LEVEL_EVENT = "uth-level-change";
const WELCOME_EVENT = "uth-welcome-change";

function subscribeToEvent(eventName: string) {
  return (callback: () => void) => {
    window.addEventListener(eventName, callback);
    window.addEventListener("storage", callback);
    return () => {
      window.removeEventListener(eventName, callback);
      window.removeEventListener("storage", callback);
    };
  };
}

function getThemeSnapshot(): "light" | "dark" {
  try {
    return localStorage.getItem("uth-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getProgressRawSnapshot(): string {
  try {
    return localStorage.getItem("uth-progress") ?? "[]";
  } catch {
    return "[]";
  }
}

function getLevelSnapshot(): LearningLevel {
  try {
    return localStorage.getItem("uth-level") === "technical" ? "technical" : "beginner";
  } catch {
    return "beginner";
  }
}

function getWelcomeDismissedSnapshot(): boolean {
  try {
    return localStorage.getItem("uth-welcome-dismissed") === "1";
  } catch {
    return false;
  }
}

export function AppShell() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const initialStepParam = Number(searchParams.get("step"));

  const [activeTab, setActiveTab] = useState<TutorialId>(() =>
    isValidTutorialId(initialTabParam) ? initialTabParam : "internet"
  );
  const [stepByTab, setStepByTab] = useState<Record<TutorialId, number>>(() => {
    const validStep =
      Number.isInteger(initialStepParam) && initialStepParam >= 1 && initialStepParam <= 5
        ? initialStepParam - 1
        : 0;
    return {
      internet: initialTabParam === "internet" ? validStep : 0,
      computer: initialTabParam === "computer" ? validStep : 0,
      payments: initialTabParam === "payments" ? validStep : 0,
    };
  });
  const [sandboxMode, setSandboxMode] = useState(false);

  const theme = useSyncExternalStore(
    useCallback((cb) => subscribeToEvent(THEME_EVENT)(cb), []),
    getThemeSnapshot,
    () => "light" as const
  );

  const progressRaw = useSyncExternalStore(
    useCallback((cb) => subscribeToEvent(PROGRESS_EVENT)(cb), []),
    getProgressRawSnapshot,
    () => "[]"
  );

  const learningLevel = useSyncExternalStore(
    useCallback((cb) => subscribeToEvent(LEVEL_EVENT)(cb), []),
    getLevelSnapshot,
    () => "beginner" as const
  );

  const welcomeDismissed = useSyncExternalStore(
    useCallback((cb) => subscribeToEvent(WELCOME_EVENT)(cb), []),
    getWelcomeDismissedSnapshot,
    () => false
  );

  const completedStepIds = (() => {
    try {
      const parsed = JSON.parse(progressRaw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((x): x is string => typeof x === "string"));
      }
    } catch {
      // Ignore malformed storage JSON
    }
    return new Set<string>();
  })();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Sync URL query params cleanly without scroll jump
  useEffect(() => {
    const stepNum = stepByTab[activeTab] + 1;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", activeTab);
    url.searchParams.set("step", String(stepNum));
    window.history.replaceState(null, "", url.toString());
  }, [activeTab, stepByTab]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("uth-theme", next);
      window.dispatchEvent(new Event(THEME_EVENT));
    } catch {
      // Ignore storage write errors
    }
  };

  const setLearningLevel = (next: LearningLevel) => {
    try {
      localStorage.setItem("uth-level", next);
      window.dispatchEvent(new Event(LEVEL_EVENT));
    } catch {
      // Ignore storage write errors
    }
  };

  const dismissWelcome = () => {
    try {
      localStorage.setItem("uth-welcome-dismissed", "1");
      window.dispatchEvent(new Event(WELCOME_EVENT));
    } catch {
      // Ignore storage write errors
    }
  };

  const handleCompleteStep = useCallback((stepId: string) => {
    try {
      const raw = localStorage.getItem("uth-progress") ?? "[]";
      const parsed = JSON.parse(raw);
      const list: string[] = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
      if (list.includes(stepId)) return;
      list.push(stepId);
      localStorage.setItem("uth-progress", JSON.stringify(list));
      window.dispatchEvent(new Event(PROGRESS_EVENT));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const handleSelectStep = useCallback(
    (stepIndex: number) => {
      setStepByTab((prev) => ({
        ...prev,
        [activeTab]: Math.max(0, Math.min(4, stepIndex)),
      }));
    },
    [activeTab]
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Header & Tab Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          {/* Brand Mark */}
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setActiveTab("internet")}
              className="flex items-center gap-2.5 text-left"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M12 3L3 8l9 5 9-5-9-5z" />
                  <path d="M3 16l9 5 9-5" />
                  <path d="M3 12l9 5 9-5" />
                </svg>
              </span>
              <div>
                <div className="font-editorial text-lg font-semibold leading-none text-[var(--ink)]">
                  Under The Hood
                </div>
                <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  Everyday Systems Explained
                </div>
              </div>
            </button>

            {/* Mobile utility actions */}
            <div className="flex items-center gap-2 lg:hidden">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-muted)]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-payments)]" />
                {completedStepIds.size}/{TOTAL_STEPS}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
              >
                {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Primary Tutorial Tabs */}
          <nav
            aria-label="Systems tutorials"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
          >
            {TUTORIALS.map((tut) => {
              const isActive = activeTab === tut.id;
              const doneCount = tut.steps.filter((s) =>
                completedStepIds.has(s.id)
              ).length;
              return (
                <button
                  key={tut.id}
                  type="button"
                  onClick={() => setActiveTab(tut.id)}
                  style={
                    isActive
                      ? ({
                          borderColor: tut.accentVar,
                          backgroundColor: tut.accentSoftVar,
                        } as React.CSSProperties)
                      : undefined
                  }
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    isActive
                      ? "text-[var(--ink)] shadow-2xs"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span
                    style={{ color: isActive ? tut.accentVar : undefined }}
                    className="flex items-center gap-1.5"
                  >
                    {getTabIcon(tut.id)}
                    <span className="font-mono text-[11px] opacity-75">{tut.number}</span>
                  </span>
                  <span>{tut.shortTitle}</span>
                  <span className="rounded bg-[var(--surface)]/80 px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                    {doneCount}/{tut.steps.length}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Desktop Utility Controls */}
          <div className="hidden lg:flex items-center gap-2">
            {/* Plain English vs Technical Toggle */}
            <div
              role="group"
              aria-label="Reading depth"
              className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--inset)] p-0.5 font-mono text-[11px]"
            >
              <button
                type="button"
                onClick={() => setLearningLevel("beginner")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  learningLevel === "beginner"
                    ? "bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-2xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                Plain English
              </button>
              <button
                type="button"
                onClick={() => setLearningLevel("technical")}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  learningLevel === "technical"
                    ? "bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-2xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                Technical
              </button>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-xs text-[var(--ink-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-payments)]" />
              <span>
                {completedStepIds.size} / {TOTAL_STEPS}
              </span>
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:bg-[var(--inset)]"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <a
              href="https://github.com/joelfatnugget/under-the-hood"
              target="_blank"
              rel="noreferrer"
              aria-label="View Under The Hood on GitHub"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:bg-[var(--inset)]"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      {/* Dismissible Beginner Onboarding Strip */}
      {!welcomeDismissed && (
        <div className="border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-6 text-xs">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink)]">
                New here? No technical background needed:
              </span>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[var(--ink-muted)]">
                <span>
                  <strong className="text-[var(--ink)]">1.</strong> Read the everyday analogy on the left.
                </span>
                <span>
                  <strong className="text-[var(--ink)]">2.</strong> Click buttons &amp; sliders on the right — you cannot break anything.
                </span>
                <span>
                  <strong className="text-[var(--ink)]">3.</strong> Open <em>The Math</em> or <em>Code &amp; Wire</em> whenever you want to dig deeper.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Dismiss welcome guide"
              className="inline-flex self-start lg:self-auto items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--inset)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3 w-3" />
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Active Tutorial Content */}
      <main className="flex-1">
        {activeTab === "internet" && (
          <InternetTutorial
            activeStep={stepByTab.internet}
            onSelectStep={handleSelectStep}
            completedStepIds={completedStepIds}
            onCompleteStep={handleCompleteStep}
            sandboxMode={sandboxMode}
            onToggleSandbox={setSandboxMode}
            learningLevel={learningLevel}
          />
        )}
        {activeTab === "computer" && (
          <ComputerTutorial
            activeStep={stepByTab.computer}
            onSelectStep={handleSelectStep}
            completedStepIds={completedStepIds}
            onCompleteStep={handleCompleteStep}
            sandboxMode={sandboxMode}
            onToggleSandbox={setSandboxMode}
            learningLevel={learningLevel}
          />
        )}
        {activeTab === "payments" && (
          <PaymentsTutorial
            activeStep={stepByTab.payments}
            onSelectStep={handleSelectStep}
            completedStepIds={completedStepIds}
            onCompleteStep={handleCompleteStep}
            sandboxMode={sandboxMode}
            onToggleSandbox={setSandboxMode}
            learningLevel={learningLevel}
          />
        )}
      </main>

      {/* Extensible Module Registry Footer */}
      <footer className="mt-10 border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-sm space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                <Layers className="h-3.5 w-3.5" />
                More Everyday Systems Coming Soon
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Each tab starts in plain English and lets you peel back the layers into real math and code. New topics plug directly into{" "}
                <code className="font-mono text-[var(--ink)]">src/lib/tutorials.ts</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 flex-1 lg:max-w-3xl">
              {UPCOMING_MODULES.map((mod) => (
                <div
                  key={mod.number}
                  className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3.5"
                >
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                    Planned Module {mod.number}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[var(--ink)]">
                    {mod.title}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-muted)]">
                    {mod.topics}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 font-mono text-[11px] text-[var(--ink-muted)]">
            <span>Under The Hood — Interactive Systems for Curious Minds</span>
            <a
              href="https://github.com/joelfatnugget/under-the-hood"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--ink)] underline underline-offset-4"
            >
              github.com/joelfatnugget/under-the-hood
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
