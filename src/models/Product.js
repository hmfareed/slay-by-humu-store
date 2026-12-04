const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true 
  },
  description: { 
    type: String, 
    required: true 
  },
  price: { 
    type: Number, 
    required: true 
  },
  // Optional discounted price. When set it must be below `price`; customers
  // pay this instead of `price` (see src/utils/pricing.js).
  salePrice: {
    type: Number,
    default: null,
    validate: {
      validator: function (value) {
        if (value === null || value === undefined) return true;
        if (value <= 0) return false;
        // Cross-field check only when validating a document (create/save);
        // update paths are validated in the controller.
        if (!(this instanceof mongoose.Document)) return true;
        return value < this.price;
      },
      message: 'Sale price must be greater than 0 and lower than the regular price'
    }
  },
  category: { type: String, required: true },
  stock: { 
    type: Number, 
    default: 0 
  },
  images: [{ 
    type: String 
  }],           // Cloudinary image URLs
  brand: { 
    type: String 
  },
  texture: {
    type: String,
    default: 'Raw, Unprocessed'
  },
  lace: {
    type: String,
    default: 'Ultra-Thin HD'
  },
  longevity: {
    type: String,
    default: '2-3+ Years'
  },
  styling: {
    type: String,
    default: 'Takes Bleach & Heat'
  },
  badge: {
    type: String,
    default: '100% Raw Hair'
  },
  isFeatured: { 
    type: Boolean, 
    default: false 
  },
  isSoldOut: {
    type: Boolean,
    default: false
  },
  averageRating: {
    type: Number,
    default: 0
  },
  numReviews: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);
