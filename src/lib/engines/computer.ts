export interface ByteAnalysis {
  bits: number[];
  unsigned: number;
  signedTwosComplement: number;
  hex: string;
  binary: string;
  ascii: string;
  activePowers: { bitIndex: number; weight: number }[];
}

export function analyzeByte(inputBits: number[]): ByteAnalysis {
  const bits = Array.from({ length: 8 }, (_, idx) => (inputBits[idx] ? 1 : 0));
  let unsigned = 0;
  const activePowers: { bitIndex: number; weight: number }[] = [];

  for (let i = 0; i < 8; i += 1) {
    const bitPosition = 7 - i;
    const weight = 1 << bitPosition;
    if (bits[i] === 1) {
      unsigned += weight;
      activePowers.push({ bitIndex: bitPosition, weight });
    }
  }

  const signedTwosComplement = unsigned >= 128 ? unsigned - 256 : unsigned;
  const hex = `0x${unsigned.toString(16).toUpperCase().padStart(2, "0")}`;
  const binary = bits.join("");
  const ascii =
    unsigned >= 32 && unsigned <= 126
      ? `'${String.fromCharCode(unsigned)}'`
      : unsigned === 10
        ? "LF (\\n)"
        : unsigned === 0
          ? "NUL"
          : "Control / Non-ASCII";

  return {
    bits,
    unsigned,
    signedTwosComplement,
    hex,
    binary,
    ascii,
    activePowers,
  };
}

export function numberToBits(value: number, width = 8): number[] {
  const masked = value & ((1 << width) - 1);
  return Array.from({ length: width }, (_, idx) => (masked >> (width - 1 - idx)) & 1);
}

export type GateType = "AND" | "OR" | "NOT" | "NAND" | "XOR";

export function evaluateGate(gate: GateType, a: 0 | 1, b: 0 | 1): 0 | 1 {
  switch (gate) {
    case "AND":
      return (a & b) as 0 | 1;
    case "OR":
      return (a | b) as 0 | 1;
    case "NOT":
      return (a === 1 ? 0 : 1) as 0 | 1;
    case "NAND":
      return ((a & b) === 1 ? 0 : 1) as 0 | 1;
    case "XOR":
      return (a ^ b) as 0 | 1;
  }
}

export interface TruthTableRow {
  a: 0 | 1;
  b: 0 | 1;
  out: 0 | 1;
}

export function getTruthTable(gate: GateType): TruthTableRow[] {
  if (gate === "NOT") {
    return [
      { a: 0, b: 0, out: evaluateGate("NOT", 0, 0) },
      { a: 1, b: 0, out: evaluateGate("NOT", 1, 0) },
    ];
  }
  const pairs: [0 | 1, 0 | 1][] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  return pairs.map(([a, b]) => ({ a, b, out: evaluateGate(gate, a, b) }));
}

export interface NandXorState {
  n1: 0 | 1;
  n2: 0 | 1;
  n3: 0 | 1;
  out: 0 | 1;
}

export function evaluateXorFromNands(a: 0 | 1, b: 0 | 1): NandXorState {
  const nand = (x: 0 | 1, y: 0 | 1): 0 | 1 => ((x & y) === 1 ? 0 : 1);
  const n1 = nand(a, b);
  const n2 = nand(a, n1);
  const n3 = nand(b, n1);
  const out = nand(n2, n3);
  return { n1, n2, n3, out };
}

export interface FullAdderResult {
  bitIndex: number;
  a: 0 | 1;
  b: 0 | 1;
  cin: 0 | 1;
  xor1: 0 | 1;
  and1: 0 | 1;
  and2: 0 | 1;
  sum: 0 | 1;
  cout: 0 | 1;
}

export function fullAdder(
  a: 0 | 1,
  b: 0 | 1,
  cin: 0 | 1,
  bitIndex = 0
): FullAdderResult {
  const xor1 = (a ^ b) as 0 | 1;
  const sum = (xor1 ^ cin) as 0 | 1;
  const and1 = (a & b) as 0 | 1;
  const and2 = (xor1 & cin) as 0 | 1;
  const cout = (and1 | and2) as 0 | 1;
  return { bitIndex, a, b, cin, xor1, and1, and2, sum, cout };
}

