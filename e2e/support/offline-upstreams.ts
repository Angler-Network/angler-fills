// Preloaded into the server under test (NODE_OPTIONS --import). The e2e layer makes no live call: a server-side request
// to any host but this machine fails, except the one Solana RPC read the spot page makes for a mint's decimals.
const realFetch = globalThis.fetch;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const MINT_DECIMALS = 6;
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

function rpcHost(): string | null {
  try {
    return new URL(process.env["SOLANA_RPC_URL"] ?? "").host;
  } catch {
    return null;
  }
}

function mintAccountAnswer(body: unknown) {
  const request = JSON.parse(String(body)) as { id: unknown; method?: string };
  if (request.method !== "getAccountInfo") return null;
  return Response.json({
    jsonrpc: "2.0",
    id: request.id,
    result: {
      context: { slot: 1 },
      value: {
        lamports: 1,
        owner: TOKEN_PROGRAM,
        executable: false,
        rentEpoch: 0,
        space: 82,
        data: {
          program: "spl-token",
          space: 82,
          parsed: { type: "mint", info: { decimals: MINT_DECIMALS } },
        },
      },
    },
  });
}

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (LOCAL_HOSTS.has(url.hostname)) return realFetch(input, init);
  if (url.host === rpcHost()) {
    const answer = mintAccountAnswer(init?.body);
    if (answer !== null) return answer;
  }
  throw new Error(`e2e: a call to ${url.host} was blocked. The e2e layer uses fixtures and fakes only.`);
};
