import { Router } from 'express';
import { sharePointService } from '../services/sharePointService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// Apply auth middleware to all routes
router.use(requireAuth);

/**
 * Get root nodes (provider-agnostic endpoint)
 * GET /api/sharepoint/root?pageToken=xxx
 */
router.get('/root', asyncHandler(async (req, res) => {
  const { pageToken } = req.query;
  const rootNodes = await sharePointService.getRootNodes(
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(rootNodes);
}));

/**
 * Get children of a node (provider-agnostic endpoint)
 * GET /api/sharepoint/nodes/:nodeId/children?kind=site&pageToken=xxx
 */
router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind, pageToken } = req.query;

  if (!kind || typeof kind !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid kind parameter',
    });
  }

  const children = await sharePointService.getChildren(
    nodeId, 
    kind,
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(children);
}));

/**
 * Search for resources (provider-agnostic endpoint)
 * GET /api/sharepoint/search?q=query&pageToken=xxx
 */
router.get('/search', asyncHandler(async (req, res) => {
  const { q, pageToken } = req.query;

  if (!q || typeof q !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid query parameter',
    });
  }

  const results = await sharePointService.search(
    q,
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(results);
}));

export default router;
