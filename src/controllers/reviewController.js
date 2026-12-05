const Review = require('../models/Review');
const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');

const MAX_COMMENT_LENGTH = 2000;

const isObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));

// Recalculate a product's review count and average from its reviews
const refreshProductRating = async (productId) => {
  const reviews = await Review.find({ product: productId }).select('rating');
  const numReviews = reviews.length;
  const averageRating = numReviews
    ? reviews.reduce((acc, item) => acc + item.rating, 0) / numReviews
    : 0;
  await Product.updateOne({ _id: productId }, { $set: { numReviews, averageRating } });
};

// @desc    Create a review for a product
// @route   POST /api/reviews/:productId
// @access  Private
const createReview = async (req, res) => {
  try {
    const productId = req.params.productId;
    const userId = req.user.id;

    // Validate everything before uploading any images
    if (!isObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid product' });
    }

    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
    }

    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
    if (!comment) {
      return res.status(400).json({ message: 'Please write a comment' });
    }
    if (comment.length > MAX_COMMENT_LENGTH) {
      return res.status(400).json({ message: `Comment must be at most ${MAX_COMMENT_LENGTH} characters` });
    }

    const productExists = await Product.exists({ _id: productId });
    if (!productExists) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const alreadyReviewed = await Review.findOne({ product: productId, user: userId });
    if (alreadyReviewed) {
      return res.status(400).json({ message: 'You have already reviewed this product' });
    }

    let imageUrls = [];
    if (req.files && req.files.length > 0) {
      for (let file of req.files) {
        const result = await cloudinary.uploader.upload(file.path, { folder: 'reviews' });
        imageUrls.push(result.secure_url);
      }
    }

    const review = await Review.create({
      product: productId,
      user: userId,
      rating,
      comment,
      images: imageUrls
    });

    await refreshProductRating(productId);

    res.status(201).json(review);
  } catch (error) {
    // Two submissions at once: the unique (product, user) index rejects the second
    if (error && error.code === 11000) {
      return res.status(400).json({ message: 'You have already reviewed this product' });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get reviews for a product
// @route   GET /api/reviews/:productId
// @access  Public
const getProductReviews = async (req, res) => {
  try {
    if (!isObjectId(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product' });
    }
    const reviews = await Review.find({ product: req.params.productId })
      .populate('user', 'name avatar')
      .sort({ createdAt: -1 });
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createReview,
  getProductReviews
};
