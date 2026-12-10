import { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  PhotoIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  EyeSlashIcon,
  ArrowUpTrayIcon,
  CloudArrowUpIcon,
} from '@heroicons/react/24/outline';
import useFetch from '../../hooks/useFetch';
import {
  getAdminHeroSlides,
  createAdminHeroSlide,
  updateAdminHeroSlide,
  deleteAdminHeroSlide,
} from '../../services/admin.service';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import Modal from '../../components/common/Modal';
import Input from '../../components/ui/Input';
import Loader from '../../components/common/Loader';

const INITIAL_FORM = {
  kicker: '',
  title: '',
  altText: '',
  displayOrder: '0',
  isActive: true,
  imageUrl: '',
};

export default function AdminHeroSlidesPage() {
  const { data, loading, refetch } = useFetch(getAdminHeroSlides);
  const slides = data?.data || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  const openCreateModal = () => {
    const nextOrder = slides.length > 0
      ? Math.max(...slides.map((s) => Number(s.display_order) || 0)) + 1
      : 1;
    setEditingSlide(null);
    setForm({
      ...INITIAL_FORM,
      displayOrder: String(nextOrder),
      isActive: true,
    });
    setSelectedFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (slide) => {
    setEditingSlide(slide);
    setForm({
      kicker: slide.kicker || '',
      title: slide.title || '',
      altText: slide.alt_text || '',
      displayOrder: String(slide.display_order ?? 0),
      isActive: slide.is_active !== false,
      imageUrl: slide.image_url || '',
    });
    setSelectedFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!form.title.trim()) {
      setFormError('Slide title is required.');
      return;
    }
    if (!editingSlide && !selectedFile && !form.imageUrl.trim()) {
      setFormError('Please select a photo to upload to Cloudinary (or provide an image URL).');
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('kicker', form.kicker.trim());
      formData.append('title', form.title.trim());
      formData.append('altText', form.altText.trim() || form.title.trim());
      formData.append('displayOrder', String(parseInt(form.displayOrder, 10) || 0));
      formData.append('isActive', String(Boolean(form.isActive)));

      if (selectedFile) {
        formData.append('image', selectedFile);
      } else if (form.imageUrl.trim()) {
        formData.append('imageUrl', form.imageUrl.trim());
      }

      if (editingSlide) {
        await updateAdminHeroSlide(editingSlide.id, formData);
        setFeedback({ type: 'success', message: `Updated slide "${form.title.trim()}".` });
      } else {
        await createAdminHeroSlide(formData);
        setFeedback({ type: 'success', message: `Uploaded slide "${form.title.trim()}" to Cloudinary.` });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save coverflow photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (slide) => {
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('isActive', String(!slide.is_active));
      await updateAdminHeroSlide(slide.id, formData);
      setFeedback({
        type: 'success',
        message: `"${slide.title}" is now ${!slide.is_active ? 'visible' : 'hidden'} in the homepage 3D Coverflow.`,
      });
      refetch();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Failed to update slide visibility.',
      });
    }
  };

  const handleDelete = async (slide) => {
    if (!window.confirm(`Delete coverflow slide "${slide.title}"? This will also remove its Cloudinary asset.`)) {
      return;
    }
    setFeedback(null);
    try {
      await deleteAdminHeroSlide(slide.id);
      setFeedback({ type: 'success', message: `Deleted slide "${slide.title}".` });
      refetch();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error || 'Failed to delete slide.',
      });
    }
  };

  const activeCount = slides.filter((s) => s.is_active).length;

  return (
    <div className="space-y-6">
      <Helmet>
        <title>Hero 3D Coverflow Photos – ASGARD-IRI Admin</title>
      </Helmet>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy">
            Homepage 3D Coverflow Photos
          </h1>
          <p className="text-xs text-grey-500 mt-1">
            Upload and manage custom photos stored in Cloudinary for the homepage 3D Coverflow carousel ({activeCount} active).
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <PlusIcon className="w-4 h-4" />
          Upload Coverflow Photo
        </Button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs flex justify-between items-center ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="font-bold ml-4">
            ×
          </button>
        </div>
      )}

      {/* Info Banner */}
      <div className="bg-navy/5 border border-navy/10 rounded-xl p-4 flex items-start gap-3 text-xs text-grey-700">
        <CloudArrowUpIcon className="w-5 h-5 text-gold-dark shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-navy block mb-0.5">
            Cloudinary Storage &amp; Display Guidance
          </span>
          Uploaded photos are stored in Cloudinary under <code className="bg-white px-1.5 py-0.5 rounded border border-grey-200 text-[11px]">asgard-iri/hero-slides</code>. Use landscape photos (3:2 or 16:9 ratio, ~1200×800 or 1600×1000) and keep 5 active slides for the balanced ±2 3D coverflow deck.
        </div>
      </div>

      {/* Slides Grid */}
      {loading ? (
        <div className="py-16">
          <Loader />
        </div>
      ) : slides.length === 0 ? (
        <Card className="p-12 text-center">
          <PhotoIcon className="w-12 h-12 text-grey-300 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-navy mb-1">
            No Custom Coverflow Slides Yet
          </h2>
          <p className="text-xs text-grey-500 max-w-md mx-auto mb-5">
            The homepage currently shows the built-in default coverflow slides. Upload your own photos to Cloudinary to customize the carousel.
          </p>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            Upload First Photo
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {slides.map((slide) => (
            <Card key={slide.id} className="overflow-hidden flex flex-col justify-between">
              <div>
                {/* Preview */}
                <div className="relative aspect-[3/2] bg-navy overflow-hidden">
                  <img
                    src={slide.image_url}
                    alt={slide.alt_text || slide.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="bg-navy/85 text-gold text-[10px] font-bold px-2.5 py-1 rounded-full border border-gold/30">
                      #{slide.display_order}
                    </span>
                    <Badge
                      label={slide.is_active ? 'ACTIVE' : 'HIDDEN'}
                      variant={slide.is_active ? 'open' : 'closed'}
                    />
                  </div>

                  {slide.image_public_id && (
                    <span className="absolute top-3 right-3 bg-emerald-950/80 text-emerald-200 text-[10px] font-medium px-2 py-0.5 rounded-full border border-emerald-400/30">
                      Cloudinary
                    </span>
                  )}

                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    {slide.kicker && (
                      <p className="text-[10px] font-bold tracking-[0.18em] uppercase text-gold-light truncate">
                        {slide.kicker}
                      </p>
                    )}
                    <h3 className="font-display font-semibold text-lg leading-snug truncate">
                      {slide.title}
                    </h3>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 space-y-1.5 text-xs">
                  <p className="text-grey-500 line-clamp-2">
                    <span className="font-semibold text-grey-700">Alt text:</span>{' '}
                    {slide.alt_text || slide.title}
                  </p>
                  <p className="text-[11px] text-grey-400 truncate" title={slide.image_url}>
                    {slide.image_url}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="px-4 py-3 bg-grey-50 border-t border-grey-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleActive(slide)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-grey-700 hover:text-navy transition-colors"
                >
                  {slide.is_active ? (
                    <>
                      <EyeSlashIcon className="w-4 h-4" /> Hide
                    </>
                  ) : (
                    <>
                      <EyeIcon className="w-4 h-4" /> Show
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(slide)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-navy bg-white border border-grey-200 hover:border-gold transition-colors"
                  >
                    <PencilSquareIcon className="w-3.5 h-3.5" /> Edit / Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(slide)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                    aria-label={`Delete ${slide.title}`}
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSlide ? 'Edit / Replace Coverflow Photo' : 'Upload New Coverflow Photo'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded">
              {formError}
            </div>
          )}

          {/* Live preview */}
          {(previewUrl || form.imageUrl) && (
            <div className="relative aspect-[3/2] rounded-xl overflow-hidden bg-navy border border-grey-200">
              <img
                src={previewUrl || form.imageUrl}
                alt="Slide preview"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 text-white">
                {form.kicker && (
                  <p className="text-[10px] font-bold tracking-[0.18em] uppercase text-gold-light">
                    {form.kicker}
                  </p>
                )}
                <p className="font-display font-semibold text-base">
                  {form.title || 'Slide Title Preview'}
                </p>
              </div>
            </div>
          )}

          {/* File picker */}
          <div>
            <label className="block text-xs font-medium text-grey-900 mb-1">
              {editingSlide ? 'Replace Photo (Cloudinary Upload)' : 'Upload Photo to Cloudinary'}{' '}
              {!editingSlide && <span className="text-error">*</span>}
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-grey-300 hover:border-navy rounded-xl p-4 cursor-pointer bg-grey-50 hover:bg-grey-100 transition-colors text-center">
              <ArrowUpTrayIcon className="w-6 h-6 text-grey-400 mb-1.5" />
              <span className="font-medium text-grey-800">
                {selectedFile ? selectedFile.name : 'Click to choose landscape photo (JPG, PNG, WEBP)'}
              </span>
              <span className="text-[11px] text-grey-400 mt-0.5">
                Max 5 MB · Recommended 1200×800 or 1600×1000
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Kicker / Pillar Label"
              value={form.kicker}
              onChange={(e) => setForm({ ...form, kicker: e.target.value })}
              placeholder="e.g. Pillar 01 · Research"
            />
            <Input
              label="Display Order"
              type="number"
              value={form.displayOrder}
              onChange={(e) => setForm({ ...form, displayOrder: e.target.value })}
              placeholder="1"
            />
          </div>

          <Input
            label="Slide Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Frontier Research Labs"
            required
          />

          <Input
            label="Alt Text (Accessibility)"
            value={form.altText}
            onChange={(e) => setForm({ ...form, altText: e.target.value })}
            placeholder="Describe the photo for screen readers"
          />

          <Input
            label="Or Image URL (Optional if uploading file)"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            placeholder="https://res.cloudinary.com/..."
          />

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="heroSlideActive"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="rounded text-navy focus:ring-navy"
            />
            <label htmlFor="heroSlideActive" className="text-grey-700 font-medium">
              Active (display in homepage 3D Coverflow)
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-grey-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingSlide ? 'Save Changes' : 'Upload & Add Slide'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
