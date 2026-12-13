# Under The Hood

Interactive, hands-on tutorials explaining the math, logic, protocols, and code behind everyday systems.

## Modules

1. **How the Internet Works** (`?tab=internet`)
   - DNS hierarchical lookup & IPv4 binary octets (Warm vs Cold cache)
   - IP packet switching, RFC 1071 16-bit checksums, and interactive Dijkstra shortest-path failover
   - TCP 3-way handshake, sequence arithmetic, duplicate ACKs, and retransmission
   - TLS 1.3 Diffie-Hellman modular arithmetic key exchange
   - HTTP/1.1 vs HTTP/2 latency waterfall and fiber speed-of-light physics
2. **How a Computer Works** (`?tab=computer`)
   - 8-bit binary switchboard (Unsigned, Two's Complement, Hex, ASCII)
   - Boolean logic gates and 4-NAND XOR universality circuit
   - 4-bit Ripple-Carry Adder with overflow detection and internal gate inspection
   - Registers, 8-bit ALU operations, status flags (Z/C/N), and interactive RAM
   - Live programmable 8-bit Fetch-Decode-Execute CPU simulator (`Sum 1..5`, `Fibonacci`, `Multiply 6x4`)
3. **The 4-Party Payment Model** (`?tab=payments`)
   - Interactive 4-Party (+ Card Network) topology and actor economics
   - Real-time 8-hop ISO 8583 (`MTI 0100` / `0110`) authorization simulator and rule engine
   - T+1/T+2 Clearing, Multilateral Netting math, and balanced Double-Entry Settlement Ledger
   - Exact integer-cent MDR / Interchange / Scheme Fee / Acquirer Markup calculator
   - Void, Refund, and Chargeback simulator with 3DS2 Liability Shift

## Architecture

- **Pure Deterministic Engines** (`src/lib/engines/`): Framework-free TypeScript modules for every protocol, circuit, CPU instruction, and accounting calculation, verified with Node's built-in test runner.
- **Extensible Tutorial Registry** (`src/lib/tutorials.ts`): Centralized metadata registry so new interactive tabs plug cleanly into `AppShell` and `TutorialShell`.
- **Editorial Technical Lab UI**: Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, and persistent Light/Dark mode.

## Local Development

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run dev
```

## Adding a New Tutorial Tab

1. Add a pure deterministic simulation engine in `src/lib/engines/<topic>.ts` and unit tests in `tests/<topic>.test.ts`.
2. Register the module metadata and step definitions in `src/lib/tutorials.ts`.
3. Create `src/components/tutorials/<Topic>Tutorial.tsx` using `TutorialShell` and mount it in `src/components/AppShell.tsx`.
