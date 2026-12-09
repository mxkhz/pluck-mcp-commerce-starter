# Pluck MCP Commerce Starter

Take a public Shopify product page and a draft TikTok Shop opening line. This example uses Pluck's official MCP server to extract the product title and pass it to the hook scorer. You get three terminal lines and, optionally, a JSON report. [Pluck](https://plucklive.com) · [Pluck for agents](https://plucklive.com/agents)

Built as an open-source example for a Pluck Taskmarket bounty.

## Run the demo

Use Node.js 22 or later. The example uses Node's built-in libraries and Pluck's anonymous MCP previews.

```sh
git clone https://github.com/mxkhz/pluck-mcp-commerce-starter.git
cd pluck-mcp-commerce-starter
node demo.mjs
```

Save a fresh run to JSON, or pass your own public product URL and original draft hook with `--url` and `--hook`.

```sh
node demo.mjs --save examples/live-run.json
node demo.mjs --url https://agentic-video-demo-store.myshopify.com/products/the-collection-snowboard-hydrogen \
  --hook "What does the H₂ graphic on this snowboard mean? Take a closer look."
```

The [captured report](examples/live-run.json) was generated live on December 9, 2026. The default listing is a public Shopify demo product. Check the original storefront before using extracted details in seller-facing copy. The hook score is an estimate on a 0–3 scale and can vary between runs.

## Connect an MCP client

For Claude Code, run this from your project directory.

```sh
claude mcp add --transport http pluck https://plucklive.com/api/mcp
claude mcp list
```

For Cursor, add this entry under `mcpServers` in your project's `.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "pluck": {
      "url": "https://plucklive.com/api/mcp"
    }
  }
}
```

Try asking the client to run `extract_shopify_product` on the demo URL above, then call `score_tiktok_hook` with the returned title and your opening line.

## How it works

1. The script initializes MCP over HTTP and checks that Pluck lists both tools.
2. It extracts the product, then scores the hook with the title Pluck found.
3. If you request a report, the script saves the input and selected result fields with a UTC timestamp.

The example handles the JSON responses observed on Pluck's Streamable HTTP endpoint. Each run uses two tool calls. During testing, Pluck reported a free preview limit of five tool calls per day. If you reach that limit, use the captured report while you wait for the quota to reset.

The script stops at HTTP 402. Pluck's documentation covers its paid Base USDC x402 and Tempo MPP routes. [Pluck agent documentation](https://plucklive.com/agents) · [MCP Streamable HTTP specification](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports)

The example code is licensed under the [MIT License](LICENSE).
