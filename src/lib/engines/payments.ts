export type PaymentActorId =
  | "cardholder"
  | "merchant"
  | "acquirer"
  | "network"
  | "issuer";

export interface PaymentActorMeta {
  id: PaymentActorId;
  name: string;
  shortRole: string;
  obligations: string;
  riskExposure: string;
  revenueSource: string;
  examples: string;
}

export const PAYMENT_ACTORS: Record<PaymentActorId, PaymentActorMeta> = {
  cardholder: {
    id: "cardholder",
    name: "Cardholder",
    shortRole: "Customer initiating the purchase",
    obligations: "Authenticates payment (tap, chip, or 3DS) and repays issuer statement or holds debit balance.",
    riskExposure: "Protected by zero-liability rules for unauthorized fraud; can initiate chargebacks.",
    revenueSource: "Earns cashback, points, or credit float funded indirectly by interchange.",
    examples: "Everyday consumer or corporate card user",
  },
  merchant: {
    id: "merchant",
    name: "Merchant",
    shortRole: "Business selling goods or services",
    obligations: "Captures card credentials via POS or gateway, fulfills goods, and pays the Merchant Discount Rate (MDR).",
    riskExposure: "Bears card-not-present fraud chargeback liability unless shifted via 3DS2.",
    revenueSource: "Receives net settlement payout (Gross Sale minus MDR).",
    examples: "Local coffee shop, SaaS platform, airline, e-commerce store",
  },
  acquirer: {
    id: "acquirer",
    name: "Acquirer / Processor",
    shortRole: "Merchant's bank and payment gateway",
    obligations: "Underwrites the merchant, routes ISO 8583 auth requests to the network, and deposits settled funds.",
    riskExposure: "Backstops merchant insolvency if a merchant shuts down before chargebacks arrive.",
    revenueSource: "Acquirer markup (spread above interchange and network scheme fees).",
    examples: "Stripe, Adyen, Chase Paymentech, Worldpay",
  },
  network: {
    id: "network",
    name: "Card Network (Scheme)",
    shortRole: "Clearinghouse, router, and rulebook",
    obligations: "Routes messages globally in milliseconds, runs daily multilateral netting, and sets interchange schedules.",
    riskExposure: "Minimal credit exposure; operates strict settlement collateral and network uptime SLAs.",
    revenueSource: "Network assessment / scheme fees (~0.13% - 0.15% + per-auth switch fee).",
    examples: "Visa, Mastercard, UnionPay",
  },
  issuer: {
    id: "issuer",
    name: "Issuer",
    shortRole: "Cardholder's bank",
    obligations: "Issues cards, approves/declines real-time authorizations, places holds, and wires funds at settlement.",
    riskExposure: "Bears cardholder credit default risk and card-present / 3DS2-authenticated fraud risk.",
    revenueSource: "Interchange fee (largest share of MDR), interest on revolving balances, annual fees.",
    examples: "Chase, DBS, Citi, Capital One, Monzo",
  },
};

export interface AuthInput {
  amountCents: number;
  availableBalanceCents: number;
  cvvValid: boolean;
  fraudScore: number; // 0-100, >= 80 triggers suspected fraud decline
  cardFrozen: boolean;
  merchantName: string;
  mcc: string;
}

export interface AuthCheckResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface AuthHop {
  step: number;
  from: PaymentActorId;
  to: PaymentActorId;
  mti: "0100" | "0110" | "INTERNAL";
  label: string;
  latencyMs: number;
  payloadSummary: string;
}

export interface AuthorizationResult {
  approved: boolean;
  responseCode: "00" | "05" | "51" | "59" | "62";
  responseMessage: string;
  authCode: string | null;
  authHoldCents: number;
  checks: AuthCheckResult[];
  hops: AuthHop[];
  totalLatencyMs: number;
  isoRequest: Record<string, string>;
  isoResponse: Record<string, string>;
}

export function formatCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = (abs / 100).toFixed(2);
  return `${negative ? "-" : ""}$${dollars}`;
}

