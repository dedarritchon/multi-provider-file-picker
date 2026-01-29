import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from server directory
dotenv.config({ path: join(__dirname, '../.env') });

interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authUrl: string;
  tokenUrl: string;
  apiBase: string;
  scopes: string[];
}

interface Config {
  port: number;
  frontendUrl: string;
  guru: ProviderConfig;
  google: ProviderConfig;
  sharepoint: ProviderConfig;
}

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getOptionalEnv(key: string, defaultValue: string = ''): string {
  return process.env[key] || defaultValue;
}

export const config: Config = {
  port: parseInt(process.env.PORT || '3001', 10),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  
  guru: {
    clientId: getRequiredEnv('GURU_CLIENT_ID'),
    clientSecret: getRequiredEnv('GURU_CLIENT_SECRET'),
    redirectUri: getRequiredEnv('GURU_REDIRECT_URI'),
    authUrl: 'https://api.getguru.com/oauth/authorize',
    tokenUrl: 'https://api.getguru.com/oauth/token',
    apiBase: 'https://api.getguru.com/api/v1',
    scopes: ['read:*'],
  },
  
  google: {
    clientId: getOptionalEnv('GOOGLE_CLIENT_ID'),
    clientSecret: getOptionalEnv('GOOGLE_CLIENT_SECRET'),
    redirectUri: getOptionalEnv('GOOGLE_REDIRECT_URI', 'http://localhost:3001/api/auth/google/callback'),
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiBase: 'https://www.googleapis.com/drive/v3',
    scopes: [
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/drive.metadata.readonly',
    ],
  },
  
  sharepoint: {
    clientId: getOptionalEnv('SHAREPOINT_CLIENT_ID'),
    clientSecret: getOptionalEnv('SHAREPOINT_CLIENT_SECRET'),
    redirectUri: getOptionalEnv('SHAREPOINT_REDIRECT_URI', 'http://localhost:3001/api/auth/sharepoint/callback'),
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    apiBase: 'https://graph.microsoft.com/v1.0',
    scopes: [
      'https://graph.microsoft.com/Files.Read.All',
      'https://graph.microsoft.com/Sites.Read.All',
    ],
  },
};
