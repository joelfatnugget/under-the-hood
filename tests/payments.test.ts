import test from "node:test";
import assert from "node:assert/strict";
import {
  simulateAuthorization,
  computeMultilateralNetting,
  SAMPLE_INTERBANK_FLOWS,
  calculatePaymentFees,
  buildSettlementLedger,
  simulatePaymentException,
  type CardTier,
  type PaymentChannel,
  type PricingModel,
} from "../src/lib/engines/payments.ts";

test("ISO 8583 authorization handles approval and all decline reason codes", () => {
  const approved = simulateAuthorization({
    amountCents: 4500,
    availableBalanceCents: 20000,
    cvvValid: true,
    fraudScore: 18,
    cardFrozen: false,
    merchantName: "Roastery Coffee",
    mcc: "5814",
  });
  assert.equal(approved.approved, true);
  assert.equal(approved.responseCode, "00");
  assert.equal(approved.authHoldCents, 4500);
  assert.equal(approved.hops.length, 8);

  const insufficient = simulateAuthorization({
    amountCents: 25000,
    availableBalanceCents: 20000,
    cvvValid: true,
    fraudScore: 12,
    cardFrozen: false,
    merchantName: "Roastery Coffee",
    mcc: "5814",
  });
  assert.equal(insufficient.approved, false);
  assert.equal(insufficient.responseCode, "51");
  assert.equal(insufficient.authHoldCents, 0);

  const fraud = simulateAuthorization({
    amountCents: 4500,
    availableBalanceCents: 20000,
    cvvValid: true,
    fraudScore: 88,
    cardFrozen: false,
    merchantName: "Roastery Coffee",
    mcc: "5814",
  });
  assert.equal(fraud.responseCode, "59");

  const frozen = simulateAuthorization({
    amountCents: 4500,
    availableBalanceCents: 20000,
    cvvValid: true,
    fraudScore: 5,
    cardFrozen: true,
    merchantName: "Roastery Coffee",
    mcc: "5814",
  });
  assert.equal(frozen.responseCode, "62");

  const badCvv = simulateAuthorization({
    amountCents: 4500,
    availableBalanceCents: 20000,
    cvvValid: false,
    fraudScore: 5,
    cardFrozen: false,
    merchantName: "Roastery Coffee",
    mcc: "5814",
  });
  assert.equal(badCvv.responseCode, "05");
});

test("Multilateral netting is zero-sum and drastically reduces wire volume", () => {
  const net = computeMultilateralNetting(SAMPLE_INTERBANK_FLOWS);
  const sumPositions = Object.values(net.netPositions).reduce((a, b) => a + b, 0);
  assert.equal(sumPositions, 0);
  assert.ok(net.netTotalCents < net.grossTotalCents);
  assert.ok(net.netTransferCount < net.grossTransferCount);
  assert.ok(net.liquiditySavedPct > 70);
});

test("Fee calculator preserves exact integer-cent conservation across all tiers and channels", () => {
  const tiers: CardTier[] = [
    "regulated_debit",
    "standard_credit",
    "premium_rewards",
    "corporate",
  ];
  const channels: PaymentChannel[] = ["card_present", "card_not_present"];
  const models: PricingModel[] = ["interchange_plus", "blended_flat"];
  const amounts = [200, 500, 2500, 10000, 150000];

  for (const cardTier of tiers) {
    for (const channel of channels) {
      for (const pricingModel of models) {
        for (const amountCents of amounts) {
          const fees = calculatePaymentFees({
            amountCents,
            cardTier,
            channel,
            pricingModel,
          });
          assert.equal(
            fees.interchangeCents + fees.schemeFeeCents + fees.acquirerMarkupCents,
            fees.totalMdrCents
          );
          assert.equal(fees.totalMdrCents + fees.merchantNetCents, amountCents);
          const ledger = buildSettlementLedger(fees);
          assert.equal(ledger.balanced, true);
          assert.equal(ledger.totalDebitsCents, ledger.totalCreditsCents);
        }
      }
    }
  }

  // Verify the small-ticket fixed-fee trap on a $2.00 blended flat sale: 2.9% + $0.30 = $0.36 (18%)
  const smallTicket = calculatePaymentFees({
    amountCents: 200,
    cardTier: "standard_credit",
    channel: "card_not_present",
    pricingModel: "blended_flat",
  });
  assert.equal(smallTicket.totalMdrCents, 36);
  assert.equal(smallTicket.effectiveRatePct, 18);
  assert.equal(smallTicket.isSmallTicketTrap, true);
});

test("Exceptions simulator accurately models Void, Refund, and Chargeback 3DS2 liability shift", () => {
  const voidRes = simulatePaymentException({
    type: "void",
    amountCents: 10000,
    mdrCents: 320,
    threeDsAuthenticated: false,
  });
  assert.equal(voidRes.merchantNetLossCents, 0);

  const refundRes = simulatePaymentException({
    type: "refund",
    amountCents: 10000,
    mdrCents: 320,
    threeDsAuthenticated: false,
  });
  assert.equal(refundRes.merchantNetLossCents, 320);

  const cbNo3ds = simulatePaymentException({
    type: "chargeback",
    amountCents: 10000,
    mdrCents: 320,
    threeDsAuthenticated: false,
    disputeFeeCents: 2000,
  });
  assert.equal(cbNo3ds.liabilityOwner, "merchant");
  assert.equal(cbNo3ds.merchantNetLossCents, 12320);

  const cbWith3ds = simulatePaymentException({
    type: "chargeback",
    amountCents: 10000,
    mdrCents: 320,
    threeDsAuthenticated: true,
    disputeFeeCents: 2000,
  });
  assert.equal(cbWith3ds.liabilityOwner, "issuer");
  assert.equal(cbWith3ds.merchantNetLossCents, 0);
  assert.equal(cbWith3ds.issuerNetLossCents, 10000);
});
