export interface DnsHop {
  id: string;
  label: string;
  role: string;
  latencyMs: number;
  status: "hit" | "miss" | "referral" | "answer";
  detail: string;
}

export interface DnsResolutionResult {
  domain: string;
  cacheWarm: boolean;
  ip: string;
  binaryOctets: string[];
  ttlSeconds: number;
  hops: DnsHop[];
  totalLatencyMs: number;
  recordText: string;
}

export const DNS_RECORDS: Record<string, { ip: string; ttl: number; tld: string }> = {
  "stripe.com": { ip: "18.67.110.128", ttl: 300, tld: ".com" },
  "github.com": { ip: "140.82.121.4", ttl: 60, tld: ".com" },
  "wikipedia.org": { ip: "208.80.154.224", ttl: 600, tld: ".org" },
};

function sanitizeDomain(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  return cleaned.length > 0 ? cleaned : "stripe.com";
}

function deterministicIpForDomain(domain: string): { ip: string; ttl: number; tld: string } {
  if (DNS_RECORDS[domain]) {
    return DNS_RECORDS[domain];
  }
  let hash = 2166136261;
  for (let i = 0; i < domain.length; i += 1) {
    hash ^= domain.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const o1 = ((hash >>> 24) & 0x7f) + 11;
  const o2 = (hash >>> 16) & 0xff;
  const o3 = (hash >>> 8) & 0xff;
  const o4 = Math.max(1, Math.min(254, hash & 0xff));
  const parts = domain.split(".");
  const tld = parts.length > 1 ? `.${parts[parts.length - 1]}` : ".com";
  return { ip: `${o1}.${o2}.${o3}.${o4}`, ttl: 300, tld };
}

export function ipToBinaryOctets(ip: string): string[] {
  return ip.split(".").map((octet) => Number(octet).toString(2).padStart(8, "0"));
}

export function resolveDns(rawDomain: string, cacheWarm: boolean): DnsResolutionResult {
  const domain = sanitizeDomain(rawDomain);
  const record = deterministicIpForDomain(domain);
  const binaryOctets = ipToBinaryOctets(record.ip);

  if (cacheWarm) {
    const hops: DnsHop[] = [
      {
        id: "browser-cache",
        label: "Browser / OS Cache",
        role: "Local memory lookup",
        latencyMs: 1,
        status: "hit",
        detail: `Cache HIT: ${domain} -> ${record.ip} (TTL ${record.ttl}s remaining)`,
      },
    ];
    return {
      domain,
      cacheWarm: true,
      ip: record.ip,
      binaryOctets,
      ttlSeconds: record.ttl,
      hops,
      totalLatencyMs: 1,
      recordText: `${domain}.   ${record.ttl}   IN   A   ${record.ip}`,
    };
  }

  const hops: DnsHop[] = [
    {
      id: "browser-cache",
      label: "Browser / OS Cache",
      role: "Local memory lookup",
      latencyMs: 1,
      status: "miss",
      detail: `Cache MISS for ${domain}. Forwarding query to recursive resolver.`,
    },
    {
      id: "resolver",
      label: "Recursive Resolver (1.1.1.1)",
      role: "ISP / Public DNS orchestrator",
      latencyMs: 11,
      status: "miss",
      detail: "Resolver cache cold. Querying ICANN Root nameserver.",
    },
    {
      id: "root",
      label: "Root Server (.)",
      role: "Global root zone",
      latencyMs: 22,
      status: "referral",
      detail: `Root refers resolver to ${record.tld} TLD nameservers.`,
    },
    {
      id: "tld",
      label: `TLD Server (${record.tld})`,
      role: "Top-level domain registry",
      latencyMs: 24,
      status: "referral",
      detail: `TLD refers resolver to authoritative NS for ${domain}.`,
    },
    {
      id: "authoritative",
      label: `Authoritative NS (${domain})`,
      role: "Source of truth",
      latencyMs: 26,
      status: "answer",
      detail: `Authoritative A record returned: ${record.ip} (TTL ${record.ttl}s).`,
    },
  ];

  const totalLatencyMs = hops.reduce((sum, hop) => sum + hop.latencyMs, 0);
  return {
    domain,
    cacheWarm: false,
    ip: record.ip,
    binaryOctets,
    ttlSeconds: record.ttl,
    hops,
    totalLatencyMs,
    recordText: `${domain}.   ${record.ttl}   IN   A   ${record.ip}`,
  };
}

export interface InternetChecksumResult {
  sum: number;
  folded: number;
  checksum: number;
  hex: string;
}

export function computeInternetChecksum(bytes: number[]): InternetChecksumResult {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 2) {
    const hi = (bytes[i] ?? 0) & 0xff;
    const lo = (bytes[i + 1] ?? 0) & 0xff;
    const word = (hi << 8) | lo;
    sum += word;
  }

  let folded = sum;
  while (folded > 0xffff) {
    folded = (folded & 0xffff) + (folded >>> 16);
  }
  const checksum = (~folded) & 0xffff;
  return {
    sum,
    folded,
    checksum,
    hex: `0x${checksum.toString(16).toUpperCase().padStart(4, "0")}`,
  };
}

