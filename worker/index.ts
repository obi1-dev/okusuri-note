import { addSecurityHeaders } from './addSecurityHeaders';

export interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await env.ASSETS.fetch(request);
    return addSecurityHeaders(response);
  },
} satisfies ExportedHandler<Env>;
