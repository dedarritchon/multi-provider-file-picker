import { Request, Response, NextFunction } from 'express';
import { tokenService } from '../services/tokenService.js';

type ProviderName = 'guru' | 'google' | 'sharepoint';

/**
 * Middleware to check if user is authenticated with a specific provider
 * Extracts provider from the URL path (e.g., /api/guru/*, /api/google/*)
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    // Extract provider from URL path
    // URL will be like: /api/guru/root or /api/google/nodes/123/children
    const pathParts = req.path.split('/').filter(p => p);
    
    // In the mounted router, the path won't include /api/:provider
    // We need to get it from the base URL
    const fullPath = req.baseUrl + req.path;
    const matches = fullPath.match(/\/api\/(guru|google|sharepoint)/);
    
    if (!matches) {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'Could not determine provider from URL',
      });
    }
    
    const provider = matches[1] as ProviderName;
    
    // Check if user has tokens for this provider
    const hasTokens = await tokenService.hasTokens(provider);
    
    if (!hasTokens) {
      return res.status(401).json({
        error: 'Not authenticated',
        message: `Please log in to ${provider} to access this resource`,
        provider,
      });
    }

    // Try to get valid token (will refresh if needed)
    await tokenService.getValidToken(provider);
    
    // Store provider in request for downstream use if needed
    (req as any).provider = provider;
    
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(401).json({
      error: 'Authentication failed',
      message: error instanceof Error ? error.message : 'Unable to authenticate',
    });
  }
}
