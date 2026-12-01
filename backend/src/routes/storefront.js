import { Router } from 'express';
import CarouselConfig from '../models/CarouselConfig.js';
import { DEFAULT_CAROUSEL_SLIDES, normalizeCarouselSlides } from '../services/carouselConfig.js';

const router = Router();

router.get('/carousel', async (_req, res, next) => {
  try {
    const config = await CarouselConfig.findOne({ key: 'homepage' }).lean();
    const savedSlides = normalizeCarouselSlides(config?.slides || DEFAULT_CAROUSEL_SLIDES);
    const activeSlides = savedSlides.filter((slide) => slide.active);
    return res.json({
      slides: activeSlides.length ? activeSlides : DEFAULT_CAROUSEL_SLIDES,
      configured: Boolean(config),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
