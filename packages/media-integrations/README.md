# ZEEMARK 9Router adapters

These adapters are server-side only. Construct them only inside trusted server code using Supabase Edge Function secrets. Never instantiate them in browser bundles or accept the base URL, API key, or model selection from an untrusted client.

## Capability map

| Capability | 9Router endpoint | Model catalogue |
| --- | --- | --- |
| Chat / text agents | `POST /v1/chat/completions` | `GET /v1/models` |
| Image generation | `POST /v1/images/generations` | `GET /v1/models/image` |
| Video generation | `POST /v1/videos/generations`, `GET /v1/videos/{request_id}` | configured video model |
| Text-to-speech | `POST /v1/audio/speech` | `GET /v1/models/tts` |
| Speech-to-text | `POST /v1/audio/transcriptions` | `GET /v1/models/stt` |
| Embeddings | `POST /v1/embeddings` | `GET /v1/models/embedding` |
| Web search | `POST /v1/search` | `GET /v1/models/web` |
| Vision model catalogue | model discovery only | `GET /v1/models/image-to-text` |

## Server-side usage

```ts
const router = new NineRouterCapabilities({
  baseUrl: Deno.env.get("NINE_ROUTER_BASE_URL")!,
  apiKey: Deno.env.get("NINE_ROUTER_API_KEY")!,
});

const imageModels = await router.listModels("image");
const draftImages = await router.generateImage({
  model: imageModels[0],
  prompt: "A clean studio product image for a ZEEMARK campaign",
  size: "1024x1024",
});
```

The example illustrates adapter use only; it does not imply the first listed model is approved, cost-effective, or configured for production. Select models deliberately and check the connected provider quota before running billable media tasks.

## Safety and operational notes

- All external calls use the configured trusted HTTPS endpoint and server-only Bearer key.
- Redirects are rejected. Request timeouts remain active while response bodies are read.
- JSON, media, audio input, prompt, batch and result sizes are bounded.
- Video create calls are not retried automatically; polling must carry the original connection ID.
- Web search accepts a constrained shape and does not accept arbitrary provider URL overrides.
- Generic web-fetch is intentionally omitted pending an SSRF-reviewed URL policy.
- Adapters do not store generated assets, publish content, spend ad budget, message users, place supplier orders, or make/issue payments/refunds.
- Every generated result remains untrusted draft material and must pass ZEEMARK's human review workflow.
