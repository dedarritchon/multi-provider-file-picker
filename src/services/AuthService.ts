export type ProviderName = 'guru' | 'google' | 'sharepoint';

export interface AuthState {
  isAuthenticated: boolean;
  provider?: ProviderName;
  accessToken?: string;
  error?: string;
}

export interface ProviderInfo {
  name: ProviderName;
  displayName: string;
  isAuthenticated: boolean;
  hasConfig: boolean;
}

export class AuthService {
  private provider: ProviderName;
  private static authPopup: Window | null = null;

  constructor(provider: ProviderName) {
    this.provider = provider;
  }

  /**
   * Get the display name for a provider
   */
  static getProviderDisplayName(provider: ProviderName): string {
    const names: Record<ProviderName, string> = {
      guru: 'Guru',
      google: 'Google Drive',
      sharepoint: 'SharePoint',
    };
    return names[provider];
  }

  /**
   * Get list of all providers and their auth status
   */
  static async getProviders(): Promise<ProviderInfo[]> {
    try {
      const response = await fetch('/api/auth/providers', {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch providers');
      }

      const providers = await response.json();
      return providers.map((p: any) => ({
        ...p,
        displayName: AuthService.getProviderDisplayName(p.name),
      }));
    } catch (error) {
      console.error('Failed to fetch providers:', error);
      return [];
    }
  }

  /**
   * Initiate OAuth login flow in a popup window
   */
  login(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;

      const authUrl = `/api/auth/${this.provider}/login`;
      
      // Close existing popup if any
      if (AuthService.authPopup && !AuthService.authPopup.closed) {
        AuthService.authPopup.close();
      }

      // Open popup
      AuthService.authPopup = window.open(
        authUrl,
        'oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,location=no,status=no`
      );

      if (!AuthService.authPopup) {
        reject(new Error('Failed to open popup. Please allow popups for this site.'));
        return;
      }

      let checkClosed: NodeJS.Timeout | null = null;
      let isHandled = false;

      // Listen for message from popup
      const messageHandler = (event: MessageEvent) => {
        // Verify origin
        if (event.origin !== window.location.origin) {
          return;
        }

        const { type, provider, success, error } = event.data;

        if (type === 'oauth_complete' && provider === this.provider) {
          // Immediately mark as handled and clear interval to prevent race condition
          if (isHandled) return; // Already handled
          isHandled = true;
          
          if (checkClosed) {
            clearInterval(checkClosed);
          }
          
          console.log(`OAuth complete for ${provider}:`, { success, error });
          
          // Clean up
          window.removeEventListener('message', messageHandler);
          
          if (AuthService.authPopup && !AuthService.authPopup.closed) {
            AuthService.authPopup.close();
          }

          if (success) {
            resolve(true);
          } else {
            reject(new Error(error || 'Authentication failed'));
          }
        }
      };

      window.addEventListener('message', messageHandler);

      // Check if popup was closed manually (not by our success flow)
      checkClosed = setInterval(() => {
        if (!isHandled && AuthService.authPopup && AuthService.authPopup.closed) {
          clearInterval(checkClosed);
          window.removeEventListener('message', messageHandler);
          reject(new Error('Authentication popup was closed'));
        }
      }, 500);
    });
  }

  /**
   * Check authentication status
   */
  async checkStatus(): Promise<AuthState> {
    try {
      const response = await fetch(`/api/auth/${this.provider}/status`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to check auth status');
      }

      return await response.json();
    } catch (error) {
      console.error('Auth status check failed:', error);
      return {
        isAuthenticated: false,
        provider: this.provider,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Logout (delete tokens)
   */
  async logout(): Promise<void> {
    try {
      const response = await fetch(`/api/auth/${this.provider}/logout`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Logout failed');
      }
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  }
}
