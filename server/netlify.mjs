import { createWorker } from './worker.mjs';

export const config = { path: '/api/*', region: 'cmh' };

export function createNetlifyHandler(knowledge, options) {
  const worker = createWorker(knowledge, options);
  return async (request, context) => {
    const headers = new Headers(request.headers);
    // Use Netlify's trusted context, never a client-supplied Cloudflare IP header.
    headers.set('cf-connecting-ip', context.ip || 'unknown');
    headers.delete('cf-placement');
    const response = await worker.fetch(new Request(request, { headers }), process.env);
    response.headers.set('X-Chat-Region', context.server?.region || 'unknown');
    return response;
  };
}
