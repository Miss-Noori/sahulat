const express = require('express');
const {
  createBooking,
  listBookings,
  getBooking,
  updateBookingStatus,
} = require('../controllers/bookingController');
const { protect, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.post('/', protect, authorizeRoles('customer', 'admin'), createBooking);
router.get('/', protect, listBookings);
router.get('/:id', protect, getBooking);
router.patch('/:id/status', protect, updateBookingStatus);

module.exports = router;