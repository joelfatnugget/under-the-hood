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
import { TUTORIAL_BY_ID, type LearningLevel } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface ComputerTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
  learningLevel: LearningLevel;
}

const GATES: GateType[] = ["AND", "OR", "NOT", "NAND", "XOR"];
const ALU_OPS: AluOp[] = ["ADD", "SUB", "AND", "XOR", "SHL"];

const GATE_PLAIN_RULE: Record<GateType, string> = {
  AND: "Turns ON only when BOTH switches A and B are ON.",
  OR: "Turns ON when EITHER switch A or B (or both) is ON.",
  NOT: "Always outputs the exact OPPOSITE of switch A.",
  NAND: "Turns OFF only when both A and B are ON (the universal microchip brick).",
  XOR: "Turns ON when switches A and B are DIFFERENT (one ON, one OFF).",
};

export function ComputerTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
  learningLevel,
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
  const [aluLog, setAluLog] = useState("Pick an operation above and click Run 1 Step (Pulse Clock).");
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
    setAluLog(`Saved ${res.result} into Hand R${aluDest} (${res.expression})`);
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
          ? byteInfo.activePowers.map((p) => `${p.weight}`).join(" + ")
          : "0";
      return {
        summary:
          "Deep inside your laptop or phone, there are no letters, photos, or numbers — only billions of tiny electrical switches that are either OFF (0) or ON (1). By labeling 8 switches with doubling values (1, 2, 4, 8...), computers represent any number or keyboard letter.",
        everydayAnalogy: {
          title: "Eight Light Switches with Price Tags",
          text: "Imagine 8 light switches on a wall labeled 128, 64, 32, 16, 8, 4, 2, and 1. Whatever switches you flip ON, you simply add their labels together. Want negative numbers too? Treat the leftmost switch (128) as -128!",
        },
        jargonBuster: [
          {
            term: "Bit (0 or 1)",
            plainEnglish: "A single ON/OFF electrical switch — the smallest piece of information in any computer.",
          },
          {
            term: "Byte (8 Bits)",
            plainEnglish: "A row of 8 switches grouped together, capable of holding 256 different patterns (0 to 255).",
          },
          {
            term: "Two's Complement",
            plainEnglish: "The clever numbering trick where the leftmost switch counts as -128 so computers can handle negative numbers.",
          },
          {
            term: "ASCII",
            plainEnglish: "An agreed-upon chart matching numbers to keyboard characters (for example, 65 always means capital 'A').",
          },
        ],
        challengePrompt:
          "Turn the leftmost switch (labeled 128 / Sign) ON to see how computers represent negative numbers.",
        challengeHint:
          "Click the very first switch box on the far left (labeled b7 / 128 / Sign) to flip it from 0 to 1.",
        challengeDone: completedStepIds.has("computer-1"),
        liveNarration:
          byteInfo.signedTwosComplement < 0
            ? `Your switches add up to ${byteInfo.unsigned} as a normal number, or ${byteInfo.signedTwosComplement} with negatives turned on (because the leftmost Sign switch is ON)!`
            : `Active switches (${expansion}) add up to ${byteInfo.unsigned}. On your keyboard, the number ${byteInfo.unsigned} represents ${byteInfo.ascii}.`,
        mathContent: (
          <CodeMathPanel
            title="Adding the Lit Switches"
            content={`Lit Switch Values = ${expansion}\nNormal Total      = ${byteInfo.unsigned}\n\nWith Negative Numbers (leftmost switch = -128):\nSigned Value      = ${byteInfo.bits[0] === 1 ? `${byteInfo.unsigned} - 256 = ` : ""}${byteInfo.signedTwosComplement}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Same 8 Switches, Four Ways to Read Them"
            content={`Binary (Switches) : ${byteInfo.binary}\nShorthand (Hex)   : ${byteInfo.hex}\nNormal Number     : ${byteInfo.unsigned}\nWith Negatives    : ${byteInfo.signedTwosComplement}\nKeyboard Letter   : ${byteInfo.ascii}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            A computer does not inherently know if <span className="font-mono text-[var(--ink)]">01000001</span> is the number 65, the letter &apos;A&apos;, or a shade of dark blue — the app reading those switches decides how to display them!
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      return {
        summary:
          "Once we have ON/OFF switches, how does a computer make decisions? It connects microscopic switches (transistors) into simple rule boxes called Logic Gates. Amazingly, one single gate type — NAND — can be combined to build every other gate in an entire computer.",
        everydayAnalogy: {
          title: "Security Doors with Simple Rules",
          text: "An AND gate is a bank vault that needs TWO keys turned at the exact same time. An OR gate is a hallway light controlled by two switches — either one turns it on. And NAND is like a universal Lego brick that can build every other door rule.",
        },
        jargonBuster: [
          {
            term: "Transistor",
            plainEnglish: "A microscopic electrical switch (smaller than a virus) that turns electricity ON or OFF using another wire.",
          },
          {
            term: "Logic Gate",
            plainEnglish: "A tiny circuit made of a few transistors that follows one strict true/false rule (like AND, OR, NOT, XOR).",
          },
          {
            term: "Truth Table",
            plainEnglish: "A simple cheat-sheet listing every possible combination of inputs and the output the gate produces.",
          },
          {
            term: "NAND Universality",
            plainEnglish: "The superpower of the NAND gate: wire enough of them together and you can build an entire smartphone CPU.",
          },
        ],
        challengePrompt:
          "Click 'Build XOR from 4 Universal Bricks (NAND)' and set BOTH Input A = 1 and Input B = 1 to prove the 4 bricks output 0.",
        challengeHint:
          "Click the button 'Build XOR from 4 Universal Bricks (NAND)' at the top right, then click Input A and Input B until both say '= 1'.",
        challengeDone: completedStepIds.has("computer-2"),
        liveNarration: showNandXor
          ? `Four identical NAND bricks wired together just evaluated A=${gateA}, B=${gateB} and produced ${nandXor.out} — matching the exact rule of an XOR gate!`
          : `Gate ${gate}: ${GATE_PLAIN_RULE[gate]} Right now with A=${gateA}${gate === "NOT" ? "" : ` and B=${gateB}`}, the output light is ${gateOut === 1 ? "ON (1)" : "OFF (0)"}.`,
        mathContent: (
          <CodeMathPanel
            title="Step-by-Step Rule Output"
            content={
              showNandXor
                ? `Brick 1: NAND(${gateA}, ${gateB}) = ${nandXor.n1}\nBrick 2: NAND(${gateA}, ${nandXor.n1}) = ${nandXor.n2}\nBrick 3: NAND(${gateB}, ${nandXor.n1}) = ${nandXor.n3}\nBrick 4: NAND(${nandXor.n2}, ${nandXor.n3}) = ${nandXor.out} (matches XOR!)`
                : `Rule: ${gate}\nInput A = ${gateA}${gate === "NOT" ? "" : `, Input B = ${gateB}`}\nOutput  = ${gateOut}`
            }
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="How Programmers Write These Rules"
            content={`const AND  = a & b;        // ${gateA & gateB}\nconst OR   = a | b;        // ${gateA | gateB}\nconst XOR  = a ^ b;        // ${gateA ^ gateB}\nconst NAND = ~(a & b) & 1; // ${~(gateA & gateB) & 1}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Every video game, spreadsheet, and AI model ultimately boils down to billions of these tiny 0-and-1 logic gates flipping billions of times per second.
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      return {
        summary:
          "Now we teach electricity to do math! By wiring just five logic gates together, we get a 'Full Adder' that adds two 1-bit switches plus a carry-over from the column to its right. Linking 4 of them side by side builds a real 4-bit calculator.",
        everydayAnalogy: {
          title: "Carrying the 1 in Elementary School Math",
          text: "When you add 7 + 5 in everyday math, 12 is too big for one digit, so you write down 2 and carry 1 to the tens column. Binary works the exact same way — except 1 + 1 is already too big for a single 0/1 switch, so you write 0 and carry 1 left!",
        },
        jargonBuster: [
          {
            term: "Full Adder (FA)",
            plainEnglish: "A tiny 5-gate circuit that adds one column of binary digits and passes any leftover 'carry 1' to the next column.",
          },
          {
            term: "Ripple-Carry",
            plainEnglish: "Chaining adders side by side so the carry-over 'ripples' from right to left like dominoes.",
          },
          {
            term: "Overflow",
            plainEnglish: "When the true answer is too large to fit in the available switches (for 4 switches, anything 16 or higher).",
          },
        ],
        challengePrompt:
          "Drag sliders A and B so their sum is 16 or more (for example 9 + 7) to trigger an Overflow warning.",
        challengeHint:
          "Drag 'First Number (A)' to 10 and 'Second Number (B)' to 8 so the total exceeds 15.",
        challengeDone: completedStepIds.has("computer-3"),
        liveNarration: ripple.overflow
          ? `Overflow! ${ripple.aVal} + ${ripple.bVal} equals ${ripple.exactTotal}, which is too big to fit in 4 switches (max 15). The 4 switches wrap around to ${ripple.sum4} and light up the red Overflow Carry bit (+16)!`
          : `Adding ${ripple.aVal} + ${ripple.bVal} = ${ripple.sum4}. Each Bit Adder (FA0 to FA3) passed its leftover carry bit to the left, just like carrying the 1 on paper.`,
        mathContent: (
          <CodeMathPanel
            title={`Inside Bit ${selectedBit} Adder (FA${selectedBit})`}
            content={`Inputs: A=${inspectedStage.a}, B=${inspectedStage.b}, Carry-In=${inspectedStage.cin}\nSum Bit   = ${inspectedStage.sum}  (1 if an odd number of inputs are 1)\nCarry-Out = ${inspectedStage.cout}  (1 if two or more inputs are 1)\n\nCheck: ${ripple.aVal} + ${ripple.bVal} = ${ripple.sum4} + (${ripple.carryOut} x 16) = ${ripple.exactTotal}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Full Adder in 5 Lines of Code"
            content={`function fullAdder(a, b, carryIn) {\n  const xor1 = a ^ b;\n  const sum  = xor1 ^ carryIn;\n  const carryOut = (a & b) | (carryIn & xor1);\n  return { sum, carryOut };\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Famous software bugs (like the Year 2038 problem or classic arcade scoreboards resetting to 0) happen when a real-world number overflows its fixed number of binary switches!
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "A real computer needs more than just an adder — it needs a multi-function calculator (the ALU), a few ultra-fast temporary hands to hold active numbers (Registers), status warning lights (Flags), and a larger storage shelf (RAM).",
        everydayAnalogy: {
          title: "A Chef's Hands, Cutting Board, and Pantry",
          text: "Think of Registers (R0..R3) as a chef's hands holding ingredients right now, the ALU as the cutting board where work happens, and RAM as the pantry shelves across the kitchen — bigger, but slower to walk to.",
        },
        jargonBuster: [
          {
            term: "ALU (Arithmetic Logic Unit)",
            plainEnglish: "The computer's multi-tool calculator that can add, subtract, compare, or shift bits in one beat.",
          },
          {
            term: "Register (R0..R3)",
            plainEnglish: "A tiny, super-fast storage slot sitting right next to the calculator for numbers being used right now.",
          },
          {
            term: "Status Flags (Z, C, N)",
            plainEnglish: "Three tiny dashboard lights telling the computer if the last answer was Zero (Z), overflowed/Carried (C), or Negative (N).",
          },
          {
            term: "RAM (Main Memory)",
            plainEnglish: "Numbered storage lockers (0x00 to 0x0F) that hold data and programs while the computer is turned on.",
          },
        ],
        challengePrompt:
          "Run a calculation that turns on either the Zero (Z) light (subtract two equal registers like R0 - R1) OR the Carry (C) light (add with R3 = 250).",
        challengeHint:
          "Change Operation to 'SUB' (R0=12 minus R1=12 gives 0!), then click the amber 'Run 1 Step (Pulse Clock)' button.",
        challengeDone: completedStepIds.has("computer-4"),
        liveNarration: `${aluLog}${aluFlags.Z ? " The Zero (Z) light just turned ON because the answer is 0!" : ""}${aluFlags.C ? " The Carry (C) light turned ON because the answer overflowed 255!" : ""}`,
        mathContent: (
          <CodeMathPanel
            title="Calculator Beat Summary"
            content={`Selected Work : ${aluOp} Hand R${aluSrcA} (${aluRegs[aluSrcA]}) and Hand R${aluSrcB} (${aluRegs[aluSrcB]})\nLast Result   : ${aluLog}\nDashboard     : Zero=${aluFlags.Z ? "ON" : "off"}  Carry=${aluFlags.C ? "ON" : "off"}  Negative=${aluFlags.N ? "ON" : "off"}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Current Hands (Registers)"
            content={`R0 = ${aluRegs[0].toString().padStart(3, " ")} (hex 0x${aluRegs[0].toString(16).toUpperCase().padStart(2, "0")})\nR1 = ${aluRegs[1].toString().padStart(3, " ")} (hex 0x${aluRegs[1].toString(16).toUpperCase().padStart(2, "0")})\nR2 = ${aluRegs[2].toString().padStart(3, " ")} (hex 0x${aluRegs[2].toString(16).toUpperCase().padStart(2, "0")})\nR3 = ${aluRegs[3].toString().padStart(3, " ")} (hex 0x${aluRegs[3].toString(16).toUpperCase().padStart(2, "0")})`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Those tiny Zero and Carry lights are how software makes <span className="font-mono text-[var(--ink)]">if / else</span> decisions: to check if two numbers are equal, the CPU subtracts them and checks if the Zero light turned ON!
          </p>
        ),
      };
    }

    return {
      summary:
        "Here is the grand finale: putting everything together into a working CPU! A program is just a numbered list of tiny instructions sitting in memory. On every heartbeat, the CPU repeats four tiny steps: FETCH a line, DECODE what it means, EXECUTE the math, and WRITEBACK the result.",
      everydayAnalogy: {
        title: "Following a Numbered Cooking Recipe",
        text: "Your finger points to the current line of the recipe (that is the PC bookmark). You read the line (FETCH), understand the action (DECODE), chop or mix (EXECUTE), put the bowl down (WRITEBACK), and move your finger to the next line.",
      },
      jargonBuster: [
        {
          term: "PC (Program Counter)",
          plainEnglish: "The CPU's bookmark keeping track of which numbered line of the program to run next.",
        },
        {
          term: "IR (Instruction Register)",
          plainEnglish: "The clipboard holding the single command the CPU is currently working on.",
        },
        {
          term: "Clock Speed (Hz)",
          plainEnglish: "How many heartbeats per second the CPU ticks. Here we run at 1 to 8 Hz so you can watch; real laptops run at 4,000,000,000 Hz!",
        },
        {
          term: "HALT",
          plainEnglish: "The final line of a program telling the CPU: 'Job finished, you can stop ticking now.'",
        },
      ],
      challengePrompt:
        "Click 'Run' (or step through manually) to watch the CPU execute the entire 'Sum 1 to 5' recipe until it hits HALT and saves 15 into RAM.",
      challengeHint:
        "Click the amber 'Run' button at the top right and watch the highlighted line loop until the green HALTED badge lights up.",
      challengeDone: completedStepIds.has("computer-5"),
      liveNarration:
        cpuState.phase === "HALTED"
          ? `Program complete! The CPU finished in ${cpuState.cycleCount} instructions and saved the final answer into Data RAM (highlighted in amber below). Try switching to Fibonacci or Multiply 6 x 4!`
          : cpuState.lastExplanation,
      mathContent: (
        <CodeMathPanel
          title="Live CPU Heartbeat State"
          content={`Current Stage : ${cpuState.phase}\nLine Bookmark : PC = ${cpuState.pc}  (Instructions Done: ${cpuState.cycleCount})\nActive Line   : ${cpuState.ir ? cpuState.ir.asm : "Waiting to fetch line 0"}\nHands (Regs)  : R0=${cpuState.registers[0]}, R1=${cpuState.registers[1]}, R2=${cpuState.registers[2]}, R3=${cpuState.registers[3]}`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title="What This Micro-Step Just Did"
          content={cpuState.lastExplanation}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          Every app you have ever used — Spotify, Chrome, Excel — is translated into tiny instructions just like <span className="font-mono text-[var(--ink)]">ADD</span>, <span className="font-mono text-[var(--ink)]">SUB</span>, <span className="font-mono text-[var(--ink)]">STORE</span>, and <span className="font-mono text-[var(--ink)]">JNZ</span> (loop back if not zero).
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
      learningLevel={learningLevel}
    >
      {/* STEP 1: BINARY SWITCHBOARD */}
      {activeStep === 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Click any switch to flip it OFF (0) or ON (1)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Zero (0)", val: 0 },
                { label: "42", val: 42 },
                { label: "Letter 'A' (65)", val: 65 },
                { label: "-128 (Sign ON)", val: 128 },
                { label: "All ON (-1)", val: 255 },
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
                Normal Number (Unsigned)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink)]">
                {byteInfo.unsigned}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                With Negatives (2&apos;s Comp)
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
                Shorthand Code (Hex)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[var(--ink)]">
                {byteInfo.hex}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                Keyboard Letter (ASCII)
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
              {showNandXor ? "Viewing 4-NAND XOR Circuit" : "Build XOR from 4 Universal Bricks (NAND)"}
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
                  Switch A = {gateA} ({gateA === 1 ? "ON" : "OFF"})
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
                    Switch B = {gateB} ({gateB === 1 ? "ON" : "OFF"})
                  </button>
                ) : null}
                <span className="ml-auto rounded-full bg-[var(--inset)] px-3 py-1 font-mono text-xs font-bold text-[var(--ink)]">
                  Output = {showNandXor ? nandXor.out : gateOut}
                </span>
              </div>

              {!showNandXor ? (
                <svg viewBox="0 0 520 180" className="w-full h-auto" role="img" aria-label="Logic gate circuit diagram">
                  <line
                    x1="40"
                    y1={gate === "NOT" ? 90 : 60}
                    x2="195"
                    y2={gate === "NOT" ? 90 : 60}
                    stroke={gateA ? "var(--accent)" : "var(--border-strong)"}
                    strokeWidth={gateA ? 4 : 2.5}
                  />
                  <text x="16" y={gate === "NOT" ? 94 : 64} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">
                    A={gateA}
                  </text>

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
                      <text x="16" y="124" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700" fill="var(--ink)">
                        B={gateB}
                      </text>
                    </>
                  )}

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
                  <line x1="40" y1="60" x2="120" y2="100" stroke={gateA ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateA ? 3 : 2} />
                  <line x1="40" y1="60" x2="260" y2="48" stroke={gateA ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateA ? 3 : 2} />
                  <line x1="40" y1="160" x2="120" y2="120" stroke={gateB ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateB ? 3 : 2} />
                  <line x1="40" y1="160" x2="260" y2="172" stroke={gateB ? "var(--accent)" : "var(--border-strong)"} strokeWidth={gateB ? 3 : 2} />

                  <line x1="205" y1="110" x2="260" y2="68" stroke={nandXor.n1 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n1 ? 3 : 2} />
                  <line x1="205" y1="110" x2="260" y2="152" stroke={nandXor.n1 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n1 ? 3 : 2} />

                  <line x1="345" y1="58" x2="405" y2="98" stroke={nandXor.n2 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n2 ? 3 : 2} />
                  <line x1="345" y1="162" x2="405" y2="122" stroke={nandXor.n3 ? "var(--accent)" : "var(--border-strong)"} strokeWidth={nandXor.n3 ? 3 : 2} />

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
                        fill="var(--surface)"
                      />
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
                {gate} Rule Cheat-Sheet
              </div>
              <table className="w-full font-mono text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                    <th className="py-1.5 text-left">A</th>
                    {gate !== "NOT" && <th className="py-1.5 text-left">B</th>}
                    <th className="py-1.5 text-right">Result</th>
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
                <span className="text-[var(--ink-muted)]">First Number (A)</span>
                <strong className="text-[var(--ink)]">
                  {adderA} (switches: {adderA.toString(2).padStart(4, "0")})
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
                <span className="text-[var(--ink-muted)]">Second Number (B)</span>
                <strong className="text-[var(--ink)]">
                  {adderB} (switches: {adderB.toString(2).padStart(4, "0")})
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

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Click any Bit Adder below to peek inside it
              </span>
              <span
                className={`rounded-full px-3 py-0.5 font-mono text-xs font-semibold ${
                  ripple.overflow
                    ? "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                    : "bg-[var(--accent-soft)] text-[var(--accent)]"
                }`}
              >
                {ripple.aVal} + {ripple.bVal} = {ripple.sum4}
                {ripple.overflow ? " (OVERFLOW! Exceeded 4-bit limit of 15)" : " (Fits in 4 switches)"}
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
                      <span className="font-bold text-[var(--ink)]">Bit {bit} (FA{bit})</span>
                      <span className="text-[10px] text-[var(--ink-muted)]">worth {1 << bit}</span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">Inputs A, B:</span>
                        <span className="text-[var(--ink)]">{st.a}, {st.b}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">Carry In:</span>
                        <span className={st.cin ? "font-bold text-[var(--accent)]" : "text-[var(--ink-muted)]"}>
                          {st.cin}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-muted)]">Carry Left:</span>
                        <span className={st.cout ? "font-bold text-[var(--accent-danger)]" : "text-[var(--ink-muted)]"}>
                          {st.cout}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2.5 rounded bg-[var(--surface)] py-1 text-center font-bold text-[var(--ink)]">
                      Answer Bit = {st.sum}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3 font-mono text-xs">
              <div className="font-semibold text-[var(--ink)]">
                Inside Bit {selectedBit} Adder (FA{selectedBit}):
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                <div>XOR1 (A^B) = <strong>{inspectedStage.xor1}</strong></div>
                <div>AND1 (A&amp;B) = <strong>{inspectedStage.and1}</strong></div>
                <div>AND2 (Carry&amp;XOR1) = <strong>{inspectedStage.and2}</strong></div>
                <div>OR (Carry Left) = <strong className="text-[var(--accent)]">{inspectedStage.cout}</strong></div>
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
                Action (ALU Op)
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
                First Hand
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
                Second Hand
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
                Save Result In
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
              Run 1 Step (Pulse)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Register File & Flags */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Fast Working Hands (Registers R0..R3)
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
                      <span>Hand R{idx}</span>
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
                  Dashboard Warning Lights (Flags)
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
                      {f.label}: {f.on ? "ON" : "off"}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 16-Byte Clickable RAM Grid */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Pantry Lockers (16-Byte RAM)
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  Click any locker to save R{aluDest}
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
                Micro-Step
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
                1 Full Line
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
              <span>Speed: {cpuHz} beats/sec</span>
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
            <div className="xl:col-span-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                <span>Recipe Lines ({CPU_PRESETS[cpuPreset].name})</span>
                <span>Bookmark (PC) = {cpuState.pc}</span>
              </div>
              <div className="max-h-[290px] overflow-y-auto space-y-1 font-mono text-xs">
                {cpuState.program.map((inst, idx) => {
                  const isCurrent = idx === cpuState.pc && cpuState.phase !== "HALTED";
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                        isCurrent
                          ? "bg-[var(--accent-soft)] font-semibold text-[var(--ink)] ring-1 ring-[var(--accent)]"
                          : "text-[var(--ink-muted)]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 shrink-0 text-[10px] opacity-70">{idx.toString().padStart(2, "0")}</span>
                        <span className="shrink-0 text-[var(--ink)]">{inst.asm}</span>
                      </div>
                      <span className="truncate text-[10px] text-[var(--ink-muted)]">{inst.comment}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-6 space-y-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                  Working Hands (Registers R0..R3)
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
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-[var(--ink-muted)]">
                  Data Memory Lockers (RAM 0x00 .. 0x0F)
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
