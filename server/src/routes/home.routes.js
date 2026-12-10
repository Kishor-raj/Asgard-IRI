const express = require('express');
const router = express.Router();
const homeController = require('../controllers/home.controller');
const heroSlideController = require('../controllers/heroSlide.controller');

router.get('/summary', homeController.getHomeSummary);
router.get('/hero-slides', heroSlideController.getPublicHeroSlides);

module.exports = router;
