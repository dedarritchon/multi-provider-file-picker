import { Router } from 'express';
import { googleDriveService } from '../services/googleDriveService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// Apply auth middleware to all routes
router.use(requireAuth);

/**
 * Get root nodes (provider-agnostic endpoint)
 * GET /api/google/root?pageToken=xxx
 */
router.get('/root', asyncHandler(async (req, res) => {
  const { pageToken } = req.query;
  const rootNodes = await googleDriveService.getRootNodes(
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(rootNodes);
}));

/**
 * Get children of a node (provider-agnostic endpoint)
 * GET /api/google/nodes/:nodeId/children?kind=drive&pageToken=xxx
 */
router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind, pageToken } = req.query;

  if (!kind || typeof kind !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid kind parameter',
    });
  }

  const children = await googleDriveService.getChildren(
    nodeId, 
    kind,
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(children);
}));

/**
 * Search for resources (provider-agnostic endpoint)
 * GET /api/google/search?q=query&pageToken=xxx
 */
router.get('/search', asyncHandler(async (req, res) => {
  const { q, pageToken } = req.query;

  if (!q || typeof q !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid query parameter',
    });
  }

  const results = await googleDriveService.search(
    q,
    pageToken && typeof pageToken === 'string' ? pageToken : undefined
  );
  res.json(results);
}));

export default router;