export function simulateAuthorization(input: AuthInput): AuthorizationResult {
  const amountCents = Math.max(100, Math.round(input.amountCents));
  const balanceCents = Math.max(0, Math.round(input.availableBalanceCents));
  const amountPadded = String(amountCents).padStart(12, "0");

  const checks: AuthCheckResult[] = [
    {
      id: "status",
      label: "Card Account Status",
      passed: !input.cardFrozen,
      detail: input.cardFrozen ? "Card is frozen by cardholder or issuer." : "Card active and open.",
    },
    {
      id: "cvv",
      label: "CVV / EMV Cryptogram",
      passed: input.cvvValid,
      detail: input.cvvValid ? "Cryptogram matches issuer HSM key." : "Invalid CVV / cryptogram verification failed.",
    },
    {
      id: "fraud",
      label: "Real-Time Fraud Model (< 80)",
      passed: input.fraudScore < 80,
      detail: `Risk score ${input.fraudScore}/100 (${input.fraudScore < 80 ? "below" : "exceeds"} 80 threshold).`,
    },
    {
      id: "balance",
      label: "Available Credit / Balance",
      passed: balanceCents >= amountCents,
      detail: `Available ${formatCents(balanceCents)} vs requested ${formatCents(amountCents)}.`,
    },
  ];

  let responseCode: AuthorizationResult["responseCode"] = "00";
  let responseMessage = "Approved";

  if (input.cardFrozen) {
    responseCode = "62";
    responseMessage = "Restricted / Frozen Card";
  } else if (!input.cvvValid) {
    responseCode = "05";
    responseMessage = "Do Not Honor (Invalid CVV)";
  } else if (input.fraudScore >= 80) {
    responseCode = "59";
    responseMessage = "Suspected Fraud";
  } else if (balanceCents < amountCents) {
    responseCode = "51";
    responseMessage = "Insufficient Funds";
  }

  const approved = responseCode === "00";
  const authCode = approved ? "A84K29" : null;
  const authHoldCents = approved ? amountCents : 0;

  const isoRequest: Record<string, string> = {
    MTI: "0100 (Authorization Request)",
    DE2_PAN: "4242 42** **** 4242",
    DE3_PROC: "000000 (Purchase)",
    DE4_AMOUNT: `${amountPadded} (${formatCents(amountCents)})`,
    DE11_STAN: "482910",
    DE18_MCC: input.mcc,
    DE41_TID: "POS-00419",
    DE43_MERCHANT: input.merchantName,
  };

  const isoResponse: Record<string, string> = {
    MTI: "0110 (Authorization Response)",
    DE4_AMOUNT: `${amountPadded} (${formatCents(amountCents)})`,
    DE11_STAN: "482910",
    DE38_AUTH_ID: authCode ?? "NONE",
    DE39_RESP_CODE: `${responseCode} (${responseMessage})`,
  };

  const hops: AuthHop[] = [
    {
      step: 1,
      from: "cardholder",
      to: "merchant",
      mti: "0100",
      label: "Tap / Checkout Submit",
      latencyMs: 90,
      payloadSummary: `EMV cryptogram + ${formatCents(amountCents)}`,
    },
    {
      step: 2,
      from: "merchant",
      to: "acquirer",
      mti: "0100",
      label: "Gateway Authorization Request",
      latencyMs: 140,
      payloadSummary: `TLS API -> Acquirer (${input.merchantName})`,
    },
    {
      step: 3,
      from: "acquirer",
      to: "network",
      mti: "0100",
      label: "ISO 8583 MTI 0100 to Scheme",
      latencyMs: 120,
      payloadSummary: `BIN 424242 routed via Card Network`,
    },
    {
      step: 4,
      from: "network",
      to: "issuer",
      mti: "0100",
      label: "Switch Forward to Issuer",
      latencyMs: 150,
      payloadSummary: `DE4=${amountPadded}, DE18=${input.mcc}`,
    },
    {
      step: 5,
      from: "issuer",
      to: "issuer",
      mti: "INTERNAL",
      label: "Issuer Risk & Ledger Check",
      latencyMs: 180,
      payloadSummary: approved
        ? `All 4 checks passed -> Hold ${formatCents(amountCents)}`
        : `Declined -> DE39=${responseCode} (${responseMessage})`,
    },
    {
      step: 6,
      from: "issuer",
      to: "network",
      mti: "0110",
      label: "ISO 8583 MTI 0110 Response",
      latencyMs: 140,
      payloadSummary: `DE39=${responseCode}${authCode ? ` AUTH=${authCode}` : ""}`,
    },
    {
      step: 7,
      from: "network",
      to: "acquirer",
      mti: "0110",
      label: "Scheme Returns Decision",
      latencyMs: 110,
      payloadSummary: `Relayed DE39=${responseCode} to Acquirer`,
    },
    {
      step: 8,
      from: "acquirer",
      to: "merchant",
      mti: "0110",
      label: "POS Displays Final Result",
      latencyMs: 120,
      payloadSummary: approved
        ? "Approved! Receipt printed (no cash wired yet)."
        : `Declined (${responseMessage}).`,
    },
  ];

  const totalLatencyMs = hops.reduce((sum, hop) => sum + hop.latencyMs, 0);

  return {
    approved,
    responseCode,
    responseMessage,
    authCode,
    authHoldCents,
    checks,
    hops,
    totalLatencyMs,
    isoRequest,
    isoResponse,
  };
}

