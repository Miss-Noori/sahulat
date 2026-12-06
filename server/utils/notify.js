const Notification = require('../models/Notification');

async function emitNotification(req, payload) {
  if (!payload || !payload.userId) {
    throw new Error('emitNotification requires payload.userId');
  }

  const notif = await Notification.create({
    userId: payload.userId,
    role: payload.role || 'customer',
    type: payload.type || 'booking',
    title: payload.title,
    message: payload.message,
    trackingNumber: payload.trackingNumber || '',
    bookingId: payload.bookingId || null,
    meta: payload.meta || {},
  });

  const io = req && req.app ? req.app.get('io') : null;
  if (io) {
    io.emit('sahulat:notification', notif);
    if (payload.room) {
      io.to(payload.room).emit('sahulat:notification', notif);
    }
  }

  return notif;
}

module.exports = { emitNotification };