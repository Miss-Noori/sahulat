const express = require('express');
const { createPayment, listPayments } = require('../controllers/paymentController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, listPayments);
router.post('/', protect, authorizeRoles('customer', 'admin'), createPayment);

module.exports = router;