export interface GrossBankFlow {
  from: string;
  to: string;
  amountCents: number;
}

export interface NetTransfer {
  from: string;
  to: string;
  amountCents: number;
}

export interface MultilateralNettingResult {
  grossTotalCents: number;
  netTotalCents: number;
  grossTransferCount: number;
  netTransferCount: number;
  liquiditySavedPct: number;
  netPositions: Record<string, number>;
  netTransfers: NetTransfer[];
}

export const SAMPLE_INTERBANK_FLOWS: GrossBankFlow[] = [
  { from: "Bank A (Issuer)", to: "Bank B (Acquirer)", amountCents: 420000 },
  { from: "Bank B (Acquirer)", to: "Bank C (Issuer)", amountCents: 310000 },
  { from: "Bank C (Issuer)", to: "Bank A (Issuer)", amountCents: 360000 },
  { from: "Bank A (Issuer)", to: "Bank C (Issuer)", amountCents: 180000 },
  { from: "Bank C (Issuer)", to: "Bank B (Acquirer)", amountCents: 140000 },
  { from: "Bank B (Acquirer)", to: "Bank A (Issuer)", amountCents: 210000 },
];

export function computeMultilateralNetting(
  grossFlows: GrossBankFlow[]
): MultilateralNettingResult {
  const netPositions: Record<string, number> = {};
  let grossTotalCents = 0;

  for (const flow of grossFlows) {
    grossTotalCents += flow.amountCents;
    netPositions[flow.from] = (netPositions[flow.from] ?? 0) - flow.amountCents;
    netPositions[flow.to] = (netPositions[flow.to] ?? 0) + flow.amountCents;
  }

  const debtors: { bank: string; amount: number }[] = [];
  const creditors: { bank: string; amount: number }[] = [];

  for (const [bank, pos] of Object.entries(netPositions)) {
    if (pos < 0) debtors.push({ bank, amount: -pos });
    else if (pos > 0) creditors.push({ bank, amount: pos });
  }

  const netTransfers: NetTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const settled = Math.min(debtors[i].amount, creditors[j].amount);
    if (settled > 0) {
      netTransfers.push({
        from: debtors[i].bank,
        to: creditors[j].bank,
        amountCents: settled,
      });
    }
    debtors[i].amount -= settled;
    creditors[j].amount -= settled;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }

  const netTotalCents = netTransfers.reduce((sum, t) => sum + t.amountCents, 0);
  const liquiditySavedPct =
    grossTotalCents > 0
      ? Math.round(((grossTotalCents - netTotalCents) / grossTotalCents) * 1000) / 10
      : 0;

  return {
    grossTotalCents,
    netTotalCents,
    grossTransferCount: grossFlows.length,
    netTransferCount: netTransfers.length,
    liquiditySavedPct,
    netPositions,
    netTransfers,
  };
}

export type CardTier =
  | "regulated_debit"
  | "standard_credit"
  | "premium_rewards"
  | "corporate";

export type PaymentChannel = "card_present" | "card_not_present";
export type PricingModel = "interchange_plus" | "blended_flat";

export interface FeeInput {
  amountCents: number;
  cardTier: CardTier;
  channel: PaymentChannel;
  pricingModel: PricingModel;
}

export interface FeeBreakdown {
  amountCents: number;
  interchangeCents: number;
  schemeFeeCents: number;
  acquirerMarkupCents: number;
  totalMdrCents: number;
  merchantNetCents: number;
  effectiveRatePct: number;
  interchangeRuleLabel: string;
  isSmallTicketTrap: boolean;
}

const INTERCHANGE_SCHEDULE: Record<
  CardTier,
  Record<PaymentChannel, { bps: number; fixedCents: number; label: string }>
> = {
  regulated_debit: {
    card_present: { bps: 5, fixedCents: 22, label: "0.05% + $0.22 (Durbin Cap)" },
    card_not_present: { bps: 5, fixedCents: 22, label: "0.05% + $0.22 (Durbin Cap)" },
  },
  standard_credit: {
    card_present: { bps: 151, fixedCents: 10, label: "1.51% + $0.10 (CP Standard)" },
    card_not_present: { bps: 180, fixedCents: 10, label: "1.80% + $0.10 (CNP Standard)" },
  },
  premium_rewards: {
    card_present: { bps: 210, fixedCents: 10, label: "2.10% + $0.10 (CP Rewards)" },
    card_not_present: { bps: 240, fixedCents: 10, label: "2.40% + $0.10 (CNP Rewards)" },
  },
  corporate: {
    card_present: { bps: 250, fixedCents: 10, label: "2.50% + $0.10 (CP Corporate)" },
    card_not_present: { bps: 270, fixedCents: 10, label: "2.70% + $0.10 (CNP Corporate)" },
  },
};

