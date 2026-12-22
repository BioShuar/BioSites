import { manejar } from '../../servidor/api.mjs';

export default (req, context) => manejar(req, { ip: context.ip });

export const config = {
  path: '/api/*',
  rateLimit: { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
