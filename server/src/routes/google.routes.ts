import { Router } from 'express';
import { googleDriveService } from '../services/googleDriveService.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// Apply auth middleware to all routes
router.use(requireAuth);

/**
 * Get root nodes (provider-agnostic endpoint)
 * GET /api/google/root
 */
router.get('/root', asyncHandler(async (req, res) => {
  const rootNodes = await googleDriveService.getRootNodes();
  res.json(rootNodes);
}));

/**
 * Get children of a node (provider-agnostic endpoint)
 * GET /api/google/nodes/:nodeId/children?kind=drive
 */
router.get('/nodes/:nodeId/children', asyncHandler(async (req, res) => {
  const { nodeId } = req.params;
  const { kind } = req.query;

  if (!kind || typeof kind !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid kind parameter',
    });
  }

  const children = await googleDriveService.getChildren(nodeId, kind);
  res.json(children);
}));

/**
 * Search for resources (provider-agnostic endpoint)
 * GET /api/google/search?q=query
 */
router.get('/search', asyncHandler(async (req, res) => {
  const { q } = req.query;

  if (!q || typeof q !== 'string') {
    return res.status(400).json({
      error: 'Missing or invalid query parameter',
    });
  }

  const results = await googleDriveService.search(q);
  res.json(results);
}));

export default router;
