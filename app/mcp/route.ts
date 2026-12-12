import { createMcpHandler } from "@modelcontextprotocol/server";
import { createAnglerMcpServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/** The read-only MCP endpoint (Streamable HTTP, no sessions): every request gets its own server and answers alone. */
function serve(request: Request): Promise<Response> {
  return createMcpHandler(() => createAnglerMcpServer(request)).fetch(request);
}

export const GET = serve;
export const POST = serve;
export const DELETE = serve;
