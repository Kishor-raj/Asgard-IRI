const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { logAction } = require('../utils/audit');
const { deleteFromCloudinary } = require('../utils/cloudinaryDelete');

function parseBool(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
}

function parseIntOr(value, fallback = 0) {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

// Public: GET /home/hero-slides
exports.getPublicHeroSlides = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, kicker, title, alt_text, image_url, gradient_g1, gradient_g2, display_order
     FROM hero_slides
     WHERE is_active = true
     ORDER BY display_order ASC, id ASC`
  );
  res.status(200).json({ success: true, data: rows });
});

// Admin: GET /admin/hero-slides
exports.adminGetHeroSlides = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT *
     FROM hero_slides
     ORDER BY display_order ASC, id ASC`
  );
  res.status(200).json({ success: true, data: rows });
});

// Admin: POST /admin/hero-slides
exports.adminCreateHeroSlide = asyncHandler(async (req, res) => {
  const { kicker = '', title, altText, displayOrder, isActive, gradientG1, gradientG2 } = req.body;
  const imageUrl = req.file ? req.file.path : req.body.imageUrl;
  const imagePublicId = req.file ? req.file.filename : null;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, error: 'Slide title is required.' });
  }
  if (!imageUrl) {
    return res.status(400).json({ success: false, error: 'Photo upload or image URL is required.' });
  }

  const orderVal = parseIntOr(displayOrder, 0);
  const activeVal = parseBool(isActive, true);

  const { rows } = await pool.query(
    `INSERT INTO hero_slides (
       kicker, title, alt_text, image_url, image_public_id,
       gradient_g1, gradient_g2, display_order, is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      kicker.trim(),
      title.trim(),
      (altText || title).trim(),
      imageUrl,
      imagePublicId,
      gradientG1 || 'rgba(64,140,201,.28)',
      gradientG2 || '#0e2438',
      orderVal,
      activeVal,
    ]
  );

  await logAction({
    userId: req.user.id,
    action: 'CREATE_HERO_SLIDE',
    entityType: 'hero_slide',
    entityId: rows[0].id,
    req,
  });

  res.status(201).json({ success: true, data: rows[0] });
});

// Admin: PUT /admin/hero-slides/:id
exports.adminUpdateHeroSlide = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { kicker, title, altText, displayOrder, isActive, gradientG1, gradientG2 } = req.body;

  const { rows: existingRows } = await pool.query('SELECT * FROM hero_slides WHERE id = $1', [id]);
  if (existingRows.length === 0) {
    return res.status(404).json({ success: false, error: 'Hero slide not found.' });
  }
  const existing = existingRows[0];

  let nextImageUrl = existing.image_url;
  let nextPublicId = existing.image_public_id;

  if (req.file) {
    nextImageUrl = req.file.path;
    nextPublicId = req.file.filename;
    if (existing.image_public_id) {
      await deleteFromCloudinary(existing.image_public_id, 'image');
    }
  } else if (req.body.imageUrl && req.body.imageUrl !== existing.image_url) {
    nextImageUrl = req.body.imageUrl;
    if (existing.image_public_id) {
      await deleteFromCloudinary(existing.image_public_id, 'image');
    }
    nextPublicId = null;
  }

  const nextKicker = kicker !== undefined ? kicker.trim() : existing.kicker;
  const nextTitle = title !== undefined && title.trim() ? title.trim() : existing.title;
  const nextAlt = altText !== undefined ? altText.trim() : existing.alt_text;
  const nextOrder = displayOrder !== undefined ? parseIntOr(displayOrder, existing.display_order) : existing.display_order;
  const nextActive = isActive !== undefined ? parseBool(isActive, existing.is_active) : existing.is_active;
  const nextG1 = gradientG1 || existing.gradient_g1;
  const nextG2 = gradientG2 || existing.gradient_g2;

  const { rows } = await pool.query(
    `UPDATE hero_slides
     SET kicker = $1,
         title = $2,
         alt_text = $3,
         image_url = $4,
         image_public_id = $5,
         gradient_g1 = $6,
         gradient_g2 = $7,
         display_order = $8,
         is_active = $9,
         updated_at = NOW()
     WHERE id = $10
     RETURNING *`,
    [nextKicker, nextTitle, nextAlt, nextImageUrl, nextPublicId, nextG1, nextG2, nextOrder, nextActive, id]
  );

  await logAction({
    userId: req.user.id,
    action: 'UPDATE_HERO_SLIDE',
    entityType: 'hero_slide',
    entityId: id,
    req,
  });

  res.status(200).json({ success: true, data: rows[0] });
});

// Admin: DELETE /admin/hero-slides/:id
exports.adminDeleteHeroSlide = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { rows } = await pool.query('DELETE FROM hero_slides WHERE id = $1 RETURNING *', [id]);

  if (rows.length === 0) {
    return res.status(404).json({ success: false, error: 'Hero slide not found.' });
  }

  if (rows[0].image_public_id) {
    await deleteFromCloudinary(rows[0].image_public_id, 'image');
  }

  await logAction({
    userId: req.user.id,
    action: 'DELETE_HERO_SLIDE',
    entityType: 'hero_slide',
    entityId: id,
    req,
  });

  res.status(200).json({ success: true, message: 'Hero slide deleted.' });
});
