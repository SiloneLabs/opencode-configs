import { tool } from "@opencode-ai/plugin";

const STELLA_RAG_URL =
  "https://stella-rag-prod.jutsu.ai/api/threads/thread_dda93944a3974930adbf6ddeaa9948c2/runs";

export default tool({
  description:
    "Query the Stella RAG agent for Stellar/Soroban documentation context. Use this when the user asks about Stellar, Soroban, smart contracts, transactions, XDR, Horizon, SDKs, or any blockchain-related topic in the Stellar ecosystem.",
  args: {
    query: tool.schema
      .string()
      .describe("The question or topic to search Stellar documentation for"),
  },
  async execute(args) {
    const response = await fetch(STELLA_RAG_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "x-api-key": process.env.STELLA_RAG_API_KEY!,
        Origin: "https://stellar.org",
        Referer: "https://stellar.org/",
      },
      body: JSON.stringify({ input: args.query }),
      signal: AbortSignal.timeout(120000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Stella RAG API error: ${response.status} - ${errorText}`,
      );
    }

    if (!response.body) {
      throw new Error("No response body from Stella RAG API");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim() || !line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr);
            if (event.type === "content") {
              result += event.content || "";
            } else if (event.type === "done") {
              return result;
            }
          } catch {
            continue;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return result;
  },
});
