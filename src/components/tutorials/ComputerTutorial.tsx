"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Cpu,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  StepForward,
  Zap,
} from "lucide-react";
import {
  analyzeByte,
  CPU_PRESETS,
  createCpuState,
  evaluateGate,
  evaluateXorFromNands,
  executeAlu,
  getTruthTable,
  numberToBits,
  rippleCarryAdd4,
  stepCpuInstruction,
  stepCpuSubCycle,
  type AluOp,
  type CpuPreset,
  type GateType,
} from "@/lib/engines/computer";
import { TUTORIAL_BY_ID } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface ComputerTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
}

const GATES: GateType[] = ["AND", "OR", "NOT", "NAND", "XOR"];
const ALU_OPS: AluOp[] = ["ADD", "SUB", "AND", "XOR", "SHL"];

export function ComputerTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
}: ComputerTutorialProps) {
  const tutorial = TUTORIAL_BY_ID.computer;

  // Step 1: 8-bit Binary Switchboard
  const [bits, setBits] = useState<number[]>([0, 1, 0, 0, 0, 0, 0, 1]); // 65 ('A')

  // Step 2: Logic Gates & NAND Universality
  const [gate, setGate] = useState<GateType>("XOR");
  const [gateA, setGateA] = useState<0 | 1>(1);
  const [gateB, setGateB] = useState<0 | 1>(0);
  const [showNandXor, setShowNandXor] = useState(false);

  // Step 3: 4-Bit Ripple-Carry Adder
  const [adderA, setAdderA] = useState(5);
  const [adderB, setAdderB] = useState(6);
  const [selectedBit, setSelectedBit] = useState(0);

  // Step 4: Registers, ALU & RAM
  const [aluRegs, setAluRegs] = useState<[number, number, number, number]>([12, 12, 5, 250]);
  const [aluOp, setAluOp] = useState<AluOp>("ADD");
  const [aluSrcA, setAluSrcA] = useState(0);
  const [aluSrcB, setAluSrcB] = useState(1);
  const [aluDest, setAluDest] = useState(2);
  const [aluFlags, setAluFlags] = useState({ Z: false, C: false, N: false });
  const [aluLog, setAluLog] = useState("Select operands and click Pulse Clock to execute.");
  const [aluRam, setAluRam] = useState<number[]>(() =>
    Array.from({ length: 16 }, (_, i) => (i < 4 ? (i + 1) * 10 : 0))
  );

  // Step 5: Fetch-Decode-Execute CPU Simulator
  const [cpuPreset, setCpuPreset] = useState<CpuPreset["id"]>("sum_to_n");
  const [cpuState, setCpuState] = useState(() => createCpuState("sum_to_n"));
  const [cpuRunning, setCpuRunning] = useState(false);
  const [cpuHz, setCpuHz] = useState(3);

  // Derived computations
  const byteInfo = useMemo(() => analyzeByte(bits), [bits]);
  const gateOut = useMemo(() => evaluateGate(gate, gateA, gateB), [gate, gateA, gateB]);
  const truthTable = useMemo(() => getTruthTable(gate), [gate]);
  const nandXor = useMemo(() => evaluateXorFromNands(gateA, gateB), [gateA, gateB]);
  const ripple = useMemo(() => rippleCarryAdd4(adderA, adderB), [adderA, adderB]);
  const inspectedStage = ripple.stages[selectedBit];

  // CPU autoplay interval
  useEffect(() => {
    if (!cpuRunning || cpuState.phase === "HALTED") return;
    const ms = Math.round(1000 / cpuHz);
    const timer = window.setTimeout(() => {
      setCpuState((prev) => {
        const next = stepCpuSubCycle(prev);
        if (next.phase === "HALTED") {
          setCpuRunning(false);
        }
        return next;
      });
    }, ms);
    return () => window.clearTimeout(timer);
  }, [cpuRunning, cpuState, cpuHz]);

  // Challenge auto-completion trackers
  useEffect(() => {
    if (byteInfo.signedTwosComplement < 0) onCompleteStep("computer-1");
  }, [byteInfo.signedTwosComplement, onCompleteStep]);

  useEffect(() => {
    if (showNandXor && gateA === 1 && gateB === 1) onCompleteStep("computer-2");
  }, [showNandXor, gateA, gateB, onCompleteStep]);

  useEffect(() => {
    if (ripple.overflow) onCompleteStep("computer-3");
  }, [ripple.overflow, onCompleteStep]);

  useEffect(() => {
    if (aluFlags.Z || aluFlags.C) onCompleteStep("computer-4");
  }, [aluFlags.Z, aluFlags.C, onCompleteStep]);

  useEffect(() => {
    if (cpuState.phase === "HALTED") onCompleteStep("computer-5");
  }, [cpuState.phase, onCompleteStep]);

  const pulseAluClock = () => {
    const res = executeAlu(aluOp, aluRegs[aluSrcA], aluRegs[aluSrcB]);
    setAluRegs((prev) => {
      const next = [...prev] as [number, number, number, number];
      next[aluDest] = res.result;
      return next;
    });
    setAluFlags(res.flags);
    setAluLog(`R${aluDest} <- ${res.expression}`);
  };

  const selectCpuPreset = (id: CpuPreset["id"]) => {
    setCpuRunning(false);
    setCpuPreset(id);
    setCpuState(createCpuState(id));
  };

  const guide: StepGuideContent = useMemo(() => {
    if (activeStep === 0) {
      const expansion =
        byteInfo.activePowers.length > 0
          ? byteInfo.activePowers.map((p) => `2^${p.bitIndex} (${p.weight})`).join(" + ")
          : "0";
      return {
        summary:
          "Inside a processor, there are only two reliable voltage states: LOW (0) and HIGH (1). By assigning powers of two to wire positions, a single 8-bit byte represents unsigned integers (0..255), signed Two's Complement integers (-128..127), hex bytes, or ASCII text.",
        challengePrompt:
          "Flip the Most Significant Bit (bit 7, weight 128) to 1 to create a negative number in Two's Complement.",
        challengeDone: completedStepIds.has("computer-1"),
        mathContent: (
          <CodeMathPanel
            title="Positional Binary Expansion"
            content={`Unsigned = ${expansion}\n         = ${byteInfo.unsigned}\n\nTwo's Complement (MSB weight = -128):\nSigned   = ${byteInfo.bits[0] === 1 ? `${byteInfo.unsigned} - 256 = ` : ""}${byteInfo.signedTwosComplement}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Multi-Format Byte View"
            content={`BIN   : 0b${byteInfo.binary}\nHEX   : ${byteInfo.hex}\nUINT8 : ${byteInfo.unsigned}\nINT8  : ${byteInfo.signedTwosComplement}\nASCII : ${byteInfo.ascii}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Two&apos;s Complement is clever because the exact same binary addition circuit works for both positive and negative numbers without needing a separate subtraction circuit.
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      return {
        summary:
          "Transistors act as microscopic voltage-controlled switches. Combining just a few transistors creates Boolean logic gates (AND, OR, NOT, NAND, XOR). Remarkably, NAND is functionally complete: an entire modern CPU can be built exclusively from NAND gates.",
        challengePrompt:
          "Enable 'Build XOR from 4 NAND Gates' and set inputs A=1 and B=1 to verify that 4 NANDs output 0.",
        challengeDone: completedStepIds.has("computer-2"),
        mathContent: (
          <CodeMathPanel
            title="Boolean Algebra Expression"
            content={
              showNandXor
                ? `N1 = NAND(A, B)  = NAND(${gateA}, ${gateB}) = ${nandXor.n1}\nN2 = NAND(A, N1) = NAND(${gateA}, ${nandXor.n1}) = ${nandXor.n2}\nN3 = NAND(B, N1) = NAND(${gateB}, ${nandXor.n1}) = ${nandXor.n3}\nOUT = NAND(N2, N3) = ${nandXor.out}  (equals A XOR B)`
                : `Gate: ${gate}\nInput A = ${gateA}${gate === "NOT" ? "" : `, Input B = ${gateB}`}\nOutput  = ${gateOut}`
            }
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Bitwise Operator Equivalent"
            content={`const AND  = a & b;       // ${gateA & gateB}\nconst OR   = a | b;       // ${gateA | gateB}\nconst XOR  = a ^ b;       // ${gateA ^ gateB}\nconst NAND = ~(a & b)&1;  // ${~(gateA & gateB) & 1}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Because <span className="font-mono text-[var(--ink)]">NAND</span> requires only 4 MOSFET transistors in CMOS silicon (fewer than AND or OR), chip designers optimize heavily around NAND/NOR topologies.
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      return {
        summary:
          "How does silicon add numbers? A Full Adder combines two XOR gates, two AND gates, and an OR gate to add 1 bit from A, 1 bit from B, and a Carry-In bit. Chaining 4 Full Adders creates a 4-bit Ripple-Carry Adder.",
        challengePrompt:
          "Set A and B so that A + B >= 16 (e.g. 9 + 7 or 15 + 1) to trigger a 4-bit Overflow Carry-Out.",
        challengeDone: completedStepIds.has("computer-3"),
        mathContent: (
          <CodeMathPanel
            title={`Full Adder Bit #${selectedBit} Equations`}
            content={`A${selectedBit}=${inspectedStage.a}, B${selectedBit}=${inspectedStage.b}, Cin=${inspectedStage.cin}\nSum  = A XOR B XOR Cin = ${inspectedStage.sum}\nCout = (A AND B) OR (Cin AND (A XOR B)) = ${inspectedStage.cout}\n\n4-Bit Check: ${ripple.aVal} + ${ripple.bVal} = ${ripple.sum4} + (${ripple.carryOut} * 16) = ${ripple.exactTotal}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Full Adder Logic Function"
            content={`function fullAdder(a, b, cin) {\n  const xor1 = a ^ b;\n  const sum  = xor1 ^ cin;\n  const cout = (a & b) | (cin & xor1);\n  return { sum, cout };\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            In a ripple-carry adder, bit 3 must wait for bit 2&apos;s carry, creating <span className="font-mono text-[var(--ink)]">O(n)</span> gate delay. Modern 64-bit CPUs use Carry-Lookahead Adders to compute carries in parallel in <span className="font-mono text-[var(--ink)]">O(log n)</span> time.
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "An Arithmetic Logic Unit (ALU) bundles adders, shifters, and bitwise gates behind an opcode multiplexer. Ultra-fast Registers (R0..R3) sit right beside the ALU, while status flags (Zero, Carry, Negative) let programs make decisions.",
        challengePrompt:
          "Choose an ALU operation and operands that trigger either the Zero (Z) flag (e.g. SUB R0, R1 when equal) or the Carry (C) flag (e.g. ADD with R3=250), then click Pulse Clock.",
        challengeDone: completedStepIds.has("computer-4"),
        mathContent: (
          <CodeMathPanel
            title="8-Bit Modular ALU Arithmetic"
            content={`Operation : ${aluOp} R${aluSrcA} (${aluRegs[aluSrcA]}), R${aluSrcB} (${aluRegs[aluSrcB]})\nLast Result: ${aluLog}\nFlags     : Z=${aluFlags.Z ? 1 : 0}  C=${aluFlags.C ? 1 : 0}  N=${aluFlags.N ? 1 : 0}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Register File Snapshot"
            content={`R0 = ${aluRegs[0].toString().padStart(3, " ")} (0x${aluRegs[0].toString(16).toUpperCase().padStart(2, "0")})\nR1 = ${aluRegs[1].toString().padStart(3, " ")} (0x${aluRegs[1].toString(16).toUpperCase().padStart(2, "0")})\nR2 = ${aluRegs[2].toString().padStart(3, " ")} (0x${aluRegs[2].toString(16).toUpperCase().padStart(2, "0")})\nR3 = ${aluRegs[3].toString().padStart(3, " ")} (0x${aluRegs[3].toString(16).toUpperCase().padStart(2, "0")})`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Accessing a CPU register takes ~0.3 nanoseconds (1 clock cycle), whereas fetching from main RAM takes ~60 nanoseconds — roughly 200x slower. That gap is why CPU caches (L1/L2/L3) exist.
          </p>
        ),
      };
    }

    return {
      summary:
        "A computer becomes programmable when instructions live in memory alongside data (the Von Neumann architecture). On every clock beat, the CPU repeats four micro-phases: FETCH from PC, DECODE opcode, EXECUTE in the ALU, and WRITEBACK to registers or RAM.",
      challengePrompt:
        "Run or step any preset program (such as Sum 1 to 5 or Fibonacci) all the way to HALT and inspect the final computed output in RAM.",
      challengeDone: completedStepIds.has("computer-5"),
      mathContent: (
        <CodeMathPanel
          title="CPU Control State"
          content={`Phase      : ${cpuState.phase}\nPC         : ${cpuState.pc}  (Cycles Completed: ${cpuState.cycleCount})\nIR         : ${cpuState.ir ? `${cpuState.ir.hex} (${cpuState.ir.asm})` : "Empty"}\nRegisters  : R0=${cpuState.registers[0]}, R1=${cpuState.registers[1]}, R2=${cpuState.registers[2]}, R3=${cpuState.registers[3]}`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title="Current Micro-Step Trace"
          content={cpuState.lastExplanation}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          Even a modern 5 GHz processor executing billions of instructions per second runs this exact Fetch-Decode-Execute loop — just pipelined across multiple stages and cores in parallel.
        </p>
      ),
    };
  }, [
    activeStep,
    completedStepIds,
    byteInfo,
    gate,
    gateA,
    gateB,
    gateOut,
    showNandXor,
    nandXor,
    selectedBit,
    inspectedStage,
    ripple,
    aluOp,
    aluSrcA,
    aluSrcB,
    aluRegs,
    aluFlags,
    aluLog,
    cpuState,
  ]);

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
      {/* STEP 1: BINARY SWITCHBOARD */}
      {activeStep === 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Click any bit switch to toggle voltage (0V / 5V)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "0", val: 0 },
                { label: "42", val: 42 },
                { label: "65 ('A')", val: 65 },
                { label: "128 (-128)", val: 128 },
                { label: "255 (-1)", val: 255 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setBits(numberToBits(p.val, 8))}
                  className="rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--ink)] hover:bg-[var(--inset)]"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* 8 Tactile Bit Switches */}
          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
            {bits.map((bit, idx) => {
              const bitPos = 7 - idx;
              const weight = 1 << bitPos;
              const isMsb = idx === 0;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setBits((prev) => prev.map((b, i) => (i === idx ? (b === 1 ? 0 : 1) : b)))
                  }
                  className={`flex flex-col items-center rounded-lg border p-3 transition-all ${
                    bit === 1
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-xs"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    b{bitPos}
                  </span>
                  <span
                    className={`my-2 flex h-10 w-10 items-center justify-center rounded-md font-mono text-xl font-bold ${
                      bit === 1
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--inset)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {bit}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[var(--ink)]">
                    {weight}
                  </span>
                  {isMsb ? (
                    <span className="mt-0.5 font-mono text-[9px] uppercase text-[var(--accent)]">
                      Sign
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Synchronized Multi-Format Readouts */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Unsigned (0..255)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink)]">
                {byteInfo.unsigned}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Signed (2&apos;s Comp)
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-bold ${
                  byteInfo.signedTwosComplement < 0
                    ? "text-[var(--accent)]"
                    : "text-[var(--ink)]"
                }`}
              >
                {byteInfo.signedTwosComplement}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Hexadecimal
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink)]">
                {byteInfo.hex}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                ASCII Character
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-[var(--ink)]">
                {byteInfo.ascii}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: LOGIC GATES & NAND UNIVERSALITY */}
      {activeStep === 1 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap gap-1.5">
              {GATES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGate(g);
                    if (g !== "XOR") setShowNandXor(false);
                  }}
                  className={`rounded-md border px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                    gate === g && !showNandXor
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setGate("XOR");
                setShowNandXor((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                showNandXor
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              {showNandXor ? "Viewing 4-NAND XOR Circuit" : "Build XOR from 4 NAND Gates"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Schematic Canvas */}
            <div className="xl:col-span-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGateA((v) => (v === 1 ? 0 : 1))}
                  className={`rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
                    gateA === 1
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--border)] bg-[var(--inset)] text-[var(--ink)]"
                  }`}
                >
                  Input A = {gateA}
                </button>
                {gate !== "NOT" || showNandXor ? (
                  <button
                    type="button"
                    onClick={() => setGateB((v) => (v === 1 ? 0 : 1))}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
                      gateB === 1
                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                        : "border-[var(--border)] bg-[var(--inset)] text-[var(--ink)]"
                    }`}
                  >
                    Input B = {gateB}
                  </button>
                ) : null}
                <span className="ml-auto rounded-full bg-[var(--inset)] px-3 py-1 font-mono text-xs font-bold text-[var(--ink)]">
                  OUT = {showNandXor ? nandXor.out : gateOut}
                </span>
              </div>

              {!showNandXor ? (
                <svg viewBox="0 0 520 180" className="w-full h-auto" role="img" aria-label="Logic gate circuit diagram">
                  {/* Input A wire */}
                  <line
                    x1="40"
                    y1={gate === "NOT" ? 90 : 60}
                    x2="195"
                    y2={gate === "NOT" ? 90 : 60}
                    stroke={gateA ? "var(--accent)" : "var(--border-strong)"}
                    strokeWidth={gateA ? 4 : 2.5}
                  />
                  <text x="20" y={gate === "NOT" ? 94 : 64} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">
                    A={gateA}
                  </text>

                  {/* Input B wire */}
                  {gate !== "NOT" && (
                    <>
                      <line
                        x1="40"
                        y1="120"
                        x2="195"
                        y2="120"
                        stroke={gateB ? "var(--accent)" : "var(--border-strong)"}
                        strokeWidth={gateB ? 4 : 2.5}
                      />
                      <text x="20" y="124" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">
                        B={gateB}
                      </text>
                    </>
                  )}

                  {/* Gate Box */}
                  <rect
                    x="195"
                    y="40"
                    width="130"
                    height="100"
                    rx="14"
                    fill="var(--inset)"
                    stroke={gateOut ? "var(--accent)" : "var(--border-strong)"}
                    strokeWidth="2.5"
                  />
                  <text
                    x="260"
                    y="96"
                    textAnchor="middle"
                    fontSize="20"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                    fill="var(--ink)"
                  >
                    {gate}
                  </text>

                  {/* Output wire */}
                  <line
                    x1="325"
                    y1="90"
                    x2="455"
                    y2="90"
                    stroke={gateOut ? "var(--accent)" : "var(--border-strong)"}
                    strokeWidth={gateOut ? 4 : 2.5}
                  />
                  <circle
                    cx="472"
                    cy="90"
                    r="18"
                    fill={gateOut ? "var(--accent)" : "var(--inset)"}
                    stroke={gateOut ? "var(--accent)" : "var(--border-strong)"}
                    strokeWidth="2"
                  />
                  <text
                    x="472"
                    y="95"
                    textAnchor="middle"
                    fontSize="14"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                    fill={gateOut ? "#ffffff" : "var(--ink-muted)"}
                  >
                    {gateOut}
                  </text>
                </svg>
              ) : (
                <svg viewBox="0 0 580 220" className="w-full h-auto" role="img" aria-label="XOR built from 4 NAND gates">
                  {/* Inputs to N1, N2, N3 */}
                  <line x1="40" y1="60" x2="120" y2="100" stroke={gateA ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateA ? 3 : 2} />
                  <line x1="40" y1="60" x2="260" y2="48" stroke={gateA ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateA ? 3 : 2} />
                  <line x1="40" y1="160" x2="120" y2="120" stroke={gateB ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateB ? 3 : 2} />
                  <line x1="40" y1="160" x2="260" y2="172" stroke={gateB ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateB ? 3 : 2} />

                  {/* N1 -> N2 & N3 */}
                  <line x1="205" y1="110" x2="260" y2="68" stroke={nandXor.n1 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n1 ? 3 : 2} />
                  <line x1="205" y1="110" x2="260" y2="152" stroke={nandXor.n1 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n1 ? 3 : 2} />

                  {/* N2, N3 -> N4 */}
                  <line x1="345" y1="58" x2="405" y2="98" stroke={nandXor.n2 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n2 ? 3 : 2} />
                  <line x1="345" y1="162" x2="405" y2="122" stroke={nandXor.n3 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n3 ? 3 : 2} />

                  {/* N4 -> OUT */}
                  <line x1="490" y1="110" x2="535" y2="110" stroke={nandXor.out ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.out ? 4 : 2} />

                  <text x="12" y="64" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">A={gateA}</text>
                  <text x="12" y="164" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">B={gateB}</text>

                  {[
                    { id: "N1", x: 120, y: 85, val: nandXor.n1 },
                    { id: "N2", x: 260, y: 33, val: nandXor.n2 },
                    { id: "N3", x: 260, y: 137, val: nandXor.n3 },
                    { id: "N4", x: 405, y: 85, val: nandXor.out },
                  ].map((node) => (
                    <g key={node.id}>
                      <rect
                        x={node.x}
                        y={node.y}
                        width="85"
                        height="50"
                        rx="8"
                        fill={node.val ? "var(--accent-soft)" : "var(--inset)"}
                        stroke={node.val ? "var(--accent)" : "var(--border-strong)"}
                        strokeWidth="2"
                      />
                      <text x={node.x + 42} y={node.y + 21} textAnchor="middle" fontSize="11" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">
                        NAND {node.id}
                      </text>
                      <text x={node.x + 42} y={node.y + 38} textAnchor="middle" fontSize="11" fontFamily="var(--font-mono)" fill="var(--accent)">
                        out={node.val}
                      </text>
                    </g>
                  ))}

                  <circle cx="550" cy="110" r="16" fill={nandXor.out ? "var(--accent)" : "var(--inset)"} stroke="var(--accent)" strokeWidth="2" />
                  <text x="550" y="115" textAnchor="middle" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700" fill={nandXor.out ? "#fff" : "var(--ink)"}>
                    {nandXor.out}
                  </text>
                </svg>
              )}
            </div>

            {/* Live Truth Table */}
            <div className="xl:col-span-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                {gate} Truth Table
              </div>
              <table className="w-full font-mono text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                    <th className="py-1.5 text-left">A</th>
                    {gate !== "NOT" && <th className="py-1.5 text-left">B</th>}
                    <th className="py-1.5 text-right">OUT</th>
                  </tr>
                </thead>
                <tbody>
                  {truthTable.map((row, idx) => {
                    const active =
                      row.a === gateA && (gate === "NOT" || row.b === gateB);
                    return (
                      <tr
                        key={idx}
                        className={`border-b border-[var(--border)] last:border-0 ${
                          active ? "bg-[var(--accent-soft)] font-bold text-[var(--ink)]" : "text-[var(--ink-muted)]"
                        }`}
                      >
                        <td className="py-2">{row.a}</td>
                        {gate !== "NOT" && <td className="py-2">{row.b}</td>}
                        <td className="py-2 text-right">{row.out}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: 4-BIT RIPPLE-CARRY ADDER */}
      {activeStep === 2 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 border-b border-[var(--border)] pb-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between font-mono text-xs">
                <span className="text-[var(--ink-muted)]">Operand A (4-bit)</span>
                <strong className="text-[var(--ink)]">
                  {adderA} ({adderA.toString(2).padStart(4, "0")})
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                value={adderA}
                onChange={(e) => setAdderA(Number(e.target.value))}
                className="mt-1.5 w-full"
              />
            </div>
            <div>
              <div className="flex justify-between font-mono text-xs">
                <span className="text-[var(--ink-muted)]">Operand B (4-bit)</span>
                <strong className="text-[var(--ink)]">
                  {adderB} ({adderB.toString(2).padStart(4, "0")})
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                value={adderB}
                onChange={(e) => setAdderB(Number(e.target.value))}
                className="mt-1.5 w-full"
              />
            </div>
          </div>

          {/* Cascade of 4 Full Adders (MSB left -> LSB right) */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Click any Full Adder (FA3..FA0) to inspect internal gates
              </span>
              <span
                className={`rounded-full px-3 py-0.5 font-mono text-xs font-semibold ${
                  ripple.overflow
                    ? "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                    : "bg-[var(--accent-soft)] text-[var(--accent)]"
                }`}
              >
                {ripple.aVal} + {ripple.bVal} = {ripple.sum4}
                {ripple.overflow ? " (OVERFLOW Cout=1 -> 16+)" : " (No Overflow)"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[3, 2, 1, 0].map((bit) => {
                const st = ripple.stages[bit];
                const isSelected = selectedBit === bit;
                return (
                  <button
                    key={bit}
                    type="button"
                    onClick={() => setSelectedBit(bit)}
                    className={`rounded-lg border p-3 text-left font-mono text-xs transition-all ${
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--inset)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                      <span className="font-bold text-[var(--ink)]">FA{bit}</span>
                      <span className="text-[10px] text-[var(--ink-muted)]">2^{bit}</span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">A{bit}, B{bit}:</span>
                        <span className="text-[var(--ink)]">{st.a}, {st.b}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">Carry In:</span>
                        <span className={st.cin ? "font-bold text-[var(--accent)]" : "text-[var(--ink-muted)]"}>
                          {st.cin}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">Carry Out:</span>
                        <span className={st.cout ? "font-bold text-[var(--accent-danger)]" : "text-[var(--ink-muted)]"}>
                          {st.cout}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2.5 rounded bg-[var(--surface)] py-1 text-center font-bold text-[var(--ink)]">
                      SUM{bit} = {st.sum}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3 font-mono text-xs">
              <div className="font-semibold text-[var(--ink)]">
                Internal Gate State of FA{selectedBit}:
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                <div>XOR1 (A^B) = <strong>{inspectedStage.xor1}</strong></div>
                <div>AND1 (A&amp;B) = <strong>{inspectedStage.and1}</strong></div>
                <div>AND2 (Cin&amp;XOR1) = <strong>{inspectedStage.and2}</strong></div>
                <div>OR (Cout) = <strong className="text-[var(--accent)]">{inspectedStage.cout}</strong></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: REGISTERS, ALU & RAM */}
      {activeStep === 3 && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 border-b border-[var(--border)] pb-4 sm:grid-cols-5 sm:items-end">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Operation
              </label>
              <select
                value={aluOp}
                onChange={(e) => setAluOp(e.target.value as AluOp)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                {ALU_OPS.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Source A
              </label>
              <select
                value={aluSrcA}
                onChange={(e) => setAluSrcA(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                {[0, 1, 2, 3].map((r) => (
                  <option key={r} value={r}>R{r} ({aluRegs[r]})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Source B
              </label>
              <select
                value={aluSrcB}
                onChange={(e) => setAluSrcB(Number(e.target.value))}
                disabled={aluOp === "SHL"}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] disabled:opacity-40"
              >
                {[0, 1, 2, 3].map((r) => (
                  <option key={r} value={r}>R{r} ({aluRegs[r]})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Dest Reg
              </label>
              <select
                value={aluDest}
                onChange={(e) => setAluDest(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              >
                {[0, 1, 2, 3].map((r) => (
                  <option key={r} value={r}>R{r}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={pulseAluClock}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 font-mono text-xs font-semibold text-white hover:opacity-90"
            >
              <Zap className="h-3.5 w-3.5" />
              Pulse Clock
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Register File & Flags */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                CPU Register File (8-Bit)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {aluRegs.map((val, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3 font-mono ${
                      idx === aluDest
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--inset)]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                      <span>R{idx}</span>
                      <span>0x{val.toString(16).toUpperCase().padStart(2, "0")}</span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={val}
                      onChange={(e) => {
                        const clamped = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                        setAluRegs((prev) => {
                          const next = [...prev] as [number, number, number, number];
                          next[idx] = clamped;
                          return next;
                        });
                      }}
                      aria-label={`Register R${idx} value`}
                      className="mt-1 w-full bg-transparent text-xl font-bold text-[var(--ink)] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--border)] pt-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                  ALU Status Flags
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  {(
                    [
                      { key: "Z", label: "Zero (Z)", on: aluFlags.Z },
                      { key: "C", label: "Carry (C)", on: aluFlags.C },
                      { key: "N", label: "Neg (N)", on: aluFlags.N },
                    ] as const
                  ).map((f) => (
                    <div
                      key={f.key}
                      className={`rounded border px-2.5 py-2 text-center font-semibold ${
                        f.on
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--border)] bg-[var(--inset)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {f.label}: {f.on ? "1" : "0"}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 16-Byte Clickable RAM Grid */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  16-Byte Main Memory (RAM)
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Click cell to store R{aluDest}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 font-mono text-xs">
                {aluRam.map((cell, addr) => (
                  <button
                    key={addr}
                    type="button"
                    onClick={() =>
                      setAluRam((prev) =>
                        prev.map((v, i) => (i === addr ? aluRegs[aluDest] : v))
                      )
                    }
                    className="rounded border border-[var(--border)] bg-[var(--inset)] p-2 text-left hover:border-[var(--accent)] transition-colors"
                  >
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      0x{addr.toString(16).toUpperCase().padStart(2, "0")}
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-[var(--ink)]">{cell}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: FETCH-DECODE-EXECUTE CPU SIMULATOR */}
      {activeStep === 4 && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(CPU_PRESETS) as CpuPreset["id"][]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectCpuPreset(id)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                    cpuPreset === id
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--ink)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
                  }`}
                >
                  {CPU_PRESETS[id].name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (cpuState.phase === "HALTED") {
                    setCpuState(createCpuState(cpuPreset));
                  }
                  setCpuRunning((r) => !r);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                {cpuRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {cpuRunning ? "Pause" : "Run"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCpuRunning(false);
                  setCpuState((prev) => stepCpuSubCycle(prev));
                }}
                disabled={cpuState.phase === "HALTED"}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)] disabled:opacity-40"
              >
                <StepForward className="h-3.5 w-3.5" />
                Sub-Cycle
              </button>
              <button
                type="button"
                onClick={() => {
                  setCpuRunning(false);
                  setCpuState((prev) => stepCpuInstruction(prev));
                }}
                disabled={cpuState.phase === "HALTED"}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)] disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Instruction
              </button>
              <button
                type="button"
                onClick={() => {
                  setCpuRunning(false);
                  setCpuState(createCpuState(cpuPreset));
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Pipeline Phase Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <Cpu className="h-4 w-4 text-[var(--accent)]" />
              {(["FETCH", "DECODE", "EXECUTE", "WRITEBACK", "HALTED"] as const).map((ph) => (
                <span
                  key={ph}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    cpuState.phase === ph
                      ? ph === "HALTED"
                        ? "bg-[var(--accent-payments)] text-white"
                        : "bg-[var(--accent)] text-white"
                      : "bg-[var(--inset)] text-[var(--ink-muted)]"
                  }`}
                >
                  {ph}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
              <span>Clock: {cpuHz} Hz</span>
              <input
                type="range"
                min={1}
                max={8}
                value={cpuHz}
                onChange={(e) => setCpuHz(Number(e.target.value))}
                className="w-20"
                aria-label="CPU clock speed"
              />
            </div>
          </div>

          {/* Datapath + Program Listing */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Program Memory Listing */}
            <div className="xl:col-span-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                <span>Program Memory ({CPU_PRESETS[cpuPreset].name})</span>
                <span>PC = {cpuState.pc}</span>
              </div>
              <div className="max-h-[290px] overflow-y-auto space-y-1 font-mono text-xs">
                {cpuState.program.map((inst, idx) => {
                  const isCurrent = idx === cpuState.pc && cpuState.phase !== "HALTED";
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between rounded px-2 py-1 ${
                        isCurrent
                          ? "bg-[var(--accent-soft)] font-semibold text-[var(--ink)] ring-1 ring-[var(--accent)]"
                          : "text-[var(--ink-muted)]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-[10px] opacity-70">{idx.toString().padStart(2, "0")}</span>
                        <span className="text-[10px] text-[var(--accent)]">{inst.hex}</span>
                        <span className="text-[var(--ink)]">{inst.asm}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Registers + RAM Output */}
            <div className="xl:col-span-6 space-y-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                  Registers &amp; Instruction Register
                </div>
                <div className="grid grid-cols-4 gap-2 font-mono text-xs">
                  {cpuState.registers.map((val, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-[var(--border)] bg-[var(--inset)] p-2 text-center"
                    >
                      <div className="text-[10px] text-[var(--ink-muted)]">R{idx}</div>
                      <div className="text-base font-bold text-[var(--ink)]">{val}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 rounded bg-[var(--inset)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink)]">
                  {cpuState.lastExplanation}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                  Data RAM (0x00 .. 0x0F)
                </div>
                <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                  {cpuState.memory.map((val, addr) => (
                    <div
                      key={addr}
                      className={`rounded border px-2 py-1 text-center ${
                        val !== 0
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-bold text-[var(--ink)]"
                          : "border-[var(--border)] bg-[var(--inset)] text-[var(--ink-muted)]"
                      }`}
                    >
                      <span className="text-[9px] block opacity-70">
                        0x{addr.toString(16).toUpperCase().padStart(2, "0")}
                      </span>
                      {val}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </TutorialShell>
  );
}
