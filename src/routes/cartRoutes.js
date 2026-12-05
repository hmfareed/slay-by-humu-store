const express = require('express');
const { addToCart, updateCartItem, getCart, removeFromCart } = require('../controllers/cartController');
const { protect } = require('../middleware/auth');   // ← Must be destructured like this

const router = express.Router();

router.use(protect);   // All cart routes require login

router.post('/', addToCart);
router.get('/', getCart);
router.put('/:productId', updateCartItem);
router.delete('/:productId', removeFromCart);

module.exports = router;