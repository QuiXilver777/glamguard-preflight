// Dynamic gas comparison: runs the same transaction under @ethereumjs/vm with hardfork "osaka" (today)
// and "amsterdam" (Glamsterdam), and reports gas used, the state-gas dimension, and failures.
// @ethereumjs/* is an optional dependency; the static scanner works without it.

export const SCENARIOS = {
  "eth-transfer-fresh": "ETH transfer (1 wei) to an address that does not exist yet",
  "eth-transfer-fresh-21k": "Same fresh-address ETH transfer, but sent with a hardcoded gas limit of 21,000",
  "eth-transfer-existing": "ETH transfer (1 wei) to an existing EOA",
  "sstore-new-slot": "Call a contract that writes a new storage slot (SSTORE 0 -> 1)",
  "sstore-update-slot": "Call a contract that updates an existing storage slot (SSTORE 1 -> 2)",
  "call-value-fresh": "Contract sends ETH with CALL (all gas) to a fresh address",
  "deploy-empty": "Contract-creation transaction deploying empty runtime code",
  "deploy-1kb": "Contract-creation transaction deploying 1,024 bytes of runtime code",
  "erc20-transfer-fresh": "Minimal ERC-20 transfer() crediting a holder with no balance yet (new balance slot)",
};

async function load() {
  try {
    const [vm, common, tx, util] = await Promise.all([
      import("@ethereumjs/vm"), import("@ethereumjs/common"), import("@ethereumjs/tx"), import("@ethereumjs/util"),
    ]);
    return { vm, common, tx, util };
  } catch (e) {
    const err = new Error("The dynamic simulator needs the optional packages @ethereumjs/vm, @ethereumjs/common, @ethereumjs/tx and @ethereumjs/util. Install them with: npm install @ethereumjs/vm @ethereumjs/common @ethereumjs/tx @ethereumjs/util");
    err.cause = e;
    throw err;
  }
}

const PK = "0x" + "11".repeat(32);
const hex = (s) => (s.startsWith("0x") ? s : "0x" + s);
const pad = (h) => h.replace(/^0x/, "").padStart(64, "0");

// initcode that returns the given runtime code
function deployData(runtimeHex) {
  const rt = runtimeHex.replace(/^0x/, "");
  const len = rt.length / 2;
  if (len > 255) {
    // PUSH2 len, PUSH1 0x0e (offset of runtime), PUSH1 0, CODECOPY, PUSH2 len, PUSH1 0, RETURN
    return "0x61" + len.toString(16).padStart(4, "0") + "600e600039" + "61" + len.toString(16).padStart(4, "0") + "6000f3" + rt;
  }
  const off = 12; // 60 ll 60 off 60 00 39 60 ll 60 00 f3 = 12 bytes
  return "0x60" + len.toString(16).padStart(2, "0") + "60" + off.toString(16).padStart(2, "0") + "600039" + "60" + len.toString(16).padStart(2, "0") + "6000f3" + rt;
}

async function runOne(lib, hf, spec) {
  const { createVM, runTx } = lib.vm;
  const { Common, Mainnet } = lib.common;
  const { createTx, createTxFromRLP } = lib.tx;
  const { createAddressFromPrivateKey, Address, hexToBytes, createAccount, bytesToHex } = lib.util;
  const common = new Common({ chain: Mainnet, hardfork: hf });
  const vm = await createVM({ common });
  const pk = hexToBytes(PK);
  const sender = createAddressFromPrivateKey(pk);
  await vm.stateManager.putAccount(sender, createAccount({ nonce: 0n, balance: 10n ** 21n }));
  for (const [addr, info] of Object.entries(spec.accounts || {})) {
    const a = new Address(hexToBytes(addr));
    await vm.stateManager.putAccount(a, createAccount({ nonce: BigInt(info.nonce || 0), balance: BigInt(info.balance || 0) }));
    if (info.code) await vm.stateManager.putCode(a, hexToBytes(hex(info.code)));
    for (const [slot, val] of Object.entries(info.storage || {})) {
      await vm.stateManager.putStorage(a, hexToBytes("0x" + pad(slot)), hexToBytes("0x" + pad(val)));
    }
  }
  let tx;
  const gasLimit = BigInt(spec.gasLimit ?? 10_000_000);
  if (spec.rawTx) {
    tx = createTxFromRLP(hexToBytes(spec.rawTx), { common });
  } else {
    const base = { nonce: BigInt(spec.nonce ?? 0), gasLimit, to: spec.to ? new Address(hexToBytes(spec.to)) : undefined, value: BigInt(spec.value ?? 0), data: hexToBytes(hex(spec.data || "0x")) };
    tx = spec.type === 2 || spec.maxFeePerGas
      ? createTx({ ...base, maxFeePerGas: BigInt(spec.maxFeePerGas ?? 10n ** 9n), maxPriorityFeePerGas: BigInt(spec.maxPriorityFeePerGas ?? 10n ** 9n) }, { common }).sign(pk)
      : createTx({ ...base, gasPrice: BigInt(spec.gasPrice ?? 10n ** 9n) }, { common }).sign(pk);
  }
  const res = await runTx(vm, { tx, skipBalance: true, skipNonce: true });
  const err = res.execResult.exceptionError ? res.execResult.exceptionError.error : null;
  return {
    hardfork: hf,
    gasUsed: res.totalGasSpent.toString(),
    executionGas: res.txRegularGas !== undefined ? res.txRegularGas.toString() : null,
    stateGas: res.txStateGas !== undefined ? res.txStateGas.toString() : null,
    status: err ? "failed" : "success",
    error: err,
    gasLimit: tx.gasLimit.toString(),
    createdAddress: res.createdAddress ? res.createdAddress.toString() : undefined,
    from: bytesToHex(tx.getSenderAddress().bytes),
  };
}

