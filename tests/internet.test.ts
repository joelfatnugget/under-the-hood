import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDns,
  computeInternetChecksum,
  verifyInternetChecksum,
  packetizePayload,
  computeShortestPath,
  simulateTcpTransfer,
  computeDiffieHellman,
  computeHttpWaterfall,
} from "../src/lib/engines/internet.ts";

test("DNS resolution shows drastic latency reduction on warm cache", () => {
  const cold = resolveDns("stripe.com", false);
  const warm = resolveDns("stripe.com", true);

  assert.equal(cold.ip, "18.67.110.128");
  assert.equal(warm.ip, "18.67.110.128");
  assert.equal(cold.hops.length, 5);
  assert.equal(warm.hops.length, 1);
  assert.ok(warm.totalLatencyMs < cold.totalLatencyMs);
  assert.equal(cold.binaryOctets.length, 4);
  assert.equal(cold.binaryOctets[0], "00010010");
});

test("RFC 1071 16-bit Internet Checksum verifies intact data and catches single-bit corruption", () => {
  const bytes = [0x45, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00];
  const res = computeInternetChecksum(bytes);
  assert.equal(verifyInternetChecksum(bytes, res.checksum), true);

  const corrupted = [...bytes];
  corrupted[3] ^= 0x01;
  assert.equal(verifyInternetChecksum(corrupted, res.checksum), false);
});

test("Packetizer splits UTF-8 payload by MTU and assigns checksums", () => {
  const packets = packetizePayload("GET /index.html HTTP/1.1", 8, "10.0.0.4", "18.67.110.128");
  assert.equal(packets.length, 3);
  assert.equal(packets[0].seq, 1);
  assert.equal(packets[2].seq, 3);
  assert.equal(
    packets.map((p) => p.payloadText).join(""),
    "GET /index.html HTTP/1.1"
  );
  for (const p of packets) {
    assert.equal(verifyInternetChecksum(p.bytes, p.checksum.checksum), true);
  }
});

test("Dijkstra routing finds optimal path and reroutes around link or node failures", () => {
  const baseline = computeShortestPath([], []);
  assert.equal(baseline.reachable, true);
  assert.deepEqual(baseline.path, [
    "Client-GW",
    "ISP-Edge",
    "IXP-North",
    "Backbone-Core",
    "Origin-Edge",
  ]);
  assert.equal(baseline.totalLatencyMs, 36);

  const rerouted = computeShortestPath(["IXP-North"], []);
  assert.equal(rerouted.reachable, true);
  assert.deepEqual(rerouted.path, [
    "Client-GW",
    "ISP-Edge",
    "IXP-South",
    "Backbone-Core",
    "Origin-Edge",
  ]);
  assert.equal(rerouted.totalLatencyMs, 46);
});

test("TCP simulation recovers dropped and corrupted packets via retransmission", () => {
  const clean = simulateTcpTransfer(4, null, null);
  assert.equal(clean.retransmissions, 0);
  assert.deepEqual(clean.deliveredOrder, [1, 2, 3, 4]);

  const dropped = simulateTcpTransfer(4, 2, null);
  assert.equal(dropped.retransmissions, 1);
  assert.deepEqual(dropped.deliveredOrder, [1, 2, 3, 4]);
  assert.ok(dropped.events.some((e) => e.status === "dropped"));
  assert.ok(dropped.events.some((e) => e.type === "RETRANSMIT" && e.packetIndex === 2));

  const corrupted = simulateTcpTransfer(4, null, 3);
  assert.equal(corrupted.retransmissions, 1);
  assert.deepEqual(corrupted.deliveredOrder, [1, 2, 3, 4]);
  assert.ok(corrupted.events.some((e) => e.status === "corrupted"));
});

test("Diffie-Hellman modular exponentiation produces identical shared secrets", () => {
  const cases = [
    { p: 23, g: 5, a: 6, b: 15 },
    { p: 47, g: 5, a: 11, b: 19 },
    { p: 97, g: 5, a: 36, b: 58 },
  ];
  for (const c of cases) {
    const res = computeDiffieHellman(c.p, c.g, c.a, c.b);
    assert.equal(res.match, true);
    assert.equal(res.aliceShared, res.bobShared);
  }
});

test("HTTP waterfall shows HTTP/2 outperforms HTTP/1.1 on long-distance links", () => {
  const h1 = computeHttpWaterfall({
    distanceKm: 8000,
    bandwidthMbps: 100,
    payloadKb: 400,
    httpVersion: "1.1",
    cacheWarm: false,
  });
  const h2 = computeHttpWaterfall({
    distanceKm: 8000,
    bandwidthMbps: 100,
    payloadKb: 400,
    httpVersion: "2",
    cacheWarm: false,
  });
  assert.ok(h2.totalMs < h1.totalMs);
  assert.equal(h1.phases.length, 5);
  assert.ok(h1.rttMs >= 80);
});
