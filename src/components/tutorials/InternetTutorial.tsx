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
import { TUTORIAL_BY_ID } from "@/lib/tutorials";
import { TutorialShell, type StepGuideContent } from "@/components/TutorialShell";
import { CodeMathPanel } from "@/components/CodeMathPanel";

interface InternetTutorialProps {
  activeStep: number;
  onSelectStep: (step: number) => void;
  completedStepIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  sandboxMode: boolean;
  onToggleSandbox: (sandbox: boolean) => void;
}

const DH_PRESETS = [
  { label: "p=23, g=5 (Classic)", p: 23, g: 5 },
  { label: "p=47, g=5 (Medium)", p: 47, g: 5 },
  { label: "p=97, g=5 (Larger)", p: 97, g: 5 },
];

export function InternetTutorial({
  activeStep,
  onSelectStep,
  completedStepIds,
  onCompleteStep,
  sandboxMode,
  onToggleSandbox,
}: InternetTutorialProps) {
  const tutorial = TUTORIAL_BY_ID.internet;

  // Step 1: DNS state
  const [domain, setDomain] = useState("stripe.com");
  const [cacheWarm, setCacheWarm] = useState(false);

  // Step 2: Packetizer & Dijkstra Routing state
  const [payloadText, setPayloadText] = useState("GET /v1/charges HTTP/1.1");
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

  // Build step-specific guide content
  const guide: StepGuideContent = useMemo(() => {
    if (activeStep === 0) {
      return {
        summary:
          "Computers route traffic using 32-bit IPv4 (or 128-bit IPv6) numbers, not English domain names. DNS resolves a hostname by walking a global hierarchy of nameservers — unless a recent answer is still alive in cache (TTL).",
        challengePrompt:
          "Switch DNS Cache from Cold to Warm and watch the 5-hop global lookup collapse to a 1 ms local memory hit.",
        challengeDone: completedStepIds.has("internet-1"),
        mathContent: (
          <CodeMathPanel
            title="DNS Latency & 32-Bit IPv4"
            content={`Total Latency = sum(hop_rtt) = ${dnsResult.totalLatencyMs} ms\nIPv4 Dotted   = ${dnsResult.ip}\n32-Bit Binary = ${dnsResult.binaryOctets.join(".")}\nAddress Space = 2^32 = 4,294,967,296 addresses`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="DNS Wire Record (A)"
            caption={`TTL ${dnsResult.ttlSeconds}s`}
            content={`; QUESTION SECTION\n;${dnsResult.domain}.        IN   A\n\n; ANSWER SECTION\n${dnsResult.recordText}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Every DNS record carries a <span className="font-mono text-[var(--ink)]">TTL</span> (Time To Live). Short TTLs (like 60s) allow fast failover during outages, while longer TTLs reduce global lookup latency and resolver load.
          </p>
        ),
      };
    }

    if (activeStep === 1) {
      const sample = packets[0];
      return {
        summary:
          "Rather than reserving a dedicated wire like old telephone circuits, the internet slices your message into small IP packets. Each router independently runs shortest-path graph algorithms (like Dijkstra / OSPF) to forward packets around congestion or cut fiber cables.",
        challengePrompt:
          "Click any intermediate router (e.g. IXP North) or fiber link in the mesh to simulate a failure and force Dijkstra to compute an alternate route.",
        challengeDone: completedStepIds.has("internet-2"),
        mathContent: (
          <CodeMathPanel
            title="RFC 1071 16-Bit Checksum & Dijkstra"
            content={`Packet #1 Raw 16-bit Sum : 0x${sample.checksum.sum.toString(16).toUpperCase()}\nFolded Carry Sum         : 0x${sample.checksum.folded.toString(16).toUpperCase()}\nOne's Complement (~sum)  : ${sample.checksum.hex}\n\nShortest Path Cost       : ${activeRoute.reachable ? `${activeRoute.totalLatencyMs} ms` : "UNREACHABLE"}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Packet #1 Header & Payload"
            caption={`${sample.bytes.length} bytes`}
            content={`SRC_IP : ${sample.srcIp}\nDST_IP : ${sample.dstIp}\nSEQ    : ${sample.seq} / ${sample.totalPackets}   TTL: ${sample.ttl}\nCSUM   : ${sample.checksum.hex}\nHEX    : ${sample.hexBytes.join(" ")}\nTEXT   : "${sample.payloadText}"`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Packet switching is why the internet survives severed undersea cables: routers recalculate <span className="font-mono text-[var(--ink)]">O((V + E) log V)</span> shortest paths dynamically without the application even noticing a broken link.
          </p>
        ),
      };
    }

    if (activeStep === 2) {
      const visibleEvents = tcpSim.events.slice(0, tcpCursor);
      const lastEv = visibleEvents[visibleEvents.length - 1];
      return {
        summary:
          "IP is best-effort: packets can vanish, arrive out of order, or flip bits. TCP wraps IP in a stateful reliability protocol using a 3-way handshake (SYN, SYN-ACK, ACK), byte sequence numbers, duplicate ACKs, and congestion window (cwnd) backoff.",
        challengePrompt:
          "Enable 'Drop Packet #2' or 'Corrupt Checksum #3', then click Play All (or Step) through the end to watch TCP detect the loss and retransmit.",
        challengeDone: completedStepIds.has("internet-3"),
        mathContent: (
          <CodeMathPanel
            title="Sequence Arithmetic & Congestion Control"
            content={`Next ACK       = SEQ + payload_bytes\nActive Event   = ${lastEv ? `${lastEv.type} (SEQ=${lastEv.seq}, ACK=${lastEv.ack})` : "Idle"}\nCongestion Win = ${lastEv ? lastEv.cwnd : 1} MSS (halves on packet loss)\nRetransmits    = ${tcpSim.retransmissions}`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="TCP Reliability State Loop"
            content={`if (checksum(segment) !== segment.checksum) {\n  discard(segment);\n  sendDupAck(expectedSeq);\n} else if (segment.seq === expectedSeq) {\n  deliver(segment.payload);\n  expectedSeq += segment.payload.length;\n  sendAck(expectedSeq);\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            TCP uses packet loss as a congestion signal. When a segment drops, TCP does not just retransmit — it cuts its <span className="font-mono text-[var(--ink)]">cwnd</span> in half (multiplicative decrease) so millions of clients do not collapse a congested router together.
          </p>
        ),
      };
    }

    if (activeStep === 3) {
      return {
        summary:
          "How do two strangers agree on a secret encryption key over a public wire that anyone can eavesdrop on? TLS 1.3 uses Diffie-Hellman modular arithmetic: exponentiation mod prime p is fast in one direction, but reversing it (the Discrete Logarithm Problem) is computationally infeasible.",
        challengePrompt:
          "Adjust both Alice's secret (a) and Bob's secret (b) sliders and verify that both compute the exact same shared secret S while Eve only sees p, g, A, and B.",
        challengeDone: completedStepIds.has("internet-4"),
        mathContent: (
          <CodeMathPanel
            title="Diffie-Hellman Modular Identity"
            content={`Public:  p = ${dhResult.p},  g = ${dhResult.g}\nAlice:   A = ${dhResult.g}^${dhResult.aliceSecret} mod ${dhResult.p} = ${dhResult.A}\nBob:     B = ${dhResult.g}^${dhResult.bobSecret} mod ${dhResult.p} = ${dhResult.B}\n\nShared Secret:\nAlice:   S = B^a mod p = ${dhResult.B}^${dhResult.aliceSecret} mod ${dhResult.p} = ${dhResult.aliceShared}\nBob:     S = A^b mod p = ${dhResult.A}^${dhResult.bobSecret} mod ${dhResult.p} = ${dhResult.bobShared}\nIdentity: (g^b)^a = g^(ab) = (g^a)^b (mod p)`}
          />
        ),
        codeContent: (
          <CodeMathPanel
            title="Square-and-Multiply modPow (O(log e))"
            content={`function modPow(base: bigint, exp: bigint, mod: bigint) {\n  let res = 1n;\n  base %= mod;\n  while (exp > 0n) {\n    if (exp & 1n) res = (res * base) % mod;\n    exp >>= 1n;\n    base = (base * base) % mod;\n  }\n  return res;\n}`}
          />
        ),
        insightContent: (
          <p className="text-[var(--ink-muted)]">
            Real HTTPS uses Elliptic-Curve Diffie-Hellman (<span className="font-mono text-[var(--ink)]">X25519</span>) with 256-bit keys rather than small primes like 23, then feeds the shared secret into <span className="font-mono text-[var(--ink)]">AES-GCM</span> for high-speed symmetric encryption.
          </p>
        ),
      };
    }

    return {
      summary:
        "Even with a gigabit fiber plan, physics sets a hard speed limit: light travels through glass fiber at ~200,000 km/s. Every round-trip (DNS, TCP, TLS, HTTP) multiplies that distance penalty — which is why HTTP/2 multiplexing and CDNs matter so much.",
      challengePrompt:
        "Set Distance to at least 5,000 km and switch from HTTP/1.1 to HTTP/2 to see multiplexing eliminate head-of-line round-trip stalls.",
      challengeDone: completedStepIds.has("internet-5"),
      mathContent: (
        <CodeMathPanel
          title="Fiber Physics & Bandwidth-Delay Product"
          content={`Speed of Light in Fiber = 200,000 km/s (200 km/ms)\nPropagation RTT         = 2 * ${distanceKm} / 200 + 6 = ${waterfall.rttMs} ms\nBandwidth-Delay Product = ${bandwidthMbps} Mbps * ${waterfall.rttMs} ms = ${waterfall.bdpKb} KB\nTotal Page Load         = ${waterfall.totalMs} ms`}
        />
      ),
      codeContent: (
        <CodeMathPanel
          title={`HTTP/${httpVersion} Wire Exchange`}
          caption="200 OK"
          content={`> GET /index.html HTTP/${httpVersion}\n> Host: ${dnsResult.domain}\n> Accept-Encoding: br, gzip\n\n< HTTP/${httpVersion} 200 OK\n< Content-Type: text/html; charset=utf-8\n< Content-Length: ${payloadKb * 1024}`}
        />
      ),
      insightContent: (
        <p className="text-[var(--ink-muted)]">
          Notice that past ~50 Mbps, doubling your bandwidth barely reduces load time on long-distance links — latency (RTT) dominates. Placing servers closer via an Edge CDN shrinks <span className="font-mono text-[var(--ink)]">distanceKm</span> directly.
        </p>
      ),
    };
  }, [
    activeStep,
    completedStepIds,
    dnsResult,
    packets,
    activeRoute,
    tcpSim,
    tcpCursor,
    dhResult,
    distanceKm,
    bandwidthMbps,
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
                aria-label="Custom domain name"
                placeholder="example.com"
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
              Cache: {cacheWarm ? "WARM (Hit)" : "COLD (Recursive)"}
            </button>
          </div>

          {/* DNS Hierarchy Diagram */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Hierarchical Lookup Trace
              </span>
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent)]">
                Total: {dnsResult.totalLatencyMs} ms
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
                          {hop.status}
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
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
                Resolved IPv4 32-Bit Representation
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
                    Octet {idx + 1}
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
                Application Payload Message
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
                <span>MTU Chunk Size</span>
                <span className="text-[var(--ink)]">{mtuBytes} bytes</span>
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
                Click any router or fiber link to simulate a failure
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
                    ? `Optimal Path: ${activeRoute.totalLatencyMs} ms (Baseline ${baselineRoute.totalLatencyMs} ms)`
                    : "Network Partitioned (No Route)"}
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
              aria-label="Interactive router mesh running Dijkstra shortest path"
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
                      {isDisabled ? "OFFLINE" : node.locked ? "ENDPOINT" : "ONLINE"}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Generated Packets Strip */}
          <div className="space-y-2">
            <div className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Packetized Payload ({packets.length} IP packets)
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {packets.map((pkt) => (
                <div
                  key={pkt.seq}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                    <span className="font-semibold text-[var(--accent)]">
                      PKT #{pkt.seq}/{pkt.totalPackets}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      CSUM {pkt.checksum.hex}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-[var(--ink)]">
                    &quot;{pkt.payloadText}&quot;
                  </div>
                  <div className="mt-1 truncate text-[10px] text-[var(--ink-muted)]">
                    {pkt.hexBytes.join(" ")}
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
                {droppedPacket === 2 ? "Dropping Packet #2" : "Drop Packet #2"}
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
                {corruptedPacket === 3 ? "Corrupting Packet #3" : "Corrupt Checksum #3"}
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
                Step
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
                Reset
              </button>
            </div>
          </div>

          {/* Sequence Ladder */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-3 grid grid-cols-12 border-b border-[var(--border)] pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <div className="col-span-3">Client (Sender)</div>
              <div className="col-span-6 text-center">Wire Exchange</div>
              <div className="col-span-3 text-right">Server (Receiver)</div>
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
                        {isClientToServer ? "CLIENT -> SERVER" : "SERVER -> CLIENT"}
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
                        SEQ={ev.seq} ACK={ev.ack} cwnd={ev.cwnd}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{ev.note}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 font-mono text-xs">
              <span className="text-[var(--ink-muted)]">
                Event {tcpCursor} / {tcpSim.events.length}
              </span>
              <span className="text-[var(--ink)]">
                Reassembled Stream:{" "}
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
              Shared Key S = {dhResult.aliceShared} (Match)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Alice Private */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Alice (Browser) — Private
              </div>
              <div>
                <div className="flex justify-between font-mono text-xs">
                  <span>Secret a</span>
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
                <div className="text-[var(--ink-muted)]">1. Compute Public A:</div>
                <div>
                  {dhResult.g}^{aliceSecret} mod {dhResult.p} = <strong>{dhResult.A}</strong>
                </div>
                <div className="pt-1 text-[var(--ink-muted)]">2. Mix Bob&apos;s B ({dhResult.B}):</div>
                <div className="text-[var(--accent-payments)] font-semibold">
                  {dhResult.B}^{aliceSecret} mod {dhResult.p} = {dhResult.aliceShared}
                </div>
              </div>
            </div>

            {/* Public Wire (Eve) */}
            <div className="rounded-lg border border-dashed border-[var(--accent-danger)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-danger)]">
                Public Wire (Eve Observes)
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Eve intercepts every packet on the network, but never sees private secrets{" "}
                <span className="font-mono text-[var(--ink)]">a</span> or{" "}
                <span className="font-mono text-[var(--ink)]">b</span>.
              </p>
              <div className="rounded bg-[var(--inset)] p-3 font-mono text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Prime p:</span>
                  <span>{dhResult.eveObserved.p}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Generator g:</span>
                  <span>{dhResult.eveObserved.g}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Alice sends A:</span>
                  <strong>{dhResult.eveObserved.A}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">Bob sends B:</span>
                  <strong>{dhResult.eveObserved.B}</strong>
                </div>
                <div className="border-t border-[var(--border)] pt-1.5 text-[11px] text-[var(--accent-danger)]">
                  Eve knows p, g, A, B — not S ({dhResult.aliceShared})
                </div>
              </div>
            </div>

            {/* Bob Private */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Bob (Server) — Private
              </div>
              <div>
                <div className="flex justify-between font-mono text-xs">
                  <span>Secret b</span>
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
                <div className="text-[var(--ink-muted)]">1. Compute Public B:</div>
                <div>
                  {dhResult.g}^{bobSecret} mod {dhResult.p} = <strong>{dhResult.B}</strong>
                </div>
                <div className="pt-1 text-[var(--ink-muted)]">2. Mix Alice&apos;s A ({dhResult.A}):</div>
                <div className="text-[var(--accent-payments)] font-semibold">
                  {dhResult.A}^{bobSecret} mod {dhResult.p} = {dhResult.bobShared}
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
                <span>Fiber Distance</span>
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
                <span>Bandwidth</span>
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
                <span>Payload Size</span>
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
                Protocol Version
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
                End-to-End Request Timing Waterfall
              </span>
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="text-[var(--ink-muted)]">
                  RTT: <strong className="text-[var(--ink)]">{waterfall.rttMs} ms</strong>
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                  Total: {waterfall.totalMs} ms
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
