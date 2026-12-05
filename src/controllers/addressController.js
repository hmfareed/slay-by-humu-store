const Address = require('../models/Address');

// The only fields a customer may set on an address. Anything else in the
// request body (user, _id, timestamps...) is ignored, so an address can never
// be moved to another account.
const TEXT_FIELDS = ['name', 'phone', 'region', 'city', 'street', 'gpsAddress'];
const REQUIRED_FIELDS = ['name', 'phone', 'region', 'city', 'street'];
const MAX_FIELD_LENGTH = 200;

// Returns { fields } with trimmed, allowed values only, or { error }.
// With `partial`, missing fields are left out (for updates).
const pickAddressFields = (body, { partial }) => {
  const fields = {};
  for (const key of TEXT_FIELDS) {
    const value = body[key];
    if (value === undefined) continue;
    if (value === null) { fields[key] = ''; continue; }
    if (typeof value !== 'string') return { error: `${key} must be text` };
    const trimmed = value.trim();
    if (trimmed.length > MAX_FIELD_LENGTH) return { error: `${key} is too long` };
    fields[key] = trimmed;
  }
  for (const key of REQUIRED_FIELDS) {
    const missing = partial ? fields[key] === '' : !fields[key];
    if (missing) return { error: 'Name, phone, region, city, and street are required' };
  }
  if (body.isDefault !== undefined) fields.isDefault = body.isDefault === true;
  return { fields };
};

// GET /api/addresses — Get all addresses for user
const getAddresses = async (req, res) => {
  try {
    const addresses = await Address.find({ user: req.user.id }).sort({ isDefault: -1, createdAt: -1 });
    res.json(addresses);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/addresses — Create new address
const createAddress = async (req, res) => {
  try {
    const { fields, error } = pickAddressFields(req.body, { partial: false });
    if (error) return res.status(400).json({ message: error });

    const address = await Address.create({
      gpsAddress: '',
      isDefault: false,
      ...fields,
      user: req.user.id,
    });

    res.status(201).json(address);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/addresses/:id — Update address
const updateAddress = async (req, res) => {
  try {
    const address = await Address.findOne({ _id: req.params.id, user: req.user.id });
    if (!address) return res.status(404).json({ message: 'Address not found' });

    const { fields, error } = pickAddressFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    Object.assign(address, fields);
    await address.save();
    res.json(address);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE /api/addresses/:id — Delete address
const deleteAddress = async (req, res) => {
  try {
    const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user.id });
    if (!address) return res.status(404).json({ message: 'Address not found' });
    res.json({ message: 'Address deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/addresses/:id/default — Set as default
const setDefaultAddress = async (req, res) => {
  try {
    const address = await Address.findOne({ _id: req.params.id, user: req.user.id });
    if (!address) return res.status(404).json({ message: 'Address not found' });

    address.isDefault = true;
    await address.save(); // pre-save hook handles unsetting others
    res.json(address);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getAddresses, createAddress, updateAddress, deleteAddress, setDefaultAddress };
