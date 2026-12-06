const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    service_id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    min_price_pkr: { type: Number, required: true, min: 0 },
    max_price_pkr: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);