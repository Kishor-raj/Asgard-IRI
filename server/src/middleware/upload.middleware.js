const multer = require('multer');
const cloudinary = require('../config/cloudinary');

/**
 * Custom Multer storage engine for Cloudinary v2 using uploader.upload_stream.
 * Replaces multer-storage-cloudinary (which only supports cloudinary v1).
 */
class CloudinaryV2Storage {
  constructor({ params }) {
    this.getParams = params;
  }

  _handleFile(req, file, cb) {
    Promise.resolve(this.getParams(req, file))
      .then((uploadParams) => {
        let settled = false;
        const done = (err, info) => {
          if (settled) return;
          settled = true;
          cb(err, info);
        };

        const uploadStream = cloudinary.uploader.upload_stream(
          uploadParams,
          (err, result) => {
            if (err) return done(err);
            done(null, {
              path: result.secure_url,
              filename: result.public_id,
              size: result.bytes,
              resourceType: result.resource_type,
            });
          }
        );

        file.stream.on('error', (err) => {
          uploadStream.destroy(err);
          done(err);
        });

        file.stream.pipe(uploadStream);
      })
      .catch((err) => cb(err));
  }

  _removeFile(req, file, cb) {
    if (!file?.filename) return cb(null);
    cloudinary.uploader.destroy(
      file.filename,
      { resource_type: file.resourceType || 'image' },
      (err) => cb(err || null)
    );
  }
}

const resolveResourceType = (resourceType, mimetype = '') => {
  if (resourceType !== 'auto') return resourceType;
  if (mimetype.startsWith('video/')) return 'video';
  if (mimetype.startsWith('image/')) return 'image';
  return 'raw';
};

const makeStorage = (folder, resourceType) => {
  return new CloudinaryV2Storage({
    params: async (req, file) => {
      const random = Math.round(Math.random() * 1e9);
      const resolvedType = resolveResourceType(resourceType, file.mimetype);
      const ext = resolvedType === 'raw' && file.mimetype === 'application/pdf' ? '.pdf' : '';
      const public_id = `${Date.now()}-${random}${ext}`;
      const params = {
        folder: `asgard-iri/${folder}`,
        resource_type: resolvedType,
        public_id,
      };
      if (resolvedType === 'raw') {
        params.flags = 'attachment';
      }
      return params;
    },
  });
};

const makeFilter = (allowedMime) => {
  return (req, file, cb) => {
    if (allowedMime.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: ${file.mimetype}. Allowed types: ${allowedMime.join(', ')}`), false);
    }
  };
};

const MAX_SIZE = (parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 5) * 1024 * 1024;

const PDF_MIME = ['application/pdf'];
const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];
const GALLERY_MIME = [...IMAGE_MIME, ...VIDEO_MIME];
const ALL_MIME = [...PDF_MIME, ...IMAGE_MIME];

const uploadResume = multer({
  storage: makeStorage('resumes', 'raw'),
  fileFilter: makeFilter(PDF_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadPaper = multer({
  storage: makeStorage('papers', 'raw'),
  fileFilter: makeFilter(PDF_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadBrief = multer({
  storage: makeStorage('briefs', 'raw'),
  fileFilter: makeFilter(PDF_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadCertificate = multer({
  storage: makeStorage('certificates', 'raw'),
  fileFilter: makeFilter(PDF_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadPhoto = multer({
  storage: makeStorage('photos', 'image'),
  fileFilter: makeFilter(IMAGE_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadGallery = multer({
  storage: makeStorage('gallery', 'auto'),
  fileFilter: makeFilter(GALLERY_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadCover = multer({
  storage: makeStorage('covers', 'image'),
  fileFilter: makeFilter(IMAGE_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadHeroSlide = multer({
  storage: makeStorage('hero-slides', 'image'),
  fileFilter: makeFilter(IMAGE_MIME),
  limits: { fileSize: MAX_SIZE },
});

const uploadAny = multer({
  storage: makeStorage('misc', 'auto'),
  fileFilter: makeFilter(ALL_MIME),
  limits: { fileSize: MAX_SIZE },
});

module.exports = {
  uploadResume,
  uploadPaper,
  uploadBrief,
  uploadCertificate,
  uploadPhoto,
  uploadGallery,
  uploadCover,
  uploadHeroSlide,
  uploadAny,
};