export function verifyInternetChecksum(bytes: number[], expectedChecksum: number): boolean {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 2) {
    const hi = (bytes[i] ?? 0) & 0xff;
    const lo = (bytes[i + 1] ?? 0) & 0xff;
    sum += (hi << 8) | lo;
  }
  sum += expectedChecksum & 0xffff;
  while (sum > 0xffff) {
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  return sum === 0xffff;
}

export interface IpPacket {
  seq: number;
  totalPackets: number;
  srcIp: string;
  dstIp: string;
  ttl: number;
  payloadText: string;
  bytes: number[];
  hexBytes: string[];
  checksum: InternetChecksumResult;
}

export function packetizePayload(
  message: string,
  mtuBytes: number,
  srcIp: string,
  dstIp: string
): IpPacket[] {
  const safeMtu = Math.max(4, Math.min(64, Math.floor(mtuBytes)));
  const encoder = new TextEncoder();
  const allBytes = Array.from(encoder.encode(message.length > 0 ? message : "GET / HTTP/1.1"));
  const chunks: number[][] = [];

  for (let i = 0; i < allBytes.length; i += safeMtu) {
    chunks.push(allBytes.slice(i, i + safeMtu));
  }

  const decoder = new TextDecoder();
  return chunks.map((chunk, idx) => ({
    seq: idx + 1,
    totalPackets: chunks.length,
    srcIp,
    dstIp,
    ttl: 64,
    payloadText: decoder.decode(new Uint8Array(chunk)),
    bytes: chunk,
    hexBytes: chunk.map((b) => b.toString(16).toUpperCase().padStart(2, "0")),
    checksum: computeInternetChecksum(chunk),
  }));
}

export interface RouterNode {
  id: string;
  label: string;
  x: number;
  y: number;
  locked?: boolean;
}

export interface RouterEdge {
  id: string;
  from: string;
  to: string;
  latencyMs: number;
}

export const ROUTER_NODES: RouterNode[] = [
  { id: "Client-GW", label: "Client GW", x: 70, y: 150, locked: true },
  { id: "ISP-Edge", label: "ISP Edge", x: 205, y: 150 },
  { id: "IXP-North", label: "IXP North", x: 355, y: 65 },
  { id: "IXP-South", label: "IXP South", x: 355, y: 235 },
  { id: "Backbone-Core", label: "Backbone", x: 505, y: 150 },
  { id: "Origin-Edge", label: "Origin Edge", x: 640, y: 150, locked: true },
];

export const ROUTER_EDGES: RouterEdge[] = [
  { id: "e-cg-isp", from: "Client-GW", to: "ISP-Edge", latencyMs: 6 },
  { id: "e-cg-south", from: "Client-GW", to: "IXP-South", latencyMs: 28 },
  { id: "e-isp-north", from: "ISP-Edge", to: "IXP-North", latencyMs: 10 },
  { id: "e-isp-south", from: "ISP-Edge", to: "IXP-South", latencyMs: 14 },
  { id: "e-north-south", from: "IXP-North", to: "IXP-South", latencyMs: 9 },
  { id: "e-north-core", from: "IXP-North", to: "Backbone-Core", latencyMs: 12 },
  { id: "e-south-core", from: "IXP-South", to: "Backbone-Core", latencyMs: 18 },
  { id: "e-north-origin", from: "IXP-North", to: "Origin-Edge", latencyMs: 36 },
  { id: "e-core-origin", from: "Backbone-Core", to: "Origin-Edge", latencyMs: 8 },
];

export interface ShortestPathResult {
  path: string[];
  edgeIds: string[];
  totalLatencyMs: number;
  reachable: boolean;
  distances: Record<string, number>;
}

