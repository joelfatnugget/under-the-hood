"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Play,
  RotateCcw,
  ShieldCheck,
  StepForward,
  XCircle,
} from "lucide-react";
import {
  buildSettlementLedger,
  calculatePaymentFees,
  computeMultilateralNetting,
  formatCents,
  PAYMENT_ACTORS,
  SAMPLE_INTERBANK_FLOWS,
  simulateAuthorization,
  simulatePaymentException,
  type CardTier,
  type PaymentActorId,
  type PaymentChannel,
  type PaymentExceptionType,
  type PricingModel,
} from "@/lib/engines/payments";
import { TUTORIAL_BY_ID } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface PaymentsTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
}

const ACTOR_ORDER: PaymentActorId[] = [
  "cardholder",
  "merchant",
  "acquirer",
  "network",
  "issuer",
];

export function PaymentsTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
}: PaymentsTutorialProps) {
  const tutorial = TUTORIAL_BY_ID.payments;

  // Step 1: 4-Party Map
  const [selectedActor, setSelectedActor] = useState<PaymentActorId>("issuer");
  const [inspectedActors, setInspectedActors] = useState<Set<PaymentActorId>>(
    () => new Set(["issuer"])
  );

  // Step 2: Real-Time Authorization & ISO 8583
  const [authAmountDollars, setAuthAmountDollars] = useState(45);
  const [balanceDollars, setBalanceDollars] = useState(200);
  const [cvvValid, setCvvValid] = useState(true);
  const [fraudScore, setFraudScore] = useState(18);
  const [cardFrozen, setCardFrozen] = useState(false);
  const [authHopCursor, setAuthHopCursor] = useState(8);
  const authOutcomesRef = useRef({ approved: false, declined: false });

  // Step 3: Clearing, Multilateral Netting & Ledger
  const [settlementMode, setSettlementMode] = useState<"gross" | "net">("gross");
  const [seenNetMode, setSeenNetMode] = useState(false);

  // Step 4: Fee Economics & MDR Calculator
  const [feeAmountDollars, setFeeAmountDollars] = useState(100);
  const [cardTier, setCardTier] = useState<CardTier>("premium_rewards");
  const [channel, setChannel] = useState<PaymentChannel>("card_not_present");
  const [pricingModel, setPricingModel] = useState<PricingModel>("interchange_plus");

  // Step 5: Exceptions (Void, Refund, Chargeback + 3DS2)
  const [exceptionType, setExceptionType] = useState<PaymentExceptionType>("chargeback");
  const [threeDsEnabled, setThreeDsEnabled] = useState(false);

  // Derived simulations
  const authResult = useMemo(
    () =>
      simulateAuthorization({
        amountCents: authAmountDollars * 100,
        availableBalanceCents: balanceDollars * 100,
        cvvValid,
        fraudScore,
        cardFrozen,
        merchantName: "Roastery Coffee",
        mcc: "5814",
      }),
    [authAmountDollars, balanceDollars, cvvValid, fraudScore, cardFrozen]
  );

  const netting = useMemo(
    () => computeMultilateralNetting(SAMPLE_INTERBANK_FLOWS),
    []
  );

  const feeBreakdown = useMemo(
    () =>
      calculatePaymentFees({
        amountCents: feeAmountDollars * 100,
        cardTier,
        channel,
        pricingModel,
      }),
    [feeAmountDollars, cardTier, channel, pricingModel]
  );

  const ledger = useMemo(() => buildSettlementLedger(feeBreakdown), [feeBreakdown]);

  const exceptionResult = useMemo(
    () =>
      simulatePaymentException({
        type: exceptionType,
        amountCents: 10000,
        mdrCents: 320,
        threeDsAuthenticated: threeDsEnabled,
      }),
    [exceptionType, threeDsEnabled]
  );

  // Challenge auto-completion trackers
  useEffect(() => {
    if (inspectedActors.size >= 3) onCompleteStep("payments-1");
  }, [inspectedActors, onCompleteStep]);

  useEffect(() => {
    if (authHopCursor >= 8) {
      if (authResult.approved) authOutcomesRef.current.approved = true;
      else authOutcomesRef.current.declined = true;
      if (authOutcomesRef.current.approved && authOutcomesRef.current.declined) {
        onCompleteStep("payments-2");
      }
    }
  }, [authResult.approved, authHopCursor, onCompleteStep]);

  useEffect(() => {
    if (seenNetMode) onCompleteStep("payments-3");
  }, [seenNetMode, onCompleteStep]);

  useEffect(() => {
    if (feeAmountDollars <= 5 || (cardTier === "regulated_debit" && channel === "card_present")) {
      onCompleteStep("payments-4");
    }
  }, [feeAmountDollars, cardTier, channel, onCompleteStep]);

  useEffect(() => {
    if (exceptionType === "chargeback" && threeDsEnabled) {
      onCompleteStep("payments-5");
    }
  }, [exceptionType, threeDsEnabled, onCompleteStep]);

  const handleSelectActor = (id: PaymentActorId) => {
    setSelectedActor(id);
    setInspectedActors((prev) => new Set(prev).add(id));
  };

  const guide: StepGuideContent = useMemo(() => {
    if (activeStep === 0) {
      const actor = PAYMENT_ACTORS[selectedActor];
      return {
        summary:
          "Open-loop card rails (Visa, Mastercard) separate the customer's bank (Issuer) from the merchant's bank (Acquirer). The Card Network sits in the middle as a global switch and clearinghouse, enabling millions of banks to interoperate without bilateral contracts.",
        challengePrompt:
          "Click at least 3 different actors in the 4-Party diagram to inspect their balance sheet obligations, risk exposure, and revenue model.",
        challengeDone: completedStepIds.has("payments-1"),
        mathContent: (
          <CodeMathPanel
            title="Network Scalability (Hub vs Mesh)"
            content={`Bilateral connections for N=10,000 banks:\n  N*(N - 1)/2 = 49,995,000 bilateral links\n\n4-Party Hub (Card Network):\n  N links     = 10,000 links (99.98% fewer)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title={`Actor Profile: ${actor.name}`}
            content={`Role     : ${actor.shortRole}\nRevenue  : ${actor.revenueSource}\nRisk     : ${actor.riskExposure}\nExamples : ${actor.examples}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Why is it called the 4-Party Model when there are 5 boxes? The 4 contracting parties are Cardholder, Merchant, Acquirer, and Issuer — the Card Network is the neutral rail governing the rules between them.
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      return {
        summary:
          "When you tap your card, an ISO 8583 authorization message (MTI 0100) races across 4 institutions in ~1.2 seconds. The Issuer runs real-time cryptographic, fraud, and balance checks and responds with MTI 0110 — placing a hold, not yet moving cash.",
        challengePrompt:
          "Trigger a realistic decline (e.g. set Fraud Score >= 80 or Amount > Balance) to see DE39 decline codes, then restore valid inputs to receive DE39=00 Approved.",
        challengeDone: completedStepIds.has("payments-2"),
        mathContent: (
          <CodeMathPanel
            title="Authorization Latency & Hold State"
            content={`Round-Trip Latency : ${authResult.totalLatencyMs} ms (8 hops)\nISO Response DE39  : ${authResult.responseCode} (${authResult.responseMessage})\nAuth Hold Placed   : ${formatCents(authResult.authHoldCents)}\nCash Wired Today   : $0.00 (moves at T+1/T+2)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="ISO 8583 Wire Payload"
            caption={authResult.approved ? "APPROVED" : "DECLINED"}
            content={Object.entries(authResult.isoRequest)
              .concat([["---", "---"]], Object.entries(authResult.isoResponse))
              .map(([k, v]) => `${k.padEnd(15, " ")}: ${v}`)
              .join("\n")}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Authorization only reserves credit. That is why a hotel or gas station can place a pending hold that later adjusts or drops off if never captured in the end-of-day batch.
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      return {
        summary:
          "Actual cash moves asynchronously during Clearing (T+1) and Settlement (T+2). Instead of wiring every coffee purchase individually, the Card Network runs Multilateral Netting across all banks, dramatically shrinking the liquidity wired over Central Bank RTGS.",
        challengePrompt:
          "Toggle from Gross Bilateral Transfers to Multilateral Netting to see 6 interbank wires collapse while keeping every bank's net balance identical.",
        challengeDone: completedStepIds.has("payments-3"),
        mathContent: (
          <CodeMathPanel
            title="Multilateral Netting Conservation"
            content={`Gross Volume      : ${formatCents(netting.grossTotalCents)} (${netting.grossTransferCount} wires)\nNetted Settlement : ${formatCents(netting.netTotalCents)} (${netting.netTransferCount} wires)\nLiquidity Saved   : ${netting.liquiditySavedPct}%\nSum(Net Positions): $0.00 (Zero-Sum Invariant)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Double-Entry Ledger Proof"
            caption={ledger.balanced ? "BALANCED" : "UNBALANCED"}
            content={`Total Debits  : ${formatCents(ledger.totalDebitsCents)}\nTotal Credits : ${formatCents(ledger.totalCreditsCents)}\nInvariant     : Debits - Credits = $0.00`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Double-entry accounting guarantees no money is ever created or destroyed in transit: every cent debited from the cardholder equals the exact sum of Issuer Interchange + Scheme Fee + Acquirer Markup + Merchant Net Payout.
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "Every card sale incurs a Merchant Discount Rate (MDR) split three ways: Interchange (goes to the Issuer to fund rewards and fraud risk), Scheme Fee (Card Network), and Acquirer Markup (the processor). Fixed per-transaction cents hit small tickets hardest.",
        challengePrompt:
          "Drag the Sale Amount down to $5 or less (the small-ticket trap) OR switch to Regulated Debit + Card-Present to compare effective fee rates.",
        challengeDone: completedStepIds.has("payments-4"),
        mathContent: (
          <CodeMathPanel
            title="Exact Integer-Cent MDR Breakdown"
            content={`Gross Sale       : ${formatCents(feeBreakdown.amountCents)}\nIssuer Interchange: ${formatCents(feeBreakdown.interchangeCents)} (${feeBreakdown.interchangeRuleLabel})\nNetwork Scheme   : ${formatCents(feeBreakdown.schemeFeeCents)}\nAcquirer Markup  : ${formatCents(feeBreakdown.acquirerMarkupCents)}\n------------------------------------\nTotal MDR        : ${formatCents(feeBreakdown.totalMdrCents)} (${feeBreakdown.effectiveRatePct}%)\nMerchant Net     : ${formatCents(feeBreakdown.merchantNetCents)}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Cent Conservation Formula"
            content={`assert(\n  interchangeCents + schemeFeeCents + acquirerMarkupCents\n  === totalMdrCents\n);\nassert(totalMdrCents + merchantNetCents === amountCents);`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            This is why small coffee shops sometimes set a $5 card minimum: on a $2.00 latte under blended 2.9% + $0.30 pricing, the fixed $0.30 alone eats 15% of revenue, pushing the effective MDR to 18%.
          </p>
        ),
      };
    }

    return {
      summary:
        "Payments are not always one-way. Cancelling before batch capture (Void) costs nothing, Refunding after settlement forfeits the MDR fee, and a Fraud Chargeback reverses the sale plus a dispute penalty — unless 3D Secure 2 (3DS2) shifts liability to the Issuer.",
      challengePrompt:
        "Select Chargeback and toggle '3DS2 Cryptographic Authentication' ON to observe Fraud Liability Shift move from Merchant to Issuer.",
      challengeDone: completedStepIds.has("payments-5"),
      mathContent: (
        <CodeMathPanel
          title="Exception Financial Impact ($100 Sale)"
          content={`Scenario          : ${exceptionResult.title}\nLiability Owner   : ${exceptionResult.liabilityOwner.toUpperCase()}\nMerchant Net Loss : ${formatCents(exceptionResult.merchantNetLossCents)}\nIssuer Net Loss   : ${formatCents(exceptionResult.issuerNetLossCents)}`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title="3DS2 Liability Shift Rule"
          content={`if (disputeReason === "10.4_FRAUD_CNP") {\n  if (transaction.eci === "05" && threeDsAuthenticated) {\n    liability = "ISSUER";   // Liability shifted\n  } else {\n    liability = "MERCHANT"; // Debits principal + dispute fee\n  }\n}`}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          Smart payment teams optimize checkout conversion against fraud: forcing 3DS2 on every $10 order adds friction, while triggering 3DS2 selectively on high-risk or high-ticket orders protects margins via liability shift.
        </p>
      ),
    };
  }, [
    activeStep,
    completedStepIds,
    selectedActor,
    authResult,
    netting,
    ledger,
    feeBreakdown,
    exceptionResult,
  ]);

  const activeActorMeta = PAYMENT_ACTORS[selectedActor];
  const visibleHops = authResult.hops.slice(0, authHopCursor);
  const currentHop = visibleHops[visibleHops.length - 1];

  return (
    <TutorialShell
      tutorial={tutorial}
      activeStep={activeStep}
      onSelectStep={onSelectStep}
      completedStepIds={completedStepIds}
      guide={guide}
      sandboxMode={sandboxMode}
      onToggleSandbox={onToggleSandbox}
    >
      {/* STEP 1: 4-PARTY ARCHITECTURE MAP */}
      {activeStep === 0 && (
        <div className="space-y-5">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Click any actor to inspect its role ({inspectedActors.size}/5 inspected)
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-4 rounded-xs bg-[var(--accent)]" /> Auth Rail (Real-time)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-4 rounded-xs bg-[var(--accent-computer)]" /> Settlement (T+1/T+2)
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 700 220"
              className="w-full h-auto"
              role="img"
              aria-label="4-Party Payment Model interactive topology"
            >
              {/* Connecting rails */}
              <line x1="115" y1="90" x2="170" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="275" y1="90" x2="310" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="415" y1="90" x2="450" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="555" y1="90" x2="585" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />

              {/* Settlement return arc (Issuer -> Network -> Acquirer -> Merchant) */}
              <path
                d="M 635 135 C 635 190, 222 190, 222 135"
                fill="none"
                stroke="var(--accent-computer)"
                strokeWidth="2.5"
                strokeDasharray="5 5"
              />
              <text
                x="428"
                y="196"
                textAnchor="middle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fill="var(--accent-computer)"
              >
                T+1 / T+2 Net Cash Settlement (Gross - Interchange - Scheme - Markup)
              </text>

              {ACTOR_ORDER.map((id, idx) => {
                const xs = [65, 222, 362, 502, 635];
                const x = xs[idx];
                const isSelected = selectedActor === id;
                const isVisited = inspectedActors.has(id);
                const label =
                  id === "acquirer"
                    ? "Acquirer"
                    : id === "network"
                      ? "Card Network"
                      : PAYMENT_ACTORS[id].name;

                return (
                  <g
                    key={id}
                    onClick={() => handleSelectActor(id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x - 52}
                      y={52}
                      width={104}
                      height={76}
                      rx={10}
                      fill={isSelected ? "var(--accent-soft)" : "var(--inset)"}
                      stroke={
                        isSelected
                          ? "var(--accent)"
                          : isVisited
                            ? "var(--border-strong)"
                            : "var(--border)"
                      }
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text
                      x={x}
                      y={84}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                      fill="var(--ink)"
                    >
                      {label}
                    </text>
                    <text
                      x={x}
                      y={104}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fill={isSelected ? "var(--accent)" : "var(--ink-muted)"}
                    >
                      {id === "network" ? "SCHEME RAIL" : `PARTY ${idx > 3 ? 4 : idx + 1}`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Actor Deep-Dive Card */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="font-editorial text-xl font-medium text-[var(--ink)]">
                  {activeActorMeta.name}
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">{activeActorMeta.shortRole}</p>
              </div>
              <span className="rounded-full bg-[var(--inset)] px-3 py-1 font-mono text-[11px] text-[var(--ink-muted)]">
                {activeActorMeta.examples}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                  Obligations
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink)]">
                  {activeActorMeta.obligations}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-danger)]">
                  Risk Exposure
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink)]">
                  {activeActorMeta.riskExposure}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-payments)]">
                  Revenue Model
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink)]">
                  {activeActorMeta.revenueSource}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: REAL-TIME AUTHORIZATION & ISO 8583 */}
      {activeStep === 1 && (
        <div className="space-y-5">
          {/* Checkout Input Controls */}
          <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] pb-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Sale Amount</span>
                <strong className="text-[var(--ink)]">${authAmountDollars}</strong>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                step={5}
                value={authAmountDollars}
                onChange={(e) => {
                  setAuthAmountDollars(Number(e.target.value));
                  setAuthHopCursor(8);
                }}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Card Balance</span>
                <strong className="text-[var(--ink)]">${balanceDollars}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={300}
                step={10}
                value={balanceDollars}
                onChange={(e) => {
                  setBalanceDollars(Number(e.target.value));
                  setAuthHopCursor(8);
                }}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Fraud Score</span>
                <strong className={fraudScore >= 80 ? "text-[var(--accent-danger)]" : "text-[var(--ink)]"}>
                  {fraudScore}/100
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={fraudScore}
                onChange={(e) => {
                  setFraudScore(Number(e.target.value));
                  setAuthHopCursor(8);
                }}
                className="mt-1 w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5 justify-center">
              <label className="inline-flex items-center gap-2 font-mono text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cvvValid}
                  onChange={(e) => {
                    setCvvValid(e.target.checked);
                    setAuthHopCursor(8);
                  }}
                />
                Valid CVV / Cryptogram
              </label>
              <label className="inline-flex items-center gap-2 font-mono text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cardFrozen}
                  onChange={(e) => {
                    setCardFrozen(e.target.checked);
                    setAuthHopCursor(8);
                  }}
                />
                Freeze Card Account
              </label>
            </div>
          </div>

          {/* Decision Banner + Step Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                authResult.approved
                  ? "border-[var(--accent-payments)] bg-[var(--accent-payments-soft)] text-[var(--accent-payments)]"
                  : "border-[var(--accent-danger)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
              }`}
            >
              {authResult.approved ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              DE39 = {authResult.responseCode} ({authResult.responseMessage})
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAuthHopCursor((c) => Math.min(8, c + 1))}
                disabled={authHopCursor >= 8}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)] disabled:opacity-40"
              >
                <StepForward className="h-3.5 w-3.5" />
                Next Hop
              </button>
              <button
                type="button"
                onClick={() => setAuthHopCursor(8)}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" />
                Run All 8 Hops
              </button>
              <button
                type="button"
                onClick={() => setAuthHopCursor(1)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* 8-Hop Trace */}
            <div className="xl:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                <span>Real-Time Message Trace (Hop {authHopCursor}/8)</span>
                <span>{currentHop ? `${currentHop.mti}` : ""}</span>
              </div>
              {visibleHops.map((hop) => (
                <div
                  key={hop.step}
                  className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                    hop.step === authHopCursor
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--inset)]"
                  }`}
                >
                  <div>
                    <div className="font-mono font-semibold text-[var(--ink)]">
                      {hop.step}. {hop.from.toUpperCase()} -&gt; {hop.to.toUpperCase()}{" "}
                      <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                        [{hop.mti}]
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {hop.payloadSummary}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--ink-muted)]">
                    +{hop.latencyMs}ms
                  </span>
                </div>
              ))}
            </div>

            {/* Issuer 4-Rule Decision Engine */}
            <div className="xl:col-span-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                Issuer Real-Time Rule Checks
              </div>
              <div className="space-y-2">
                {authResult.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className={`rounded-md border p-2.5 text-xs ${
                      chk.passed
                        ? "border-[var(--border)] bg-[var(--inset)]"
                        : "border-[var(--accent-danger)] bg-[var(--accent-danger-soft)]"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-[var(--ink)]">{chk.label}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          chk.passed
                            ? "text-[var(--accent-payments)]"
                            : "text-[var(--accent-danger)]"
                        }`}
                      >
                        {chk.passed ? "PASS" : "FAIL"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{chk.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: CLEARING, MULTILATERAL NETTING & LEDGER */}
      {activeStep === 2 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--inset)] p-1">
              <button
                type="button"
                onClick={() => setSettlementMode("gross")}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  settlementMode === "gross"
                    ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                Gross Bilateral ({netting.grossTransferCount} wires)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettlementMode("net");
                  setSeenNetMode(true);
                }}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  settlementMode === "net"
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                Multilateral Netting ({netting.netTransferCount} wires)
              </button>
            </div>

            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
              Liquidity Saved: {netting.liquiditySavedPct}%
            </span>
          </div>

          {/* Interbank Transfers Comparison */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="uppercase tracking-wider text-[var(--ink-muted)]">
                {settlementMode === "gross"
                  ? "Gross Interbank Obligations (Before Netting)"
                  : "Central Bank RTGS Net Settlement Wires"}
              </span>
              <strong className="text-[var(--ink)]">
                Total Wired:{" "}
                {formatCents(
                  settlementMode === "gross"
                    ? netting.grossTotalCents
                    : netting.netTotalCents
                )}
              </strong>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(settlementMode === "gross"
                ? SAMPLE_INTERBANK_FLOWS
                : netting.netTransfers
              ).map((flow, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--inset)] px-3 py-2 font-mono text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                    {flow.from}
                    <ArrowRight className="h-3 w-3 text-[var(--accent)]" />
                    {flow.to}
                  </span>
                  <strong className="text-[var(--accent)]">
                    {formatCents(flow.amountCents)}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          {/* Double-Entry Settlement Ledger */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 overflow-x-auto">
            <div className="mb-2 flex items-center justify-between font-mono text-xs">
              <span className="uppercase tracking-wider text-[var(--ink-muted)]">
                Double-Entry Settlement Ledger (Sample {formatCents(feeBreakdown.amountCents)} Sale)
              </span>
              <span className="text-[var(--accent-payments)] font-semibold">
                Debits {formatCents(ledger.totalDebitsCents)} === Credits{" "}
                {formatCents(ledger.totalCreditsCents)}
              </span>
            </div>
            <table className="w-full min-w-[540px] font-mono text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <th className="py-2 text-left">Stage</th>
                  <th className="py-2 text-left">Account</th>
                  <th className="py-2 text-right">Debit</th>
                  <th className="py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {ledger.entries.map((entry, idx) => (
                  <tr key={idx} className="border-b border-[var(--border)] last:border-0">
                    <td className="py-2 text-[var(--ink-muted)]">{entry.stage}</td>
                    <td className="py-2 text-[var(--ink)]">{entry.account}</td>
                    <td className="py-2 text-right text-[var(--ink)]">
                      {entry.debitCents > 0 ? formatCents(entry.debitCents) : "—"}
                    </td>
                    <td className="py-2 text-right text-[var(--accent-payments)]">
                      {entry.creditCents > 0 ? formatCents(entry.creditCents) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STEP 4: FEE ECONOMICS & MDR CALCULATOR */}
      {activeStep === 3 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 border-b border-[var(--border)] pb-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Transaction Amount</span>
                <strong className="text-[var(--ink)]">${feeAmountDollars}</strong>
              </div>
              <input
                type="range"
                min={2}
                max={1000}
                step={1}
                value={feeAmountDollars}
                onChange={(e) => setFeeAmountDollars(Number(e.target.value))}
                className="mt-1.5 w-full"
              />
              <div className="mt-1 flex gap-1">
                {[2, 5, 50, 250].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFeeAmountDollars(v)}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    ${v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Card Tier
              </label>
              <select
                value={cardTier}
                onChange={(e) => setCardTier(e.target.value as CardTier)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="regulated_debit">Regulated Debit (Durbin)</option>
                <option value="standard_credit">Standard Credit</option>
                <option value="premium_rewards">Premium Rewards Credit</option>
                <option value="corporate">Corporate / Commercial</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PaymentChannel)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="card_present">Card-Present (Tap / Chip)</option>
                <option value="card_not_present">Card-Not-Present (Online)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Pricing Model
              </label>
              <select
                value={pricingModel}
                onChange={(e) => setPricingModel(e.target.value as PricingModel)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="interchange_plus">Interchange++ (Transparent)</option>
                <option value="blended_flat">Blended Flat (2.9% + $0.30)</option>
              </select>
            </div>
          </div>

          {feeBreakdown.isSmallTicketTrap && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--accent-danger)] bg-[var(--accent-danger-soft)] p-3 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-danger)]" />
              <div>
                <strong className="text-[var(--ink)]">Small-Ticket Fixed-Fee Trap Detected:</strong>{" "}
                <span className="text-[var(--ink-muted)]">
                  The fixed per-swipe cent fee drives the effective Merchant Discount Rate up to{" "}
                  <strong className="font-mono text-[var(--accent-danger)]">
                    {feeBreakdown.effectiveRatePct}%
                  </strong>{" "}
                  on a {formatCents(feeBreakdown.amountCents)} purchase.
                </span>
              </div>
            </div>
          )}

          {/* Stacked Fee Bar */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                <CreditCard className="h-3.5 w-3.5 text-[var(--accent)]" />
                Where Every Cent of {formatCents(feeBreakdown.amountCents)} Goes
              </span>
              <span className="font-mono text-sm font-bold text-[var(--ink)]">
                Effective MDR: {feeBreakdown.effectiveRatePct}% ({formatCents(feeBreakdown.totalMdrCents)})
              </span>
            </div>

            <div className="flex h-8 w-full overflow-hidden rounded-md border border-[var(--border)]">
              <div
                style={{ width: `${(feeBreakdown.merchantNetCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-payments)] transition-all duration-300"
                title={`Merchant Net: ${formatCents(feeBreakdown.merchantNetCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.interchangeCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-internet)] transition-all duration-300"
                title={`Issuer Interchange: ${formatCents(feeBreakdown.interchangeCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.schemeFeeCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-computer)] transition-all duration-300"
                title={`Network Scheme Fee: ${formatCents(feeBreakdown.schemeFeeCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.acquirerMarkupCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-danger)] transition-all duration-300"
                title={`Acquirer Markup: ${formatCents(feeBreakdown.acquirerMarkupCents)}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-payments)]">Merchant Net</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.merchantNetCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-internet)]">Issuer Interchange</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.interchangeCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-computer)]">Network Scheme</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.schemeFeeCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-danger)]">Acquirer Markup</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.acquirerMarkupCents)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: EXCEPTIONS (VOID, REFUND, CHARGEBACK + 3DS2) */}
      {activeStep === 4 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--inset)] p-1">
              {(["void", "refund", "chargeback"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setExceptionType(type)}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium uppercase transition-colors ${
                    exceptionType === type
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            {exceptionType === "chargeback" && (
              <button
                type="button"
                onClick={() => setThreeDsEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  threeDsEnabled
                    ? "border-[var(--accent-payments)] bg-[var(--accent-payments-soft)] text-[var(--accent-payments)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                3DS2 Authenticated: {threeDsEnabled ? "ON (Liability Shifted)" : "OFF"}
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-medium text-[var(--ink)]">
                {exceptionResult.title}
              </h3>
              <span
                className={`rounded-full px-3 py-1 font-mono text-xs font-semibold uppercase ${
                  exceptionResult.liabilityOwner === "issuer"
                    ? "bg-[var(--accent-payments-soft)] text-[var(--accent-payments)]"
                    : exceptionResult.liabilityOwner === "merchant"
                      ? "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                      : "bg-[var(--inset)] text-[var(--ink-muted)]"
                }`}
              >
                Liability: {exceptionResult.liabilityOwner}
              </span>
            </div>

            <p className="text-sm text-[var(--ink-muted)]">{exceptionResult.summary}</p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 font-mono text-xs">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Cardholder Receives</div>
                <div className="mt-1 text-xl font-bold text-[var(--accent-payments)]">
                  {formatCents(exceptionResult.cardholderDeltaCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Merchant Net Loss</div>
                <div
                  className={`mt-1 text-xl font-bold ${
                    exceptionResult.merchantNetLossCents > 0
                      ? "text-[var(--accent-danger)]"
                      : "text-[var(--accent-payments)]"
                  }`}
                >
                  {formatCents(exceptionResult.merchantNetLossCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Issuer Net Loss</div>
                <div className="mt-1 text-xl font-bold text-[var(--ink)]">
                  {formatCents(exceptionResult.issuerNetLossCents)}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <div className="font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                Event Sequence
              </div>
              {exceptionResult.timeline.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-md bg-[var(--inset)] px-3 py-2 font-mono text-xs text-[var(--ink)]"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </TutorialShell>
  );
}
