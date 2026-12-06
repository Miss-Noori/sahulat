const Booking = require('../models/Booking');
const Service = require('../models/Service');
const Provider = require('../models/Provider');

const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'In Progress', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

async function generateNextTrackingNumber() {
  const count = await Booking.countDocuments();
  let seq = count + 1;
  while (true) {
    const trackingNumber = `SH-2026-${String(seq).padStart(4, '0')}`;
    const exists = await Booking.exists({ trackingNumber });
    if (!exists) return trackingNumber;
    seq += 1;
  }
}

exports.createBooking = async (req, res) => {
  try {
    const { service_id, provider_id, area, scheduled_for, quoted_price_pkr, channel } = req.body;
    if (!service_id || !area || !scheduled_for) {
      return res.status(400).json({ message: 'service_id, area, and scheduled_for are required' });
    }

    const service = await Service.findOne({ service_id });
    if (!service) return res.status(404).json({ message: 'Service not found' });

    const customer_id =
      req.user.role === 'admin' && req.body.customer_id
        ? req.body.customer_id
        : req.user.customer_id || `C${req.user._id.toString().slice(-5)}`;

    const price = Number(quoted_price_pkr) || service.min_price_pkr || 2000;
    const booking_id = `B${Date.now().toString().slice(-6)}`;
    const trackingNumber = await generateNextTrackingNumber();
    const now = new Date();

    const booking = await Booking.create({
      booking_id,
      trackingNumber,
      customer_id,
      provider_id: provider_id || '',
      service_id,
      area: String(area).trim(),
      booked_at: now,
      scheduled_for: new Date(scheduled_for),
      status: 'Requested',
      quoted_price_pkr: price,
      channel: channel || 'App',
      statusHistory: [
        {
          status: 'Requested',
          changedAt: now,
          changedBy: req.user._id,
          note: 'Booking created',
        },
      ],
    });

    res.status(201).json({ booking });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.listBookings = async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'customer') {
      filter.customer_id = req.user.customer_id;
    } else if (req.user.role === 'provider') {
      const provider = await Provider.findOne({ userId: req.user._id });
      if (!provider) return res.json({ bookings: [] });
      filter.provider_id = provider.provider_id;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.area) filter.area = req.query.area;
    if (req.query.service_id) filter.service_id = req.query.service_id;

    const bookings = await Booking.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ bookings });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const query = id.match(/^[0-9a-fA-F]{24}$/)
      ? { _id: id }
      : { $or: [{ booking_id: id }, { trackingNumber: id }] };

    const booking = await Booking.findOne(query).lean();
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (req.user.role === 'customer' && booking.customer_id !== req.user.customer_id) {
      return res.status(403).json({ message: 'Forbidden: not your booking' });
    }

    if (req.user.role === 'provider') {
      const provider = await Provider.findOne({ userId: req.user._id });
      if (!provider || booking.provider_id !== provider.provider_id) {
        return res.status(403).json({ message: 'Forbidden: not assigned to you' });
      }
    }

    res.json({ booking });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateBookingStatus = async (req, res) => {
  try {
    const { status, note = '' } = req.body;
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (req.user.role === 'customer') {
      if (booking.customer_id !== req.user.customer_id) {
        return res.status(403).json({ message: 'Forbidden: not your booking' });
      }
      if (status !== 'Cancelled') {
        return res.status(403).json({ message: 'Customers can only cancel bookings' });
      }
    } else if (req.user.role === 'provider') {
      const provider = await Provider.findOne({ userId: req.user._id });
      if (!provider || booking.provider_id !== provider.provider_id) {
        return res.status(403).json({ message: 'Forbidden: not assigned to you' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const allowedNext = ALLOWED_TRANSITIONS[booking.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Cannot transition from '${booking.status}' to '${status}'`,
      });
    }

    booking.status = status;
    booking.statusHistory.push({
      status,
      changedAt: new Date(),
      changedBy: req.user._id,
      note,
    });

    await booking.save();
    res.json({ booking });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};