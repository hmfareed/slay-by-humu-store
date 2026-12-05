const mongoose = require('mongoose');

const cartSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  items: [{
    product: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'Product', 
      required: true 
    },
    quantity: { 
      type: Number, 
      default: 1,
      min: 1,
      max: 50, // same per-item limit as checkout
      validate: { validator: Number.isInteger, message: 'Quantity must be a whole number' }
    }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Cart', cartSchema);