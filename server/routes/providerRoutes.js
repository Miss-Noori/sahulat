const express = require('express');
const {
  applyProvider,
  listProviders,
  getMyProviderProfile,
  verifyProvider,
} = require('../controllers/providerController');
const { protect, authorizeRoles } = require('../middleware/auth');
const uploadProviderDocs = require('../middleware/upload');

const router = express.Router();

router.get('/', listProviders);
router.get('/me', protect, getMyProviderProfile);
router.post('/apply', protect, uploadProviderDocs.array('documents', 5), applyProvider);
router.patch('/:id/verify', protect, authorizeRoles('admin'), verifyProvider);

module.exports = router;