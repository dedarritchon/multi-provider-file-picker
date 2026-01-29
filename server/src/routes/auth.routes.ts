import { Router } from 'express';
import { config } from '../config.js';
import { tokenService } from '../services/tokenService.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

type ProviderName = 'guru' | 'google' | 'sharepoint';

/**
 * Initiate OAuth login flow for any provider
 * GET /api/auth/:provider/login
 */
router.get('/:provider/login', (req, res) => {
  const provider = req.params.provider as ProviderName;
  
  if (!['guru', 'google', 'sharepoint'].includes(provider)) {
    return res.status(400).json({ error: 'Invalid provider' });
  }

  const providerConfig = config[provider];
  const state = generateRandomState();
  
  // Store state in cookie for verification
  res.cookie(`oauth_state_${provider}`, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000, // 10 minutes
  });

  const params = new URLSearchParams({
    client_id: providerConfig.clientId,
    redirect_uri: providerConfig.redirectUri,
    response_type: 'code',
    scope: providerConfig.scopes.join(' '),
    state: state,
  });

  // Google and Microsoft need additional parameters
  if (provider === 'google') {
    params.append('access_type', 'offline');
    params.append('prompt', 'consent');
  } else if (provider === 'sharepoint') {
    params.append('response_mode', 'query');
  }

  const authUrl = `${providerConfig.authUrl}?${params.toString()}`;
  res.redirect(authUrl);
});

/**
 * OAuth callback handler for any provider
 * GET /api/auth/:provider/callback?code=...&state=...
 */
router.get('/:provider/callback', asyncHandler(async (req, res) => {
  const provider = req.params.provider as ProviderName;
  const { code, state, error } = req.query;

  if (error) {
    // Redirect to OAuth result page with error
    return res.redirect(`/api/auth/oauth-result?provider=${provider}&error=${error}`);
  }

  if (!code || !state) {
    return res.redirect(`/api/auth/oauth-result?provider=${provider}&error=missing_parameters`);
  }

  // Clear state cookie
  res.clearCookie(`oauth_state_${provider}`);

  try {
    // Exchange code for tokens
    await tokenService.exchangeCodeForTokens(provider, code as string);
    
    // Redirect to OAuth result page with success
    res.redirect(`/api/auth/oauth-result?provider=${provider}&auth=success`);
  } catch (error) {
    console.error(`${provider} OAuth callback error:`, error);
    res.redirect(`/api/auth/oauth-result?provider=${provider}&error=token_exchange_failed`);
  }
}));

/**
 * OAuth result page - shown in popup after authentication
 * GET /api/auth/oauth-result?provider=...&auth=success|error=...
 */
router.get('/oauth-result', (req, res) => {
  const { provider, auth, error } = req.query;
  
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Authentication</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .container {
      text-align: center;
      padding: 40px;
    }
    .spinner {
      width: 50px;
      height: 50px;
      border: 4px solid rgba(255, 255, 255, 0.3);
      border-top-color: white;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 20px;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .message {
      font-size: 18px;
      margin-top: 20px;
    }
    .success { color: #d1fae5; }
    .error { color: #fecaca; }
    .icon {
      font-size: 48px;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div id="content"></div>
  </div>

  <script>
    (function() {
      const provider = '${provider}';
      const authStatus = '${auth}';
      const error = '${error}';
      const contentEl = document.getElementById('content');

      if (error && error !== 'undefined') {
        contentEl.innerHTML = \`
          <div class="icon">❌</div>
          <div class="message error">Authentication error: \${error}</div>
        \`;
        
        // Send error to parent
        if (window.opener) {
          window.opener.postMessage({
            type: 'oauth_complete',
            provider: provider,
            success: false,
            error: error
          }, window.location.origin);
        }
        
        setTimeout(() => window.close(), 3000);
      } else if (authStatus === 'success') {
        contentEl.innerHTML = \`
          <div class="icon">✅</div>
          <div class="message success">Authentication successful!</div>
          <div class="message success" style="font-size: 14px; margin-top: 10px;">This window will close automatically...</div>
        \`;
        
        // Send success to parent
        if (window.opener) {
          window.opener.postMessage({
            type: 'oauth_complete',
            provider: provider,
            success: true
          }, window.location.origin);
        }
        
        setTimeout(() => window.close(), 1500);
      } else {
        contentEl.innerHTML = \`
          <div class="icon">⚠️</div>
          <div class="message error">Invalid authentication response</div>
        \`;
        setTimeout(() => window.close(), 3000);
      }
    })();
  </script>
</body>
</html>
  `;
  
  res.send(html);
});

/**
 * Check authentication status for a provider
 * GET /api/auth/:provider/status
 */
router.get('/:provider/status', asyncHandler(async (req, res) => {
  const provider = req.params.provider as ProviderName;
  
  if (!['guru', 'google', 'sharepoint'].includes(provider)) {
    return res.status(400).json({ error: 'Invalid provider' });
  }

  const hasTokens = await tokenService.hasTokens(provider);
  
  if (!hasTokens) {
    return res.json({
      provider,
      isAuthenticated: false,
    });
  }

  try {
    // Try to get valid token (will refresh if needed)
    await tokenService.getValidToken(provider);
    res.json({
      provider,
      isAuthenticated: true,
    });
  } catch (error) {
    res.json({
      provider,
      isAuthenticated: false,
      error: error instanceof Error ? error.message : 'Authentication failed',
    });
  }
}));

/**
 * Logout (delete tokens) for a provider
 * POST /api/auth/:provider/logout
 */
router.post('/:provider/logout', asyncHandler(async (req, res) => {
  const provider = req.params.provider as ProviderName;
  
  if (!['guru', 'google', 'sharepoint'].includes(provider)) {
    return res.status(400).json({ error: 'Invalid provider' });
  }

  await tokenService.deleteTokens(provider);
  res.json({
    success: true,
    provider,
    message: `Logged out from ${provider} successfully`,
  });
}));

/**
 * Get list of available providers and their auth status
 * GET /api/auth/providers
 */
router.get('/providers', asyncHandler(async (req, res) => {
  const providers = ['guru', 'google', 'sharepoint'] as ProviderName[];
  const statuses = await Promise.all(
    providers.map(async (provider) => ({
      name: provider,
      isAuthenticated: await tokenService.hasTokens(provider),
      hasConfig: !!(config[provider].clientId && config[provider].clientSecret),
    }))
  );
  
  res.json(statuses);
}));

/**
 * Generate random state for CSRF protection
 */
function generateRandomState(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
}

export default router;
