import { createWalletClient, http } from "viem";

const TRANSFER_GAS = 21_000; // GG001

export async function pay(client: any, to: `0x${string}`, account: any) {
  const gas = await client.estimateGas({ account, to, value: 1n }); // GG008
  return client.sendTransaction({ account, to, value: 1n, gas: TRANSFER_GAS });
}

export async function legacy(signer: any, to: string) {
  return signer.sendTransaction({ to, value: 1, gasLimit: 21000 }); // GG001
}

export function delegated(auth: any) {
  return { type: "eip7702", authorizationList: [auth] }; // GG009
}
