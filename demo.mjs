import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const endpoint = 'https://plucklive.com/api/mcp';
const protocol = '2025-03-26';
const demoUrl = 'https://agentic-video-demo-store.myshopify.com/products/the-collection-snowboard-hydrogen';
const demoHook = 'Why does this snowboard have an H₂ graphic? Let’s look at the Hydrogen board up close.';

function createPluckClient() {
  let version;
  let session;
  let nextId = 1;

  return async function rpc(method, params, notification = false) {
    const message = { jsonrpc: '2.0', method };
    if (!notification) message.id = nextId++;
    if (params !== undefined) message.params = params;

    const headers = {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    };
    if (version) headers['MCP-Protocol-Version'] = version;
    if (session) headers['Mcp-Session-Id'] = session;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(20_000),
      redirect: 'error',
    });
    if (response.status === 402) {
      throw new Error(`${method} requires payment. The preview client stopped at the challenge.`);
    }
    if (!response.ok) throw new Error(`${method} returned HTTP ${response.status}.`);
    if (notification) {
      await response.body?.cancel();
      return;
    }

    const contentType = response.headers.get('content-type')?.split(';')[0];
    if (contentType !== 'application/json') {
      await response.body?.cancel();
      throw new Error(`${method} returned ${contentType ?? 'an unknown content type'}. This example expects JSON.`);
    }
    const payload = await response.json();
    if (payload?.jsonrpc !== '2.0' || payload.id !== message.id) {
      throw new Error(`${method} returned an unexpected JSON-RPC response.`);
    }
    if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
    if (!payload.result) throw new Error(`${method} omitted its result.`);
    if (method === 'initialize') {
      version = payload.result.protocolVersion;
      if (version !== protocol) throw new Error(`Unsupported protocol version: ${version}.`);
      session = response.headers.get('mcp-session-id');
    }
    return payload.result;
  };
}

async function callTool(rpc, name, args) {
  const result = await rpc('tools/call', { name, arguments: args });
  if (result.isError) {
    throw new Error(`${name}: ${result.content?.find(item => item.type === 'text')?.text ?? 'tool error'}`);
  }
  if (result.structuredContent) return result.structuredContent;

  // Pluck's live server returns JSON in an MCP text block.
  const text = result.content?.find(item => item.type === 'text')?.text;
  if (!text) throw new Error(`${name} returned no JSON data.`);
  return JSON.parse(text);
}

async function main() {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: demoUrl },
      hook: { type: 'string', default: demoHook },
      save: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log('Usage: node demo.mjs [--url PUBLIC_HTTPS_PRODUCT_URL] [--hook "Opening line"] [--save PATH]');
    return;
  }
  const productUrl = new URL(values.url);
  if (productUrl.protocol !== 'https:' || productUrl.username || productUrl.password) {
    throw new Error('Provide a public HTTPS product URL without credentials.');
  }
  const hook = values.hook.trim();
  if (!hook) throw new Error('Provide a nonempty opening hook.');

  const rpc = createPluckClient();
  const { protocolVersion, serverInfo } = await rpc('initialize', {
    protocolVersion: protocol,
    clientInfo: { name: 'pluck-mcp-commerce-starter', version: '1.0.0' },
    capabilities: {},
  });
  await rpc('notifications/initialized', undefined, true);

  const names = new Set();
  let cursor;
  do {
    const page = await rpc('tools/list', cursor ? { cursor } : {});
    for (const tool of page.tools) names.add(tool.name);
    cursor = page.nextCursor;
  } while (cursor);

  const productTool = 'extract_shopify_product';
  const scoreTool = 'score_tiktok_hook';
  for (const name of [productTool, scoreTool]) {
    if (!names.has(name)) throw new Error(`Pluck did not list the expected tool ${name}.`);
  }

  const product = await callTool(rpc, productTool, { url: productUrl.href });
  if (typeof product?.title !== 'string' || !product.title.trim()) {
    throw new Error(`${productTool} did not return a product title.`);
  }
  const score = await callTool(rpc, scoreTool, { hook, productTitle: product.title });
  if (!Number.isFinite(score?.score) || score.score < 0 || score.score > 3 || typeof score.verdict !== 'string') {
    throw new Error(`${scoreTool} did not return a score and verdict.`);
  }

  const report = {
    capturedAt: new Date().toISOString(),
    endpoint,
    protocolVersion,
    serverInfo,
    toolCount: names.size,
    input: { url: productUrl.href, hook },
    product: {
      sourceUrl: product.sourceUrl,
      title: product.title,
      priceUsd: product.priceUsd,
      currency: product.currency,
      variantCount: Array.isArray(product.variants) ? product.variants.length : null,
    },
    scoring: {
      score: score.score,
      verdict: score.verdict,
      probabilities: score.probabilities,
      engine: score.engine,
      latencyMs: score.latencyMs,
    },
  };

  if (values.save) await writeFile(values.save, JSON.stringify(report, null, 2) + '\n');
  console.log(`MCP ${serverInfo.name} ${serverInfo.version} | protocol ${protocolVersion} | ${names.size} tools`);
  console.log(`${productTool} | ${product.title} | ${report.product.variantCount ?? 'unknown'} variants`);
  console.log(`${scoreTool} | ${score.score}/3 | ${score.verdict} | ${score.engine ?? 'engine unavailable'}`);
}

main().catch(error => {
  console.error(`Pluck demo: ${error.message}`);
  process.exitCode = 1;
});
