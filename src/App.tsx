import { useState, useEffect, useCallback } from 'react';
import { ResourcePicker } from './components/ResourcePicker';
import { ResourceSelection, ProviderAdapter } from './types';
import { AuthService, ProviderName, ProviderInfo } from './services/AuthService';
import { GuruAdapter } from './providers/GuruAdapter';
import { GoogleDriveAdapter } from './providers/GoogleDriveAdapter';
import { SharePointAdapter } from './providers/SharePointAdapter';
import './App.css';

function App() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderName>('guru');
  const [authService, setAuthService] = useState(() => new AuthService('guru'));
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adapter, setAdapter] = useState<ProviderAdapter>(() => new GuruAdapter());
  const [selections, setSelections] = useState<ResourceSelection[]>([]);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [showProviderSelection, setShowProviderSelection] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Load providers on mount
  useEffect(() => {
    loadProviders();
  }, []);

  // When provider changes, update auth service and adapter
  useEffect(() => {
    console.log(`🔄 Provider changed to: ${selectedProvider}`);
    const newAuthService = new AuthService(selectedProvider);
    setAuthService(newAuthService);
    setAdapter(getAdapter(selectedProvider));
    
    // Check auth with the new service immediately
    const checkAuth = async () => {
      setCheckingAuth(true);
      try {
        console.log(`🔐 Checking auth status for: ${selectedProvider}`);
        const authState = await newAuthService.checkStatus();
        console.log(`✅ Auth status for ${selectedProvider}:`, authState);
        setIsAuthenticated(authState.isAuthenticated);
        if (authState.error) {
          setAuthError(authState.error);
        } else {
          setAuthError(null);
        }
      } catch (error) {
        console.error('Auth check error:', error);
        setAuthError(error instanceof Error ? error.message : 'Failed to check authentication');
        setIsAuthenticated(false);
      } finally {
        setCheckingAuth(false);
      }
    };
    
    checkAuth();
  }, [selectedProvider]);

  const loadProviders = async () => {
    setLoadingProviders(true);
    try {
      const providersList = await AuthService.getProviders();
      setProviders(providersList);
    } catch (error) {
      console.error('Failed to load providers:', error);
    } finally {
      setLoadingProviders(false);
    }
  };

  const getAdapter = (provider: ProviderName): ProviderAdapter => {
    switch (provider) {
      case 'google':
        return new GoogleDriveAdapter();
      case 'sharepoint':
        return new SharePointAdapter();
      case 'guru':
      default:
        return new GuruAdapter();
    }
  };

  const checkAuthStatus = async () => {
    setCheckingAuth(true);
    try {
      const authState = await authService.checkStatus();
      setIsAuthenticated(authState.isAuthenticated);
      if (authState.error) {
        setAuthError(authState.error);
      }
    } catch (error) {
      console.error('Auth check error:', error);
      setAuthError(error instanceof Error ? error.message : 'Failed to check authentication');
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleLogin = async () => {
    try {
      setAuthError(null);
      setIsAuthenticating(true);
      console.log(`🔐 Starting OAuth flow for ${selectedProvider}`);
      
      // Open popup and wait for authentication
      await authService.login();
      
      console.log(`✅ OAuth successful for ${selectedProvider}`);
      
      // Refresh provider status and re-check auth
      await loadProviders();
      
      // Force re-check auth status
      const authState = await authService.checkStatus();
      setIsAuthenticated(authState.isAuthenticated);
      
      if (authState.isAuthenticated) {
        setShowProviderSelection(false);
      } else {
        setAuthError('Authentication succeeded but could not verify. Please try again.');
      }
    } catch (error) {
      console.error('OAuth error:', error);
      setAuthError(error instanceof Error ? error.message : 'Authentication failed');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleBackToProviderSelection = () => {
    setShowProviderSelection(true);
    setSelections([]);
    setAuthError(null);
    loadProviders();
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      setIsAuthenticated(false);
      setAdapter(getAdapter(selectedProvider));
      setSelections([]);
      await loadProviders(); // Refresh provider status
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleProviderChange = async (provider: ProviderName) => {
    console.log(`🔄 Switching to provider: ${provider}`);
    
    // Check if this provider is already authenticated
    const providerInfo = providers.find(p => p.name === provider);
    
    setSelectedProvider(provider);
    setSelections([]);
    setAuthError(null);
    setShowProviderSelection(false); // Hide provider selection
    
    if (providerInfo?.isAuthenticated) {
      // Provider is already authenticated, set it immediately
      console.log(`✅ ${provider} is already authenticated, showing picker immediately`);
      setIsAuthenticated(true);
    } else {
      // Provider needs authentication
      console.log(`🔒 ${provider} needs authentication`);
      setIsAuthenticated(false);
    }
  };

  const handleSelectionChange = useCallback((newSelections: ResourceSelection[]) => {
    setSelections(newSelections);
  }, []);

  const handleImport = () => {
    console.log('Importing selections:', selections);
    alert(`Importing ${selections.length} item(s) from ${AuthService.getProviderDisplayName(selectedProvider)}:\n\n${selections.map(s => `- ${s.name} (${s.kind})`).join('\n')}`);
  };

  const currentProviderInfo = providers.find(p => p.name === selectedProvider);
  const currentProviderName = AuthService.getProviderDisplayName(selectedProvider);

  if (checkingAuth || loadingProviders) {
    return (
      <div className="app">
        <div className="auth-screen">
          <h1>Loading...</h1>
        </div>
      </div>
    );
  }

  // Show provider selection screen
  if (showProviderSelection) {
    return (
      <div className="app">
        <div className="auth-screen">
          <h1>Multi-Provider Import Tool</h1>
          <p>Select a provider to import content from</p>
          
          <div className="provider-list">
            {providers.map(provider => (
              <div 
                key={provider.name} 
                className={`provider-card ${!provider.hasConfig ? 'disabled' : ''}`}
                onClick={() => provider.hasConfig && handleProviderChange(provider.name)}
              >
                <div className="provider-card-header">
                  <h3>{provider.displayName}</h3>
                  {provider.isAuthenticated && (
                    <span className="auth-badge">✓ Connected</span>
                  )}
                </div>
                {!provider.hasConfig && (
                  <p className="provider-warning">Not configured</p>
                )}
                {provider.hasConfig && !provider.isAuthenticated && (
                  <p className="provider-hint">Click to connect</p>
                )}
                {provider.hasConfig && provider.isAuthenticated && (
                  <p className="provider-hint">Click to browse</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // If provider is not authenticated, show connect screen
  if (!isAuthenticated) {
    return (
      <div className="app">
        <div className="auth-screen">
          <button onClick={handleBackToProviderSelection} className="back-link">
            ← Back to providers
          </button>
          
          <h1>Connect to {currentProviderName}</h1>
          <p>Authenticate to browse and import content</p>
          
          {authError && (
            <div className="error-message">
              {authError}
            </div>
          )}
          
          <button 
            onClick={handleLogin} 
            className="login-button"
            disabled={!currentProviderInfo?.hasConfig || isAuthenticating}
          >
            {isAuthenticating ? 'Authenticating...' : `Connect to ${currentProviderName}`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <h1>Multi-Provider Import Tool</h1>
          <div className="header-controls">
            <div className="provider-selector-header">
              <label htmlFor="provider-select-header">Provider:</label>
              <select 
                id="provider-select-header"
                value={selectedProvider} 
                onChange={(e) => handleProviderChange(e.target.value as ProviderName)}
                className="provider-dropdown"
              >
                {providers.filter(p => p.isAuthenticated).map(provider => (
                  <option key={provider.name} value={provider.name}>
                    {provider.displayName}
                  </option>
                ))}
              </select>
            </div>
            <button onClick={handleBackToProviderSelection} className="switch-button">
              Switch Provider
            </button>
            <button onClick={handleLogout} className="logout-button" title="Logout and remove credentials">
              Logout from {currentProviderName}
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="picker-container">
          <ResourcePicker
            adapter={adapter}
            onSelectionChange={handleSelectionChange}
            multiSelect={true}
          />
        </div>

        {selections.length > 0 && (
          <div className="import-panel">
            <h2>Selected Items</h2>
            <ul className="selection-list">
              {selections.map((selection, index) => (
                <li key={index}>
                  <span className="selection-kind">{selection.kind}</span>
                  <span className="selection-name">{selection.name}</span>
                </li>
              ))}
            </ul>
            <button onClick={handleImport} className="import-button">
              Import {selections.length} Item{selections.length !== 1 ? 's' : ''}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
