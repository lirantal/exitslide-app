import { bindings, defineConfig } from 'cf/config'
import { env } from 'node:process'

export default defineConfig(({ isPreview, mode }) => {
  const fixturePreview = mode === 'pr-preview'
  if (fixturePreview !== Boolean(isPreview)) {
    throw new Error('Build Worker Previews in pr-preview mode with Cloudflare Preview build output.')
  }

  if (fixturePreview) {
    return {
      worker: {
        name: 'exitslide-frontend',
        entrypoint: 'preview/worker.ts',
        compatibilityDate: '2026-11-19',
        compatibilityFlags: ['nodejs_compat'],
        workersDev: false,
        observability: { enabled: false },
      },
    }
  }
  const release = mode === 'release'

  return {
    worker: {
      name: 'exitslide-frontend',
      entrypoint: 'src/worker.ts',
      compatibilityDate: '2026-11-19',
      compatibilityFlags: ['nodejs_compat'],
      workersDev: release,
      previewUrls: release,
      domains: release ? ['app.exitslide.top'] : undefined,
      observability: {
        enabled: false,
        logs: { enabled: false, invocationLogs: false },
        traces: { enabled: false },
      },
      env: {
        WORKOS_CLIENT_ID: bindings.secret(),
        WORKOS_REDIRECT_URI: bindings.secret(),
        WORKOS_COOKIE_PASSWORD: bindings.secret(),
        RATING_RATE_LIMIT: bindings.rateLimit({
          namespace: release ? '584231905' : '584231906',
          simple: { limit: 300, period: 60 },
        }),
        RATING_SESSION_LIMIT: bindings.rateLimit({
          namespace: release ? '584231907' : '584231908',
          simple: { limit: 900, period: 60 },
        }),
        ENGAGEMENT_LIMIT: bindings.rateLimit({
          namespace: release ? '584231909' : '584231910',
          simple: { limit: 1500, period: 60 },
        }),
        ABUSE_MODE: bindings.text(release && env.EXITSLIDE_ABUSE_MODE !== 'enforce' ? 'observe' : 'enforce'),
        ...(release ? { ABUSE_DATASET: bindings.analyticsEngineDataset({ name: 'exitslide_public_limits' }) } : {}),
        BACKEND: bindings.worker({
          worker: 'exitslide-backend',
        }),
      },
    },
  }
})
