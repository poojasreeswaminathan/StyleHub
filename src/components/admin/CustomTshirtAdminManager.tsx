import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Globe,
  EyeOff,
  Upload,
  Palette,
  Ruler,
  Sparkles,
  Package,
  Check,
  AlertTriangle,
  Database,
  Loader2,
  ArrowLeft,
  Save,
  X,
} from 'lucide-react';
import {
  CUSTOM_TSHIRT_COLORS,
  CUSTOM_TSHIRT_SIZES,
  DESIGN_STICKERS,
  FONT_OPTIONS,
} from '../../data/customTshirt';
import {
  CustomTemplateItem,
  CustomTshirtProduct,
  TShirtColorConfig,
} from '../../types/customProduct';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useUI } from '../../context/UIContext';
import {
  adminCreateCustomTshirt,
  adminDeleteCustomTshirt,
  adminListCustomTshirts,
  adminUpdateCustomTshirt,
  adminUploadCustomAsset,
  buildDefaultCustomTshirtDraft,
} from '../../services/customProductService';
import { formatINR } from '../../utils/formatters';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { PrintAreaVisualEditor } from './PrintAreaVisualEditor';
import './CustomTshirtAdminManager.css';

type StudioTab = 'details' | 'garment' | 'print-areas' | 'assets';

type DraftPayload = Omit<CustomTshirtProduct, 'id' | 'slug' | 'createdAt' | 'updatedAt'>;

