const port = 21000; // just a port number
const price = 21_000;
export function f(token: any, to: string) { return token.transfer(to, 5n); }
const ignored = { gasLimit: 21000 }; // glamguard-ignore
