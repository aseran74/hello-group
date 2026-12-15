import { defineConfig } from '@neon/config/v1'

/**
 * Hello Group — Neon backend policy.
 * Postgres is always available. Other services match the console project.
 */
export default defineConfig({
  auth: true,
  aiGateway: true,
  buckets: {
    'house-photos': { access: 'public_read' },
  },
  functions: {},
  preview: {
    realtime: true,
  },
  branch: (branch) => {
    if (branch.isDefault) return {}
    if (!branch.exists) return { ttl: '7d' }
    return {}
  },
})
