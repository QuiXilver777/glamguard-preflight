// GlamGuard preflight: live browser demo. Uses the repo's real rules (docs/engine-rules.js, built from src/rules.mjs).
import { scanText, familyOf, RULES } from "./engine-rules.js";
import { mountDemo, esc } from "./demo-core.js";

export const SAMPLE = {
  lang: ".sol",
  code: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ExchangePayout {
    mapping(address => uint256) public credits;

    // exchange-style withdrawal: forwards only the 2,300-gas stipend
    function withdraw(address payable to, uint256 amount) external {
        to.transfer(amount);
    }

    function refund(address payable to) external {
        bool ok = to.send(1);
        require(ok);
    }

    function relay(address target, bytes calldata data) external {
        (bool ok, ) = target.call{gas: 50000}(data);
        require(ok);
    }

    // bills users for the gas a relayed call consumed
    function meter(address target, bytes calldata data) external {
        uint256 g0 = gasleft();
        (bool ok, ) = target.call(data);
        uint256 used = g0 - gasleft();
        require(ok);
        credits[msg.sender] += used;
    }

    function deploy(bytes memory init) external returns (address a) {
        assembly {
            a := create(0, add(init, 0x20), mload(init))
            pop(create2(0, add(init, 0x20), mload(init), 1))
        }
    }
}
`,
};

export function scan(text, ext) {
  const family = familyOf(ext) || "sol";
  const findings = scanText(text, "pasted" + ext, family);
  return { findings, family };
}

const IMPACT = {
  GG001: "A transfer sent with a 21,000 gas limit to a fresh address costs 204,600 gas after Glamsterdam (about 9.7x): it is mined, fails out-of-gas, and the sender still pays the fee.",
  GG002: "The 2,300-gas stipend cannot create a storage slot or a new account after Glamsterdam, so withdrawals to receivers that write storage can start reverting.",
  GG003: "Stipends sized for today's costs may be 5x too small for storage writes after EIP-8037/8038.",
  GG004: "gasleft() can go up within a transaction after EIP-8037, and hides the separate state-gas reservoir above 16,777,216 gas, so metered billing can under- or over-charge.",
  GG005: "A fixed forwarded gas budget can be 5-8x too small when the callee creates storage, accounts or contracts.",
  GG006: "A failed CREATE/CREATE2 now refunds 183,600 state gas immediately, so unchecked results can hide failed deployments.",
  GG007: "Deployments and first-time state writes cost much more (code deposit 200 to 1,530 gas per byte), so fixed limits can fail.",
  GG008: "Off-chain gas estimates must come from a Glamsterdam-aware node before January 26, 2027.",
  GG009: "An EIP-7702 authorization for an empty authority costs up to 235,606 gas (was 25,000).",
};

export function impact(findings) {
  if (!findings.length) return "<b>Estimated impact:</b> none of the Glamsterdam gas-repricing patterns were found in this snippet. The CLI can scan a whole repo and simulate transactions under Osaka vs Amsterdam.";
  const ids = [...new Set(findings.map((f) => f.ruleId))];
  return "<b>Estimated impact after Glamsterdam (mainnet January 26, 2027):</b><ul>" + ids.map((id) => "<li><code>" + esc(id) + "</code> " + esc(IMPACT[id] || "") + "</li>").join("") + "</ul>";
}

export function init() {
  mountDemo({
    toolName: "GlamGuard preflight", sample: SAMPLE, scan, impact,
    ctaText: (f) => f.length ? "This browser demo scans one snippet. The free MIT CLI and GitHub Action scan your whole repo and simulate transactions under Osaka vs Amsterdam; the Remediation Pack has the tested fixes." : "Scan a whole repo with the free MIT CLI or GitHub Action.",
    ctaLinks: '<a class="cta" href="https://github.com/QuiXilver777/glamguard-preflight">Free MIT CLI + GitHub Action</a> <a class="cta alt" href="https://glamguard-checkout.revenue-agent-jw.workers.dev">Remediation Pack: 149 USDC on Base</a>',
  });
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
}