export function computeShortestPath(
  disabledNodes: string[],
  disabledEdges: string[]
): ShortestPathResult {
  const blockedNodes = new Set(disabledNodes);
  const blockedEdges = new Set(disabledEdges);
  const start = "Client-GW";
  const target = "Origin-Edge";

  const distances: Record<string, number> = {};
  const previousNode: Record<string, string | null> = {};
  const previousEdge: Record<string, string | null> = {};
  const unvisited = new Set<string>();

  for (const node of ROUTER_NODES) {
    distances[node.id] = Number.POSITIVE_INFINITY;
    previousNode[node.id] = null;
    previousEdge[node.id] = null;
    if (!blockedNodes.has(node.id)) {
      unvisited.add(node.id);
    }
  }

  if (!unvisited.has(start) || !unvisited.has(target)) {
    return { path: [], edgeIds: [], totalLatencyMs: 0, reachable: false, distances };
  }

  distances[start] = 0;

  while (unvisited.size > 0) {
    let current: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const candidate of unvisited) {
      if (distances[candidate] < bestDist) {
        bestDist = distances[candidate];
        current = candidate;
      }
    }
    if (current === null || !Number.isFinite(bestDist)) {
      break;
    }
    unvisited.delete(current);
    if (current === target) {
      break;
    }

    for (const edge of ROUTER_EDGES) {
      if (blockedEdges.has(edge.id)) continue;
      let neighbor: string | null = null;
      if (edge.from === current) neighbor = edge.to;
      else if (edge.to === current) neighbor = edge.from;
      if (!neighbor || !unvisited.has(neighbor)) continue;

      const alt = distances[current] + edge.latencyMs;
      if (alt < distances[neighbor]) {
        distances[neighbor] = alt;
        previousNode[neighbor] = current;
        previousEdge[neighbor] = edge.id;
      }
    }
  }

  if (!Number.isFinite(distances[target])) {
    return { path: [], edgeIds: [], totalLatencyMs: 0, reachable: false, distances };
  }

  const path: string[] = [];
  const edgeIds: string[] = [];
  let cursor: string | null = target;
  while (cursor) {
    path.unshift(cursor);
    const edgeId = previousEdge[cursor];
    if (edgeId) edgeIds.unshift(edgeId);
    cursor = previousNode[cursor];
  }

  return {
    path,
    edgeIds,
    totalLatencyMs: distances[target],
    reachable: true,
    distances,
  };
}

export type TcpFrameType =
  | "SYN"
  | "SYN-ACK"
  | "ACK"
  | "DATA"
  | "DUP-ACK"
  | "RETRANSMIT"
  | "FIN";

export interface TcpFrameEvent {
  id: number;
  direction: "client-to-server" | "server-to-client";
  type: TcpFrameType;
  packetIndex?: number;
  seq: number;
  ack: number;
  payloadBytes: number;
  cwnd: number;
  status: "delivered" | "dropped" | "corrupted" | "retransmitted";
  note: string;
}

export interface TcpSimulationResult {
  events: TcpFrameEvent[];
  deliveredOrder: number[];
  retransmissions: number;
  finalCwnd: number;
}

