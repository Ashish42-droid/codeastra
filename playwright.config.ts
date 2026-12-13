import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  ...(process.env.CI ? { workers: 1 } : {}),
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter briefready-backend build && pnpm --filter briefready-backend start',
      url: 'http://127.0.0.1:4100/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        PORT: '4100',
        FRONTEND_URL: 'http://127.0.0.1:3100',
        LLM_PROVIDER: 'anthropic',
        LLM_PROVIDER_ORDER: '',
        LLM_MODEL: '',
        LLM_MODELS: '',
        LLM_API_KEY: '',
        LLM_API_KEYS: '',
        GROQ_API_KEY: '',
        GROQ_API_KEYS: '',
        OPENROUTER_API_KEY: '',
        OPENROUTER_API_KEYS: '',
        ANTHROPIC_API_KEY: '',
        ANTHROPIC_API_KEYS: '',
        OPENAI_API_KEY: '',
        OPENAI_API_KEYS: '',
        GOOGLE_GENERATIVE_AI_API_KEY: '',
        GOOGLE_GENERATIVE_AI_API_KEYS: '',
        GEMINI_API_KEY: '',
        GEMINI_API_KEYS: '',
      },
    },
    {
      command:
        'pnpm --filter briefready-frontend build && pnpm --filter briefready-frontend exec next start -p 3100',
      url: 'http://127.0.0.1:3100',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: 'http://127.0.0.1:4100',
        BACKEND_URL: 'http://127.0.0.1:4100',
      },
    },
  ],
});
