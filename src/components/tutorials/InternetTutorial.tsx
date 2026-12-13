"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Globe,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Router,
  ShieldAlert,
  StepForward,
  Zap,
} from "lucide-react";
import {
  computeDiffieHellman,
  computeHttpWaterfall,
  computeShortestPath,
  packetizePayload,
  resolveDns,
  ROUTER_EDGES,
  ROUTER_NODES,
  simulateTcpTransfer,
} from "@/lib/engines/internet";
import { TUTORIAL_BY_ID, type LearningLevel } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface InternetTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
  learningLevel: LearningLevel;
}

const DH_PRESETS = [
  { label: "Small Numbers (p=23, g=5)", p: 23, g: 5 },
  { label: "Medium Numbers (p=47, g=5)", p: 47, g: 5 },
  { label: "Larger Numbers (p=97, g=5)", p: 97, g: 5 },
];

export function InternetTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
  learningLevel,
}: InternetTutorialProps) {
  const tutorial = TUTORIAL_BY_ID.internet;

  // Step 1: DNS state
  const [domain, setDomain] = useState("stripe.com");
  const [cacheWarm, setCacheWarm] = useState(false);

  // Step 2: Packetizer & Dijkstra Routing state
  const [payloadText, setPayloadText] = useState("Hello from my browser!");
  const [mtuBytes, setMtuBytes] = useState(8);
  const [disabledNodes, setDisabledNodes] = useState<string[]>([]);
  const [disabledEdges, setDisabledEdges] = useState<string[]>([]);

  // Step 3: TCP Reliability state
  const [droppedPacket, setDroppedPacket] = useState<number | null>(null);
  const [corruptedPacket, setCorruptedPacket] = useState<number | null>(null);
  const [tcpCursor, setTcpCursor] = useState(3);
  const [tcpPlaying, setTcpPlaying] = useState(false);

  // Step 4: TLS Diffie-Hellman state
  const [dhPresetIdx, setDhPresetIdx] = useState(0);
  const [aliceSecret, setAliceSecret] = useState(6);
  const [bobSecret, setBobSecret] = useState(15);
  const [dhTouched, setDhTouched] = useState({ alice: false, bob: false });

  // Step 5: HTTP Waterfall state
  const [distanceKm, setDistanceKm] = useState(7200);
  const [bandwidthMbps, setBandwidthMbps] = useState(100);
  const [payloadKb, setPayloadKb] = useState(450);
  const [httpVersion, setHttpVersion] = useState<"1.1" | "2">("1.1");

  // Derived simulations
  const dnsResult = useMemo(() => resolveDns(domain, cacheWarm), [domain, cacheWarm]);
  const packets = useMemo(
    () => packetizePayload(payloadText, mtuBytes, "192.168.1.42", dnsResult.ip),
    [payloadText, mtuBytes, dnsResult.ip]
  );
  const baselineRoute = useMemo(() => computeShortestPath([], []), []);
  const activeRoute = useMemo(
    () => computeShortestPath(disabledNodes, disabledEdges),
    [disabledNodes, disabledEdges]
  );
  const tcpSim = useMemo(
    () => simulateTcpTransfer(4, droppedPacket, corruptedPacket),
    [droppedPacket, corruptedPacket]
  );
  const dhPreset = DH_PRESETS[dhPresetIdx];
  const dhResult = useMemo(
    () => computeDiffieHellman(dhPreset.p, dhPreset.g, aliceSecret, bobSecret),
    [dhPreset, aliceSecret, bobSecret]
  );
  const waterfall = useMemo(
    () =>
      computeHttpWaterfall({
        distanceKm,
        bandwidthMbps,
        payloadKb,
        httpVersion,
        cacheWarm,
      }),
    [distanceKm, bandwidthMbps, payloadKb, httpVersion, cacheWarm]
  );

  // TCP autoplay effect
  useEffect(() => {
    if (!tcpPlaying) return;
    if (tcpCursor >= tcpSim.events.length) {
      return;
    }
    const timer = window.setTimeout(() => {
      setTcpCursor((prev) => {
        const next = Math.min(tcpSim.events.length, prev + 1);
        if (next >= tcpSim.events.length) {
          setTcpPlaying(false);
        }
        return next;
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [tcpPlaying, tcpCursor, tcpSim.events.length]);

  // Challenge auto-completion trackers
  useEffect(() => {
    if (cacheWarm) onCompleteStep("internet-1");
  }, [cacheWarm, onCompleteStep]);

  useEffect(() => {
    const rerouted =
      (disabledNodes.length > 0 || disabledEdges.length > 0) &&
      activeRoute.reachable &&
      activeRoute.path.join(">") !== baselineRoute.path.join(">");
    if (rerouted) onCompleteStep("internet-2");
  }, [disabledNodes, disabledEdges, activeRoute, baselineRoute, onCompleteStep]);

  useEffect(() => {
    if (
      (droppedPacket !== null || corruptedPacket !== null) &&
      tcpCursor >= tcpSim.events.length
    ) {
      onCompleteStep("internet-3");
    }
  }, [droppedPacket, corruptedPacket, tcpCursor, tcpSim.events.length, onCompleteStep]);

  useEffect(() => {
    if (dhTouched.alice && dhTouched.bob && dhResult.match) {
      onCompleteStep("internet-4");
    }
  }, [dhTouched, dhResult.match, onCompleteStep]);

  useEffect(() => {
    if (httpVersion === "2" && distanceKm >= 5000) {
      onCompleteStep("internet-5");
    }
  }, [httpVersion, distanceKm, onCompleteStep]);

  const toggleRouterNode = (id: string) => {
    setDisabledNodes((prev) =>
      prev.includes(id) ? prev.filter((n) => n !== id) : [...prev, id]
    );
  };

  const toggleRouterEdge = (id: string) => {
    setDisabledEdges((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]
    );
  };

  const guide: StepGuideContent = useMemo(() => {
    if (activeStep === 0) {
      return {
        summary:
          "Humans remember website names like stripe.com, but computers can only send mail to numbered street addresses (IP addresses). The Domain Name System (DNS) is the global directory that turns a name into its hidden number in milliseconds.",
        everydayAnalogy: {
          title: "Your Phone's Contacts App",
          text: "When you tap 'Mom' on your phone, you do not memorize her 10-digit number — your phone looks it up instantly. If you call a brand-new business, you have to search a directory first. That is the exact difference between a Warm Cache and a Cold DNS Lookup.",
        },
        jargonBuster: [
          {
            term: "DNS (Domain Name System)",
            plainEnglish: "The internet's global phonebook that matches website names to numbered computer addresses.",
          },
          {
            term: "IP Address (IPv4)",
            plainEnglish: "Four numbers (each 0 to 255) that act like a unique street address for a server on the internet.",
          },
          {
            term: "Cache (Warm vs Cold)",
            plainEnglish: "A short-term sticky note on your device. If the address is already written down (Warm), you skip the global search.",
          },
          {
            term: "TTL (Time To Live)",
            plainEnglish: "The expiration timer telling your browser how many seconds to keep that sticky note before checking again.",
          },
        ],
        challengePrompt:
          "Turn on the Memory Shortcut (Warm Cache) and see how much faster the lookup becomes when your device already remembers the address.",
        challengeHint:
          "Click the button at the top-right of the lab labeled 'Memory Shortcut (DNS Cache): Empty — Full Lookup'.",
        challengeDone: completedStepIds.has("internet-1"),
        liveNarration: cacheWarm
          ? `Instant hit! Your device already remembered ${dnsResult.domain} = ${dnsResult.ip} from a recent visit, so it skipped the global search and finished in just 1 millisecond.`
          : `Your device did not have ${dnsResult.domain} saved, so it asked 5 directory servers around the world in sequence (${dnsResult.totalLatencyMs} ms total) to discover the address ${dnsResult.ip}.`,
        mathContent: (
          <CodeMathPanel
            title="Lookup Time & Address Math"
            content={`Each directory hop adds round-trip travel time:\n  Total Time = ${dnsResult.hops.map((h) => `${h.latencyMs}`).join(" + ")} = ${dnsResult.totalLatencyMs} ms\n\nIPv4 Address = ${dnsResult.ip}\nAs 32 ON/OFF bits = ${dnsResult.binaryOctets.join(".")}\nTotal possible IPv4 addresses = 2^32 = 4.29 billion`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Actual DNS Answer Record"
            caption={`Expires in ${dnsResult.ttlSeconds}s`}
            content={`; Browser asks: What is the IP address for ${dnsResult.domain}?\n\n; Answer returned:\n${dnsResult.recordText}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Every saved address has an expiration timer (<span className="font-mono text-[var(--ink)]">TTL</span>). Short timers let companies move websites to backup servers quickly during outages, while longer timers make everyday browsing faster.
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      const sample = packets[0];
      const hasFailure = disabledNodes.length > 0 || disabledEdges.length > 0;
      return {
        summary:
          "Instead of sending a whole webpage in one giant blob, the internet chops your message into tiny numbered pieces called packets. Smart intersections called routers automatically steer each packet along the fastest open road — even if a cable gets cut.",
        everydayAnalogy: {
          title: "Mailing a Book as Numbered Postcards",
          text: "Imagine ripping a short letter into 4 numbered postcards and mailing them. If a highway bridge closes halfway there, the post office simply routes the remaining postcards over a detour road, and your friend puts #1, #2, #3, #4 back together.",
        },
        jargonBuster: [
          {
            term: "Packet",
            plainEnglish: "One small numbered chunk of your message, stamped with 'From' and 'To' addresses.",
          },
          {
            term: "MTU (Envelope Size)",
            plainEnglish: "The maximum number of characters/bytes allowed inside a single packet envelope.",
          },
          {
            term: "Router & Dijkstra's Algorithm",
            plainEnglish: "Network intersections that automatically calculate the shortest, fastest open path across the map.",
          },
          {
            term: "Checksum (Tamper Seal)",
            plainEnglish: "A quick math fingerprint stamped on each packet so the receiver can tell if a bit got garbled in transit.",
          },
        ],
        challengePrompt:
          "Simulate a broken internet cable or offline router by clicking one of the middle routers on the map, and watch traffic automatically detour.",
        challengeHint:
          "Click the box labeled 'IXP North' (top middle of the map) or click any line with a millisecond badge to cut it.",
        challengeDone: completedStepIds.has("internet-2"),
        liveNarration: !activeRoute.reachable
          ? "You cut all paths between Client GW and Origin Edge! Right now the network is split in two — click 'Repair All' or re-enable a router to restore traffic."
          : hasFailure
            ? `Detour active! Because you disabled part of the primary path, routers recalculated a backup route (${activeRoute.path.join(" -> ")}) in ${activeRoute.totalLatencyMs} ms instead of ${baselineRoute.totalLatencyMs} ms.`
            : `Your message is split into ${packets.length} small packets (${mtuBytes} bytes each). Currently they glide along the fastest path (${activeRoute.totalLatencyMs} ms) through IXP North.`,
        mathContent: (
          <CodeMathPanel
            title="Tamper Seal (Checksum) & Shortest Path"
            content={`Packet #1 characters are added as 16-bit numbers:\n  Raw Sum       = 0x${sample.checksum.sum.toString(16).toUpperCase()}\n  Tamper Seal   = ${sample.checksum.hex} (flipped bits)\n\nFastest Open Route Cost = ${activeRoute.reachable ? `${activeRoute.totalLatencyMs} ms` : "No path open"}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Inside Packet #1"
            caption={`${sample.bytes.length} bytes`}
            content={`FROM     : ${sample.srcIp}\nTO       : ${sample.dstIp}\nPIECE    : ${sample.seq} of ${sample.totalPackets}\nSEAL     : ${sample.checksum.hex}\nRAW HEX  : ${sample.hexBytes.join(" ")}\nMESSAGE  : "${sample.payloadText}"`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            This detour design is why the internet does not collapse when an undersea fiber cable gets snagged by a ship anchor — routers simply pick the next shortest path on the graph.
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      const visibleEvents = tcpSim.events.slice(0, tcpCursor);
      const lastEv = visibleEvents[visibleEvents.length - 1];
      return {
        summary:
          "Basic internet packets can vanish in traffic jams or arrive with garbled letters. TCP is the polite delivery agreement that starts with a 3-step 'Can you hear me?' handshake, numbers every piece, and automatically resends anything that goes missing.",
        everydayAnalogy: {
          title: "Registered Mail with Delivery Receipts",
          text: "Before mailing valuables, you call your friend ('Ready?' -> 'Yes, ready!' -> 'Sending now!'). After every box arrives, they text back 'Got box #1!'. If box #2 never shows up, they text 'Still waiting for #2!' so you ship a fresh copy.",
        },
        jargonBuster: [
          {
            term: "3-Way Handshake (SYN / SYN-ACK / ACK)",
            plainEnglish: "The quick 3-message greeting two computers exchange before sending real data.",
          },
          {
            term: "Sequence & ACK Numbers",
            plainEnglish: "Page numbers stamped on every piece so the receiver knows the exact order and what is missing.",
          },
          {
            term: "Retransmission",
            plainEnglish: "Automatically re-sending a lost or garbled piece until the receiver confirms it arrived cleanly.",
          },
          {
            term: "Congestion Window (cwnd)",
            plainEnglish: "The sender's speed limit. If a packet gets lost, TCP slows down by half so it does not worsen a traffic jam.",
          },
        ],
        challengePrompt:
          "Cause a delivery problem by losing Postcard #2 or smudging Postcard #3, then click 'Play All' to watch TCP automatically fix the mistake.",
        challengeHint:
          "Click 'Lose Postcard #2 (Drop Packet)' at the top left, then click the blue 'Play All' button.",
        challengeDone: completedStepIds.has("internet-3"),
        liveNarration: lastEv
          ? `Step ${tcpCursor} of ${tcpSim.events.length}: ${lastEv.note}`
          : "Click Step or Play All to watch the Client and Server greet each other and deliver all 4 numbered pieces.",
        mathContent: (
          <CodeMathPanel
            title="Tracking Missing Bytes & Speed Limit"
            content={`Next Expected Byte = Current Page (SEQ) + Piece Size\nCurrent Event      = ${lastEv ? `${lastEv.type} (SEQ=${lastEv.seq}, ACK=${lastEv.ack})` : "Waiting"}\nCurrent Speed Cap  = ${lastEv ? lastEv.cwnd : 1} packets at once\nResent Pieces      = ${tcpSim.retransmissions}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="How TCP Decides to Resend"
            content={`if (tamperSealFailed || packetMissing) {\n  // Ask sender to resend this exact piece\n  sendReceipt("Still waiting for " + expectedByte);\n} else {\n  savePieceInOrder(packet);\n  expectedByte += packet.length;\n  sendReceipt("Got it! Send " + expectedByte);\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Whenever a packet disappears, TCP treats it as a sign of road congestion and cuts its sending speed in half — keeping billions of devices from overwhelming the internet at once.
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "When you log into your bank over public Wi-Fi, strangers can see every packet flying through the air. HTTPS solves this using a clever one-way math trick (Diffie-Hellman) that lets your browser and the bank agree on a secret password in plain sight.",
        everydayAnalogy: {
          title: "Mixing Secret Paint Colors in Public",
          text: "Suppose you and a friend start with public yellow paint. You secretly add red (making orange) and mail it; they secretly add blue (making green) and mail it. You add your secret red to their green, and they add their secret blue to your orange — you both get the exact same secret brown, while an eavesdropper cannot un-mix the paint!",
        },
        jargonBuster: [
          {
            term: "HTTPS / TLS 1.3",
            plainEnglish: "The padlock in your browser bar that scrambles data so Wi-Fi snoops only see gibberish.",
          },
          {
            term: "Modulo (mod p)",
            plainEnglish: "Clock arithmetic: divide by p and keep only the remainder. Easy to go forward, brutally hard to reverse.",
          },
          {
            term: "Shared Secret (S)",
            plainEnglish: "The identical lockbox key both sides independently arrive at without ever sending it over the wire.",
          },
        ],
        challengePrompt:
          "Slide BOTH Alice's secret number and Bob's secret number to new values and verify that both still end up with the exact same Shared Key.",
        challengeHint:
          "Drag the 'Alice Secret Number' slider on the left AND the 'Bob Secret Number' slider on the right.",
        challengeDone: completedStepIds.has("internet-4"),
        liveNarration: `Alice picked secret ${aliceSecret} and Bob picked secret ${bobSecret}. Even though Eve on the public wire saw ${dhResult.A} and ${dhResult.B}, both Alice and Bob independently landed on the exact same secret lock key: ${dhResult.aliceShared}!`,
        mathContent: (
          <CodeMathPanel
            title="Why Both Sides Always Match"
            content={`Shared Public Clock: p = ${dhResult.p}, Base g = ${dhResult.g}\n\n1. Alice mixes her secret (${dhResult.aliceSecret}):\n   A = ${dhResult.g}^${dhResult.aliceSecret} mod ${dhResult.p} = ${dhResult.A}  (sent publicly)\n\n2. Bob mixes his secret (${dhResult.bobSecret}):\n   B = ${dhResult.g}^${dhResult.bobSecret} mod ${dhResult.p} = ${dhResult.B}  (sent publicly)\n\n3. Both mix the other's public result with their own secret:\n   Alice: ${dhResult.B}^${dhResult.aliceSecret} mod ${dhResult.p} = ${dhResult.aliceShared}\n   Bob  : ${dhResult.A}^${dhResult.bobSecret} mod ${dhResult.p} = ${dhResult.bobShared}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Fast Modular Power Function"
            content={`// Computes (base ^ secret) % prime safely\nfunction modPow(base: bigint, exp: bigint, mod: bigint) {\n  let res = 1n;\n  base %= mod;\n  while (exp > 0n) {\n    if (exp & 1n) res = (res * base) % mod;\n    exp >>= 1n;\n    base = (base * base) % mod;\n  }\n  return res;\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Real HTTPS uses numbers hundreds of digits long instead of 23. Even the fastest supercomputers on Earth would take longer than the age of the universe to reverse-engineer Alice&apos;s secret from the public wire.
          </p>
        ),
      };
    }

    return {
      summary:
        "Even with the fastest home Wi-Fi money can buy, websites hosted across an ocean still feel slower. Why? Light itself takes physical time to travel through glass fiber cables — and older HTTP/1.1 wastes extra round-trips waiting in line.",
      everydayAnalogy: {
        title: "One Delivery Truck vs Packing One Truck Together",
        text: "HTTP/1.1 is like sending a delivery truck across the country for bread, waiting for it to return, then sending it again for milk. HTTP/2 packs the bread, milk, and eggs onto the same truck at once — cutting out wasted round-trips.",
      },
      jargonBuster: [
        {
          term: "Round-Trip Time (RTT)",
          plainEnglish: "How long a signal takes to travel from your device to the server and back — limited by the speed of light.",
        },
        {
          term: "Bandwidth (Mbps)",
          plainEnglish: "How wide the highway is (how much data fits per second), NOT how fast a single car drives.",
        },
        {
          term: "HTTP/2 Multiplexing",
          plainEnglish: "Sending multiple images, scripts, and styles at the same time over a single connection.",
        },
      ],
      challengePrompt:
        "Keep the distance over 5,000 km (an ocean away) and switch from HTTP/1.1 to HTTP/2 to see how much load time disappears.",
      challengeHint:
        "Make sure 'Distance to Server' is at least 5,000 km, then click the 'HTTP/2' button on the right.",
      challengeDone: completedStepIds.has("internet-5"),
      liveNarration:
        httpVersion === "2"
          ? `With HTTP/2 across ${distanceKm.toLocaleString()} km, files travel together instead of waiting in line — loading the page in ${waterfall.totalMs} ms (each round-trip takes ${waterfall.rttMs} ms at light speed).`
          : `With older HTTP/1.1 across ${distanceKm.toLocaleString()} km, your browser waits through extra back-and-forth trips (${waterfall.rttMs} ms each), stretching total load time to ${waterfall.totalMs} ms. Try switching to HTTP/2!`,
      mathContent: (
        <CodeMathPanel
          title="Speed of Light in Fiber Math"
          content={`Light speed in glass fiber = 200,000 km per second\nOne Round-Trip (there & back) = 2 * ${distanceKm} / 200 + 6 = ${waterfall.rttMs} ms\n\nTotal Page Load (${httpVersion}) = ${waterfall.totalMs} ms\nData in flight at once (BDP) = ${waterfall.bdpKb} KB`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title={`HTTP/${httpVersion} Browser Request & Reply`}
          caption="200 OK"
          content={`Browser asks:\n  GET /index.html HTTP/${httpVersion}\n  Host: ${dnsResult.domain}\n\nServer replies:\n  HTTP/${httpVersion} 200 OK\n  Content-Type: text/html\n  Size: ${payloadKb} KB`}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          Try dragging Bandwidth from 100 Mbps to 1,000 Mbps: notice how little the total time changes on long distances! That is why companies put copies of their websites in nearby cities (CDNs) to shorten physical distance.
        </p>
      ),
    };
  }, [
    activeStep,
    completedStepIds,
    dnsResult,
    cacheWarm,
    packets,
    mtuBytes,
    disabledNodes,
    disabledEdges,
    activeRoute,
    baselineRoute,
    tcpSim,
    tcpCursor,
    aliceSecret,
    bobSecret,
    dhResult,
    distanceKm,
    payloadKb,
    httpVersion,
    waterfall,
  ]);

  const activeEdgeSet = new Set(activeRoute.edgeIds);
  const activeNodeSet = new Set(activeRoute.path);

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
      {/* STEP 1: DNS RESOLUTION */}
      {activeStep === 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(["stripe.com", "github.com", "wikipedia.org"] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDomain(preset)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                    domain === preset
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                aria-label="Try any website name"
                placeholder="type any website..."
                className="w-40 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setCacheWarm((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                cacheWarm
                  ? "border-[var(--accent-payments)] bg-[var(--accent-payments-soft)] text-[var(--ink)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              Memory Shortcut (DNS Cache): {cacheWarm ? "Saved — Instant!" : "Empty — Full Lookup"}
            </button>
          </div>

          {/* DNS Hierarchy Diagram */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Step-by-Step Phonebook Search
              </span>
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent)]">
                Total Time: {dnsResult.totalLatencyMs} ms
              </span>
            </div>

            <div className="space-y-2.5">
              {dnsResult.hops.map((hop, idx) => (
                <div
                  key={hop.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-mono text-xs font-semibold text-white">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--ink)]">
                          {hop.label}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            hop.status === "hit" || hop.status === "answer"
                              ? "bg-[var(--accent-payments-soft)] text-[var(--accent-payments)]"
                              : hop.status === "referral"
                                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                                : "bg-[var(--surface)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {hop.status === "hit"
                            ? "found locally"
                            : hop.status === "answer"
                              ? "final answer"
                              : hop.status === "referral"
                                ? "points next"
                                : "not saved"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{hop.detail}</p>
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-semibold text-[var(--ink)] sm:text-right">
                    +{hop.latencyMs} ms
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* IPv4 Binary Octet Breakdown */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
                The Hidden Street Address (4 Numbers = 32 Bits)
              </span>
              <span className="font-mono text-sm font-semibold text-[var(--ink)]">
                {dnsResult.ip}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {dnsResult.ip.split(".").map((octet, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[var(--border)] bg-[var(--inset)] p-3 text-center"
                >
                  <div className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                    Part {idx + 1} (Octet)
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[var(--ink)]">
                    {octet}
                  </div>
                  <div className="mt-1 font-mono text-xs tracking-wider text-[var(--accent)]">
                    {dnsResult.binaryOctets[idx]}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: PACKET SWITCHING & DIJKSTRA ROUTING */}
      {activeStep === 1 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] pb-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-7">
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Your Message to Send
              </label>
              <input
                type="text"
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-5">
              <div className="mb-1 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <span>Envelope Size (MTU)</span>
                <span className="text-[var(--ink)]">{mtuBytes} letters/piece</span>
              </div>
              <input
                type="range"
                min={4}
                max={24}
                value={mtuBytes}
                onChange={(e) => setMtuBytes(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          {/* Interactive Router Mesh SVG */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                <Router className="h-3.5 w-3.5 text-[var(--accent)]" />
                Click any middle router or road to break it
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    activeRoute.reachable
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                  }`}
                >
                  {activeRoute.reachable
                    ? `Fastest Route: ${activeRoute.totalLatencyMs} ms (Normal ${baselineRoute.totalLatencyMs} ms)`
                    : "Disconnected (No Open Road)"}
                </span>
                {(disabledNodes.length > 0 || disabledEdges.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDisabledNodes([]);
                      setDisabledEdges([]);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink)] hover:bg-[var(--border)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Repair All
                  </button>
                )}
              </div>
            </div>

            <svg
              viewBox="0 0 710 300"
              className="w-full h-auto"
              role="img"
              aria-label="Interactive router map automatically finding the fastest open path"
            >
              {ROUTER_EDGES.map((edge) => {
                const from = ROUTER_NODES.find((n) => n.id === edge.from)!;
                const to = ROUTER_NODES.find((n) => n.id === edge.to)!;
                const isDisabled =
                  disabledEdges.includes(edge.id) ||
                  disabledNodes.includes(edge.from) ||
                  disabledNodes.includes(edge.to);
                const isActive = activeEdgeSet.has(edge.id);
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;

                return (
                  <g
                    key={edge.id}
                    onClick={() => toggleRouterEdge(edge.id)}
                    className="cursor-pointer"
                  >
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke="transparent"
                      strokeWidth={16}
                    />
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={
                        isDisabled
                          ? "var(--accent-danger)"
                          : isActive
                            ? "var(--accent)"
                            : "var(--border-strong)"
                      }
                      strokeWidth={isActive ? 3.5 : 2}
                      strokeDasharray={isDisabled ? "4 5" : undefined}
                      className={isActive ? "animate-packet-flow" : undefined}
                      opacity={isDisabled ? 0.5 : 1}
                    />
                    <rect
                      x={midX - 20}
                      y={midY - 10}
                      width={40}
                      height={20}
                      rx={4}
                      fill="var(--surface)"
                      stroke={isDisabled ? "var(--accent-danger)" : "var(--border)"}
                    />
                    <text
                      x={midX}
                      y={midY + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill={isDisabled ? "var(--accent-danger)" : "var(--ink-muted)"}
                    >
                      {isDisabled ? "CUT" : `${edge.latencyMs}ms`}
                    </text>
                  </g>
                );
              })}

              {ROUTER_NODES.map((node) => {
                const isDisabled = disabledNodes.includes(node.id);
                const isActive = activeNodeSet.has(node.id);
                return (
                  <g
                    key={node.id}
                    onClick={() => {
                      if (!node.locked) toggleRouterNode(node.id);
                    }}
                    className={node.locked ? "cursor-default" : "cursor-pointer"}
                  >
                    <rect
                      x={node.x - 48}
                      y={node.y - 22}
                      width={96}
                      height={44}
                      rx={8}
                      fill="var(--surface)"
                    />
                    <rect
                      x={node.x - 48}
                      y={node.y - 22}
                      width={96}
                      height={44}
                      rx={8}
                      fill={
                        isDisabled
                          ? "var(--accent-danger-soft)"
                          : isActive
                            ? "var(--accent-soft)"
                            : "var(--surface)"
                      }
                      stroke={
                        isDisabled
                          ? "var(--accent-danger)"
                          : isActive
                            ? "var(--accent)"
                            : "var(--border-strong)"
                      }
                      strokeWidth={isActive || isDisabled ? 2 : 1.5}
                    />
                    <text
                      x={node.x}
                      y={node.y - 2}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fontFamily="var(--font-sans)"
                      fill="var(--ink)"
                    >
                      {node.label}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 13}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fill={isDisabled ? "var(--accent-danger)" : "var(--ink-muted)"}
                    >
                      {isDisabled ? "OFFLINE" : node.locked ? "ENDPOINT" : "CLICK TO CUT"}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Generated Packets Strip */}
          <div className="space-y-2">
            <div className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Your Message Sliced into {packets.length} Numbered Postcards (Packets)
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {packets.map((pkt) => (
                <div
                  key={pkt.seq}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                    <span className="font-semibold text-[var(--accent)]">
                      Postcard #{pkt.seq} of {pkt.totalPackets}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Seal {pkt.checksum.hex}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-[var(--ink)]">
                    &quot;{pkt.payloadText}&quot;
                  </div>
                  <div className="mt-1 truncate text-[10px] text-[var(--ink-muted)]">
                    Bytes: {pkt.hexBytes.join(" ")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: TCP HANDSHAKE & RELIABILITY */}
      {activeStep === 2 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDroppedPacket((prev) => (prev === 2 ? null : 2));
                  setCorruptedPacket(null);
                  setTcpCursor(3);
                  setTcpPlaying(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                  droppedPacket === 2
                    ? "border-[var(--accent-danger)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {droppedPacket === 2 ? "Losing Postcard #2 (Active)" : "Lose Postcard #2 (Drop Packet)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCorruptedPacket((prev) => (prev === 3 ? null : 3));
                  setDroppedPacket(null);
                  setTcpCursor(3);
                  setTcpPlaying(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                  corruptedPacket === 3
                    ? "border-[var(--accent-danger)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--inset)]"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {corruptedPacket === 3 ? "Smudging Postcard #3 (Active)" : "Smudge Postcard #3 (Corrupt)"}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (tcpCursor >= tcpSim.events.length) {
                    setTcpCursor(1);
                  }
                  setTcpPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
              >
                {tcpPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {tcpPlaying ? "Pause" : "Play All"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTcpPlaying(false);
                  setTcpCursor((c) => Math.min(tcpSim.events.length, c + 1));
                }}
                disabled={tcpCursor >= tcpSim.events.length}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)] disabled:opacity-40"
              >
                <StepForward className="h-3.5 w-3.5" />
                Next Step
              </button>
              <button
                type="button"
                onClick={() => {
                  setTcpPlaying(false);
                  setTcpCursor(1);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--inset)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            </div>
          </div>

          {/* Sequence Ladder */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 grid grid-cols-12 border-b border-[var(--border)] pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <div className="col-span-4">Your Device (Sender)</div>
              <div className="col-span-4 text-center">Delivery Log</div>
              <div className="col-span-4 text-right">Website (Receiver)</div>
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {tcpSim.events.slice(0, tcpCursor).map((ev) => {
                const isClientToServer = ev.direction === "client-to-server";
                const isError = ev.status === "dropped" || ev.status === "corrupted";
                const isRetransmit = ev.status === "retransmitted";
                return (
                  <div
                    key={ev.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      isError
                        ? "border-[var(--accent-danger)] bg-[var(--accent-danger-soft)]"
                        : isRetransmit
                          ? "border-[var(--accent-computer)] bg-[var(--accent-computer-soft)]"
                          : "border-[var(--border)] bg-[var(--inset)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="font-semibold text-[var(--ink)]">
                        {isClientToServer ? "YOU -> WEBSITE" : "WEBSITE -> YOU"}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          isError
                            ? "bg-[var(--accent-danger)] text-white"
                            : isRetransmit
                              ? "bg-[var(--accent-computer)] text-white"
                              : "bg-[var(--accent)] text-white"
                        }`}
                      >
                        {ev.type}
                        {ev.packetIndex ? ` #${ev.packetIndex}` : ""}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Page={ev.seq} Receipt={ev.ack} Speed={ev.cwnd}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{ev.note}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 font-mono text-xs">
              <span className="text-[var(--ink-muted)]">
                Showing {tcpCursor} of {tcpSim.events.length} messages
              </span>
              <span className="text-[var(--ink)]">
                Final Order Received:{" "}
                <strong className="text-[var(--accent-payments)]">
                  [{tcpSim.deliveredOrder.join(", ")}]
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: TLS 1.3 DIFFIE-HELLMAN */}
      {activeStep === 3 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {DH_PRESETS.map((preset, idx) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setDhPresetIdx(idx);
                    setAliceSecret((a) => Math.min(a, preset.p - 2));
                    setBobSecret((b) => Math.min(b, preset.p - 2));
                  }}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                    dhPresetIdx === idx
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-payments-soft)] px-3 py-1 font-mono text-xs font-semibold text-[var(--accent-payments)]">
              <Lock className="h-3.5 w-3.5" />
              Matching Secret Key = {dhResult.aliceShared}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Alice Private */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Alice (Your Browser) — Private
              </div>
              <div>
                <div className="flex justify-between font-mono text-xs">
                  <span>Alice Secret Number (a)</span>
                  <strong>{aliceSecret}</strong>
                </div>
                <input
                  type="range"
                  min={2}
                  max={dhPreset.p - 2}
                  value={aliceSecret}
                  onChange={(e) => {
                    setAliceSecret(Number(e.target.value));
                    setDhTouched((t) => ({ ...t, alice: true }));
                  }}
                  className="mt-1 w-full"
                />
              </div>
              <div className="rounded bg-[var(--inset)] p-2.5 font-mono text-xs space-y-1">
                <div className="text-[var(--ink-muted)]">1. Mix public base ({dhResult.g}) with secret:</div>
                <div>
                  Sends Public Mix A = <strong>{dhResult.A}</strong>
                </div>
                <div className="pt-1 text-[var(--ink-muted)]">2. Mix Bob&apos;s public B ({dhResult.B}) with her secret:</div>
                <div className="text-[var(--accent-payments)] font-semibold">
                  Final Secret Key = {dhResult.aliceShared}
                </div>
              </div>
            </div>

            {/* Public Wire (Eve) */}
            <div className="rounded-lg border border-dashed border-[var(--accent-danger)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-danger)]">
                Public Wi-Fi (Eve Listening)
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Eve sees every public number flying across the air, but she never sees Alice&apos;s secret or Bob&apos;s secret.
              </p>
              <div className="rounded bg-[var(--inset)] p-3 font-mono text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Public Clock (p):</span>
                  <span>{dhResult.eveObserved.p}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Public Base (g):</span>
                  <span>{dhResult.eveObserved.g}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Alice&apos;s Public Mix (A):</span>
                  <strong>{dhResult.eveObserved.A}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Bob&apos;s Public Mix (B):</span>
                  <strong>{dhResult.eveObserved.B}</strong>
                </div>
                <div className="border-t border-[var(--border)] pt-1.5 text-[11px] text-[var(--accent-danger)]">
                  Eve cannot un-mix A &amp; B to get Secret Key ({dhResult.aliceShared})
                </div>
              </div>
            </div>

            {/* Bob Private */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Bob (Bank Website) — Private
              </div>
              <div>
                <div className="flex justify-between font-mono text-xs">
                  <span>Bob Secret Number (b)</span>
                  <strong>{bobSecret}</strong>
                </div>
                <input
                  type="range"
                  min={2}
                  max={dhPreset.p - 2}
                  value={bobSecret}
                  onChange={(e) => {
                    setBobSecret(Number(e.target.value));
                    setDhTouched((t) => ({ ...t, bob: true }));
                  }}
                  className="mt-1 w-full"
                />
              </div>
              <div className="rounded bg-[var(--inset)] p-2.5 font-mono text-xs space-y-1">
                <div className="text-[var(--ink-muted)]">1. Mix public base ({dhResult.g}) with secret:</div>
                <div>
                  Sends Public Mix B = <strong>{dhResult.B}</strong>
                </div>
                <div className="pt-1 text-[var(--ink-muted)]">2. Mix Alice&apos;s public A ({dhResult.A}) with his secret:</div>
                <div className="text-[var(--accent-payments)] font-semibold">
                  Final Secret Key = {dhResult.bobShared}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: HTTP WATERFALL */}
      {activeStep === 4 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 border-b border-[var(--border)] pb-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Distance to Server</span>
                <strong className="text-[var(--ink)]">{distanceKm.toLocaleString()} km</strong>
              </div>
              <input
                type="range"
                min={500}
                max={15000}
                step={500}
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Internet Speed</span>
                <strong className="text-[var(--ink)]">{bandwidthMbps} Mbps</strong>
              </div>
              <input
                type="range"
                min={10}
                max={1000}
                step={10}
                value={bandwidthMbps}
                onChange={(e) => setBandwidthMbps(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[11px] text-[var(--ink-muted)]">
                <span>Page Size</span>
                <strong className="text-[var(--ink)]">{payloadKb} KB</strong>
              </div>
              <input
                type="range"
                min={50}
                max={2000}
                step={50}
                value={payloadKb}
                onChange={(e) => setPayloadKb(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <div className="mb-1 font-mono text-[11px] text-[var(--ink-muted)]">
                Delivery Style (HTTP)
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-[var(--border)] bg-[var(--inset)] p-0.5">
                {(["1.1", "2"] as const).map((ver) => (
                  <button
                    key={ver}
                    type="button"
                    onClick={() => setHttpVersion(ver)}
                    className={`rounded py-1 font-mono text-xs font-medium transition-colors ${
                      httpVersion === ver
                        ? "bg-[var(--accent)] text-white"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    HTTP/{ver}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Waterfall Gantt Chart */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Every Millisecond From Pressing Enter to Seeing the Page
              </span>
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="text-[var(--ink-muted)]">
                  1 Round-Trip: <strong className="text-[var(--ink)]">{waterfall.rttMs} ms</strong>
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                  Total Load: {waterfall.totalMs} ms
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {waterfall.phases.map((phase) => {
                const leftPct = (phase.startMs / waterfall.totalMs) * 100;
                const widthPct = Math.max(1.5, (phase.durationMs / waterfall.totalMs) * 100);
                return (
                  <div key={phase.id} className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="text-[var(--ink)]">{phase.label}</span>
                      <span className="text-[var(--ink-muted)]">{phase.durationMs} ms</span>
                    </div>
                    <div className="relative h-5 w-full overflow-hidden rounded bg-[var(--inset)]">
                      <div
                        className="absolute top-0 bottom-0 rounded transition-all duration-300"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: phase.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </TutorialShell>
  );
}
