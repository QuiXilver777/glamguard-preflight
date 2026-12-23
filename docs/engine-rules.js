// Browser build generated from src/rules.mjs by scripts/build-browser.mjs. Do not edit by hand.
// GlamGuard preflight rules.
// Every gas figure below was checked against the official EIP texts (ethereum/EIPs master, Dec 23, 2026)
// and reproduced with @ethereumjs/vm 10.2.0 (hardfork "osaka" vs "amsterdam"):
//   ETH transfer to a fresh address:        21,000  -> 204,600 (21,000 execution + 183,600 state gas)
//   SSTORE zero -> non-zero, cold:          22,100  -> 110,020 (2,100 + 10,000 + 97,920 state gas)
//   CREATE / CREATE2 base (excl. initcode): 32,000  -> 195,600 (12,000 + 183,600 state gas)
//   Code deposit:                          200/byte -> 1,530/byte (state gas)
//   EIP-7702 authorization, empty authority: 25,000 -> 235,606

export const GAS_TABLE = [
  { op: "ETH transfer to a fresh (non-existent) address", osaka: 21000, amsterdam: 204600, note: "21,000 execution + 183,600 state gas (EIP-2780 + EIP-8037)" },
  { op: "ETH transfer to an existing EOA", osaka: 21000, amsterdam: 21000, note: "unchanged" },
  { op: "SSTORE zero -> non-zero (new slot), cold", osaka: 22100, amsterdam: 110020, note: "2,100 + 10,000 + 97,920 state gas (EIP-8037/8038)" },
  { op: "SSTORE existing slot, warm / cold", osaka: "2,900 / 5,000", amsterdam: "10,100 / 12,100", note: "EIP-8038 STORAGE_WRITE 2,800 -> 10,000" },
  { op: "CREATE / CREATE2 base, new address", osaka: 32000, amsterdam: 195600, note: "12,000 + 183,600 state gas" },
  { op: "Code deposit", osaka: "200/byte", amsterdam: "1,530/byte", note: "state gas, CPSB = 1,530" },
  { op: "EIP-7702 authorization for an empty authority", osaka: 25000, amsterdam: 235606, note: "7,816 intrinsic + 9,000 + 218,790 state gas" },
  { op: "Calldata floor", osaka: "10/40 per token", amsterdam: "64 gas per byte", note: "EIP-7976" },
];

export const MAINNET_ACTIVATION = {
  fork: "Glamsterdam (Gloas + Amsterdam)",
  epoch: 505600,
  utc: "2027-01-26 14:40:23 UTC",
  source: "eth-clients/mainnet metadata/config.yaml: GLOAS_FORK_EPOCH: 505600",
};

const SOL = new Set([".sol", ".vy", ".yul"]);
const JS = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".tsx", ".jsx"]);
const PY = new Set([".py"]);
const RS = new Set([".rs"]);
const GO = new Set([".go"]);
const CFG = new Set([".json", ".toml", ".yaml", ".yml", ".env", ".sh", ".ini", ".conf"]);

export function familyOf(ext) {
  if (SOL.has(ext)) return "sol";
  if (JS.has(ext)) return "js";
  if (PY.has(ext)) return "py";
  if (RS.has(ext)) return "rs";
  if (GO.has(ext)) return "go";
  if (CFG.has(ext)) return "cfg";
  return null;
}

const NUM = (n) => new RegExp("(?<![\\w.])" + n.replace(/(\d)(?=(\d{3})+$)/g, "$1_?") + "(?![\\w.])");

// A "gas context": the same line (comments removed) mentions gas, a limit, a stipend, or a forwarding option.
const GAS_CTX = /gas|gas[_ ]?(limit|limit|amount|left|used|stipend)|gaslimit|gasLimit|gas_limit|gasAmount|\{[^}]*\bgas\s*:|startgas|txGas|intrinsic/i;

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) line++;
  const start = text.lastIndexOf("\n", idx - 1) + 1;
  return { line, column: idx - start + 1, start };
}

function lineText(text, start) {
  const end = text.indexOf("\n", start);
  return text.slice(start, end === -1 ? text.length : end);
}

// Replace comments with spaces (keeps offsets and line numbers). Strings are kept.
export function stripComments(text, family) {
  const hash = family === "py" || family === "cfg" || family === "sh";
  let out = "";
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (c === '"' || c === "'" || (c === "\`" && family === "js")) {
      const q = c; out += c; i++;
      while (i < n && text[i] !== q) { if (text[i] === "\\") { out += text[i]; i++; } if (i < n) { out += text[i]; i++; } }
      if (i < n) { out += text[i]; i++; }
      continue;
    }
    if (!hash && c === "/" && d === "/") { while (i < n && text[i] !== "\n") { out += " "; i++; } continue; }
    if (!hash && c === "/" && d === "*") {
      while (i < n && !(text[i] === "*" && text[i + 1] === "/")) { out += text[i] === "\n" ? "\n" : " "; i++; }
      out += "  "; i += 2; continue;
    }
    if (hash && c === "#") { while (i < n && text[i] !== "\n") { out += " "; i++; } continue; }
    if (family === "py" && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      const q = text.slice(i, i + 3); const end = text.indexOf(q, i + 3);
      const stop = end === -1 ? n : end + 3;
      for (; i < stop; i++) out += text[i] === "\n" ? "\n" : " ";
      continue;
    }
    out += c; i++;
  }
  return out;
}