export interface RippleCarry4Result {
  aVal: number;
  bVal: number;
  stages: FullAdderResult[];
  sum4: number;
  carryOut: 0 | 1;
  exactTotal: number;
  overflow: boolean;
}

export function rippleCarryAdd4(aVal: number, bVal: number): RippleCarry4Result {
  const aClamped = Math.max(0, Math.min(15, Math.floor(aVal)));
  const bClamped = Math.max(0, Math.min(15, Math.floor(bVal)));
  const stages: FullAdderResult[] = [];
  let carry: 0 | 1 = 0;
  let sum4 = 0;

  for (let bit = 0; bit < 4; bit += 1) {
    const aBit = ((aClamped >> bit) & 1) as 0 | 1;
    const bBit = ((bClamped >> bit) & 1) as 0 | 1;
    const stage = fullAdder(aBit, bBit, carry, bit);
    stages.push(stage);
    sum4 |= stage.sum << bit;
    carry = stage.cout;
  }

  return {
    aVal: aClamped,
    bVal: bClamped,
    stages,
    sum4,
    carryOut: carry,
    exactTotal: sum4 + (carry === 1 ? 16 : 0),
    overflow: carry === 1,
  };
}

export type AluOp = "ADD" | "SUB" | "AND" | "XOR" | "SHL";

export interface CpuFlags {
  Z: boolean;
  C: boolean;
  N: boolean;
}

export interface AluResult {
  result: number;
  flags: CpuFlags;
  expression: string;
}

export function executeAlu(op: AluOp, aRaw: number, bRaw: number): AluResult {
  const a = aRaw & 0xff;
  const b = bRaw & 0xff;
  let raw = 0;
  let carry = false;
  let expression = "";

  switch (op) {
    case "ADD":
      raw = a + b;
      carry = raw > 0xff;
      expression = `${a} + ${b} = ${raw & 0xff}${carry ? " (Carry=1)" : ""}`;
      break;
    case "SUB":
      raw = a - b;
      carry = a < b;
      expression = `${a} - ${b} = ${raw & 0xff}${carry ? " (Borrow=1)" : ""}`;
      break;
    case "AND":
      raw = a & b;
      expression = `${a} & ${b} = ${raw}`;
      break;
    case "XOR":
      raw = a ^ b;
      expression = `${a} ^ ${b} = ${raw}`;
      break;
    case "SHL":
      raw = a << 1;
      carry = (a & 0x80) !== 0;
      expression = `${a} << 1 = ${raw & 0xff}${carry ? " (MSB shifted to Carry)" : ""}`;
      break;
  }

  const result = raw & 0xff;
  return {
    result,
    flags: {
      Z: result === 0,
      C: carry,
      N: (result & 0x80) !== 0,
    },
    expression,
  };
}

export type CpuOpcode =
  | "LOADI"
  | "LOAD"
  | "STORE"
  | "ADD"
  | "SUB"
  | "MOV"
  | "JNZ"
  | "HALT";

export interface CpuInstruction {
  op: CpuOpcode;
  rd: number;
  arg: number;
  asm: string;
  hex: string;
  comment: string;
}

export type CpuPhase = "FETCH" | "DECODE" | "EXECUTE" | "WRITEBACK" | "HALTED";

export interface CpuPreset {
  id: "sum_to_n" | "fibonacci" | "multiply";
  name: string;
  description: string;
  initialMemory: number[];
  program: CpuInstruction[];
}

const OPCODE_NUM: Record<CpuOpcode, number> = {
  LOADI: 0x1,
  LOAD: 0x2,
  STORE: 0x3,
  ADD: 0x4,
  SUB: 0x5,
  MOV: 0x6,
  JNZ: 0x7,
  HALT: 0xf,
};