export function calculatePaymentFees(input: FeeInput): FeeBreakdown {
  const amountCents = Math.max(100, Math.round(input.amountCents));
  const rule = INTERCHANGE_SCHEDULE[input.cardTier][input.channel];

  const rawInterchange = Math.round((amountCents * rule.bps) / 10000) + rule.fixedCents;
  const rawScheme = Math.round((amountCents * 14) / 10000) + 2; // 0.14% + $0.02 switch

  let totalMdrCents: number;
  let interchangeCents = Math.min(amountCents, rawInterchange);
  let schemeFeeCents = Math.min(amountCents - interchangeCents, rawScheme);
  let acquirerMarkupCents: number;

  if (input.pricingModel === "blended_flat") {
    // Classic blended pricing: 2.90% + $0.30
    totalMdrCents = Math.min(amountCents, Math.round((amountCents * 290) / 10000) + 30);
    // If interchange + scheme exceeds blended rate on a rare corporate edge case, clamp cleanly
    if (interchangeCents + schemeFeeCents > totalMdrCents) {
      interchangeCents = Math.min(interchangeCents, totalMdrCents);
      schemeFeeCents = Math.max(0, totalMdrCents - interchangeCents);
    }
    acquirerMarkupCents = totalMdrCents - interchangeCents - schemeFeeCents;
  } else {
    // Interchange++: + 0.25% + $0.10 acquirer markup
    acquirerMarkupCents = Math.round((amountCents * 25) / 10000) + 10;
    totalMdrCents = interchangeCents + schemeFeeCents + acquirerMarkupCents;
    if (totalMdrCents > amountCents) {
      totalMdrCents = amountCents;
      acquirerMarkupCents = Math.max(0, totalMdrCents - interchangeCents - schemeFeeCents);
    }
  }

  const merchantNetCents = amountCents - totalMdrCents;
  const effectiveRatePct = Math.round((totalMdrCents / amountCents) * 10000) / 100;

  return {
    amountCents,
    interchangeCents,
    schemeFeeCents,
    acquirerMarkupCents,
    totalMdrCents,
    merchantNetCents,
    effectiveRatePct,
    interchangeRuleLabel: rule.label,
    isSmallTicketTrap: amountCents <= 500 && effectiveRatePct >= 8,
  };
}

export interface LedgerEntry {
  stage: "T+1 Clearing" | "T+2 Settlement";
  account: string;
  debitCents: number;
  creditCents: number;
  memo: string;
}

export interface SettlementLedgerResult {
  entries: LedgerEntry[];
  totalDebitsCents: number;
  totalCreditsCents: number;
  balanced: boolean;
}

export function buildSettlementLedger(
  fees: FeeBreakdown
): SettlementLedgerResult {
  const entries: LedgerEntry[] = [
    {
      stage: "T+1 Clearing",
      account: "Cardholder Statement Receivable (Issuer)",
      debitCents: fees.amountCents,
      creditCents: 0,
      memo: "Issuer posts settled purchase to cardholder account",
    },
    {
      stage: "T+1 Clearing",
      account: "Issuer Interchange Revenue",
      debitCents: 0,
      creditCents: fees.interchangeCents,
      memo: "Issuer retains interchange fee",
    },
    {
      stage: "T+1 Clearing",
      account: "Network Scheme Fee Revenue",
      debitCents: 0,
      creditCents: fees.schemeFeeCents,
      memo: "Card network collects assessment & switch fee",
    },
    {
      stage: "T+1 Clearing",
      account: "Acquirer Settlement Receivable",
      debitCents: 0,
      creditCents: fees.amountCents - fees.interchangeCents - fees.schemeFeeCents,
      memo: "Net interbank wire owed by Issuer to Acquirer via RTGS",
    },
    {
      stage: "T+2 Settlement",
      account: "Acquirer Settlement Receivable",
      debitCents: fees.amountCents - fees.interchangeCents - fees.schemeFeeCents,
      creditCents: 0,
      memo: "Acquirer distributes cleared funds to merchant",
    },
    {
      stage: "T+2 Settlement",
      account: "Acquirer Processing Markup Revenue",
      debitCents: 0,
      creditCents: fees.acquirerMarkupCents,
      memo: "Acquirer retains processor spread",
    },
    {
      stage: "T+2 Settlement",
      account: "Merchant Operating Bank Account",
      debitCents: 0,
      creditCents: fees.merchantNetCents,
      memo: "Final net payout deposited to merchant",
    },
  ];

  const totalDebitsCents = entries.reduce((sum, e) => sum + e.debitCents, 0);
  const totalCreditsCents = entries.reduce((sum, e) => sum + e.creditCents, 0);

  return {
    entries,
    totalDebitsCents,
    totalCreditsCents,
    balanced: totalDebitsCents === totalCreditsCents,
  };
}

