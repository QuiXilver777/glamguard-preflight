# glamguard-preflight

Free, MIT-licensed preflight for Ethereum's **Glamsterdam** upgrade: find fixed gas assumptions that EIP-8037 (state-creation gas), EIP-8038 (state-access gas), EIP-2780 (intrinsic gas) and EIP-7976 (calldata floor) break, and measure the real gas difference by running transactions under \`@ethereumjs/vm\` with hardfork \`osaka\` (today) and \`amsterdam\` (Glamsterdam).

**Mainnet activation: January 26, 2027, 14:40:23 UTC (epoch 505,600)**, per [\`eth-clients/mainnet\` metadata/config.yaml](https://github.com/eth-clients/mainnet/blob/master/metadata/config.yaml) (\`GLOAS_FORK_EPOCH: 505600\`) and consensus-specs mainnet config. Sepolia activated October 6, 2026 and Hoodi December 15, 2026 ([EIP-7773](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-7773.md)).

## Why

An ETH transfer to an address that does not exist yet costs **21,000 gas today and 204,600 gas after Glamsterdam** (21,000 execution + 183,600 state gas). A transfer sent with a hardcoded 21,000 limit is still mined, fails with out-of-gas, and the sender pays the fee. Exchanges, faucets, payroll and airdrop scripts that hardcode 21,000 are exposed.

~~~text
$ glamguard-preflight simulate
scenario               osaka gas   amsterdam gas   ratio   state gas (ams)  status osaka -> amsterdam
eth-transfer-fresh          21000          204600   9.742           183600  success -> success
eth-transfer-fresh-21k      21000           21000       1                0  success -> failed (out of gas)  BREAKS
eth-transfer-existing       21000           21000       1                0  success -> success
sstore-new-slot             43106          125026     2.9            97920  success -> success
sstore-update-slot          26006           27106   1.042                0  success -> success
call-value-fresh            55322          210622   3.807           183600  success -> success
deploy-empty                53164          207764   3.907           183600  success -> success
deploy-1kb                 274638         1791350   6.522          1750320  success -> success
erc20-transfer-fresh        43753          125673   2.872            97920  success -> success
~~~

## Install and run

~~~bash
git clone https://github.com/QuiXilver777/glamguard-preflight
cd glamguard-preflight
npm install            # installs the optional @ethereumjs packages used by "simulate"

node bin/glamguard-preflight.mjs path/to/your/repo        # static scan
node bin/glamguard-preflight.mjs simulate                # Osaka vs Amsterdam gas comparison
node bin/glamguard-preflight.mjs simulate --tx tx.json   # your own tx spec
node bin/glamguard-preflight.mjs table                   # verified gas table
~~~

The static scanner has **zero runtime dependencies** and needs only Node.js 18+. The `simulate` command needs Node.js 22+ because `@ethereumjs/*` 10.x requires it.

### Custom transaction spec

~~~json
{
  "to": "0x3333333333333333333333333333333333333333",
  "data": "0x600160005500",
  "gasLimit": "1000000",
  "accounts": {
    "0x3333333333333333333333333333333333333333": { "nonce": 1, "code": "0x600160005500" }
  }
}
~~~

\`accounts\` pre-funds contracts or EOAs on an otherwise empty state (the sender is a fixed test key funded with 1,000 ETH). Values may be numbers or decimal/hex strings.

## Rules

| Rule | Invariant | Severity | What it flags |
|---|---|---|---|
| GG001 | INV-4 | error | Hardcoded 21,000 gas limit in contracts or off-chain code |
| GG002 | INV-7 | warning | Solidity \`.transfer()\` / \`.send()\` (2,300-gas stipend) |
| GG003 | INV-7 | warning | The 2,300 stipend constant in a gas context |
| GG004 | INV-5 | warning | \`gasleft()\` difference metering |
| GG005 | INV-4 | warning | Fixed gas forwarded to a call (\`{gas: N}\`, \`.gas(N)\`) |
| GG006 | INV-3 | warning | Assembly \`create\`/\`create2\` result popped or not checked |
| GG007 | INV-4 | note | Fixed gas limits in off-chain config and scripts |
| GG008 | INV-4 | note | Off-chain \`estimateGas\` usage to re-verify against Glamsterdam-aware nodes |
| GG009 | INV-8 | note | EIP-7702 authorization handling |

Invariant IDs refer to the Ethereum Foundation's [glamsterdam-gas-invariants](https://github.com/ethereum/glamsterdam-gas-invariants). Scanned file types: \`.sol\`, \`.vy\`, \`.yul\`, JS/TS, Python, Rust, Go, JSON/TOML/YAML/shell config. Suppress a line with a \`glamguard-ignore\` comment, or a whole file with \`glamguard-ignore-file\`.

Output formats: text, JSON (\`--json\`), SARIF 2.1.0 (\`--sarif\`). Exit code 1 when findings reach \`--fail-on\` (default \`error\`).

Static scanning is pattern-based: it finds the well-known red flags, it does not prove a contract is safe. Confirm with \`simulate\`, a Hoodi/Sepolia test, or \`forge test\`.

## GitHub Action

~~~yaml
- uses: QuiXilver777/glamguard-preflight@v1.0.0
  with:
    path: contracts scripts
    fail-on: error        # error | warning | note | none
    sarif-file: glamguard-preflight.sarif
    simulate: "false"     # also run the Osaka vs Amsterdam scenarios
~~~

## Gas table (Osaka -> Amsterdam)

| Operation | Osaka | Amsterdam |
|---|---|---|
| ETH transfer to a fresh address | 21,000 | 204,600 |
| ETH transfer to an existing EOA | 21,000 | 21,000 |
| SSTORE zero -> non-zero, cold | 22,100 | 110,020 |
| SSTORE existing slot, warm / cold | 2,900 / 5,000 | 10,100 / 12,100 |
| CREATE / CREATE2 base | 32,000 | 195,600 |
| Code deposit | 200/byte | 1,530/byte |
| EIP-7702 authorization, empty authority | 25,000 | 235,606 |
| Calldata floor | 10/40 per token | 64 gas/byte |

Sources: [EIP-8037](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-8037.md), [EIP-8038](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-8038.md), [EIP-2780](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-2780.md), [EIP-7976](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-7976.md), and the EF invariants README. The test suite asserts the simulated values.

## Remediation pack

The free tool tells you **what** breaks. The **GlamGuard Remediation Pack** (149 USDC on Base) adds ready-to-run fixes and proof: a Foundry Osaka-vs-Amsterdam regression suite, drop-in viem/ethers gas-estimation guards for first-time recipients, an ERC-4337 \`verificationGasLimit\` helper, Solidity fix templates for INV-1..INV-8, a CI workflow, and a deterministic readiness attestation generator.

Checkout: https://glamguard-checkout.revenue-agent-jw.workers.dev (referral links: 119 USDC).

## License

MIT
