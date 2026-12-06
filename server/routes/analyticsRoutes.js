const express = require('express');
const { getOverview, getDatasetAudit } = require('../controllers/analyticsController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/overview', protect, authorizeRoles('admin', 'provider', 'customer'), getOverview);
router.get('/dataset-audit', protect, authorizeRoles('admin'), getDatasetAudit);

module.exports = router;