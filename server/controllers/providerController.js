const Provider = require('../models/Provider');
const Service = require('../models/Service');
const User = require('../models/User');

exports.applyProvider = async (req, res) => {
  try {
    const { service_id, areas_served } = req.body;
    if (!service_id) return res.status(400).json({ message: 'service_id is required' });

    const serviceExists = await Service.findOne({ service_id });
    if (!serviceExists) return res.status(404).json({ message: 'Service not found' });

    let parsedAreas = [];
    if (Array.isArray(areas_served)) {
      parsedAreas = areas_served.map((a) => String(a).trim()).filter(Boolean);
    } else if (typeof areas_served === 'string' && areas_served.trim()) {
      parsedAreas = areas_served.split(',').map((a) => a.trim()).filter(Boolean);
    }

    const uploadedDocs = (req.files || []).map((file) => ({
      originalName: file.originalname,
      fileName: file.filename,
      filePath: `uploads/${file.filename}`,
      mimeType: file.mimetype,
      size: file.size,
    }));

    let provider = await Provider.findOne({ userId: req.user._id });
    if (provider) {
      provider.service_id = service_id;
      if (parsedAreas.length > 0) provider.areas_served = parsedAreas;
      if (uploadedDocs.length > 0) provider.documents.push(...uploadedDocs);
      provider.verificationStatus = 'pending';
      provider.rejectionReason = '';
      await provider.save();
    } else {
      const provider_id = `P${Date.now().toString().slice(-5)}`;
      provider = await Provider.create({
        provider_id,
        userId: req.user._id,
        service_id,
        areas_served: parsedAreas.length > 0 ? parsedAreas : [req.user.area || 'Karachi'],
        documents: uploadedDocs,
        verificationStatus: 'pending',
      });
    }

    if (req.user.role === 'customer') {
      await User.findByIdAndUpdate(req.user._id, { role: 'provider' });
    }

    res.status(201).json({ message: 'Provider application submitted for verification', provider });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.listProviders = async (req, res) => {
  try {
    const filter = {};
    if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
    if (req.query.service_id) filter.service_id = req.query.service_id;
    if (req.query.area) filter.areas_served = req.query.area;

    const providers = await Provider.find(filter)
      .populate('userId', 'full_name email phone area city preferred_language')
      .lean();

    res.json({
      providers: providers.map((p) => ({
        ...p,
        isVerifiedBadge: p.verificationStatus === 'verified',
      })),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getMyProviderProfile = async (req, res) => {
  try {
    const provider = await Provider.findOne({ userId: req.user._id })
      .populate('userId', 'full_name email phone area city')
      .lean();

    if (!provider) return res.status(404).json({ message: 'Provider profile not found' });

    res.json({
      provider: { ...provider, isVerifiedBadge: provider.verificationStatus === 'verified' },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.verifyProvider = async (req, res) => {
  try {
    const { status, rejectionReason = '' } = req.body;
    if (!['verified', 'rejected'].includes(status)) {
      return res.status(400).json({ message: "status must be 'verified' or 'rejected'" });
    }

    const provider = await Provider.findById(req.params.id);
    if (!provider) return res.status(404).json({ message: 'Provider not found' });

    provider.verificationStatus = status;
    provider.rejectionReason = status === 'rejected' ? rejectionReason : '';
    await provider.save();

    res.json({
      message: `Provider marked as ${status}`,
      provider: {
        ...provider.toObject(),
        isVerifiedBadge: provider.verificationStatus === 'verified',
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};