function makeInst(op: CpuOpcode, rd: number, arg: number, comment: string): CpuInstruction {
  const code = ((OPCODE_NUM[op] & 0xf) << 12) | ((rd & 0x3) << 8) | (arg & 0xff);
  const hex = `0x${code.toString(16).toUpperCase().padStart(4, "0")}`;
  let asm = "";
  switch (op) {
    case "LOADI":
      asm = `LOADI R${rd}, #${arg}`;
      break;
    case "LOAD":
      asm = `LOAD R${rd}, [0x${arg.toString(16).toUpperCase().padStart(2, "0")}]`;
      break;
    case "STORE":
      asm = `STORE R${rd}, [0x${arg.toString(16).toUpperCase().padStart(2, "0")}]`;
      break;
    case "ADD":
      asm = `ADD R${rd}, R${arg}`;
      break;
    case "SUB":
      asm = `SUB R${rd}, R${arg}`;
      break;
    case "MOV":
      asm = `MOV R${rd}, R${arg}`;
      break;
    case "JNZ":
      asm = `JNZ R${rd}, @${arg}`;
      break;
    case "HALT":
      asm = "HALT";
      break;
  }
  return { op, rd, arg, asm, hex, comment };
}

export const CPU_PRESETS: Record<CpuPreset["id"], CpuPreset> = {
  sum_to_n: {
    id: "sum_to_n",
    name: "Sum 1 to 5",
    description: "Loops from N=5 down to 1, accumulating 1+2+3+4+5 = 15 into RAM[0x0F].",
    initialMemory: Array(16).fill(0),
    program: [
      makeInst("LOADI", 0, 0, "R0 (sum) = 0"),
      makeInst("LOADI", 1, 5, "R1 (counter N) = 5"),
      makeInst("LOADI", 2, 1, "R2 (step) = 1"),
      makeInst("ADD", 0, 1, "R0 = R0 + R1"),
      makeInst("SUB", 1, 2, "R1 = R1 - 1"),
      makeInst("JNZ", 1, 3, "If R1 != 0, jump to instruction 3"),
      makeInst("STORE", 0, 0x0f, "Store final sum (15) into RAM[0x0F]"),
      makeInst("HALT", 0, 0, "Stop execution"),
    ],
  },
  fibonacci: {
    id: "fibonacci",
    name: "Fibonacci Sequence",
    description: "Generates Fibonacci numbers 1, 1, 2, 3, 5, 8 and writes them into RAM[0x00..0x05].",
    initialMemory: Array(16).fill(0),
    program: [
      makeInst("LOADI", 0, 1, "R0 (prev) = 1"),
      makeInst("LOADI", 1, 1, "R1 (curr) = 1"),
      makeInst("STORE", 0, 0x00, "RAM[0x00] = 1"),
      makeInst("STORE", 1, 0x01, "RAM[0x01] = 1"),
      makeInst("MOV", 2, 0, "R2 = R0"),
      makeInst("ADD", 2, 1, "R2 = R0 + R1 (2)"),
      makeInst("STORE", 2, 0x02, "RAM[0x02] = 2"),
      makeInst("MOV", 0, 1, "Shift prev = curr"),
      makeInst("MOV", 1, 2, "Shift curr = next"),
      makeInst("MOV", 2, 0, "R2 = R0"),
      makeInst("ADD", 2, 1, "R2 = R0 + R1 (3)"),
      makeInst("STORE", 2, 0x03, "RAM[0x03] = 3"),
      makeInst("MOV", 0, 1, "Shift prev = curr"),
      makeInst("MOV", 1, 2, "Shift curr = next"),
      makeInst("MOV", 2, 0, "R2 = R0"),
      makeInst("ADD", 2, 1, "R2 = R0 + R1 (5)"),
      makeInst("STORE", 2, 0x04, "RAM[0x04] = 5"),
      makeInst("MOV", 0, 1, "Shift prev = curr"),
      makeInst("MOV", 1, 2, "Shift curr = next"),
      makeInst("MOV", 2, 0, "R2 = R0"),
      makeInst("ADD", 2, 1, "R2 = R0 + R1 (8)"),
      makeInst("STORE", 2, 0x05, "RAM[0x05] = 8"),
      makeInst("HALT", 0, 0, "Stop execution"),
    ],
  },
  multiply: {
    id: "multiply",
    name: "Multiply 6 x 4",
    description: "Computes 6 * 4 = 24 via repeated addition (no hardware MUL unit) into RAM[0x0F].",
    initialMemory: Array(16).fill(0),
    program: [
      makeInst("LOADI", 0, 0, "R0 (product) = 0"),
      makeInst("LOADI", 1, 6, "R1 (multiplicand) = 6"),
      makeInst("LOADI", 2, 4, "R2 (multiplier) = 4"),
      makeInst("LOADI", 3, 1, "R3 (step) = 1"),
      makeInst("ADD", 0, 1, "R0 = R0 + 6"),
      makeInst("SUB", 2, 3, "R2 = R2 - 1"),
      makeInst("JNZ", 2, 4, "If R2 != 0, jump to instruction 4"),
      makeInst("STORE", 0, 0x0f, "Store product (24) into RAM[0x0F]"),
      makeInst("HALT", 0, 0, "Stop execution"),
    ],
  },
};