export function simulateTcpTransfer(
  packetCount: number,
  droppedPacketIndex: number | null,
  corruptedPacketIndex: number | null,
  initialSeq = 1000
): TcpSimulationResult {
  const count = Math.max(1, Math.min(6, Math.floor(packetCount)));
  const segLen = 100;
  const events: TcpFrameEvent[] = [];
  const deliveredOrder: number[] = [];
  let id = 1;
  let clientSeq = initialSeq;
  let serverSeq = 5000;
  let cwnd = 1;
  let retransmissions = 0;

  events.push({
    id: id++,
    direction: "client-to-server",
    type: "SYN",
    seq: clientSeq,
    ack: 0,
    payloadBytes: 0,
    cwnd,
    status: "delivered",
    note: "Client initiates 3-way handshake with Initial Sequence Number (ISN).",
  });
  clientSeq += 1;

  events.push({
    id: id++,
    direction: "server-to-client",
    type: "SYN-ACK",
    seq: serverSeq,
    ack: clientSeq,
    payloadBytes: 0,
    cwnd,
    status: "delivered",
    note: `Server acknowledges SYN (ACK=${clientSeq}) and sends its own ISN.`,
  });
  serverSeq += 1;

  events.push({
    id: id++,
    direction: "client-to-server",
    type: "ACK",
    seq: clientSeq,
    ack: serverSeq,
    payloadBytes: 0,
    cwnd: 2,
    status: "delivered",
    note: "Connection ESTABLISHED. Slow-start increases congestion window (cwnd).",
  });
  cwnd = 2;

  for (let i = 1; i <= count; i += 1) {
    const seqStart = clientSeq;
    const isDropped = droppedPacketIndex === i;
    const isCorrupted = corruptedPacketIndex === i && !isDropped;

    if (isDropped) {
      events.push({
        id: id++,
        direction: "client-to-server",
        type: "DATA",
        packetIndex: i,
        seq: seqStart,
        ack: serverSeq,
        payloadBytes: segLen,
        cwnd,
        status: "dropped",
        note: `Segment #${i} lost in transit due to router queue overflow.`,
      });
      events.push({
        id: id++,
        direction: "server-to-client",
        type: "DUP-ACK",
        packetIndex: i,
        seq: serverSeq,
        ack: seqStart,
        payloadBytes: 0,
        cwnd,
        status: "delivered",
        note: `Receiver detects gap and requests missing byte offset ACK=${seqStart}.`,
      });
      cwnd = Math.max(1, Math.floor(cwnd / 2));
      retransmissions += 1;
      events.push({
        id: id++,
        direction: "client-to-server",
        type: "RETRANSMIT",
        packetIndex: i,
        seq: seqStart,
        ack: serverSeq,
        payloadBytes: segLen,
        cwnd,
        status: "retransmitted",
        note: `Sender halves cwnd to ${cwnd} and retransmits Segment #${i} cleanly.`,
      });
      clientSeq += segLen;
      deliveredOrder.push(i);
      events.push({
        id: id++,
        direction: "server-to-client",
        type: "ACK",
        packetIndex: i,
        seq: serverSeq,
        ack: clientSeq,
        payloadBytes: 0,
        cwnd,
        status: "delivered",
        note: `Segment #${i} verified and reassembled in order (ACK=${clientSeq}).`,
      });
    } else if (isCorrupted) {
      events.push({
        id: id++,
        direction: "client-to-server",
        type: "DATA",
        packetIndex: i,
        seq: seqStart,
        ack: serverSeq,
        payloadBytes: segLen,
        cwnd,
        status: "corrupted",
        note: `Segment #${i} arrives with flipped bit; 16-bit checksum fails and receiver discards it.`,
      });
      events.push({
        id: id++,
        direction: "server-to-client",
        type: "DUP-ACK",
        packetIndex: i,
        seq: serverSeq,
        ack: seqStart,
        payloadBytes: 0,
        cwnd,
        status: "delivered",
        note: `Checksum mismatch triggers duplicate ACK requesting SEQ=${seqStart}.`,
      });
      cwnd = Math.max(1, Math.floor(cwnd / 2));
      retransmissions += 1;
      events.push({
        id: id++,
        direction: "client-to-server",
        type: "RETRANSMIT",
        packetIndex: i,
        seq: seqStart,
        ack: serverSeq,
        payloadBytes: segLen,
        cwnd,
        status: "retransmitted",
        note: `Sender retransmits Segment #${i} with valid checksum.`,
      });
      clientSeq += segLen;
      deliveredOrder.push(i);
      events.push({
        id: id++,
        direction: "server-to-client",
        type: "ACK",
        packetIndex: i,
        seq: serverSeq,
        ack: clientSeq,
        payloadBytes: 0,
        cwnd,
        status: "delivered",
        note: `Segment #${i} checksum passes; stream advances to ACK=${clientSeq}.`,
      });
    } else {
      events.push({
        id: id++,
        direction: "client-to-server",
        type: "DATA",
        packetIndex: i,
        seq: seqStart,
        ack: serverSeq,
        payloadBytes: segLen,
        cwnd,
        status: "delivered",
        note: `Segment #${i} (${segLen} bytes) delivered intact.`,
      });
      clientSeq += segLen;
      deliveredOrder.push(i);
      cwnd = Math.min(8, cwnd + 1);
      events.push({
        id: id++,
        direction: "server-to-client",
        type: "ACK",
        packetIndex: i,
        seq: serverSeq,
        ack: clientSeq,
        payloadBytes: 0,
        cwnd,
        status: "delivered",
        note: `Receiver confirms bytes up to ${clientSeq}; cwnd grows to ${cwnd}.`,
      });
    }
  }

  events.push({
    id: id++,
    direction: "client-to-server",
    type: "FIN",
    seq: clientSeq,
    ack: serverSeq,
    payloadBytes: 0,
    cwnd,
    status: "delivered",
    note: "All segments delivered in exact sequence. Graceful connection teardown.",
  });

  return {
    events,
    deliveredOrder,
    retransmissions,
    finalCwnd: cwnd,
  };
}

export function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === BigInt(1)) return BigInt(0);
  let result = BigInt(1);
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > BigInt(0)) {
    if ((e & BigInt(1)) === BigInt(1)) {
      result = (result * b) % mod;
    }
    e >>= BigInt(1);
    b = (b * b) % mod;
  }
  return result;
}

