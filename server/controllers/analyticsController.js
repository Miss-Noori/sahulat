const fs = require('fs');
const path = require('path');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Provider = require('../models/Provider');
const Service = require('../models/Service');
const User = require('../models/User');

exports.getOverview = async (req, res) => {
  try {
    const [
      totalUsers,
      totalProviders,
      verifiedProviders,
      totalServices,
      bookings,
      payments,
    ] = await Promise.all([
      User.countDocuments(),
      Provider.countDocuments(),
      Provider.countDocuments({ verificationStatus: 'verified' }),
      Service.countDocuments(),
      Booking.find().lean(),
      Payment.find().lean(),
    ]);

    const statusCounts = {};
    const areaCounts = {};
    const serviceCounts = {};
    let grossBookingValue = 0;

    for (const b of bookings) {
      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
      if (b.area) areaCounts[b.area] = (areaCounts[b.area] || 0) + 1;
      if (b.service_id) serviceCounts[b.service_id] = (serviceCounts[b.service_id] || 0) + 1;
      grossBookingValue += Number(b.quoted_price_pkr) || 0;
    }

    const totalRevenuePkr = payments.reduce((sum, p) => sum + (Number(p.amount_pkr) || 0), 0);

    res.json({
      kpis: {
        totalUsers,
        totalProviders,
        verifiedProviders,
        totalServices,
        totalBookings: bookings.length,
        paidBookings: bookings.filter((b) => b.isPaid).length,
        grossBookingValuePkr: grossBookingValue,
        totalRevenuePkr,
        totalTransactions: payments.length,
      },
      statusCounts,
      areaCounts,
      serviceCounts,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getDatasetAudit = async (req, res) => {
  try {
    const candidateDirs = [
      path.join(process.cwd(), 'data'),
      path.join(process.cwd(), 'server', 'data'),
      path.join(process.cwd(), 'dataset'),
    ];

    const filesFound = [];
    for (const dir of candidateDirs) {
      if (fs.existsSync(dir)) {
        const entries = fs.readdirSync(dir);
        for (const name of entries) {
          const fullPath = path.join(dir, name);
          const stat = fs.statSync(fullPath);
          if (stat.isFile()) {
            const raw = fs.readFileSync(fullPath, 'utf8');
            const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
            filesFound.push({
              file: name,
              path: fullPath,
              sizeBytes: stat.size,
              rowCount: Math.max(0, lines.length - 1),
            });
          }
        }
      }
    }

    res.json({
      datasetFiles: filesFound,
      totalFiles: filesFound.length,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};