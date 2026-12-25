export interface ValidatedEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  ADMIN_WHATSAPP_NUMBER: string;
  STORAGE_ROOT: string;
  CORS_ORIGIN: string;
}

const VALID_NODE_ENVS = new Set(['development', 'test', 'production']);

function readRequiredString(config: Record<string, unknown>, key: string): string {
  const raw = config[key];
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    throw new Error(`Variabel lingkungan wajib "${key}" belum diisi.`);
  }
  return value;
}

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const rawNodeEnv = typeof config.NODE_ENV === 'string' ? config.NODE_ENV.trim() : 'development';
  if (!VALID_NODE_ENVS.has(rawNodeEnv)) {
    throw new Error(
      `Variabel lingkungan "NODE_ENV" tidak valid ("${rawNodeEnv}"). Gunakan development, test, atau production.`,
    );
  }
  const nodeEnv = rawNodeEnv as ValidatedEnv['NODE_ENV'];

  const rawPort = config.PORT !== undefined && String(config.PORT).trim() !== '' ? Number(config.PORT) : 3000;
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    throw new Error(`Variabel lingkungan "PORT" harus berupa bilangan bulat 1-65535.`);
  }

  const databaseUrl = readRequiredString(config, 'DATABASE_URL');
  const jwtAccessSecret = readRequiredString(config, 'JWT_ACCESS_SECRET');
  const jwtRefreshSecret = readRequiredString(config, 'JWT_REFRESH_SECRET');
  const adminWhatsappNumber = readRequiredString(config, 'ADMIN_WHATSAPP_NUMBER');

  if (nodeEnv === 'production') {
    if (jwtAccessSecret.length < 32 || jwtRefreshSecret.length < 32) {
      throw new Error(
        'JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET wajib minimal 32 karakter pada lingkungan production.',
      );
    }
  }

  const storageRoot =
    typeof config.STORAGE_ROOT === 'string' && config.STORAGE_ROOT.trim()
      ? config.STORAGE_ROOT.trim()
      : '/data/edunexa_storage';

  const corsOrigin =
    typeof config.CORS_ORIGIN === 'string' && config.CORS_ORIGIN.trim()
      ? config.CORS_ORIGIN.trim()
      : 'http://localhost:8080';

  return {
    NODE_ENV: nodeEnv,
    PORT: rawPort,
    DATABASE_URL: databaseUrl,
    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    ADMIN_WHATSAPP_NUMBER: adminWhatsappNumber,
    STORAGE_ROOT: storageRoot,
    CORS_ORIGIN: corsOrigin,
  };
}