function mk(rule, text, idx, file, extra = {}) {
  const { line, column, start } = lineOf(text, idx);
  return { ruleId: rule.id, invariant: rule.invariant, severity: rule.severity, message: rule.message, fix: rule.fix, file, line, column, snippet: lineText(text, start).trim().slice(0, 200), ...extra };
}

export const RULES = [
  {
    id: "GG001", invariant: "INV-4", severity: "error",
    title: "Hardcoded 21,000 gas limit",
    message: "Hardcoded 21,000 gas. Under Glamsterdam an ETH transfer to a fresh address costs 204,600 gas (21,000 execution + 183,600 state gas) and fails with out-of-gas at 21,000; the transaction is still mined and the sender pays.",
    fix: "Estimate gas under the new rules (eth_estimateGas on a Glamsterdam client) or make the limit configurable; never assume 21,000 covers a transfer to an address that may be new.",
  },
  {
    id: "GG002", invariant: "INV-7", severity: "warning",
    title: "Solidity transfer()/send() 2,300-gas stipend",
    message: "transfer()/send() forwards only the 2,300-gas stipend. After Glamsterdam that cannot create a storage slot or a new account, so receivers that write storage on receipt can start failing.",
    fix: "Use a checked low-level call with an explicit, adjustable gas allowance, or pull payments.",
  },
  {
    id: "GG003", invariant: "INV-7", severity: "warning",
    title: "2,300 stipend constant",
    message: "The 2,300 gas stipend appears in a gas context. Stipends sized for pre-Glamsterdam costs may be too small for storage writes after EIP-8037/8038.",
    fix: "Make the stipend/reserve configurable and test the receiving path under Amsterdam rules.",
  },
  {
    id: "GG004", invariant: "INV-5", severity: "warning",
    title: "gasleft() delta metering",
    message: "Gas is measured as a difference of gasleft() readings. Under EIP-8037 gasleft() can go up (state-gas refunds within a transaction) and, when tx.gas > 16,777,216, state gas is drawn from a separate reservoir that gasleft() does not show.",
    fix: "Do not bill from gasleft() differences; charge an agreed fee, or clamp and cap the measured value.",
  },
  {
    id: "GG005", invariant: "INV-4", severity: "warning",
    title: "Hardcoded gas forwarded to a call",
    message: "A fixed gas amount is forwarded to a call. Fixed budgets sized for Osaka can be 5-8x too small when the callee creates storage, accounts or contracts after Glamsterdam.",
    fix: "Make the forwarded gas configurable or derive it from a Glamsterdam-aware estimate with margin.",
  },
  {
    id: "GG006", invariant: "INV-3", severity: "warning",
    title: "Unchecked CREATE / CREATE2 result",
    message: "The result of CREATE/CREATE2 is not checked. A failed creation now refunds 183,600 state gas immediately, so callers that infer failure from gas left can be wrong.",
    fix: "Check the returned address (assembly: the pushed result) and handle address(0) explicitly.",
  },
  {
    id: "GG007", invariant: "INV-4", severity: "note",
    title: "Fixed deployment or transaction gas limit in config/scripts",
    message: "A fixed gas limit appears in off-chain configuration or scripts. Deployment and first-time state writes cost much more after Glamsterdam (code deposit 200 -> 1,530 per byte).",
    fix: "Prefer node estimation (eth_estimateGas) and re-test deployment scripts on Hoodi/Sepolia.",
  },
  {
    id: "GG008", invariant: "INV-4", severity: "note",
    title: "Gas estimation call",
    message: "Gas is estimated off-chain. Make sure the estimation path uses a Glamsterdam-aware client/provider before January 26, 2027 and replay real transactions with 'glamguard-preflight simulate'.",
    fix: "Verify the RPC provider estimates under Amsterdam rules; add a safety margin for first-time recipients.",
  },
  {
    id: "GG009", invariant: "INV-8", severity: "note",
    title: "EIP-7702 authorization handling",
    message: "EIP-7702 authorization handling found. An empty authority now costs up to 235,606 gas, and a delegation that runs out of gas is rolled back while the transaction is still mined, leaving the signed authorization reusable.",
    fix: "Budget authorization gas for the new costs and never treat a mined transaction as proof that a delegation was applied; check the account code.",
  },
];
const R = Object.fromEntries(RULES.map(r => [r.id, r]));

function each(re, text, fn) { re.lastIndex = 0; let m; while ((m = re.exec(text))) { fn(m); if (m[0] === "") re.lastIndex++; } }

