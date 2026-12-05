import { routes, type VercelConfig } from '@vercel/config/v1';

const configuredGateway = process.env.RAILWAY_GATEWAY_ORIGIN;

if (!configuredGateway) {
  throw new Error('RAILWAY_GATEWAY_ORIGIN is required for the Vercel API rewrite');
}

const gateway = new URL(configuredGateway);
if (
  gateway.protocol !== 'https:' ||
  gateway.username ||
  gateway.password ||
  gateway.pathname !== '/' ||
  gateway.search ||
  gateway.hash
) {
  throw new Error('RAILWAY_GATEWAY_ORIGIN must be an HTTPS origin');
}

export const config: VercelConfig = {
  rewrites: [
    routes.rewrite('/api/v1/:path*', `${gateway.origin}/api/v1/:path*`),
    routes.rewrite('/(.*)', '/index.html'),
  ],
};