export async function buildScenario(name) {
  const FRESH = "0x" + "22".repeat(20);
  const EXISTING = "0x" + "23".repeat(20);
  const C = "0x" + "33".repeat(20);
  switch (name) {
    case "eth-transfer-fresh": return { to: FRESH, value: 1n };
    case "eth-transfer-fresh-21k": return { to: FRESH, value: 1n, gasLimit: 21000 };
    case "eth-transfer-existing": return { to: EXISTING, value: 1n, accounts: { [EXISTING]: { nonce: 0, balance: 5 } } };
    case "sstore-new-slot": return { to: C, accounts: { [C]: { nonce: 1, code: "6001600055 00".replace(/ /g, "") } } };
    case "sstore-update-slot": return { to: C, accounts: { [C]: { nonce: 1, code: "600260005500", storage: { "0x00": "0x01" } } } };
    case "call-value-fresh": return { to: C, accounts: { [C]: { nonce: 1, balance: 10n ** 18n, code: "6000600060006000600173" + "44".repeat(20) + "5af15000" } } };
    case "deploy-empty": return { data: deployData("0x") };
    case "deploy-1kb": return { data: deployData("0x" + "5b".repeat(1024)) };
    case "erc20-transfer-fresh": {
      // CALLDATALOAD(0) -> selector; balances mapping at slot 0: slot = keccak256(holder . 0)
      // Minimal: store 1 at keccak256(to . slot0). Runtime:
      // PUSH1 0x24 CALLDATALOAD (holder) PUSH1 0 MSTORE; PUSH1 0 PUSH1 0x20 MSTORE; PUSH1 0x40 PUSH1 0 KECCAK256; PUSH1 1 SWAP1 SSTORE; STOP
      const code = "602435" + "6000" + "52" + "6000" + "6020" + "52" + "6040" + "6000" + "20" + "6001" + "90" + "55" + "00";
      const data = "0xa9059cbb" + pad(FRESH) + pad("0x01");
      return { to: C, data, accounts: { [C]: { nonce: 1, code } } };
    }
    default: throw new Error("Unknown scenario '" + name + "'. Known: " + Object.keys(SCENARIOS).join(", "));
  }
}

export async function compareSpec(spec) {
  const lib = await load();
  const osaka = await runOne(lib, "osaka", spec);
  const amsterdam = await runOne(lib, "amsterdam", spec);
  const o = BigInt(osaka.gasUsed), a = BigInt(amsterdam.gasUsed);
  const ratio = o > 0n ? Number((a * 1000n) / o) / 1000 : null;
  return { osaka, amsterdam, delta: (a - o).toString(), ratio, breaks: osaka.status === "success" && amsterdam.status === "failed" };
}

export async function simulateScenarios(names) {
  const list = !names || !names.length || names.includes("all") ? Object.keys(SCENARIOS) : names;
  const out = [];
  for (const n of list) {
    const spec = await buildScenario(n);
    out.push({ scenario: n, description: SCENARIOS[n], ...(await compareSpec(spec)) });
  }
  return out;
}

export async function simulateCustom(spec) {
  return { scenario: "custom", ...(await compareSpec(spec)) };
}

/** Replays a raw signed transaction (hex) under both forks on an empty state (contracts must be supplied via accounts). */
export async function simulateRaw(rawTx, gasLimitOverride) {
  const spec = { rawTx };
  if (gasLimitOverride) spec.gasLimit = gasLimitOverride;
  return { scenario: "raw", ...(await compareSpec(spec)) };
}

export function formatSimText(rows) {
  const lines = [];
  lines.push("GlamGuard gas comparison: @ethereumjs/vm, hardfork osaka (today) vs amsterdam (Glamsterdam)");
  lines.push("");
  lines.push("scenario               osaka gas   amsterdam gas   ratio   state gas (ams)  status osaka -> amsterdam");
  for (const r of rows) {
    lines.push(
      String(r.scenario).padEnd(22) + " " +
      String(r.osaka.gasUsed).padStart(10) + "  " +
      String(r.amsterdam.gasUsed).padStart(14) + "  " +
      String(r.ratio ?? "-").padStart(6) + "  " +
      String(r.amsterdam.stateGas ?? "-").padStart(15) + "  " +
      r.osaka.status + " -> " + r.amsterdam.status + (r.amsterdam.error ? " (" + r.amsterdam.error + ")" : "") + (r.breaks ? "  BREAKS" : ""),
    );
    if (r.description) lines.push("  " + r.description);
  }
  return lines.join("\n");
}
