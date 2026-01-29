import { AuthState } from '../types';

const API_BASE = '/api/auth';

export class GuruAuth {
  private state: AuthState = { isAuthenticated: false };

  constructor() {
    // Check auth status on initialization
    this.checkStatus();
  }

  /**
   * Initiate OAuth login flow (redirects to backend)
   */
  login() {
    window.location.href = `${API_BASE}/login`;
  }

  /**
   * Check authentication status with backend
   */
  async checkStatus(): Promise<AuthState> {
    try {
      const response = await fetch(`${API_BASE}/status`, {
        credentials: 'include',
      });
      
      const data = await response.json();
      
      this.state = {
        isAuthenticated: data.isAuthenticated,
        error: data.error,
      };
      
      return this.state;
    } catch (error) {
      this.state = {
        isAuthenticated: false,
        error: error instanceof Error ? error.message : 'Failed to check auth status',
      };
      return this.state;
    }
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    try {
      await fetch(`${API_BASE}/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      
      this.state = { isAuthenticated: false };
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  }

  /**
   * Get current auth state
   */
  getState(): AuthState {
    return this.state;
  }
}