export type PaymentExceptionType = "void" | "refund" | "chargeback";

export interface PaymentExceptionInput {
  type: PaymentExceptionType;
  amountCents: number;
  mdrCents: number;
  threeDsAuthenticated: boolean;
  disputeFeeCents?: number;
}

export interface PaymentExceptionResult {
  type: PaymentExceptionType;
  title: string;
  liabilityOwner: "none" | "merchant" | "issuer";
  cardholderDeltaCents: number;
  merchantNetLossCents: number;
  issuerNetLossCents: number;
  summary: string;
  timeline: string[];
}

export function simulatePaymentException(
  input: PaymentExceptionInput
): PaymentExceptionResult {
  const disputeFee = input.disputeFeeCents ?? 2000; // $20 standard chargeback fee

  if (input.type === "void") {
    return {
      type: "void",
      title: "Pre-Capture Authorization Void",
      liabilityOwner: "none",
      cardholderDeltaCents: 0,
      merchantNetLossCents: 0,
      issuerNetLossCents: 0,
      summary:
        "Cancelled before end-of-day batch capture. The authorization hold drops off and no settlement wire or MDR fee is charged.",
      timeline: [
        "T+0:00 — Original authorization approved (hold placed, $0 settled).",
        "T+0:15 — Merchant sends MTI 0400 Reversal / Void message.",
        "T+0:16 — Issuer releases authorization hold; zero fees incurred.",
      ],
    };
  }

  if (input.type === "refund") {
    return {
      type: "refund",
      title: "Post-Settlement Merchant Refund",
      liabilityOwner: "merchant",
      cardholderDeltaCents: input.amountCents,
      merchantNetLossCents: input.mdrCents,
      issuerNetLossCents: 0,
      summary: `Cardholder receives ${formatCents(input.amountCents)} back, but most processors do not return the original ${formatCents(input.mdrCents)} MDR processing fee.`,
      timeline: [
        "T+0 — Sale settled; merchant received Gross minus MDR.",
        `T+3 — Merchant initiates refund of ${formatCents(input.amountCents)} back to cardholder.`,
        `T+5 — Cardholder credited ${formatCents(input.amountCents)}; merchant absorbs ${formatCents(input.mdrCents)} unreturned fee.`,
      ],
    };
  }

  if (input.threeDsAuthenticated) {
    return {
      type: "chargeback",
      title: "Fraud Chargeback WITH 3DS2 Liability Shift",
      liabilityOwner: "issuer",
      cardholderDeltaCents: input.amountCents,
      merchantNetLossCents: 0,
      issuerNetLossCents: input.amountCents,
      summary:
        "Because 3D Secure 2 (3DS2) cryptographically authenticated the cardholder during checkout, fraud liability shifts from the Merchant to the Issuer.",
      timeline: [
        "T+0 — Checkout completed with 3DS2 challenge/frictionless ECI cryptogram.",
        "T+14 — Cardholder reports unauthorized fraud (Reason Code 10.4).",
        `T+16 — Network enforces 3DS2 Liability Shift: Merchant keeps payout; Issuer absorbs ${formatCents(input.amountCents)} loss.`,
      ],
    };
  }

  const merchantLoss = input.amountCents + input.mdrCents + disputeFee;
  return {
    type: "chargeback",
    title: "Fraud Chargeback WITHOUT 3DS2 (Merchant Liable)",
    liabilityOwner: "merchant",
    cardholderDeltaCents: input.amountCents,
    merchantNetLossCents: merchantLoss,
    issuerNetLossCents: 0,
    summary: `Without 3DS2 liability shift on a card-not-present sale, the merchant loses the ${formatCents(input.amountCents)} sale, the ${formatCents(input.mdrCents)} MDR fee, and a ${formatCents(disputeFee)} dispute fee.`,
    timeline: [
      "T+0 — Online CNP sale settled without 3DS2 authentication.",
      "T+14 — Cardholder files fraud dispute (Reason Code 10.4) with Issuer.",
      `T+16 — Acquirer debits ${formatCents(input.amountCents)} + ${formatCents(disputeFee)} dispute fee from Merchant account.`,
    ],
  };
}
