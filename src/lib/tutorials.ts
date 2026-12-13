export type TutorialId = "internet" | "computer" | "payments";
export type LearningLevel = "beginner" | "technical";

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
  everydayQuestion: string;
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
    everydayQuestion:
      "When you type a website name and press Enter, how does a page travel from halfway across the world to your screen in under a second?",
    thesis:
      "Follow a single web request step by step: looking up an address, splitting messages into postcards, fixing lost mail, locking secrets in public, and racing the speed of light.",
    accentVar: "var(--accent-internet)",
    accentSoftVar: "var(--accent-internet-soft)",
    disciplines: ["Everyday Tech", "Routing Logic", "Secret Math"],
    estimatedMinutes: 12,
    steps: [
      { id: "internet-1", index: 0, shortTitle: "Finding the Address", title: "Finding the Address (DNS)" },
      { id: "internet-2", index: 1, shortTitle: "Splitting & Routing", title: "Splitting & Routing Mail (Packets)" },
      { id: "internet-3", index: 2, shortTitle: "Guaranteed Delivery", title: "Making Sure Nothing Gets Lost (TCP)" },
      { id: "internet-4", index: 3, shortTitle: "Secret Codes", title: "Secret Codes in Public (HTTPS)" },
      { id: "internet-5", index: 4, shortTitle: "Speed of Light", title: "Why Distance Slows Pages (HTTP)" },
    ],
  },
  {
    id: "computer",
    number: "02",
    shortTitle: "Computers",
    title: "How a Computer Works",
    everydayQuestion:
      "How does a piece of silicon that only understands ON and OFF electricity play videos, add numbers, and run apps?",
    thesis:
      "Start with simple light switches and build all the way up to tiny decision gates, a binary calculator, a kitchen-counter workspace, and a live step-by-step processor.",
    accentVar: "var(--accent-computer)",
    accentSoftVar: "var(--accent-computer-soft)",
    disciplines: ["Light Switches", "Logic Puzzles", "How CPUs Think"],
    estimatedMinutes: 15,
    steps: [
      { id: "computer-1", index: 0, shortTitle: "Counting with Switches", title: "Counting with Switches (Binary)" },
      { id: "computer-2", index: 1, shortTitle: "Decision Makers", title: "Tiny Decision Makers (Logic Gates)" },
      { id: "computer-3", index: 2, shortTitle: "Teaching Silicon to Add", title: "Teaching Silicon to Add (4-Bit Adder)" },
      { id: "computer-4", index: 3, shortTitle: "Calculator & Workspace", title: "Calculator & Workspace (ALU & RAM)" },
      { id: "computer-5", index: 4, shortTitle: "Following a Recipe", title: "Following a Recipe Line by Line (CPU)" },
    ],
  },
  {
    id: "payments",
    number: "03",
    shortTitle: "Card Payments",
    title: "The 4-Party Payment Model",
    everydayQuestion:
      "When you tap your card for a $5 coffee, who actually approves it in 1 second, where does the fee go, and when does real money move?",
    thesis:
      "See the four institutions behind every tap, watch the 1-second approval check, discover how banks settle tabs overnight, and learn who pays when something goes wrong.",
    accentVar: "var(--accent-payments)",
    accentSoftVar: "var(--accent-payments-soft)",
    disciplines: ["Everyday Money", "Bank Rules", "Card Fees"],
    estimatedMinutes: 12,
    steps: [
      { id: "payments-1", index: 0, shortTitle: "Who Is Involved", title: "Who Is Involved (The 4 Parties)" },
      { id: "payments-2", index: 1, shortTitle: "1-Second Approval", title: "The 1-Second Approval Check" },
      { id: "payments-3", index: 2, shortTitle: "Moving Real Cash", title: "Moving Real Cash Overnight (Settlement)" },
      { id: "payments-4", index: 3, shortTitle: "Where Fees Go", title: "Where the Card Fees Go (MDR)" },
      { id: "payments-5", index: 4, shortTitle: "Cancels & Disputes", title: "Cancellations, Refunds & Disputes" },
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
    title: "Digital Locks & Signatures",
    topics: "How websites prove their identity using prime-number puzzles and digital fingerprints.",
  },
  {
    number: "05",
    title: "How GPS Finds Your Phone",
    topics: "Using atomic clocks on satellites and overlapping distance circles to pinpoint you.",
  },
  {
    number: "06",
    title: "How Databases Search Millions of Rows",
    topics: "Why a smart index works like a book's table of contents instead of reading every page.",
  },
];

export const TOTAL_STEPS = TUTORIALS.reduce((sum, t) => sum + t.steps.length, 0);
