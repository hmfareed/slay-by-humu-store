const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');
const multer = require('multer');
const {
  EFFECTIVE_PRICE_EXPR,
  parsePriceInput,
  assertValidPricing,
} = require('../utils/pricing');

const upload = multer({ dest: 'uploads/' });

// Create Product with Image Upload
const createProduct = async (req, res) => {
  try {
    // Validate pricing before uploading any images
    const price = parsePriceInput(req.body.price, 'Regular price');
    const salePrice = parsePriceInput(req.body.salePrice, 'Sale price') ?? null;
    assertValidPricing(price, salePrice);

    let imageUrls = [];

    if (req.files && req.files.length > 0) {
      for (let file of req.files) {
        const result = await cloudinary.uploader.upload(file.path);
        imageUrls.push(result.secure_url);
      }
    }

    const productData = { ...req.body, price, salePrice };
    if (productData.isSoldOut !== undefined) {
      productData.isSoldOut = productData.isSoldOut === true || productData.isSoldOut === 'true';
    }

    const product = await Product.create({
      ...productData,
      images: imageUrls
    });

    res.status(201).json(product);
  } catch (error) {
    res.status(error.status || (error.name === 'ValidationError' ? 400 : 500)).json({ message: error.message });
  }
};

// Treat the customer's search text literally: escape every regex special
// character so "(" or "[" can't break the query or build an expensive pattern.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_SEARCH_LENGTH = 100;

// Query-string values can arrive as arrays or objects (?search[$ne]=x);
// only plain strings are used.
const queryString = (value) => (typeof value === 'string' ? value.trim() : '');

// Get all products
const getProducts = async (req, res) => {
  try {
    const { limit, minPrice, maxPrice, sort } = req.query;
    const category = queryString(req.query.category);
    const search = queryString(req.query.search).slice(0, MAX_SEARCH_LENGTH);
    let query = {};

    if (category) query.category = category;
    if (search) {
      const pattern = escapeRegex(search);
      query.$or = [
        { name: { $regex: pattern, $options: 'i' } },
        { description: { $regex: pattern, $options: 'i' } }
      ];
    }
    
    // Price filters and sorting use the price customers actually pay
    // (the sale price when one is active), so this runs as an aggregation.
    const effectivePriceRange = {};
    const min = Number(minPrice);
    const max = Number(maxPrice);
    if (minPrice && Number.isFinite(min)) effectivePriceRange.$gte = min;
    if (maxPrice && Number.isFinite(max)) effectivePriceRange.$lte = max;

    let sortOptions = { createdAt: -1 };
    if (sort === 'price_asc') sortOptions = { effectivePrice: 1, createdAt: -1 };
    if (sort === 'price_desc') sortOptions = { effectivePrice: -1, createdAt: -1 };
    if (sort === 'newest') sortOptions = { createdAt: -1 };

    const pipeline = [
      { $match: query },
      { $addFields: { effectivePrice: EFFECTIVE_PRICE_EXPR } },
    ];
    if (Object.keys(effectivePriceRange).length > 0) {
      pipeline.push({ $match: { effectivePrice: effectivePriceRange } });
    }
    pipeline.push({ $sort: sortOptions });
    const parsedLimit = parseInt(limit, 10);
    if (Number.isInteger(parsedLimit) && parsedLimit > 0) {
      pipeline.push({ $limit: parsedLimit });
    }
    pipeline.push({ $project: { effectivePrice: 0 } });

    const products = await Product.aggregate(pipeline);
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update Product
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };

    // Validate the price/sale price pair the product will end up with,
    // falling back to stored values for whichever field wasn't submitted.
    const price = parsePriceInput(updates.price, 'Regular price');
    const salePrice = parsePriceInput(updates.salePrice, 'Sale price');
    delete updates.price;
    delete updates.salePrice;
    if (price !== undefined || salePrice !== undefined) {
      const existing = await Product.findById(id).select('price salePrice');
      if (!existing) return res.status(404).json({ message: 'Product not found' });
      const finalPrice = price === undefined ? existing.price : price;
      const finalSalePrice = salePrice === undefined ? existing.salePrice : salePrice;
      if (price === null) {
        return res.status(400).json({ message: 'Regular price is required' });
      }
      if (price !== undefined && salePrice === undefined && finalSalePrice != null && finalSalePrice >= finalPrice) {
        return res.status(400).json({
          message: 'The regular price must stay above the current sale price. Lower or remove the sale price first.'
        });
      }
      assertValidPricing(finalPrice, finalSalePrice);
      if (price !== undefined) updates.price = price;
      if (salePrice !== undefined) updates.salePrice = salePrice;
    }
    
    if (updates.isSoldOut !== undefined) {
      updates.isSoldOut = updates.isSoldOut === true || updates.isSoldOut === 'true';
    }

    // Handle image uploads if any
    if (req.files && req.files.length > 0) {
      let imageUrls = [];
      for (let file of req.files) {
        const result = await cloudinary.uploader.upload(file.path);
        imageUrls.push(result.secure_url);
      }
      updates.images = imageUrls;
    }
    const product = await Product.findByIdAndUpdate(id, updates, { new: true });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(product);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

// Toggle Sold Out status
const toggleSoldOut = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    product.isSoldOut = !product.isSoldOut;
    await product.save();
    
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Delete Product
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findByIdAndDelete(id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { createProduct, getProducts, getProductById, updateProduct, toggleSoldOut, deleteProduct };