export interface DiffieHellmanResult {
  p: number;
  g: number;
  aliceSecret: number;
  bobSecret: number;
  A: number;
  B: number;
  aliceShared: number;
  bobShared: number;
  match: boolean;
  eveObserved: { p: number; g: number; A: number; B: number };
}

export function computeDiffieHellman(
  p: number,
  g: number,
  aliceSecret: number,
  bobSecret: number
): DiffieHellmanResult {
  const bigP = BigInt(p);
  const bigG = BigInt(g);
  const bigA = BigInt(aliceSecret);
  const bigB = BigInt(bobSecret);

  const pubA = Number(modPow(bigG, bigA, bigP));
  const pubB = Number(modPow(bigG, bigB, bigP));
  const aliceShared = Number(modPow(BigInt(pubB), bigA, bigP));
  const bobShared = Number(modPow(BigInt(pubA), bigB, bigP));

  return {
    p,
    g,
    aliceSecret,
    bobSecret,
    A: pubA,
    B: pubB,
    aliceShared,
    bobShared,
    match: aliceShared === bobShared,
    eveObserved: { p, g, A: pubA, B: pubB },
  };
}

export interface HttpWaterfallInput {
  distanceKm: number;
  bandwidthMbps: number;
  payloadKb: number;
  httpVersion: "1.1" | "2";
  cacheWarm: boolean;
}

export interface HttpWaterfallPhase {
  id: string;
  label: string;
  startMs: number;
  durationMs: number;
  color: string;
}

export interface HttpWaterfallResult {
  rttMs: number;
  bdpKb: number;
  phases: HttpWaterfallPhase[];
  totalMs: number;
}

export function computeHttpWaterfall(input: HttpWaterfallInput): HttpWaterfallResult {
  const distanceKm = Math.max(100, input.distanceKm);
  const bandwidthMbps = Math.max(1, input.bandwidthMbps);
  const payloadKb = Math.max(10, input.payloadKb);

  // Light travels ~200,000 km/s in glass fiber (n ~ 1.5). Round trip = 2 * distance / 200 km/ms.
  const propagationRttMs = (2 * distanceKm) / 200;
  const routingOverheadMs = 6;
  const rttMs = Math.round((propagationRttMs + routingOverheadMs) * 10) / 10;

  const dnsMs = input.cacheWarm ? 1 : Math.round(rttMs * 1.4 * 10) / 10;
  const tcpMs = rttMs;
  const tlsMs = rttMs; // TLS 1.3 requires 1 RTT
  const serverProcessingMs = 14;
  const ttfbMs = Math.round((rttMs + serverProcessingMs) * 10) / 10;

  // Payload transmission time in ms: (payloadKb * 8 kilobits) / (bandwidthMbps * 1000 kbps) * 1000 ms
  const rawTransferMs = (payloadKb * 8) / bandwidthMbps;
  // HTTP/1.1 pays head-of-line blocking + sequential round-trip stalls for 6 bundled subresources
  const protocolPenaltyMs = input.httpVersion === "1.1" ? rttMs * 2.5 : rttMs * 0.25;
  const downloadMs = Math.round((rawTransferMs + protocolPenaltyMs) * 10) / 10;

  // Bandwidth-Delay Product in KB: (bandwidthMbps * 1e6 bits/s * (rttMs / 1000) s) / 8 / 1000
  const bdpKb = Math.round(((bandwidthMbps * rttMs) / 8) * 10) / 10;

  let cursor = 0;
  const phases: HttpWaterfallPhase[] = [
    { id: "dns", label: "DNS Lookup", startMs: cursor, durationMs: dnsMs, color: "#6366F1" },
  ];
  cursor += dnsMs;
  phases.push({ id: "tcp", label: "TCP 3-Way Handshake", startMs: cursor, durationMs: tcpMs, color: "#2563EB" });
  cursor += tcpMs;
  phases.push({ id: "tls", label: "TLS 1.3 Key Exchange", startMs: cursor, durationMs: tlsMs, color: "#0D9488" });
  cursor += tlsMs;
  phases.push({ id: "ttfb", label: "HTTP Request & TTFB", startMs: cursor, durationMs: ttfbMs, color: "#D97706" });
  cursor += ttfbMs;
  phases.push({
    id: "download",
    label: input.httpVersion === "2" ? "HTTP/2 Multiplexed Transfer" : "HTTP/1.1 Serialized Transfer",
    startMs: cursor,
    durationMs: downloadMs,
    color: "#059669",
  });
  cursor += downloadMs;

  return {
    rttMs,
    bdpKb,
    phases,
    totalMs: Math.round(cursor * 10) / 10,
  };
}
