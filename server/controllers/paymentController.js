const Booking = require('../models/Booking');
const Payment = require('../models/Payment');

exports.createPayment = async (req, res) => {
  try {
    const idempotencyKey =
      req.header('Idempotency-Key') ||
      req.header('idempotency-key') ||
      req.body.idempotencyKey;

    if (!idempotencyKey) {
      return res.status(400).json({ message: 'Idempotency-Key header or idempotencyKey is required' });
    }

    const existingPayment = await Payment.findOne({ idempotencyKey }).lean();
    if (existingPayment) {
      return res.status(200).json({
        idempotentReplay: true,
        payment: existingPayment,
      });
    }

    const { bookingId, method = 'Wallet', amount_pkr } = req.body;
    if (!bookingId) {
      return res.status(400).json({ message: 'bookingId is required' });
    }

    const bookingQuery = bookingId.match(/^[0-9a-fA-F]{24}$/)
      ? { _id: bookingId }
      : { $or: [{ booking_id: bookingId }, { trackingNumber: bookingId }] };

    const booking = await Booking.findOne(bookingQuery);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (req.user.role === 'customer' && booking.customer_id !== req.user.customer_id) {
      return res.status(403).json({ message: 'Forbidden: not your booking' });
    }

    const finalAmount = Number(amount_pkr) || Number(booking.quoted_price_pkr) || 0;
    const payment_id = `PAY${Date.now().toString().slice(-6)}`;

    const payment = await Payment.create({
      payment_id,
      bookingId: booking._id,
      booking_id: booking.booking_id,
      trackingNumber: booking.trackingNumber,
      customer_id: booking.customer_id,
      amount_pkr: finalAmount,
      method,
      status: 'Paid',
      idempotencyKey,
      paidAt: new Date(),
    });

    booking.isPaid = true;
    await booking.save();

    res.status(201).json({
      idempotentReplay: false,
      payment,
      booking: {
        _id: booking._id,
        booking_id: booking.booking_id,
        trackingNumber: booking.trackingNumber,
        isPaid: booking.isPaid,
      },
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern && err.keyPattern.idempotencyKey) {
      const key =
        req.header('Idempotency-Key') ||
        req.header('idempotency-key') ||
        req.body.idempotencyKey;
      const existingPayment = await Payment.findOne({ idempotencyKey: key }).lean();
      if (existingPayment) {
        return res.status(200).json({ idempotentReplay: true, payment: existingPayment });
      }
    }
    res.status(500).json({ message: err.message });
  }
};

exports.listPayments = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'customer') {
      filter.customer_id = req.user.customer_id;
    }
    if (req.query.booking_id) filter.booking_id = req.query.booking_id;
    if (req.query.trackingNumber) filter.trackingNumber = req.query.trackingNumber;

    const payments = await Payment.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ payments });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};