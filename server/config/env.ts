/**
 * Server-side environment loader.
 * Never imported by client-side code under src/pages or src/components.
 */

export interface ServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  appUrl: string | null;
  paymentMode: 'test' | 'live';
  demoModeEnvEnabled: boolean;
  aiProvider: string;
  geminiModel: string;
  vectorProvider: string;
  dbProvider: string;
  hasGeminiKey: boolean;
  hasOpenAiKey: boolean;
  hasPineconeConfig: boolean;
  hasDatabaseUrl: boolean;
}

export function loadServerConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const parsedPort = Number(process.env.PORT ?? '3000');
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3000;
  const paymentMode = process.env.MOBIX_PAYMENT_MODE === 'live' ? 'live' : 'test';
  const demoModeEnvEnabled = isProduction
    ? process.env.DEMO_MODE === 'true'
    : process.env.DEMO_MODE !== 'false';
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY?.trim());

  return {
    nodeEnv,
    isProduction,
    port,
    appUrl: process.env.APP_URL || null,
    paymentMode,
    demoModeEnvEnabled,
    aiProvider:
      process.env.MOBIX_AI_PROVIDER?.trim() ||
      (hasGeminiKey ? 'gemini' : hasOpenAiKey ? 'openai' : 'TBD'),
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    vectorProvider: process.env.MOBIX_VECTOR_PROVIDER || 'TBD',
    dbProvider: process.env.MOBIX_DB_PROVIDER || 'TBD',
    hasGeminiKey,
    hasOpenAiKey,
    hasPineconeConfig: Boolean(process.env.PINECONE_API_KEY && process.env.PINECONE_INDEX_HOST),
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
  };
}

/**
 * Fails fast on server startup if required signing secrets are missing or too short in production.
 */
export function assertProductionSecretsConfigured(config: ServerConfig): void {
  if (config.isProduction) {
    const sessionSecret = process.env.SESSION_SECRET?.trim() ?? '';
    if (sessionSecret.length < 32) {
      throw new Error(
        'Startup aborted: SESSION_SECRET must be set to at least 32 characters when NODE_ENV=production.'
      );
    }
  }
  if (config.paymentMode === 'live') {
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
    if (razorpaySecret.length < 16) {
      throw new Error(
        'Startup aborted: RAZORPAY_KEY_SECRET (>= 16 characters) is required when MOBIX_PAYMENT_MODE=live.'
      );
    }
  }
}
