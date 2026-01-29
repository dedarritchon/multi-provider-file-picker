import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { OAuthTokens } from '../types/index.js';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const TOKENS_DIR = path.join(__dirname, '../../tokens');

type ProviderName = 'guru' | 'google' | 'sharepoint';

class TokenService {
  private cachedTokens: Map<ProviderName, OAuthTokens> = new Map();

  /**
   * Get token file path for a provider
   */
  private getTokenFilePath(provider: ProviderName): string {
    return path.join(TOKENS_DIR, `${provider}-tokens.json`);
  }

  /**
   * Ensure tokens directory exists
   */
  private async ensureTokensDir(): Promise<void> {
    try {
      await fs.mkdir(TOKENS_DIR, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  /**
   * Save tokens to file
   */
  async saveTokens(provider: ProviderName, tokens: Omit<OAuthTokens, 'expires_at'>): Promise<void> {
    await this.ensureTokensDir();
    
    const tokensWithExpiry: OAuthTokens = {
      ...tokens,
      expires_at: Date.now() + tokens.expires_in * 1000,
    };

    const filePath = this.getTokenFilePath(provider);
    await fs.writeFile(filePath, JSON.stringify(tokensWithExpiry, null, 2));
    this.cachedTokens.set(provider, tokensWithExpiry);
    console.log(`✅ ${provider} tokens saved successfully`);
  }

  /**
   * Load tokens from file
   */
  async loadTokens(provider: ProviderName): Promise<OAuthTokens | null> {
    const cached = this.cachedTokens.get(provider);
    if (cached) {
      return cached;
    }

    try {
      const filePath = this.getTokenFilePath(provider);
      const data = await fs.readFile(filePath, 'utf-8');
      const tokens = JSON.parse(data) as OAuthTokens;
      this.cachedTokens.set(provider, tokens);
      return tokens;
    } catch (error) {
      // File doesn't exist or is invalid
      return null;
    }
  }

  /**
   * Check if tokens exist
   */
  async hasTokens(provider: ProviderName): Promise<boolean> {
    const tokens = await this.loadTokens(provider);
    return tokens !== null;
  }

  /**
   * Check if token is expired
   */
  isTokenExpired(tokens: OAuthTokens): boolean {
    // Add 5 minute buffer to refresh before actual expiry
    const buffer = 5 * 60 * 1000;
    return Date.now() >= tokens.expires_at - buffer;
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(provider: ProviderName): Promise<OAuthTokens> {
    const tokens = await this.loadTokens(provider);
    if (!tokens) {
      throw new Error(`No ${provider} tokens found. Please authenticate first.`);
    }

    console.log(`🔄 Refreshing ${provider} access token...`);

    const providerConfig = config[provider];
    
    // Build token refresh request based on provider
    let response: Response;
    
    if (provider === 'guru') {
      // Guru uses query parameters
      const params = new URLSearchParams({
        client_id: providerConfig.clientId,
        client_secret: providerConfig.clientSecret,
        refresh_token: tokens.refresh_token,
        grant_type: 'refresh_token',
      });
      response = await fetch(`${providerConfig.tokenUrl}?${params.toString()}`, {
        method: 'POST',
      });
    } else {
      // Google and SharePoint use body parameters
      const params = new URLSearchParams({
        client_id: providerConfig.clientId,
        client_secret: providerConfig.clientSecret,
        refresh_token: tokens.refresh_token,
        grant_type: 'refresh_token',
      });
      response = await fetch(providerConfig.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
    }

    if (!response.ok) {
      const error = await response.text();
      console.error(`❌ ${provider} token refresh failed:`, error);
      throw new Error(`Failed to refresh ${provider} token: ${response.status} ${response.statusText}`);
    }

    const newTokens = await response.json() as Omit<OAuthTokens, 'expires_at'>;
    await this.saveTokens(provider, newTokens);

    console.log(`✅ ${provider} token refreshed successfully`);
    return this.cachedTokens.get(provider)!;
  }

  /**
   * Get valid access token (refresh if expired)
   */
  async getValidToken(provider: ProviderName): Promise<string> {
    let tokens = await this.loadTokens(provider);

    if (!tokens) {
      throw new Error(`Not authenticated with ${provider}. Please log in first.`);
    }

    // Refresh if expired
    if (this.isTokenExpired(tokens)) {
      tokens = await this.refreshAccessToken(provider);
    }

    return tokens.access_token;
  }

  /**
   * Delete tokens (logout)
   */
  async deleteTokens(provider: ProviderName): Promise<void> {
    try {
      const filePath = this.getTokenFilePath(provider);
      await fs.unlink(filePath);
      this.cachedTokens.delete(provider);
      console.log(`✅ ${provider} tokens deleted successfully`);
    } catch (error) {
      // File might not exist, that's ok
    }
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(provider: ProviderName, code: string): Promise<OAuthTokens> {
    console.log(`🔄 Exchanging ${provider} authorization code for tokens...`);

    const providerConfig = config[provider];
    
    // Build token exchange request based on provider
    let response: Response;
    
    if (provider === 'guru') {
      // Guru uses query parameters
      const params = new URLSearchParams({
        client_id: providerConfig.clientId,
        client_secret: providerConfig.clientSecret,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: providerConfig.redirectUri,
        scope: 'read:*',
      });
      response = await fetch(`${providerConfig.tokenUrl}?${params.toString()}`, {
        method: 'POST',
      });
    } else {
      // Google and SharePoint use body parameters
      const params = new URLSearchParams({
        client_id: providerConfig.clientId,
        client_secret: providerConfig.clientSecret,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: providerConfig.redirectUri,
      });
      response = await fetch(providerConfig.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
    }

    if (!response.ok) {
      const error = await response.text();
      console.error(`❌ ${provider} token exchange failed:`, error);
      throw new Error(`Failed to exchange ${provider} code: ${response.status} ${response.statusText}`);
    }

    const tokens = await response.json() as Omit<OAuthTokens, 'expires_at'>;
    await this.saveTokens(provider, tokens);

    return this.cachedTokens.get(provider)!;
  }
}

export const tokenService = new TokenService();
