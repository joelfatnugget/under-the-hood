export type TutorialId = "internet" | "computer" | "payments";

export interface TutorialStepMeta {
  id: string;
  index: number;
  shortTitle: string;
  title: string;
}

export interface TutorialMeta {
  id: TutorialId;
  number: string;
  shortTitle: string;
  title: string;
  thesis: string;
  accentVar: string;
  accentSoftVar: string;
  disciplines: string[];
  estimatedMinutes: number;
  steps: TutorialStepMeta[];
}

export const TUTORIALS: TutorialMeta[] = [
  {
    id: "internet",
    number: "01",
    shortTitle: "The Internet",
    title: "How the Internet Works",
    thesis:
      "Trace a single request from human-readable domain names through IP packet switching, Dijkstra routing, TCP reliability, and Diffie-Hellman encryption.",
    accentVar: "var(--accent-internet)",
    accentSoftVar: "var(--accent-internet-soft)",
    disciplines: ["Networking", "Graph Theory", "Modular Math"],
    estimatedMinutes: 12,
    steps: [
      { id: "internet-1", index: 0, shortTitle: "DNS Lookup", title: "DNS Resolution & IPv4 Octets" },
      { id: "internet-2", index: 1, shortTitle: "Packets & Routing", title: "Packet Switching, Checksums & Dijkstra" },
      { id: "internet-3", index: 2, shortTitle: "TCP Reliability", title: "TCP 3-Way Handshake & Retransmission" },
      { id: "internet-4", index: 3, shortTitle: "TLS Math", title: "HTTPS & Diffie-Hellman Key Exchange" },
      { id: "internet-5", index: 4, shortTitle: "HTTP Waterfall", title: "HTTP/2 Multiplexing & Speed of Light" },
    ],
  },
  {
    id: "computer",
    number: "02",
    shortTitle: "How Computers Work",
    title: "How a Computer Works",
    thesis:
      "Build a working machine from raw binary voltage up through universal NAND gates, ripple-carry silicon adders, ALU flags, and a live Fetch-Decode-Execute CPU.",
    accentVar: "var(--accent-computer)",
    accentSoftVar: "var(--accent-computer-soft)",
    disciplines: ["Boolean Logic", "Binary Math", "CPU Architecture"],
    estimatedMinutes: 15,
    steps: [
      { id: "computer-1", index: 0, shortTitle: "Binary & Bits", title: "Binary, Two's Complement & ASCII" },
      { id: "computer-2", index: 1, shortTitle: "Logic Gates", title: "Transistors, Gates & NAND Universality" },
      { id: "computer-3", index: 2, shortTitle: "4-Bit Adder", title: "Half Adders to 4-Bit Ripple-Carry Adder" },
      { id: "computer-4", index: 3, shortTitle: "ALU & RAM", title: "Registers, ALU Operations & Status Flags" },
      { id: "computer-5", index: 4, shortTitle: "Live CPU", title: "The Fetch-Decode-Execute CPU Cycle" },
    ],
  },
  {
    id: "payments",
    number: "03",
    shortTitle: "4-Party Payments",
    title: "The 4-Party Payment Model",
    thesis:
      "Inspect the 1.2-second ISO 8583 authorization round-trip, T+1 multilateral clearing math, interchange fee economics, and 3DS2 chargeback liability shifts.",
    accentVar: "var(--accent-payments)",
    accentSoftVar: "var(--accent-payments-soft)",
    disciplines: ["FinTech", "Double-Entry Accounting", "ISO 8583"],
    estimatedMinutes: 12,
    steps: [
      { id: "payments-1", index: 0, shortTitle: "4-Party Map", title: "Meet the 4 Parties & Card Network" },
      { id: "payments-2", index: 1, shortTitle: "Authorization", title: "Real-Time Authorization & ISO 8583" },
      { id: "payments-3", index: 2, shortTitle: "Clearing & Ledger", title: "Multilateral Netting & Settlement Ledger" },
      { id: "payments-4", index: 3, shortTitle: "Fee Economics", title: "Interchange, Scheme Fees & MDR Math" },
      { id: "payments-5", index: 4, shortTitle: "Disputes & 3DS2", title: "Voids, Refunds, Chargebacks & 3DS2" },
    ],
  },
];

export const TUTORIAL_BY_ID: Record<TutorialId, TutorialMeta> = {
  internet: TUTORIALS[0],
  computer: TUTORIALS[1],
  payments: TUTORIALS[2],
};

export interface UpcomingModule {
  number: string;
  title: string;
  topics: string;
}

export const UPCOMING_MODULES: UpcomingModule[] = [
  {
    number: "04",
    title: "Public-Key Cryptography & Signatures",
    topics: "RSA prime factoring, SHA-256 avalanche effect, and certificate chains.",
  },
  {
    number: "05",
    title: "GPS & 3D Trilateration",
    topics: "Atomic clocks, relativistic time dilation, and intersecting spheres in space.",
  },
  {
    number: "06",
    title: "Database B-Trees & Query Planners",
    topics: "Page splits, O(log n) disk seeks, and cost-based index selection.",
  },
];

export const TOTAL_STEPS = TUTORIALS.reduce((sum, t) => sum + t.steps.length, 0);