export const CustomTshirtAdminManager: React.FC = () => {
  const { token } = useAdminAuth();
  const { showToast } = useUI();

  const [products, setProducts] = useState<CustomTshirtProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState<'supabase' | 'local-fallback'>('supabase');
  const [schemaMissing, setSchemaMissing] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('details');
  const [printSideTab, setPrintSideTab] = useState<'front' | 'back'>('front');
  const [draft, setDraft] = useState<DraftPayload>(() => buildDefaultCustomTshirtDraft());
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // New custom color builder state
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#10b981');
  const [newColorIsLight, setNewColorIsLight] = useState(false);

  // New custom font / sticker / template quick inputs
  const [newFontLabel, setNewFontLabel] = useState('');
  const [newFontValue, setNewFontValue] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateSide, setNewTemplateSide] = useState<'front' | 'back'>('front');
  const [newTemplateText, setNewTemplateText] = useState('STYLEHUB');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<CustomTshirtProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminListCustomTshirts(token);
      setProducts(res.products);
      setStorageMode(res.storageMode);
      setSchemaMissing(res.schemaMissing);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load custom T-shirts', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openCreateStudio = () => {
    setEditingId(null);
    setDraft(buildDefaultCustomTshirtDraft());
    setStudioTab('details');
    setEditorOpen(true);
  };

  const openEditStudio = (p: CustomTshirtProduct) => {
    setEditingId(p.id);
    setDraft({
      name: p.name,
      description: p.description,
      basePrice: p.basePrice,
      baseMrp: p.baseMrp,
      frontPrintCharge: p.frontPrintCharge,
      backPrintCharge: p.backPrintCharge,
      perUploadCharge: p.perUploadCharge,
      stockCount: p.stockCount,
      isInStock: p.isInStock,
      status: p.status,
      frontImageUrl: p.frontImageUrl,
      backImageUrl: p.backImageUrl,
      model3dUrl: p.model3dUrl,
      colors: p.colors.length ? p.colors : CUSTOM_TSHIRT_COLORS.map((c) => ({ ...c })),
      sizes: p.sizes.length ? p.sizes : [...CUSTOM_TSHIRT_SIZES],
      frontPrintArea: p.frontPrintArea,
      backPrintArea: p.backPrintArea,
      customizationAssets: {
        ...buildDefaultCustomTshirtDraft().customizationAssets,
        ...p.customizationAssets,
      },
    });
    setStudioTab('details');
    setEditorOpen(true);
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!token) return;
    if (draft.name.trim().length < 2) {
      showToast('Product name must be at least 2 characters.', 'error');
      setStudioTab('details');
      return;
    }
    if (draft.colors.length === 0) {
      showToast('Select or add at least one T-shirt colour.', 'error');
      setStudioTab('garment');
      return;
    }
    if (draft.sizes.length === 0) {
      showToast('Select at least one T-shirt size.', 'error');
      setStudioTab('garment');
      return;
    }

    setSaving(true);
    try {
      const payload: DraftPayload = {
        ...draft,
        name: draft.name.trim(),
        description: draft.description.trim(),
        baseMrp: Math.max(draft.basePrice, draft.baseMrp),
        status: targetStatus,
      };
      if (editingId) {
        const res = await adminUpdateCustomTshirt(token, editingId, payload);
        setSchemaMissing(res.schemaMissing);
        showToast(
          targetStatus === 'published'
            ? `Saved & published "${payload.name}" to Customizer!`
            : `Saved "${payload.name}" as draft.`,
          'success'
        );
      } else {
        const res = await adminCreateCustomTshirt(token, payload);
        setSchemaMissing(res.schemaMissing);
        showToast(
          targetStatus === 'published'
            ? `Created & published "${payload.name}" to Customizer!`
            : `Created "${payload.name}" as draft.`,
          'success'
        );
      }
      setEditorOpen(false);
      await loadProducts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (p: CustomTshirtProduct) => {
    if (!token) return;
    const nextStatus = p.status === 'published' ? 'unpublished' : 'published';
    try {
      await adminUpdateCustomTshirt(token, p.id, { status: nextStatus });
      showToast(
        nextStatus === 'published'
          ? `"${p.name}" is now LIVE on the Customer Customizer.`
          : `"${p.name}" has been unpublished.`,
        'info'
      );
      await loadProducts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await adminDeleteCustomTshirt(token, deleteTarget.id);
      showToast(`Deleted "${deleteTarget.name}".`, 'info');
      setDeleteTarget(null);
      await loadProducts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete blocked.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleUploadAsset = async (
    file: File,
    folder: 'models' | 'base-images' | 'stickers',
    onSuccess: (url: string) => void
  ) => {
    if (!token) return;
    setUploadingField(folder);
    try {
      const url = await adminUploadCustomAsset(token, file, folder);
      onSuccess(url);
      showToast(`Uploaded ${file.name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Asset upload failed.', 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const togglePresetColor = (preset: TShirtColorConfig) => {
    const exists = draft.colors.some((c) => c.id === preset.id);
    setDraft((prev) => ({
      ...prev,
      colors: exists ? prev.colors.filter((c) => c.id !== preset.id) : [...prev.colors, preset],
    }));
  };

  const addCustomColor = () => {
    const name = newColorName.trim();
    if (!name) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (draft.colors.some((c) => c.id === id)) {
      showToast('Colour already exists.', 'error');
      return;
    }
    const color: TShirtColorConfig = {
      id,
      name,
      hex: newColorHex,
      shade: newColorHex,
      highlight: newColorHex,
      stroke: '#6b7280',
      isLight: newColorIsLight,
      defaultTextColor: newColorIsLight ? '#1a1d24' : '#ffffff',
    };
    setDraft((prev) => ({ ...prev, colors: [...prev.colors, color] }));
    setNewColorName('');
  };

  const toggleSize = (size: string) => {
    setDraft((prev) => ({
      ...prev,
      sizes: prev.sizes.includes(size)
        ? prev.sizes.filter((s) => s !== size)
        : CUSTOM_TSHIRT_SIZES.filter((s) => s === size || prev.sizes.includes(s)),
    }));
  };

  const toggleFont = (font: { label: string; value: string }) => {
    const fonts = draft.customizationAssets.allowedFonts || [];
    const exists = fonts.some((f) => f.label === font.label);
    const next = exists ? fonts.filter((f) => f.label !== font.label) : [...fonts, font];
    setDraft((prev) => ({
      ...prev,
      customizationAssets: { ...prev.customizationAssets, allowedFonts: next },
    }));
  };

  const toggleBuiltInSticker = (stickerId: string) => {
    const current = draft.customizationAssets.enabledBuiltInStickerIds;
    const baseList =
      !current || current.length === 0 ? DESIGN_STICKERS.map((s) => s.id) : current;
    const next = baseList.includes(stickerId)
      ? baseList.filter((id) => id !== stickerId)
      : [...baseList, stickerId];
    setDraft((prev) => ({
      ...prev,
      customizationAssets: { ...prev.customizationAssets, enabledBuiltInStickerIds: next },
    }));
  };

  const addTemplate = () => {
    const name = newTemplateName.trim();
    const text = newTemplateText.trim();
    if (!name || !text) return;
    const tpl: CustomTemplateItem = {
      id: `tpl-${Date.now()}`,
      name,
      side: newTemplateSide,
      elements: [
        {
          id: `tpl-el-${Date.now()}`,
          side: newTemplateSide,
          type: 'text',
          x: 50,
          y: 44,
          width: 62,
          height: 20,
          rotation: 0,
          text,
          fontFamily:
            draft.customizationAssets.allowedFonts?.[0]?.value || FONT_OPTIONS[0].value,
          fontSize: 28,
          color: '#ff3f6c',
          fontWeight: '800',
          fontStyle: 'normal',
        },
      ],
    };
    setDraft((prev) => ({
      ...prev,
      customizationAssets: {
        ...prev.customizationAssets,
        templates: [...(prev.customizationAssets.templates || []), tpl],
      },
    }));
    setNewTemplateName('');
  };

  if (editorOpen) {
    return (
      <div className="ctadmin-studio">
        <div className="ctadmin-studio-header">
          <div className="ctadmin-studio-title">
            <button
              type="button"
              className="ctadmin-back-btn"
              onClick={() => setEditorOpen(false)}
            >
              <ArrowLeft size={16} /> Back to Products
            </button>
            <div>
              <h2>{editingId ? `Edit: ${draft.name || 'Custom T-Shirt'}` : 'Create Customizable T-Shirt'}</h2>
              <p>Configure garment details, print zones, 3D model, and customization rules.</p>
            </div>
          </div>

          <div className="ctadmin-studio-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              leftIcon={<Save size={14} />}
              onClick={() => handleSave('draft')}
            >
              Save Draft
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              leftIcon={saving ? <Loader2 size={14} className="studio-spin" /> : <Globe size={14} />}
              onClick={() => handleSave('published')}
            >
              {saving ? 'Publishing...' : 'Save & Publish'}
            </Button>
          </div>
        </div>

        {/* Studio Section Tabs */}
        <div className="ctadmin-tabs" role="tablist">
          <button
            type="button"
            className={`ctadmin-tab ${studioTab === 'details' ? 'is-active' : ''}`}
            onClick={() => setStudioTab('details')}
          >
            <Package size={15} /> 1. Details &amp; Pricing
          </button>
          <button
            type="button"
            className={`ctadmin-tab ${studioTab === 'garment' ? 'is-active' : ''}`}
            onClick={() => setStudioTab('garment')}
          >
            <Palette size={15} /> 2. Base Images, 3D &amp; Colours
          </button>
          <button
            type="button"
            className={`ctadmin-tab ${studioTab === 'print-areas' ? 'is-active' : ''}`}
            onClick={() => setStudioTab('print-areas')}
          >
            <Ruler size={15} /> 3. Print Area Config
          </button>
          <button
            type="button"
            className={`ctadmin-tab ${studioTab === 'assets' ? 'is-active' : ''}`}
            onClick={() => setStudioTab('assets')}
          >
            <Sparkles size={15} /> 4. Assets &amp; Rules
          </button>
        </div>

        {/* Tab 1: Details & Pricing */}
        {studioTab === 'details' && (
          <div className="ctadmin-panel">
            <div className="ctadmin-form-grid">
              <label className="ctadmin-field ctadmin-span-2">
                <span>Product Name *</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g., Oversized Heavyweight 260 GSM Custom Tee"
                />
              </label>

              <label className="ctadmin-field ctadmin-span-2">
                <span>Product Description</span>
                <textarea
                  rows={3}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Fabric weight, fit, print compatibility..."
                />
              </label>

              <label className="ctadmin-field">
                <span>Base Price (₹) *</span>
                <input
                  type="number"
                  min={0}
                  value={draft.basePrice}
                  onChange={(e) => setDraft({ ...draft, basePrice: Number(e.target.value) || 0 })}
                />
              </label>

              <label className="ctadmin-field">
                <span>Base MRP (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.baseMrp}
                  onChange={(e) => setDraft({ ...draft, baseMrp: Number(e.target.value) || 0 })}
                />
              </label>

              <label className="ctadmin-field">
                <span>Front Print Charge (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.frontPrintCharge}
                  onChange={(e) =>
                    setDraft({ ...draft, frontPrintCharge: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="ctadmin-field">
                <span>Back Print Charge (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.backPrintCharge}
                  onChange={(e) =>
                    setDraft({ ...draft, backPrintCharge: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="ctadmin-field">
                <span>Per Uploaded Image Charge (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.perUploadCharge}
                  onChange={(e) =>
                    setDraft({ ...draft, perUploadCharge: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="ctadmin-field">
                <span>Available Stock Quantity</span>
                <input
                  type="number"
                  min={0}
                  value={draft.stockCount}
                  onChange={(e) => {
                    const count = Math.max(0, Number(e.target.value) || 0);
                    setDraft({ ...draft, stockCount: count, isInStock: count > 0 });
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* Tab 2: Garment, Base Images, 3D Model, Colours & Sizes */}
        {studioTab === 'garment' && (
          <div className="ctadmin-panel">
            <div className="ctadmin-subgrid">
              <div className="ctadmin-upload-card">
                <h4>Front Base Image</h4>
                <img src={draft.frontImageUrl} alt="Front base" className="ctadmin-thumb" />
                <input
                  type="text"
                  value={draft.frontImageUrl}
                  onChange={(e) => setDraft({ ...draft, frontImageUrl: e.target.value })}
                  placeholder="/images/mockups/tshirt-front-studio.jpg"
                />
                <label className="ctadmin-upload-btn">
                  <Upload size={14} />{' '}
                  {uploadingField === 'base-images' ? 'Uploading...' : 'Upload Front Image'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset(f, 'base-images', (url) => setDraft({ ...draft, frontImageUrl: url }));
                    }}
                  />
                </label>
              </div>

              <div className="ctadmin-upload-card">
                <h4>Back Base Image</h4>
                <img src={draft.backImageUrl} alt="Back base" className="ctadmin-thumb" />
                <input
                  type="text"
                  value={draft.backImageUrl}
                  onChange={(e) => setDraft({ ...draft, backImageUrl: e.target.value })}
                  placeholder="/images/mockups/tshirt-back-studio.jpg"
                />
                <label className="ctadmin-upload-btn">
                  <Upload size={14} />{' '}
                  {uploadingField === 'base-images' ? 'Uploading...' : 'Upload Back Image'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset(f, 'base-images', (url) => setDraft({ ...draft, backImageUrl: url }));
                    }}
                  />
                </label>
              </div>

              <div className="ctadmin-upload-card">
                <h4>3D T-Shirt Model (.glb / .gltf)</h4>
                <div className="ctadmin-model-pill">{draft.model3dUrl || '/models/tshirt.glb'}</div>
                <input
                  type="text"
                  value={draft.model3dUrl}
                  onChange={(e) => setDraft({ ...draft, model3dUrl: e.target.value })}
                  placeholder="/models/tshirt.glb"
                />
                <label className="ctadmin-upload-btn">
                  <Upload size={14} />{' '}
                  {uploadingField === 'models' ? 'Uploading...' : 'Upload 3D GLB Model'}
                  <input
                    type="file"
                    accept=".glb,.gltf,model/gltf-binary"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset(f, 'models', (url) => setDraft({ ...draft, model3dUrl: url }));
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="ctadmin-divider" />

            <h4>Available T-Shirt Colours ({draft.colors.length} selected)</h4>
            <div className="ctadmin-color-chips">
              {CUSTOM_TSHIRT_COLORS.map((preset) => {
                const active = draft.colors.some((c) => c.id === preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`ctadmin-color-chip ${active ? 'is-active' : ''}`}
                    onClick={() => togglePresetColor(preset)}
                  >
                    <span className="ctadmin-swatch" style={{ backgroundColor: preset.hex }} />
                    <span>{preset.name}</span>
                    {active && <Check size={13} />}
                  </button>
                );
              })}
              {draft.colors
                .filter((c) => !CUSTOM_TSHIRT_COLORS.some((p) => p.id === c.id))
                .map((customCol) => (
                  <button
                    key={customCol.id}
                    type="button"
                    className="ctadmin-color-chip is-active"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        colors: prev.colors.filter((c) => c.id !== customCol.id),
                      }))
                    }
                  >
                    <span className="ctadmin-swatch" style={{ backgroundColor: customCol.hex }} />
                    <span>{customCol.name}</span>
                    <X size={13} />
                  </button>
                ))}
            </div>

            <div className="ctadmin-inline-add">
              <input
                type="text"
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                placeholder="Custom colour name (e.g., Sage)"
              />
              <input
                type="color"
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                aria-label="Custom colour hex"
              />
              <label className="ctadmin-check-inline">
                <input
                  type="checkbox"
                  checked={newColorIsLight}
                  onChange={(e) => setNewColorIsLight(e.target.checked)}
                />
                Light fabric
              </label>
              <Button type="button" variant="outline" size="sm" onClick={addCustomColor}>
                Add Colour
              </Button>
            </div>

            <div className="ctadmin-divider" />

            <h4>Available Sizes</h4>
            <div className="ctadmin-size-chips">
              {CUSTOM_TSHIRT_SIZES.map((s) => {
                const active = draft.sizes.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    className={`ctadmin-size-chip ${active ? 'is-active' : ''}`}
                    onClick={() => toggleSize(s)}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Visual Print Area Configurator */}
        {studioTab === 'print-areas' && (
          <div className="ctadmin-panel">
            <div className="ctadmin-side-switch">
              <button
                type="button"
                className={printSideTab === 'front' ? 'is-active' : ''}
                onClick={() => setPrintSideTab('front')}
              >
                Front Print Area
              </button>
              <button
                type="button"
                className={printSideTab === 'back' ? 'is-active' : ''}
                onClick={() => setPrintSideTab('back')}
              >
                Back Print Area
              </button>
            </div>

            {printSideTab === 'front' ? (
              <PrintAreaVisualEditor
                side="front"
                imageUrl={draft.frontImageUrl}
                sizes={draft.sizes}
                config={draft.frontPrintArea}
                onChange={(next) => setDraft({ ...draft, frontPrintArea: next })}
              />
            ) : (
              <PrintAreaVisualEditor
                side="back"
                imageUrl={draft.backImageUrl}
                sizes={draft.sizes}
                config={draft.backPrintArea}
                onChange={(next) => setDraft({ ...draft, backPrintArea: next })}
              />
            )}
          </div>
        )}

        {/* Tab 4: Customization Assets & Restrictions */}
        {studioTab === 'assets' && (
          <div className="ctadmin-panel">
            <h4>Feature Toggles &amp; Restrictions</h4>
            <div className="ctadmin-rules-grid">
              <label className="ctadmin-toggle-row">
                <input
                  type="checkbox"
                  checked={draft.customizationAssets.allowText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        allowText: e.target.checked,
                      },
                    })
                  }
                />
                <span>Allow Custom Text</span>
              </label>

              <label className="ctadmin-toggle-row">
                <input
                  type="checkbox"
                  checked={draft.customizationAssets.allowImageUpload}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        allowImageUpload: e.target.checked,
                      },
                    })
                  }
                />
                <span>Allow Image / Logo Upload</span>
              </label>

              <label className="ctadmin-toggle-row">
                <input
                  type="checkbox"
                  checked={draft.customizationAssets.allowStickers}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        allowStickers: e.target.checked,
                      },
                    })
                  }
                />
                <span>Allow Stickers &amp; Graphics</span>
              </label>

              <label className="ctadmin-toggle-row">
                <input
                  type="checkbox"
                  checked={draft.customizationAssets.allowBgRemoval}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        allowBgRemoval: e.target.checked,
                      },
                    })
                  }
                />
                <span>Enable AI Background Removal</span>
              </label>

              <label className="ctadmin-field">
                <span>Max Elements Per Side</span>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={draft.customizationAssets.maxElementsPerSide}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        maxElementsPerSide: Math.max(1, Number(e.target.value) || 8),
                      },
                    })
                  }
                />
              </label>

              <label className="ctadmin-field">
                <span>Max Upload File Size (MB)</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={draft.customizationAssets.maxUploadMb}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      customizationAssets: {
                        ...draft.customizationAssets,
                        maxUploadMb: Math.max(1, Number(e.target.value) || 5),
                      },
                    })
                  }
                />
              </label>
            </div>

            <div className="ctadmin-divider" />

            <h4>Available Fonts</h4>
            <div className="ctadmin-pill-list">
              {FONT_OPTIONS.map((font) => {
                const active = (draft.customizationAssets.allowedFonts || []).some(
                  (f) => f.label === font.label
                );
                return (
                  <button
                    key={font.label}
                    type="button"
                    className={`ctadmin-pill ${active ? 'is-active' : ''}`}
                    style={{ fontFamily: font.value }}
                    onClick={() => toggleFont(font)}
                  >
                    {active && <Check size={12} />} {font.label}
                  </button>
                );
              })}
            </div>
            <div className="ctadmin-inline-add">
              <input
                type="text"
                value={newFontLabel}
                onChange={(e) => setNewFontLabel(e.target.value)}
                placeholder="Custom font label (e.g., Varsity)"
              />
              <input
                type="text"
                value={newFontValue}
                onChange={(e) => setNewFontValue(e.target.value)}
                placeholder="CSS font-family (e.g., 'Trebuchet MS', sans-serif)"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newFontLabel.trim() || !newFontValue.trim()) return;
                  toggleFont({ label: newFontLabel.trim(), value: newFontValue.trim() });
                  setNewFontLabel('');
                  setNewFontValue('');
                }}
              >
                Add Font
              </Button>
            </div>

            <div className="ctadmin-divider" />

            <h4>Stickers &amp; Custom Graphics</h4>
            <div className="ctadmin-pill-list">
              {DESIGN_STICKERS.map((st) => {
                const enabledIds = draft.customizationAssets.enabledBuiltInStickerIds;
                const active =
                  !enabledIds || enabledIds.length === 0 || enabledIds.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`ctadmin-pill ${active ? 'is-active' : ''}`}
                    onClick={() => toggleBuiltInSticker(st.id)}
                  >
                    {active && <Check size={12} />} {st.label}
                  </button>
                );
              })}
            </div>

            <div className="ctadmin-inline-add">
              <label className="ctadmin-upload-btn">
                <Upload size={14} /> Upload Custom Sticker Graphic (PNG/SVG)
                <input
                  type="file"
                  accept="image/png,image/svg+xml,image/webp"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      handleUploadAsset(f, 'stickers', (url) => {
                        setDraft((prev) => ({
                          ...prev,
                          customizationAssets: {
                            ...prev.customizationAssets,
                            stickers: [
                              ...(prev.customizationAssets.stickers || []),
                              {
                                id: `cstk-${Date.now()}`,
                                label: f.name.replace(/\.[^.]+$/, ''),
                                defaultColor: '#ff3f6c',
                                imageUrl: url,
                              },
                            ],
                          },
                        }));
                      });
                    }
                  }}
                />
              </label>
            </div>

            {(draft.customizationAssets.stickers || []).length > 0 && (
              <div className="ctadmin-custom-stickers">
                {draft.customizationAssets.stickers.map((stk) => (
                  <div key={stk.id} className="ctadmin-sticker-chip">
                    {stk.imageUrl && <img src={stk.imageUrl} alt={stk.label} />}
                    <span>{stk.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          customizationAssets: {
                            ...prev.customizationAssets,
                            stickers: prev.customizationAssets.stickers.filter(
                              (s) => s.id !== stk.id
                            ),
                          },
                        }))
                      }
                      aria-label={`Remove ${stk.label}`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="ctadmin-divider" />

            <h4>Starter Design Templates ({(draft.customizationAssets.templates || []).length})</h4>
            <div className="ctadmin-inline-add">
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Template name (e.g., Streetwear Drop)"
              />
              <select
                value={newTemplateSide}
                onChange={(e) => setNewTemplateSide(e.target.value as 'front' | 'back')}
              >
                <option value="front">Front</option>
                <option value="back">Back</option>
              </select>
              <input
                type="text"
                value={newTemplateText}
                onChange={(e) => setNewTemplateText(e.target.value)}
                placeholder="Starter text"
              />
              <Button type="button" variant="outline" size="sm" onClick={addTemplate}>
                Add Template
              </Button>
            </div>

            {(draft.customizationAssets.templates || []).length > 0 && (
              <div className="ctadmin-pill-list" style={{ marginTop: 10 }}>
                {draft.customizationAssets.templates.map((tpl) => (
                  <div key={tpl.id} className="ctadmin-sticker-chip">
                    <span>
                      {tpl.name} ({tpl.side})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          customizationAssets: {
                            ...prev.customizationAssets,
                            templates: prev.customizationAssets.templates.filter(
                              (t) => t.id !== tpl.id
                            ),
                          },
                        }))
                      }
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="ctadmin-wrap">
      <div className="ctadmin-top-bar">
        <div>
          <h2 className="ctadmin-heading">Customizable T-Shirt Products</h2>
          <p className="ctadmin-subheading">
            Published products appear automatically in the customer T-Shirt Customizer (`/customize`).
          </p>
        </div>

        <div className="ctadmin-top-actions">
          <span className={`ctadmin-storage-badge ${storageMode === 'supabase' ? 'is-live' : 'is-fallback'}`}>
            <Database size={13} />
            {storageMode === 'supabase' ? 'Supabase Connected' : 'Local Fallback (Run SQL)'}
          </span>
          <Button size="sm" leftIcon={<Plus size={15} />} onClick={openCreateStudio}>
            New Custom T-Shirt
          </Button>
        </div>
      </div>

      {schemaMissing && (
        <div className="ctadmin-schema-banner" role="status">
          <AlertTriangle size={16} />
          <div>
            <strong>Supabase table `public.custom_tshirt_products` not found yet.</strong> Changes
            are temporarily saved in the backend fallback store. Run{' '}
            <code>docs/custom_tshirt_admin_schema.sql</code> in Supabase Dashboard → SQL Editor to
            enable full Supabase persistence &amp; RLS.
          </div>
        </div>
      )}

      {loading ? (
        <div className="ctadmin-loading">
          <Loader2 size={24} className="studio-spin" /> Loading customizable T-shirts...
        </div>
      ) : products.length === 0 ? (
        <div className="ctadmin-empty">
          <p>No customizable T-shirt products configured yet.</p>
          <Button size="sm" leftIcon={<Plus size={15} />} onClick={openCreateStudio}>
            Create Your First Customizable T-Shirt
          </Button>
        </div>
      ) : (
        <div className="ctadmin-cards-grid">
          {products.map((p) => (
            <article key={p.id} className="ctadmin-product-card">
              <div className="ctadmin-card-media">
                <img src={p.frontImageUrl} alt={p.name} />
                <span className={`ctadmin-status-pill is-${p.status}`}>
                  {p.status.toUpperCase()}
                </span>
              </div>

              <div className="ctadmin-card-body">
                <h3>{p.name}</h3>
                <p className="ctadmin-card-desc">{p.description}</p>

                <div className="ctadmin-card-meta">
                  <span>Base: {formatINR(p.basePrice)}</span>
                  <span>Front: +{formatINR(p.frontPrintCharge)}</span>
                  <span>Back: +{formatINR(p.backPrintCharge)}</span>
                  <span>Stock: {p.stockCount}</span>
                </div>

                <div className="ctadmin-card-swatches">
                  {p.colors.map((c) => (
                    <span
                      key={c.id}
                      className="ctadmin-swatch"
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                  <span className="ctadmin-sizes-label">{p.sizes.join(' · ')}</span>
                </div>

                <div className="ctadmin-card-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Pencil size={13} />}
                    onClick={() => openEditStudio(p)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={p.status === 'published' ? <EyeOff size={13} /> : <Globe size={13} />}
                    onClick={() => handleTogglePublish(p)}
                  >
                    {p.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Trash2 size={13} />}
                    onClick={() => setDeleteTarget(p)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Confirm Product Deletion"
      >
        {deleteTarget && (
          <div className="ctadmin-delete-modal">
            <p>
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
            </p>
            {Number(deleteTarget.orderCount || 0) > 0 && (
              <div className="ctadmin-schema-banner" style={{ marginTop: 10 }}>
                <AlertTriangle size={16} />
                <div>
                  This product is referenced in <strong>{deleteTarget.orderCount}</strong> existing
                  order(s). Deletion is protected — unpublish it instead to preserve order history.
                </div>
              </div>
            )}
            <div className="ctadmin-delete-actions">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Checking...' : 'Delete Permanently'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