export interface CpuState {
  presetId: CpuPreset["id"];
  program: CpuInstruction[];
  pc: number;
  ir: CpuInstruction | null;
  registers: [number, number, number, number];
  memory: number[];
  flags: CpuFlags;
  phase: CpuPhase;
  cycleCount: number;
  aluTemp: number;
  nextPc: number;
  activePath: "pc-imem" | "imem-cu" | "reg-alu" | "alu-reg" | "reg-ram" | "idle";
  lastExplanation: string;
}

export function createCpuState(presetId: CpuPreset["id"]): CpuState {
  const preset = CPU_PRESETS[presetId];
  return {
    presetId,
    program: preset.program,
    pc: 0,
    ir: null,
    registers: [0, 0, 0, 0],
    memory: [...preset.initialMemory],
    flags: { Z: false, C: false, N: false },
    phase: "FETCH",
    cycleCount: 0,
    aluTemp: 0,
    nextPc: 0,
    activePath: "idle",
    lastExplanation: "Ready. Pulse FETCH to load the first instruction from Program Memory.",
  };
}

export function stepCpuSubCycle(prev: CpuState): CpuState {
  if (prev.phase === "HALTED") {
    return prev;
  }

  const state: CpuState = {
    ...prev,
    registers: [...prev.registers] as [number, number, number, number],
    memory: [...prev.memory],
    flags: { ...prev.flags },
  };

  if (state.phase === "FETCH") {
    const inst = state.program[state.pc] ?? makeInst("HALT", 0, 0, "End of program");
    state.ir = inst;
    state.nextPc = state.pc + 1;
    state.phase = "DECODE";
    state.activePath = "pc-imem";
    state.lastExplanation = `FETCH: Read instruction ${inst.hex} (${inst.asm}) at PC=${state.pc} into Instruction Register (IR).`;
    return state;
  }

  const inst = state.ir ?? makeInst("HALT", 0, 0, "No instruction");

  if (state.phase === "DECODE") {
    state.phase = "EXECUTE";
    state.activePath = "imem-cu";
    state.lastExplanation = `DECODE: Control Unit decodes opcode ${inst.op} (Rd=R${inst.rd}, arg=${inst.arg}).`;
    return state;
  }

  if (state.phase === "EXECUTE") {
    if (inst.op === "HALT") {
      state.phase = "HALTED";
      state.cycleCount += 1;
      state.activePath = "idle";
      state.lastExplanation = "EXECUTE: HALT encountered. Clock stopped cleanly.";
      return state;
    }

    switch (inst.op) {
      case "LOADI":
        state.aluTemp = inst.arg & 0xff;
        state.activePath = "reg-alu";
        state.lastExplanation = `EXECUTE: Prepare immediate literal #${state.aluTemp} for writeback.`;
        break;
      case "LOAD":
        state.aluTemp = state.memory[inst.arg & 0xf] ?? 0;
        state.activePath = "reg-ram";
        state.lastExplanation = `EXECUTE: Read value ${state.aluTemp} from RAM[0x${inst.arg.toString(16).toUpperCase().padStart(2, "0")}].`;
        break;
      case "STORE":
        state.aluTemp = state.registers[inst.rd];
        state.activePath = "reg-ram";
        state.lastExplanation = `EXECUTE: Stage R${inst.rd} (${state.aluTemp}) to write into RAM[0x${inst.arg.toString(16).toUpperCase().padStart(2, "0")}].`;
        break;
      case "ADD": {
        const alu = executeAlu("ADD", state.registers[inst.rd], state.registers[inst.arg]);
        state.aluTemp = alu.result;
        state.flags = alu.flags;
        state.activePath = "reg-alu";
        state.lastExplanation = `EXECUTE: ALU computes ${alu.expression}.`;
        break;
      }
      case "SUB": {
        const alu = executeAlu("SUB", state.registers[inst.rd], state.registers[inst.arg]);
        state.aluTemp = alu.result;
        state.flags = alu.flags;
        state.activePath = "reg-alu";
        state.lastExplanation = `EXECUTE: ALU computes ${alu.expression}.`;
        break;
      }
      case "MOV":
        state.aluTemp = state.registers[inst.arg];
        state.activePath = "reg-alu";
        state.lastExplanation = `EXECUTE: Copy R${inst.arg} (${state.aluTemp}) across internal bus.`;
        break;
      case "JNZ": {
        const val = state.registers[inst.rd];
        const branchTaken = val !== 0;
        state.nextPc = branchTaken ? inst.arg : state.pc + 1;
        state.activePath = "imem-cu";
        state.lastExplanation = branchTaken
          ? `EXECUTE: R${inst.rd}=${val} != 0 -> Branch TAKEN, setting next PC=${inst.arg}.`
          : `EXECUTE: R${inst.rd}=0 -> Branch NOT taken, advancing PC to ${state.pc + 1}.`;
        break;
      }
    }

    state.phase = "WRITEBACK";
    return state;
  }

  // WRITEBACK phase
  switch (inst.op) {
    case "LOADI":
    case "LOAD":
    case "ADD":
    case "SUB":
    case "MOV":
      state.registers[inst.rd] = state.aluTemp;
      state.activePath = "alu-reg";
      state.lastExplanation = `WRITEBACK: Committed ${state.aluTemp} into R${inst.rd}. Advancing PC to ${state.nextPc}.`;
      break;
    case "STORE":
      state.memory[inst.arg & 0xf] = state.aluTemp;
      state.activePath = "reg-ram";
      state.lastExplanation = `WRITEBACK: Wrote ${state.aluTemp} into RAM[0x${inst.arg.toString(16).toUpperCase().padStart(2, "0")}]. Advancing PC to ${state.nextPc}.`;
      break;
    case "JNZ":
      state.activePath = "pc-imem";
      state.lastExplanation = `WRITEBACK: Updated PC to ${state.nextPc}.`;
      break;
    case "HALT":
      break;
  }

  state.pc = state.nextPc;
  state.cycleCount += 1;
  state.phase = "FETCH";
  return state;
}

export function stepCpuInstruction(prev: CpuState): CpuState {
  let state = prev;
  for (let i = 0; i < 4; i += 1) {
    if (state.phase === "HALTED") break;
    state = stepCpuSubCycle(state);
    if (state.phase === "FETCH" || state.phase === "HALTED") break;
  }
  return state;
}

export function runCpuToHalt(prev: CpuState, maxCycles = 200): CpuState {
  let state = prev;
  let steps = 0;
  while (state.phase !== "HALTED" && steps < maxCycles) {
    state = stepCpuInstruction(state);
    steps += 1;
  }
  return state;
}
