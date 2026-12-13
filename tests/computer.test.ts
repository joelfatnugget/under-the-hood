import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeByte,
  numberToBits,
  evaluateGate,
  evaluateXorFromNands,
  rippleCarryAdd4,
  executeAlu,
  createCpuState,
  runCpuToHalt,
} from "../src/lib/engines/computer.ts";

test("Binary byte analysis handles unsigned, two's complement, hex, and ASCII", () => {
  const letterA = analyzeByte(numberToBits(65, 8));
  assert.equal(letterA.unsigned, 65);
  assert.equal(letterA.signedTwosComplement, 65);
  assert.equal(letterA.hex, "0x41");
  assert.equal(letterA.ascii, "'A'");

  const negOne = analyzeByte([1, 1, 1, 1, 1, 1, 1, 1]);
  assert.equal(negOne.unsigned, 255);
  assert.equal(negOne.signedTwosComplement, -1);
  assert.equal(negOne.hex, "0xFF");

  const minSigned = analyzeByte([1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(minSigned.unsigned, 128);
  assert.equal(minSigned.signedTwosComplement, -128);
});

test("Logic gates and 4-NAND XOR universality match for all 2-bit inputs", () => {
  assert.equal(evaluateGate("AND", 1, 1), 1);
  assert.equal(evaluateGate("AND", 1, 0), 0);
  assert.equal(evaluateGate("OR", 0, 1), 1);
  assert.equal(evaluateGate("NOT", 1, 0), 0);
  assert.equal(evaluateGate("NAND", 1, 1), 0);

  const pairs: [0 | 1, 0 | 1][] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  for (const [a, b] of pairs) {
    assert.equal(evaluateXorFromNands(a, b).out, evaluateGate("XOR", a, b));
  }
});

test("4-bit ripple-carry adder computes exact sum and overflow carry-out", () => {
  const normal = rippleCarryAdd4(5, 3);
  assert.equal(normal.sum4, 8);
  assert.equal(normal.carryOut, 0);
  assert.equal(normal.overflow, false);
  assert.equal(normal.exactTotal, 8);

  const overflow1 = rippleCarryAdd4(15, 1);
  assert.equal(overflow1.sum4, 0);
  assert.equal(overflow1.carryOut, 1);
  assert.equal(overflow1.overflow, true);
  assert.equal(overflow1.exactTotal, 16);

  const overflow2 = rippleCarryAdd4(9, 7);
  assert.equal(overflow2.sum4, 0);
  assert.equal(overflow2.carryOut, 1);
  assert.equal(overflow2.exactTotal, 16);
});

test("ALU sets Zero, Carry, and Negative flags accurately", () => {
  const zeroSub = executeAlu("SUB", 42, 42);
  assert.equal(zeroSub.result, 0);
  assert.equal(zeroSub.flags.Z, true);
  assert.equal(zeroSub.flags.C, false);

  const carryAdd = executeAlu("ADD", 200, 100);
  assert.equal(carryAdd.result, 44);
  assert.equal(carryAdd.flags.C, true);

  const negRes = executeAlu("ADD", 100, 30);
  assert.equal(negRes.result, 130);
  assert.equal(negRes.flags.N, true);
});

test("8-bit CPU executes all three preset programs to HALT with exact RAM outputs", () => {
  const sumFinal = runCpuToHalt(createCpuState("sum_to_n"));
  assert.equal(sumFinal.phase, "HALTED");
  assert.equal(sumFinal.memory[0x0f], 15);

  const fibFinal = runCpuToHalt(createCpuState("fibonacci"));
  assert.equal(fibFinal.phase, "HALTED");
  assert.deepEqual(fibFinal.memory.slice(0, 6), [1, 1, 2, 3, 5, 8]);

  const mulFinal = runCpuToHalt(createCpuState("multiply"));
  assert.equal(mulFinal.phase, "HALTED");
  assert.equal(mulFinal.memory[0x0f], 24);
});