export function scanText(raw, file, family) {
  const text = stripComments(raw, family);
  const rawLines = raw.split("\n");
  const findings = [];
  const ignored = (line) => /glamguard-ignore/.test(rawLines[line - 1] || "") || /glamguard-ignore-file/.test(raw);
  const push = (f) => { if (!ignored(f.line)) findings.push(f); };

  // GG001: 21000 / 21_000 in a gas context
  each(new RegExp(NUM("21000").source, "g"), text, (m) => {
    const { start } = lineOf(text, m.index);
    const lt = lineText(text, start);
    if (GAS_CTX.test(lt) || /\.transfer\(|\.send\(|2300/.test(lt)) push(mk(R.GG001, text, m.index, file));
  });

  if (family === "sol") {
    // GG002: .transfer( / .send( on address; skip token transfers with two args (IERC20(x).transfer(to, amt))
    each(/\.\s*(transfer|send)\s*\(/g, text, (m) => {
      const args = text.slice(m.index + m[0].length, m.index + m[0].length + 300);
      let depth = 0, commas = 0, j = 0;
      for (; j < args.length; j++) { const ch = args[j]; if (ch === "(") depth++; else if (ch === ")") { if (depth === 0) break; depth--; } else if (ch === "," && depth === 0) commas++; }
      const before = text.slice(Math.max(0, m.index - 60), m.index);
      if (commas >= 1) return; // ERC-20 transfer(to, amount) / transfer(to, id, amount)
      if (/IERC20|ERC20|SafeERC20|token/i.test(before) && !/payable/.test(before)) return;
      push(mk(R.GG002, text, m.index, file));
    });
    // GG004: gasleft() used in subtraction or two readings
    const gl = [...text.matchAll(/\bgasleft\s*\(\s*\)/g)];
    if (gl.length) {
      const sub = [...text.matchAll(/gasleft\s*\(\s*\)\s*-|-\s*gasleft\s*\(\s*\)/g)];
      const seen = new Set();
      for (const m of sub) { const f = mk(R.GG004, text, m.index, file); if (!seen.has(f.line)) { seen.add(f.line); push(f); } }
      if (!sub.length && gl.length >= 2) { const f = mk(R.GG004, text, gl[0].index, file); push(f); }
    }
    // GG005: fixed gas forwarded: {gas: N}, .gas(N)
    each(/\{\s*gas\s*:\s*([0-9][0-9_]*)\s*[,}]|\.\s*gas\s*\(\s*([0-9][0-9_]*)\s*\)/g, text, (m) => {
      const v = (m[1] || m[2] || "").replace(/_/g, "");
      if (v === "21000") return; // already GG001
      push(mk(R.GG005, text, m.index, file));
    });
    // GG006: assembly create/create2 whose result is popped or not assigned/checked
    each(/\b(create|create2)\s*\(/g, text, (m) => {
      const { start } = lineOf(text, m.index);
      const lt = lineText(text, start);
      const beforeCall = lt.slice(0, m.index - start);
      const assigned = /:=\s*$|=\s*$|^\s*(pop)\s*\(/.test(beforeCall) === false && /:?=\s*[^=]*$/.test(beforeCall);
      const isPop = /^\s*pop\s*\(/.test(lt);
      const nextLine = rawLines[(lineOf(text, m.index).line)] || "";
      const checkedNext = /\b(iszero|eq)\b/.test(nextLine) || /require|assert|if\s*\(/.test(nextLine);
      if (isPop || (!assigned && !checkedNext)) push(mk(R.GG006, text, m.index, file));
    });
    // Solidity high-level: new X(...) is fine; new X{...}() fine. unchecked low-level create via assembly covered above.
  }

  // GG003: 2300 stipend
  each(new RegExp(NUM("2300").source, "g"), text, (m) => {
    const { start } = lineOf(text, m.index);
    if (/stipend|gas/i.test(lineText(text, start))) push(mk(R.GG003, text, m.index, file));
  });

  if (family === "js" || family === "py" || family === "rs" || family === "go" || family === "cfg") {
    // GG007: fixed gas limits in off-chain code/config (other than 21000, which is GG001)
    each(/\b(gasLimit|gas_limit|gaslimit|GAS_LIMIT|startGas|start_gas|gas)\b["']?\s*[:=]\s*["']?([0-9][0-9_]{3,})/g, text, (m) => {
      const v = m[2].replace(/_/g, "");
      if (v === "21000") return;
      push(mk(R.GG007, text, m.index, file));
    });
    // GG008: estimation usage
    const est = [...text.matchAll(/\b(estimateGas|estimate_gas|eth_estimateGas|EstimateGas)\b/g)];
    if (est.length) push(mk(R.GG008, text, est[0].index, file, { occurrences: est.length }));
  }

  // GG009: 7702
  const a7702 = [...text.matchAll(/\b(eip7702|EIP7702|eip_7702|authorizationList|authorization_list|setCode|SetCodeTx|0xef0100|delegate(?:d)?Eoa)\b/gi)];
  if (a7702.length) push(mk(R.GG009, text, a7702[0].index, file, { occurrences: a7702.length }));

  findings.sort((a, b) => a.line - b.line || a.column - b.column);
  return findings;
}
