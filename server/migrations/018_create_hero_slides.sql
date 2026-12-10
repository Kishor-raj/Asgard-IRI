-- 018_create_hero_slides.sql
-- Customizable 3D Coverflow Hero Carousel slides (photos stored in Cloudinary)

CREATE TABLE IF NOT EXISTS hero_slides (
  id SERIAL PRIMARY KEY,
  kicker VARCHAR(150) NOT NULL DEFAULT '',
  title VARCHAR(255) NOT NULL,
  alt_text VARCHAR(255) DEFAULT '',
  image_url VARCHAR(500) NOT NULL,
  image_public_id VARCHAR(255),
  gradient_g1 VARCHAR(80) DEFAULT 'rgba(64,140,201,.28)',
  gradient_g2 VARCHAR(40) DEFAULT '#0e2438',
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default 5 coverflow slides only when table is empty
INSERT INTO hero_slides (kicker, title, alt_text, image_url, gradient_g1, gradient_g2, display_order, is_active)
SELECT v.kicker, v.title, v.alt_text, v.image_url, v.gradient_g1, v.gradient_g2, v.display_order, true
FROM (
  VALUES
    ('Pillar 01 · Research', 'Frontier Research Labs', 'Researchers working in an ASGARD frontier science laboratory', 'https://picsum.photos/seed/asgard-lab/1200/800', 'rgba(64,140,201,.28)', '#0e2438', 1),
    ('Pillar 02 · Community', 'Global Academic Summits', 'Keynote stage at a global academic summit', 'https://picsum.photos/seed/asgard-summit/1200/800', 'rgba(224,176,84,.22)', '#231a0a', 2),
    ('Pillar 03 · Publishing', 'Open-Access Journals & Monographs', 'Open-access journals and monographs published by ASGARD', 'https://picsum.photos/seed/asgard-journal/1200/800', 'rgba(120,88,201,.24)', '#161028', 3),
    ('Pillar 04 · Technology', 'AI & Emerging Tech Lab', 'Robotics and AI prototypes at the AI and Emerging Tech Lab', 'https://picsum.photos/seed/asgard-ai/1200/800', 'rgba(64,201,178,.22)', '#0a2320', 4),
    ('Pillar 05 · Education', 'ASGARD Academy & Fellowships', 'Scholars and fellows of the ASGARD Academy cohort', 'https://picsum.photos/seed/asgard-academy/1200/800', 'rgba(201,64,110,.2)', '#2a0e1a', 5)
) AS v(kicker, title, alt_text, image_url, gradient_g1, gradient_g2, display_order)
WHERE NOT EXISTS (SELECT 1 FROM hero_slides);
