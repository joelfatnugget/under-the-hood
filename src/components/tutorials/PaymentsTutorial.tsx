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
import { TUTORIAL_BY_ID, type LearningLevel } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface PaymentsTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
  learningLevel: LearningLevel;
}

const ACTOR_ORDER: PaymentActorId[] = [
  "cardholder",
  "merchant",
  "acquirer",
  "network",
  "issuer",
];

const ACTOR_FRIENDLY_NAME: Record<PaymentActorId, { top: string; sub: string }> = {
  cardholder: { top: "You", sub: "Cardholder" },
  merchant: { top: "The Shop", sub: "Merchant" },
  acquirer: { top: "Shop's Bank", sub: "Acquirer" },
  network: { top: "Card Network", sub: "Visa / MC" },
  issuer: { top: "Your Bank", sub: "Issuer" },
};

export function PaymentsTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
  learningLevel,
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
          "When you buy coffee with a Visa or Mastercard, your card does not talk directly to the coffee shop's bank. Four main parties work together across a central Card Network so any card from any bank works at any shop on Earth.",
        everydayAnalogy: {
          title: "A Central Postal Hub Connecting Every Bank",
          text: "Without Visa or Mastercard, your bank would have to sign a separate private contract with every single coffee shop and airline in the world. Instead, every bank connects once to the Card Network hub.",
        },
        jargonBuster: [
          {
            term: "Issuer (Your Bank)",
            plainEnglish: "The bank that printed your card, checks your balance, and sends you a monthly bill.",
          },
          {
            term: "Acquirer (The Shop's Bank)",
            plainEnglish: "The payment company (like Stripe, Square, or Chase) that gives the shop a card reader and deposits their sales.",
          },
          {
            term: "Card Network (Visa / Mastercard)",
            plainEnglish: "The neutral highway and rulebook connecting the shop's bank to your bank in milliseconds.",
          },
        ],
        challengePrompt:
          "Click at least 3 different boxes in the diagram to see what each institution does, what risks they take, and how they make money.",
        challengeHint:
          "Click 'You (Cardholder)', 'The Shop (Merchant)', and 'Shop's Bank (Acquirer)' in the diagram on the right.",
        challengeDone: completedStepIds.has("payments-1"),
        liveNarration: `Inspecting ${ACTOR_FRIENDLY_NAME[selectedActor].top} (${actor.name}): ${actor.shortRole}. You have inspected ${inspectedActors.size} of 5 roles so far.`,
        mathContent: (
          <CodeMathPanel
            title="Why a Central Network Exists"
            content={`If 10,000 banks connected directly to each other:\n  10,000 * 9,999 / 2 = 49,995,000 separate deals\n\nWith a Card Network hub in the middle:\n  Only 10,000 connections (99.98% simpler)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title={`Role Summary: ${actor.name}`}
            content={`Job      : ${actor.shortRole}\nIncome   : ${actor.revenueSource}\nRisk     : ${actor.riskExposure}\nExamples : ${actor.examples}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            People often wonder why Visa and Mastercard do not lend you money directly. That is the Issuer&apos;s job — the Card Network simply runs the lightning-fast messaging rails and sets the rules.
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      return {
        summary:
          "In the 1 second after you tap your card, a tiny digital message races through 4 companies asking your bank one question: 'Is this card real, safe, and funded?' Surprisingly, zero actual cash moves yet — your bank only puts a temporary hold on your balance.",
        everydayAnalogy: {
          title: "A Hotel Security Deposit Hold",
          text: "When you check into a hotel, they swipe your card to reserve $200. You see 'Pending' in your banking app, but no real cash leaves your bank until you check out days later. Every card tap works the exact same way!",
        },
        jargonBuster: [
          {
            term: "Authorization",
            plainEnglish: "The 1-second yes/no permission check performed by your bank at the moment you tap.",
          },
          {
            term: "Authorization Hold",
            plainEnglish: "Setting aside money on your card so you cannot spend the same $45 twice before the shop collects it.",
          },
          {
            term: "ISO 8583 & Response Code (DE39)",
            plainEnglish: "The universal banking shorthand used by card machines. Code '00' means Approved; '51' means Not Enough Money.",
          },
        ],
        challengePrompt:
          "Test BOTH sides of the bank's decision: trigger a decline (for example, raise Fraud Risk past 80 or lower Card Balance below the Sale Amount), then fix it to get an Approval.",
        challengeHint:
          "Drag 'Suspicious Activity Score' to 84 to trigger a decline, then drag it back down to 20 to see it turn green (Approved).",
        challengeDone: completedStepIds.has("payments-2"),
        liveNarration: authResult.approved
          ? `Approved in ${authResult.totalLatencyMs} ms! Your bank checked all 4 safety rules and placed a temporary ${formatCents(authResult.authHoldCents)} hold. Remember: $0.00 of real cash has moved to the shop yet.`
          : `Declined by your bank (${authResult.responseMessage}, code ${authResult.responseCode}). Look at the red FAIL box on the right to see exactly which safety rule stopped the purchase.`,
        mathContent: (
          <CodeMathPanel
            title="1-Second Approval Summary"
            content={`Total Round-Trip : ${authResult.totalLatencyMs} ms across 8 hops\nBank Decision    : ${authResult.approved ? "APPROVED" : "DECLINED"} (Code ${authResult.responseCode})\nTemporary Hold   : ${formatCents(authResult.authHoldCents)}\nReal Cash Wired  : $0.00 (moves overnight)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Actual Bank Message (ISO 8583)"
            caption={authResult.approved ? "CODE 00" : `CODE ${authResult.responseCode}`}
            content={Object.entries(authResult.isoRequest)
              .concat([["---", "---"]], Object.entries(authResult.isoResponse))
              .map(([k, v]) => `${k.padEnd(15, " ")}: ${v}`)
              .join("\n")}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            That is why a restaurant tip can be added after your card is already swiped: the initial tap only placed a hold, and the final total gets submitted in the shop&apos;s end-of-day batch!
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      return {
        summary:
          "Real money moves behind the scenes 1 to 2 days later (Clearing & Settlement). Instead of banks wiring millions of tiny $5 coffee payments individually, the Card Network cancels out what banks owe each other so only the net difference moves.",
        everydayAnalogy: {
          title: "Splitting a Group Dinner Tab",
          text: "If Alice owes Bob $20, Bob owes Carol $20, and Carol owes Alice $15, you do not need 3 separate bank transfers totaling $55. Cancel out the overlap and only Carol sends Alice $5!",
        },
        jargonBuster: [
          {
            term: "Clearing & Settlement (T+1 / T+2)",
            plainEnglish: "The overnight batch process where banks actually transfer real cash 1 to 2 business days after your purchase.",
          },
          {
            term: "Multilateral Netting",
            plainEnglish: "Adding up everything banks owe each other all day and wiring only the final leftover difference.",
          },
          {
            term: "Double-Entry Ledger",
            plainEnglish: "The golden rule of banking math: every single cent taken out of one account (Debit) must land in another (Credit).",
          },
        ],
        challengePrompt:
          "Switch from 'Send Every Transfer Separately (Gross)' to 'Cancel Out Overlap (Netting)' and see how much less cash banks need to wire.",
        challengeHint:
          "Click the button labeled 'Cancel Out Overlap (Netting)' at the top left of the panel.",
        challengeDone: completedStepIds.has("payments-3"),
        liveNarration:
          settlementMode === "net"
            ? `Smart netting! By canceling out overlapping debts between the 3 banks, ${netting.grossTransferCount} transfers totaling ${formatCents(netting.grossTotalCents)} collapsed into just ${netting.netTransferCount} wires totaling ${formatCents(netting.netTotalCents)} — saving ${netting.liquiditySavedPct}% in cash movement!`
            : `Without netting, banks would have to wire ${formatCents(netting.grossTotalCents)} back and forth across ${netting.grossTransferCount} separate transfers. Click 'Cancel Out Overlap (Netting)' to see the magic.`,
        mathContent: (
          <CodeMathPanel
            title="Netting Savings Math"
            content={`Without Netting : ${formatCents(netting.grossTotalCents)} across ${netting.grossTransferCount} wires\nWith Netting    : ${formatCents(netting.netTotalCents)} across ${netting.netTransferCount} wires\nCash Saved      : ${netting.liquiditySavedPct}%\n\nEvery bank ends up with the exact same final balance!`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Balanced Accounting Proof"
            caption="ZERO MISSING CENTS"
            content={`Total Debits (Out)  : ${formatCents(ledger.totalDebitsCents)}\nTotal Credits (In)  : ${formatCents(ledger.totalCreditsCents)}\nDifference          : $0.00 (Always balanced)`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Because banks use Central Bank settlement accounts (like Fedwire) to wire only the netted differences, trillions of dollars in daily card spending settle safely with a fraction of the cash reserves.
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "Why does a coffee shop only keep about $97 out of your $100 card payment? Three small fees are sliced off behind the scenes: the biggest slice goes to your bank (which pays for your credit card points and cashback!), plus tiny slices for the network and payment processor.",
        everydayAnalogy: {
          title: "Three Small Toll Booths on Every Swipe",
          text: "Every card payment passes three toll booths: Your Bank (Interchange — the largest toll, funding travel miles and cashback), Visa/Mastercard (Scheme Fee), and the Shop's Processor (Acquirer Markup).",
        },
        jargonBuster: [
          {
            term: "MDR (Total Card Fee)",
            plainEnglish: "The combined percentage + fixed-cent fee the shop pays to accept your card.",
          },
          {
            term: "Interchange Fee",
            plainEnglish: "The largest piece of the fee, paid to YOUR bank. Premium rewards cards charge shops higher interchange.",
          },
          {
            term: "Card-Present vs Online (CNP)",
            plainEnglish: "Tapping a physical card in-store has lower fraud risk than typing numbers online, so in-store fees are cheaper.",
          },
        ],
        challengePrompt:
          "See why small shops dislike card payments on tiny purchases: click the '$2' button (or drag Amount to $5 or less) and watch the fee percentage jump!",
        challengeHint:
          "Click the small '$2' button right under the 'Purchase Amount' slider.",
        challengeDone: completedStepIds.has("payments-4"),
        liveNarration: feeBreakdown.isSmallTicketTrap
          ? `Small-ticket trap! On a tiny ${formatCents(feeBreakdown.amountCents)} purchase, the fixed per-swipe cent fee pushes the shop's total fee up to ${feeBreakdown.effectiveRatePct}% (${formatCents(feeBreakdown.totalMdrCents)}).`
          : `Out of a ${formatCents(feeBreakdown.amountCents)} sale, the shop keeps ${formatCents(feeBreakdown.merchantNetCents)}. The remaining ${formatCents(feeBreakdown.totalMdrCents)} (${feeBreakdown.effectiveRatePct}%) goes mostly to your bank (${formatCents(feeBreakdown.interchangeCents)}).`,
        mathContent: (
          <CodeMathPanel
            title="Exact Cent-by-Cent Split"
            content={`Customer Pays       : ${formatCents(feeBreakdown.amountCents)}\n- Your Bank Gets    : ${formatCents(feeBreakdown.interchangeCents)} (${feeBreakdown.interchangeRuleLabel})\n- Card Network Gets : ${formatCents(feeBreakdown.schemeFeeCents)}\n- Shop's Processor  : ${formatCents(feeBreakdown.acquirerMarkupCents)}\n------------------------------------\nTotal Fee Paid      : ${formatCents(feeBreakdown.totalMdrCents)} (${feeBreakdown.effectiveRatePct}%)\nShop Keeps          : ${formatCents(feeBreakdown.merchantNetCents)}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Every Cent Accounted For"
            content={`interchange (${feeBreakdown.interchangeCents}c)\n+ scheme    (${feeBreakdown.schemeFeeCents}c)\n+ processor (${feeBreakdown.acquirerMarkupCents}c)\n= totalFee  (${feeBreakdown.totalMdrCents}c)\n\ntotalFee + shopNet === ${feeBreakdown.amountCents}c`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Ever wondered who actually pays for your 2% cashback or airline miles? Mostly the merchants — through higher Interchange fees on premium rewards cards!
          </p>
        ),
      };
    }

    return {
      summary:
        "What happens when you cancel an order, return an item, or spot a fraudulent charge on your statement? Depending on timing and whether an extra security check (3DS2) was used at checkout, very different people absorb the cost.",
      everydayAnalogy: {
        title: "Cancelling Before Shipping vs Returning a Package",
        text: "A Void cancels the payment before the shop closes its register at night (like cancelling before a package ships — $0 fee). A Refund happens days later (the shop loses the original card fee). A Chargeback is your bank forcibly pulling money back after fraud.",
      },
      jargonBuster: [
        {
          term: "Void",
          plainEnglish: "Cancelling a pending hold the same day before real money ever moves. Costs the shop $0.",
        },
        {
          term: "Refund",
          plainEnglish: "Sending settled money back to the customer days later. Usually the processor still keeps the original card fee.",
        },
        {
          term: "Chargeback (Dispute)",
          plainEnglish: "When you report fraud to your bank and they reverse the payment — plus charge the shop a $20 penalty.",
        },
        {
          term: "3DS2 (App / SMS Security Check)",
          plainEnglish: "The pop-up asking you to approve a purchase in your banking app. If fraud still happens, your bank takes the hit instead of the shop!",
        },
      ],
      challengePrompt:
        "Keep 'Chargeback' selected and turn ON the 'Extra Security Check (3DS2)' button to watch fraud liability shift off the shop and onto the bank.",
      challengeHint:
        "Click the button labeled 'Extra Security Check (3DS2): OFF' at the top right of the panel.",
      challengeDone: completedStepIds.has("payments-5"),
      liveNarration:
        exceptionType === "void"
          ? "Because the order was voided before end-of-day settlement, the temporary hold simply vanishes — nobody loses a cent."
          : exceptionType === "refund"
            ? `You get your full $100.00 back, but the shop still loses the ${formatCents(exceptionResult.merchantNetLossCents)} processing fee from the original sale.`
            : threeDsEnabled
              ? "Liability Shift activated! Because the customer approved the purchase via their banking app (3DS2), the shop keeps its $100.00 and the Issuer bank absorbs the fraud loss."
              : "Without 3DS2 verification on an online order, the shop takes the full hit: they lose the $100.00 sale, the $3.20 fee, AND a $20.00 dispute penalty ($123.20 total). Try turning 3DS2 ON!",
      mathContent: (
        <CodeMathPanel
          title="Who Absorbs the Cost ($100 Order)"
          content={`Situation       : ${exceptionResult.title}\nWho Pays Loss   : ${exceptionResult.liabilityOwner.toUpperCase()}\nShop Net Loss   : ${formatCents(exceptionResult.merchantNetLossCents)}\nBank Net Loss   : ${formatCents(exceptionResult.issuerNetLossCents)}`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title="Card Network Liability Shift Rule"
          content={`if (dispute === "ONLINE_FRAUD") {\n  if (approvedInBankingApp_3DS2) {\n    whoPays = "YOUR_BANK"; // Shop is protected!\n  } else {\n    whoPays = "THE_SHOP";  // Shop loses sale + $20 fee\n  }\n}`}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          That is why you sometimes get an SMS code or banking app prompt when buying plane tickets or expensive electronics online: the merchant turns on 3DS2 to shift fraud liability to the bank!
        </p>
      ),
    };
  }, [
    activeStep,
    completedStepIds,
    selectedActor,
    inspectedActors.size,
    authResult,
    settlementMode,
    netting,
    ledger,
    feeBreakdown,
    exceptionType,
    threeDsEnabled,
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
      learningLevel={learningLevel}
    >
      {/* STEP 1: 4-PARTY ARCHITECTURE MAP */}
      {activeStep === 0 && (
        <div className="space-y-5">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Click any box below to learn their role ({inspectedActors.size}/5 explored)
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-4 rounded-xs bg-[var(--accent)]" /> 1-Sec Approval
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-4 rounded-xs bg-[var(--accent-computer)]" /> Cash Later (T+1/T+2)
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 700 220"
              className="w-full h-auto"
              role="img"
              aria-label="4-Party Payment Model interactive map"
            >
              <line x1="115" y1="90" x2="170" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="275" y1="90" x2="310" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="415" y1="90" x2="450" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />
              <line x1="555" y1="90" x2="585" y2="90" stroke="var(--accent)" strokeWidth="3" className="animate-packet-flow" />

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
                1-2 Days Later: Real Cash Flows From Your Bank to the Shop (Minus Small Fees)
              </text>

              {ACTOR_ORDER.map((id, idx) => {
                const xs = [65, 222, 362, 502, 635];
                const x = xs[idx];
                const isSelected = selectedActor === id;
                const isVisited = inspectedActors.has(id);
                const friendly = ACTOR_FRIENDLY_NAME[id];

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
                      fill="var(--surface)"
                    />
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
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                      fill="var(--ink)"
                    >
                      {friendly.top}
                    </text>
                    <text
                      x={x}
                      y={104}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill={isSelected ? "var(--accent)" : "var(--ink-muted)"}
                    >
                      {friendly.sub}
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
                  {ACTOR_FRIENDLY_NAME[selectedActor].top} ({activeActorMeta.name})
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">{activeActorMeta.shortRole}</p>
              </div>
              <span className="rounded-full bg-[var(--inset)] px-3 py-1 font-mono text-[11px] text-[var(--ink-muted)]">
                Examples: {activeActorMeta.examples}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent)]">
                  Their Job
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink)]">
                  {activeActorMeta.obligations}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-danger)]">
                  What Risk They Carry
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink)]">
                  {activeActorMeta.riskExposure}
                </p>
              </div>
              <div className="rounded-lg bg-[var(--inset)] p-3">
                <div className="font-mono text-[10px] font-semibold uppercase text-[var(--accent-payments)]">
                  How They Earn Money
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
          <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] pb-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Coffee / Purchase</span>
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
                <span>Your Card Balance</span>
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
                <span>Suspicious Activity</span>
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
                Security Code Valid (CVV)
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
                Card Frozen in App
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
              {authResult.approved ? "Approved!" : `Declined: ${authResult.responseMessage}`} (Bank Code {authResult.responseCode})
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
                <span>The 1-Second Journey (Hop {authHopCursor}/8)</span>
                <span>{currentHop ? `Msg ${currentHop.mti}` : ""}</span>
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
                      {hop.step}. {ACTOR_FRIENDLY_NAME[hop.from].top} -&gt; {ACTOR_FRIENDLY_NAME[hop.to].top}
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
                Your Bank&apos;s 4 Instant Safety Checks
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
                Send Separately ({netting.grossTransferCount} wires)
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
                Cancel Out Overlap / Netting ({netting.netTransferCount} wires)
              </button>
            </div>

            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
              Cash Movement Saved: {netting.liquiditySavedPct}%
            </span>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="uppercase tracking-wider text-[var(--ink-muted)]">
                {settlementMode === "gross"
                  ? "Every Bank Transfer Sent One by One (Gross)"
                  : "Final Leftover Wires After Canceling Overlap (Netting)"}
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

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 overflow-x-auto">
            <div className="mb-2 flex items-center justify-between font-mono text-xs">
              <span className="uppercase tracking-wider text-[var(--ink-muted)]">
                Balanced Bank Ledger (For a {formatCents(feeBreakdown.amountCents)} Purchase)
              </span>
              <span className="text-[var(--accent-payments)] font-semibold">
                Out ({formatCents(ledger.totalDebitsCents)}) === In (
                {formatCents(ledger.totalCreditsCents)})
              </span>
            </div>
            <table className="w-full min-w-[540px] font-mono text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <th className="py-2 text-left">When</th>
                  <th className="py-2 text-left">Account</th>
                  <th className="py-2 text-right">Money Out (Debit)</th>
                  <th className="py-2 text-right">Money In (Credit)</th>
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
                <span>Purchase Amount</span>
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
                Type of Card
              </label>
              <select
                value={cardTier}
                onChange={(e) => setCardTier(e.target.value as CardTier)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="regulated_debit">Basic Debit Card (Lowest Fee)</option>
                <option value="standard_credit">Standard Credit Card</option>
                <option value="premium_rewards">Travel / Rewards Credit Card</option>
                <option value="corporate">Corporate Business Card</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                How You Paid
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PaymentChannel)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="card_present">In-Store Tap / Chip (Card-Present)</option>
                <option value="card_not_present">Online Checkout (Card-Not-Present)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Shop&apos;s Fee Plan
              </label>
              <select
                value={pricingModel}
                onChange={(e) => setPricingModel(e.target.value as PricingModel)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                <option value="interchange_plus">Transparent Split (Interchange++)</option>
                <option value="blended_flat">Simple Flat Rate (2.9% + $0.30)</option>
              </select>
            </div>
          </div>

          {feeBreakdown.isSmallTicketTrap && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--accent-danger)] bg-[var(--accent-danger-soft)] p-3 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-danger)]" />
              <div>
                <strong className="text-[var(--ink)]">Small-Ticket Fee Trap:</strong>{" "}
                <span className="text-[var(--ink-muted)]">
                  Because every swipe charges a fixed cent fee, a tiny {formatCents(feeBreakdown.amountCents)} purchase costs the shop{" "}
                  <strong className="font-mono text-[var(--accent-danger)]">
                    {feeBreakdown.effectiveRatePct}%
                  </strong>{" "}
                  in card fees!
                </span>
              </div>
            </div>
          )}

          {/* Stacked Fee Bar */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                <CreditCard className="h-3.5 w-3.5 text-[var(--accent)]" />
                Where Every Cent of Your {formatCents(feeBreakdown.amountCents)} Goes
              </span>
              <span className="font-mono text-sm font-bold text-[var(--ink)]">
                Total Shop Fee (MDR): {feeBreakdown.effectiveRatePct}% ({formatCents(feeBreakdown.totalMdrCents)})
              </span>
            </div>

            <div className="flex h-8 w-full overflow-hidden rounded-md border border-[var(--border)]">
              <div
                style={{ width: `${(feeBreakdown.merchantNetCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-payments)] transition-all duration-300"
                title={`Shop Keeps: ${formatCents(feeBreakdown.merchantNetCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.interchangeCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-internet)] transition-all duration-300"
                title={`Your Bank (Interchange): ${formatCents(feeBreakdown.interchangeCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.schemeFeeCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-computer)] transition-all duration-300"
                title={`Visa/MC Network: ${formatCents(feeBreakdown.schemeFeeCents)}`}
              />
              <div
                style={{ width: `${(feeBreakdown.acquirerMarkupCents / feeBreakdown.amountCents) * 100}%` }}
                className="bg-[var(--accent-danger)] transition-all duration-300"
                title={`Shop's Processor: ${formatCents(feeBreakdown.acquirerMarkupCents)}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-payments)]">Shop Keeps</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.merchantNetCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-internet)]">Your Bank (Interchange)</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.interchangeCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-computer)]">Card Network</div>
                <div className="mt-1 text-lg font-bold text-[var(--ink)]">
                  {formatCents(feeBreakdown.schemeFeeCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--accent-danger)]">Shop&apos;s Processor</div>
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
              {(
                [
                  { id: "void", label: "Same-Day Cancel (Void)" },
                  { id: "refund", label: "Return (Refund)" },
                  { id: "chargeback", label: "Fraud Dispute (Chargeback)" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setExceptionType(item.id)}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                    exceptionType === item.id
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {item.label}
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
                Extra Security Check (3DS2): {threeDsEnabled ? "ON (Bank Covers Fraud)" : "OFF"}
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
                Who Pays the Loss: {exceptionResult.liabilityOwner === "issuer" ? "Your Bank (Issuer)" : exceptionResult.liabilityOwner === "merchant" ? "The Shop" : "Nobody"}
              </span>
            </div>

            <p className="text-sm text-[var(--ink-muted)]">{exceptionResult.summary}</p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 font-mono text-xs">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Customer Gets Back</div>
                <div className="mt-1 text-xl font-bold text-[var(--accent-payments)]">
                  {formatCents(exceptionResult.cardholderDeltaCents)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3">
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Shop Net Loss</div>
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
                <div className="text-[10px] uppercase text-[var(--ink-muted)]">Bank Net Loss</div>
                <div className="mt-1 text-xl font-bold text-[var(--ink)]">
                  {formatCents(exceptionResult.issuerNetLossCents)}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <div className="font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                What Happens Step by Step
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
