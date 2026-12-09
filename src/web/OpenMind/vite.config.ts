import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { handleAssistantRequest } from './api/assistant.ts'
import { handleSttRequest } from './api/stt.ts'
import { handleStripeCheckoutRequest } from './api/create-checkout-session.ts'
import { handleTtsRequest } from './api/tts.ts'

function stripeDevMiddleware(env: Record<string, string>): Plugin {
  const endpointPath = (env.VITE_STRIPE_CHECKOUT_URL || '/api/create-checkout-session').split('?')[0] || '/api/create-checkout-session'

  const attach = (middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }) => {
    middlewares.use(endpointPath, (req, res) => {
      void handleStripeCheckoutRequest(req, res, { ...process.env, ...env })
    })
  }

  return {
    name: 'openmind-stripe-checkout-middleware',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

function ttsDevMiddleware(env: Record<string, string>): Plugin {
  const attach = (middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }) => {
    middlewares.use('/api/tts', (req, res) => {
      void handleTtsRequest(req, res, { ...process.env, ...env })
    })
  }

  return {
    name: 'openmind-tts-middleware',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

function assistantDevMiddleware(env: Record<string, string>): Plugin {
  const attach = (middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }) => {
    middlewares.use('/api/assistant', (req, res) => {
      void handleAssistantRequest(req, res, { ...process.env, ...env })
    })
  }

  return {
    name: 'openmind-assistant-middleware',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

function sttDevMiddleware(env: Record<string, string>): Plugin {
  const attach = (middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }) => {
    middlewares.use('/api/stt', (req, res) => {
      void handleSttRequest(req, res, { ...process.env, ...env })
    })
  }

  return {
    name: 'openmind-stt-middleware',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const appRoot = fileURLToPath(new URL('.', import.meta.url))
  const repoRoot = fileURLToPath(new URL('../../..', import.meta.url))
  const hasLocalEnv = fs.existsSync(path.join(appRoot, '.env')) || fs.existsSync(path.join(appRoot, '.env.local'))
  const envDir = hasLocalEnv ? appRoot : repoRoot
  const env = loadEnv(mode, envDir, '')

  return {
    envDir,
    plugins: [react(), tailwindcss(), stripeDevMiddleware(env), ttsDevMiddleware(env), assistantDevMiddleware(env), sttDevMiddleware(env)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@domain': fileURLToPath(new URL('./src/domain', import.meta.url)),
        '@application': fileURLToPath(new URL('./src/application', import.meta.url)),
        '@infrastructure': fileURLToPath(new URL('./src/infrastructure', import.meta.url)),
        '@presentation': fileURLToPath(new URL('./src/presentation', import.meta.url)),
        '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
      },
    },
  }
})
