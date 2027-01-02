import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Type,
  ImagePlus,
  Sparkles,
  Layers,
  RotateCcw,
  ShoppingBag,
  Trash2,
  AlignCenter,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  AlertCircle,
  Minus,
  Plus,
  Bold,
  Italic,
  ShieldCheck,
  Truck,
  Shirt,
  Loader2,
  Wand2,
  Undo2,
  Download,
  RefreshCw,
  CheckCircle2,
  Ruler,
  BookmarkCheck,
  FolderOpen,
} from 'lucide-react';
import { CustomDesignElement } from '../../types';
import { CustomTshirtProduct } from '../../types/customProduct';
import { CustomerCustomDesign } from '../../types/customerDesign';
import { fetchPublishedCustomTshirts } from '../../services/customProductService';
import { listMySavedDesigns, saveCustomerDesign } from '../../services/customerDesignService';
import { useAuth } from '../../context/AuthContext';
import {
  buildStickerDataUrl,
  calculateCustomPriceBreakdown,
  CUSTOM_TSHIRT_COLORS,
  CUSTOM_TSHIRT_SIZES,
  DESIGN_STICKERS,
  FONT_OPTIONS,
  summarizeCustomElements,
  TEXT_COLOR_SWATCHES,
  TShirtColorOption,
} from '../../data/customTshirt';
import {
  compressUploadedImage,
  renderCombinedFullTeePng,
  renderCustomTeePreview,
  TSHIRT_BODY_PATH,
} from '../../utils/renderCustomTeePreview';
import { removeImageBackground } from '../../services/backgroundRemovalService';
import {
  calculateDesignDimensions,
  calculateElementMeasurement,
  exportCustomDesignPngBlob,
} from '../../utils/exportCustomDesignPng';
import { useCart } from '../../context/CartContext';
import { useUI } from '../../context/UIContext';
import { formatINR } from '../../utils/formatters';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import { TShirt3DViewer, ViewMode3D } from '../../components/customize/TShirt3DViewer';
import { PrintAreaPad } from '../../components/customize/PrintAreaPad';
import { FinalStaticPreview } from '../../components/customize/FinalStaticPreview';
import { AdminCatalogOrderView } from '../../components/customize/AdminCatalogOrderView';
import './CustomizePage.css';

type EditorTab = 'text' | 'upload' | 'stickers' | 'layers';

interface DesignSnapshot {
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  colorId: string;
}

const ACCEPTED_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
const MAX_HISTORY = 25;

const makeId = () => `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const CustomizePage: React.FC = () => {
  const { addCustomToCart } = useCart();
  const { showToast } = useUI();
  const { user } = useAuth();

  // Two independent modes: Choose Admin Customized T-Shirts vs. Create Your Own T-Shirt
  const [studioMode, setStudioMode] = useState<'admin-catalog' | 'create-own'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'catalog') return 'admin-catalog';
    return 'create-own';
  });

  // Saved customer designs persistence
  const [activeDesignId, setActiveDesignId] = useState<string | null>(null);
  const [savedDesigns, setSavedDesigns] = useState<CustomerCustomDesign[]>([]);
  const [isSavingDesign, setIsSavingDesign] = useState(false);
  const [showSavedPanel, setShowSavedPanel] = useState(false);

  // Admin-published customizable T-shirt products
  const [publishedProducts, setPublishedProducts] = useState<CustomTshirtProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const studioEditorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setProductsLoading(true);
    fetchPublishedCustomTshirts()
      .then((list) => {
        if (cancelled) return;
        setPublishedProducts(list);
        if (list.length === 0) {
          setSelectedProductId(null);
          return;
        }
        const params = new URLSearchParams(window.location.search);
        const slugParam = params.get('product');
        const matched = slugParam
          ? list.find((p) => p.slug === slugParam || p.id === slugParam)
          : list[0];
        const chosen = matched || list[0];
        setSelectedProductId(chosen.id);
        if (chosen.colors.length > 0) setSelectedColor(chosen.colors[0]);
        if (chosen.sizes.length > 0) {
          setSelectedSize(chosen.sizes.includes('M') ? 'M' : chosen.sizes[0]);
        }
        if (chosen.customizationAssets?.allowedFonts?.length) {
          setTextFont(chosen.customizationAssets.allowedFonts[0].value);
        }
      })
      .finally(() => {
        if (!cancelled) setProductsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeProduct = useMemo(
    () => publishedProducts.find((p) => p.id === selectedProductId) ?? null,
    [publishedProducts, selectedProductId]
  );

  const activeProductOutOfStock = Boolean(
    activeProduct && (!activeProduct.isInStock || activeProduct.stockCount <= 0)
  );

  const handleSelectBaseProduct = useCallback(
    (prod: CustomTshirtProduct, announce = true) => {
      setSelectedProductId(prod.id);
      if (prod.colors.length > 0) {
        setSelectedColor(prod.colors[0]);
        setTextColor((prev) =>
          prev === '#1a1d24' || prev === '#ffffff' ? prod.colors[0].defaultTextColor : prev
        );
      }
      if (prod.sizes.length > 0) {
        setSelectedSize((prev) => (prod.sizes.includes(prev) ? prev : prod.sizes.includes('M') ? 'M' : prod.sizes[0]));
      }
      if (prod.customizationAssets?.allowedFonts?.length) {
        setTextFont(prod.customizationAssets.allowedFonts[0].value);
      }
      setIsFinalPreview(false);
      setActiveSide('front');
      setViewMode3D('front');
      setFormError('');
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('product', prod.slug);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore URL error
      }
      if (announce) {
        showToast(`Selected "${prod.name}" (${formatINR(prod.basePrice)})`, 'info');
        requestAnimationFrame(() => {
          studioEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    [showToast]
  );

  const availableColors = useMemo(
    () => (activeProduct?.colors?.length ? activeProduct.colors : CUSTOM_TSHIRT_COLORS),
    [activeProduct]
  );

  const availableSizes = useMemo(
    () => (activeProduct?.sizes?.length ? activeProduct.sizes : [...CUSTOM_TSHIRT_SIZES]),
    [activeProduct]
  );

  const availableFonts = useMemo(
    () =>
      activeProduct?.customizationAssets?.allowedFonts?.length
        ? activeProduct.customizationAssets.allowedFonts
        : [...FONT_OPTIONS],
    [activeProduct]
  );

  const availableBuiltInStickers = useMemo(() => {
    const enabled = activeProduct?.customizationAssets?.enabledBuiltInStickerIds;
    if (!enabled || enabled.length === 0) return DESIGN_STICKERS;
    return DESIGN_STICKERS.filter((s) => enabled.includes(s.id));
  }, [activeProduct]);

  const customAdminStickers = useMemo(
    () => activeProduct?.customizationAssets?.stickers ?? [],
    [activeProduct]
  );

  const starterTemplates = useMemo(
    () => activeProduct?.customizationAssets?.templates ?? [],
    [activeProduct]
  );

  const assetRules = activeProduct?.customizationAssets;
  const allowText = assetRules?.allowText ?? true;
  const allowImageUpload = assetRules?.allowImageUpload ?? true;
  const allowStickers = assetRules?.allowStickers ?? true;
  const allowBgRemoval = assetRules?.allowBgRemoval ?? true;
  const maxElementsPerSide = assetRules?.maxElementsPerSide ?? 12;
  const maxUploadMb = assetRules?.maxUploadMb ?? 5;

  const [selectedColor, setSelectedColor] = useState<TShirtColorOption>(CUSTOM_TSHIRT_COLORS[0]);
  const [activeSide, setActiveSide] = useState<'front' | 'back'>('front');

  const activePrintArea = useMemo(
    () =>
      activeProduct
        ? activeSide === 'front'
          ? activeProduct.frontPrintArea
          : activeProduct.backPrintArea
        : undefined,
    [activeProduct, activeSide]
  );
  const [viewMode3D, setViewMode3D] = useState<ViewMode3D>('front');
  const [activeTab, setActiveTab] = useState<EditorTab>('text');
  const [showPrintGuide, setShowPrintGuide] = useState(true);

  const [frontElements, setFrontElements] = useState<CustomDesignElement[]>([]);
  const [backElements, setBackElements] = useState<CustomDesignElement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Undo history stack
  const [history, setHistory] = useState<DesignSnapshot[]>([]);

  // Text creator state
  const [textInput, setTextInput] = useState('');
  const [textFont, setTextFont] = useState<string>(FONT_OPTIONS[0].value);
  const [textSize, setTextSize] = useState(26);
  const [textColor, setTextColor] = useState<string>(CUSTOM_TSHIRT_COLORS[0].defaultTextColor);
  const [textBold, setTextBold] = useState(true);
  const [textItalic, setTextItalic] = useState(false);

  // Upload & AI Background Removal state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [bgRemoveProgress, setBgRemoveProgress] = useState('');
  const [bgRemoveError, setBgRemoveError] = useState('');

  // Product selection state
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [quantity, setQuantity] = useState(1);
  const [formError, setFormError] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isExportingDesign, setIsExportingDesign] = useState(false);
  const [isExportingFullTee, setIsExportingFullTee] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [imageAspectMap, setImageAspectMap] = useState<Record<string, number>>({});

  // Final Static Preview state
  const [isFinalPreview, setIsFinalPreview] = useState(false);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [frontPreviewUrl, setFrontPreviewUrl] = useState('');
  const [backPreviewUrl, setBackPreviewUrl] = useState('');

  const sideElements = activeSide === 'front' ? frontElements : backElements;
  const setSideElements = activeSide === 'front' ? setFrontElements : setBackElements;

  const selectedElement = useMemo(
    () => sideElements.find((el) => el.id === selectedId) ?? null,
    [sideElements, selectedId]
  );

  const priceBreakdown = useMemo(
    () =>
      calculateCustomPriceBreakdown(
        frontElements,
        backElements,
        quantity,
        activeProduct
          ? {
              basePrice: activeProduct.basePrice,
              baseMrp: activeProduct.baseMrp,
              frontPrintCharge: activeProduct.frontPrintCharge,
              backPrintCharge: activeProduct.backPrintCharge,
              perUploadCharge: activeProduct.perUploadCharge,
            }
          : undefined
      ),
    [frontElements, backElements, quantity, activeProduct]
  );

  // Track natural aspect ratios of uploaded images so print dimensions stay distortion-free
  useEffect(() => {
    const allImgs = [...frontElements, ...backElements].filter(
      (el) => el.type === 'image' && el.src && imageAspectMap[el.id] === undefined
    );
    if (allImgs.length === 0) return;

    allImgs.forEach((el) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          setImageAspectMap((prev) => ({
            ...prev,
            [el.id]: img.naturalHeight / img.naturalWidth,
          }));
        }
      };
      img.src = el.src!;
    });
  }, [frontElements, backElements, imageAspectMap]);

  const designDimensions = useMemo(
    () =>
      calculateDesignDimensions(
        sideElements,
        selectedSize,
        imageAspectMap,
        activePrintArea?.maxWidthCmBySize
      ),
    [sideElements, selectedSize, imageAspectMap, activePrintArea]
  );

  const selectedMeasurement = useMemo(
    () =>
      selectedElement
        ? calculateElementMeasurement(
            selectedElement,
            selectedSize,
            imageAspectMap,
            activePrintArea?.maxWidthCmBySize
          )
        : null,
    [selectedElement, selectedSize, imageAspectMap, activePrintArea]
  );

  const totalElementCount = frontElements.length + backElements.length;

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      ...prev.slice(-(MAX_HISTORY - 1)),
      {
        frontElements: frontElements.map((e) => ({ ...e })),
        backElements: backElements.map((e) => ({ ...e })),
        colorId: selectedColor.id,
      },
    ]);
  }, [frontElements, backElements, selectedColor.id]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFrontElements(last.frontElements);
      setBackElements(last.backElements);
      const restoredColor = CUSTOM_TSHIRT_COLORS.find((c) => c.id === last.colorId);
      if (restoredColor) setSelectedColor(restoredColor);
      setSelectedId(null);
      setBgRemoveError('');
      showToast('Undid last design change', 'info');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  // Keyboard Ctrl+Z / Cmd+Z undo shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  const handleColorChange = (col: TShirtColorOption) => {
    if (col.id !== selectedColor.id) pushHistory();
    setSelectedColor(col);
    if (textColor === '#1a1d24' || textColor === '#ffffff') {
      setTextColor(col.defaultTextColor);
    }
  };

  const handleViewModeChange = (mode: ViewMode3D) => {
    setViewMode3D(mode);
    if (mode === 'front' || mode === 'back') {
      setActiveSide(mode);
      setSelectedId(null);
    }
  };

  const handleSideSwitch = (side: 'front' | 'back') => {
    setActiveSide(side);
    setViewMode3D(side);
    setSelectedId(null);
  };

  const updateElement = (id: string, patch: Partial<CustomDesignElement>, recordHistory = false) => {
    if (recordHistory) pushHistory();
    setSideElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  };

  const deleteElement = (id: string) => {
    pushHistory();
    setSideElements((prev) => prev.filter((el) => el.id !== id));
    if (selectedId === id) setSelectedId(null);
    setBgRemoveError('');
  };

  const handleAddText = () => {
    if (!allowText) {
      setFormError('Custom text is disabled for this T-shirt by admin.');
      return;
    }
    if (sideElements.length >= maxElementsPerSide) {
      setFormError(`Maximum ${maxElementsPerSide} design elements allowed per side.`);
      return;
    }
    const trimmed = textInput.trim();
    if (!trimmed) {
      setFormError('Please enter custom text before adding it to your T-shirt.');
      return;
    }
    setFormError('');
    pushHistory();
    const newEl: CustomDesignElement = {
      id: makeId(),
      side: activeSide,
      type: 'text',
      x: 50,
      y: 38 + (sideElements.length % 3) * 10,
      width: 76,
      height: 22,
      rotation: 0,
      text: trimmed,
      fontFamily: textFont,
      fontSize: textSize,
      color: textColor,
      fontWeight: textBold ? '800' : '400',
      fontStyle: textItalic ? 'italic' : 'normal',
    };
    setSideElements((prev) => [...prev, newEl]);
    setSelectedId(newEl.id);
    setTextInput('');
    showToast(`Added text to ${activeSide} 3D print`, 'success');
  };

  const processUploadFile = async (file: File) => {
    setUploadError('');
    setBgRemoveError('');
    setFormError('');
    if (!allowImageUpload) {
      setUploadError('Image upload is disabled for this T-shirt by admin.');
      return;
    }
    if (sideElements.length >= maxElementsPerSide) {
      setUploadError(`Maximum ${maxElementsPerSide} design elements allowed per side.`);
      return;
    }
    if (!ACCEPTED_MIME.includes(file.type)) {
      setUploadError('Please upload a PNG, JPG, WebP, or SVG image file.');
      return;
    }
    if (file.size > maxUploadMb * 1024 * 1024) {
      setUploadError(`Image file must be smaller than ${maxUploadMb} MB.`);
      return;
    }

    setIsUploading(true);
    try {
      const dataUrl = await compressUploadedImage(file, 520);
      pushHistory();
      const newEl: CustomDesignElement = {
        id: makeId(),
        side: activeSide,
        type: 'image',
        x: 50,
        y: 48,
        width: 58,
        height: 45,
        rotation: 0,
        src: dataUrl,
        originalSrc: dataUrl,
        bgRemoved: false,
        fileName: file.name,
      };
      setSideElements((prev) => [...prev, newEl]);
      setSelectedId(newEl.id);
      showToast(`Uploaded "${file.name}" to ${activeSide} 3D print`, 'success');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not process the uploaded image.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processUploadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processUploadFile(file);
  };

  const handleRemoveBackground = async (el: CustomDesignElement) => {
    const sourceDataUrl = el.originalSrc || el.src;
    if (!sourceDataUrl) return;

    setBgRemoveError('');
    setIsRemovingBg(true);
    setBgRemoveProgress('Loading AI engine...');
    const result = await removeImageBackground(sourceDataUrl, el.fileName, {
      onProgress: ({ stage, percent }) => {
        setBgRemoveProgress(percent !== null ? `${stage} ${percent}%` : stage);
      },
    });
    setIsRemovingBg(false);
    setBgRemoveProgress('');

    if (!result.ok || !result.imageDataUrl) {
      setBgRemoveError(result.error || 'AI background removal failed.');
      return;
    }

    pushHistory();
    updateElement(el.id, {
      src: result.imageDataUrl,
      originalSrc: sourceDataUrl,
      bgRemoved: true,
    });
    showToast('Background removed! Applied transparent PNG to 3D T-shirt.', 'success');
  };

  const handleRestoreOriginal = (el: CustomDesignElement) => {
    if (!el.originalSrc) return;
    pushHistory();
    updateElement(el.id, {
      src: el.originalSrc,
      bgRemoved: false,
    });
    setBgRemoveError('');
    showToast('Restored original uploaded image.', 'info');
  };

  const handleDownloadTransparentPng = (el: CustomDesignElement) => {
    if (!el.src) return;
    const link = document.createElement('a');
    const baseName = (el.fileName || 'custom-design').replace(/\.[^/.]+$/, '');
    link.href = el.src;
    link.download = `${baseName}-transparent.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddSticker = (stickerId: string) => {
    if (!allowStickers) {
      setFormError('Stickers are disabled for this T-shirt by admin.');
      return;
    }
    if (sideElements.length >= maxElementsPerSide) {
      setFormError(`Maximum ${maxElementsPerSide} design elements allowed per side.`);
      return;
    }
    const def = DESIGN_STICKERS.find((s) => s.id === stickerId);
    if (!def) return;
    setFormError('');
    pushHistory();
    const newEl: CustomDesignElement = {
      id: makeId(),
      side: activeSide,
      type: 'sticker',
      x: 50,
      y: 46 + (sideElements.length % 3) * 8,
      width: 46,
      height: 40,
      rotation: 0,
      stickerId: def.id,
      stickerLabel: def.label,
      color: def.defaultColor,
    };
    setSideElements((prev) => [...prev, newEl]);
    setSelectedId(newEl.id);
    showToast(`Added "${def.label}" sticker to 3D print`, 'success');
  };

  const moveLayer = (id: string, dir: 'up' | 'down') => {
    pushHistory();
    setSideElements((prev) => {
      const idx = prev.findIndex((el) => el.id === id);
      if (idx < 0) return prev;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const duplicateElement = (id: string) => {
    const target = sideElements.find((el) => el.id === id);
    if (!target) return;
    pushHistory();
    const copy: CustomDesignElement = {
      ...target,
      id: makeId(),
      x: Math.min(84, target.x + 8),
      y: Math.min(84, target.y + 8),
    };
    setSideElements((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const handleResetDesign = () => {
    if (totalElementCount === 0) {
      setSelectedColor(CUSTOM_TSHIRT_COLORS[0]);
      setTextColor(CUSTOM_TSHIRT_COLORS[0].defaultTextColor);
      setActiveSide('front');
      setViewMode3D('front');
      setFormError('');
      setUploadError('');
      setBgRemoveError('');
      return;
    }
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    pushHistory();
    setFrontElements([]);
    setBackElements([]);
    setSelectedId(null);
    setTextInput('');
    setFormError('');
    setUploadError('');
    setBgRemoveError('');
    setConfirmReset(false);
    showToast('Design studio reset to blank 3D T-shirt', 'info');
  };

  const handleDownloadDesignPng = async () => {
    setFormError('');
    if (sideElements.length === 0) {
      setFormError(
        `Add at least one text, sticker, or image on the ${activeSide} side before downloading the design PNG.`
      );
      return;
    }

    setIsExportingDesign(true);
    try {
      const pngBlob = await exportCustomDesignPngBlob(
        sideElements,
        selectedColor.defaultTextColor
      );
      const objectUrl = URL.createObjectURL(pngBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `stylehub-design-${activeSide}-size-${selectedSize}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      showToast(
        `Downloaded high-res transparent ${activeSide} design PNG (${designDimensions.widthCm} × ${designDimensions.heightCm} cm est.)`,
        'success'
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to export transparent design PNG.'
      );
    } finally {
      setIsExportingDesign(false);
    }
  };

  const handleDownloadFullTShirtPng = async () => {
    setFormError('');
    setIsExportingFullTee(true);
    try {
      const blob = await renderCombinedFullTeePng(
        selectedColor,
        frontElements,
        backElements
      );
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `stylehub-tshirt-${selectedColor.id}-front-back-size-${selectedSize}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      showToast(
        `Downloaded Full ${selectedColor.name} T-Shirt (Front & Back) PNG!`,
        'success'
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to download full T-shirt PNG.'
      );
    } finally {
      setIsExportingFullTee(false);
    }
  };

  // Load customer's saved designs on mount and restore ?design=<id> if present
  useEffect(() => {
    let cancelled = false;
    listMySavedDesigns().then((list) => {
      if (cancelled) return;
      setSavedDesigns(list);
      const params = new URLSearchParams(window.location.search);
      const designParam = params.get('design');
      if (designParam) {
        const found = list.find((d) => d.id === designParam);
        if (found) {
          setActiveDesignId(found.id);
          setFrontElements(found.frontElements || []);
          setBackElements(found.backElements || []);
          setSelectedSize(found.size || 'M');
          const matchedColor = availableColors.find(
            (c) => c.name.toLowerCase() === found.colorName.toLowerCase()
          );
          if (matchedColor) setSelectedColor(matchedColor);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [availableColors]);

  const handleLoadSavedDesign = (d: CustomerCustomDesign) => {
    pushHistory();
    setActiveDesignId(d.id);
    setFrontElements(d.frontElements || []);
    setBackElements(d.backElements || []);
    setSelectedSize(d.size || 'M');
    const matchedColor = availableColors.find(
      (c) => c.name.toLowerCase() === d.colorName.toLowerCase()
    );
    if (matchedColor) setSelectedColor(matchedColor);
    if (d.customProductId && publishedProducts.some((p) => p.id === d.customProductId)) {
      setSelectedProductId(d.customProductId);
    }
    setSelectedId(null);
    setIsFinalPreview(false);
    setShowSavedPanel(false);
    const url = new URL(window.location.href);
    url.searchParams.set('design', d.id);
    window.history.replaceState({}, '', url.toString());
    showToast(`Loaded saved design ${d.id}`, 'info');
  };

  const persistCurrentDesign = async (targetStatus: 'Draft' | 'Saved' | 'Added to Bag' = 'Saved') => {
    const [frontUrl, backUrl] = await Promise.all([
      renderCustomTeePreview(selectedColor, 'front', frontElements, {
        width: 648,
        height: 864,
        showBadge: false,
      }),
      renderCustomTeePreview(selectedColor, 'back', backElements, {
        width: 648,
        height: 864,
        showBadge: false,
      }),
    ]);

    const frontDims = calculateDesignDimensions(
      frontElements,
      selectedSize,
      imageAspectMap,
      activeProduct?.frontPrintArea?.maxWidthCmBySize
    );
    const backDims = calculateDesignDimensions(
      backElements,
      selectedSize,
      imageAspectMap,
      activeProduct?.backPrintArea?.maxWidthCmBySize
    );

    const saved = await saveCustomerDesign({
      id: activeDesignId || undefined,
      customerUserId: user?.id,
      customerName: user?.name || 'Guest Designer',
      customerEmail: user?.email,
      customProductId: activeProduct?.id,
      customProductName: activeProduct?.name || 'STYLEHUB Studio Combed Cotton Tee',
      colorName: selectedColor.name,
      colorHex: selectedColor.hex,
      size: selectedSize,
      frontElements,
      backElements,
      printSettings: {
        dpi: 300,
        selectedSize,
        frontMaxWidthCm: frontDims.maxSpec.maxWidthCm,
        frontMaxHeightCm: frontDims.maxSpec.maxHeightCm,
        backMaxWidthCm: backDims.maxSpec.maxWidthCm,
        backMaxHeightCm: backDims.maxSpec.maxHeightCm,
        frontDesignWidthCm: frontDims.widthCm,
        frontDesignHeightCm: frontDims.heightCm,
        backDesignWidthCm: backDims.widthCm,
        backDesignHeightCm: backDims.heightCm,
        printingMethods: activePrintArea?.printingMethods || ['DTG (Direct to Garment)'],
      },
      frontPreviewDataUrl: frontUrl,
      backPreviewDataUrl: backUrl,
      basePrice: priceBreakdown.basePrice,
      customizationCharge: priceBreakdown.customizationCharge,
      totalPrice: priceBreakdown.unitPrice,
      status: targetStatus,
    });

    setActiveDesignId(saved.id);
    const url = new URL(window.location.href);
    url.searchParams.set('design', saved.id);
    window.history.replaceState({}, '', url.toString());
    const updatedList = await listMySavedDesigns();
    setSavedDesigns(updatedList);
    return saved;
  };

  const handleSaveDesign = async (targetStatus: 'Draft' | 'Saved' = 'Saved') => {
    setFormError('');
    if (totalElementCount === 0) {
      setFormError('Add at least one text, sticker, or image before saving your design.');
      return;
    }
    setIsSavingDesign(true);
    try {
      const saved = await persistCurrentDesign(targetStatus);
      showToast(
        `Design ${saved.id} saved (${saved.status})! You can reopen it anytime.`,
        'success'
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save design.');
    } finally {
      setIsSavingDesign(false);
    }
  };

  const handleDonePreview = async () => {
    setFormError('');
    if (totalElementCount === 0) {
      setFormError(
        'Add at least one custom text, sticker, or uploaded image before viewing the final preview.'
      );
      return;
    }

    setIsGeneratingPreview(true);
    try {
      const [frontUrl, backUrl] = await Promise.all([
        renderCustomTeePreview(selectedColor, 'front', frontElements, {
          width: 648,
          height: 864,
          showBadge: false,
        }),
        renderCustomTeePreview(selectedColor, 'back', backElements, {
          width: 648,
          height: 864,
          showBadge: false,
        }),
      ]);
      setFrontPreviewUrl(frontUrl);
      setBackPreviewUrl(backUrl);
      setIsFinalPreview(true);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to generate final static preview.'
      );
    } finally {
      setIsGeneratingPreview(false);
    }
  };

  const handleAddToBag = async () => {
    setFormError('');
    if (activeProductOutOfStock) {
      setFormError(`"${activeProduct?.name}" is currently Out of Stock.`);
      return;
    }
    if (activeProduct && quantity > activeProduct.stockCount) {
      setFormError(`Only ${activeProduct.stockCount} unit(s) left in stock for "${activeProduct.name}".`);
      return;
    }
    if (totalElementCount === 0) {
      setFormError(
        'Add at least one custom text, sticker, or uploaded image before adding to your bag.'
      );
      return;
    }
    if (!selectedSize) {
      setFormError('Please select a T-shirt size (S–XXL).');
      return;
    }

    setIsAdding(true);
    try {
      const previewSide = frontElements.length > 0 ? 'front' : 'back';
      const previewEls = previewSide === 'front' ? frontElements : backElements;
      const previewDataUrl = await renderCustomTeePreview(
        selectedColor,
        previewSide,
        previewEls
      );

      let savedDesignId: string | undefined = activeDesignId || undefined;
      let syncWarning = '';
      try {
        const savedDesign = await persistCurrentDesign('Added to Bag');
        savedDesignId = savedDesign.id;
      } catch (syncErr) {
        syncWarning =
          syncErr instanceof Error
            ? syncErr.message
            : 'Unable to sync design to server.';
      }

      const summary = summarizeCustomElements(frontElements, backElements);
      const customId = `custom-tshirt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      addCustomToCart(selectedSize, selectedColor.name, quantity, {
        customId,
        savedDesignId,
        customProductId: activeProduct?.id,
        customProductName: activeProduct?.name,
        colorName: selectedColor.name,
        colorHex: selectedColor.hex,
        basePrice: priceBreakdown.basePrice,
        customizationCharge: priceBreakdown.customizationCharge,
        unitPrice: priceBreakdown.unitPrice,
        mrp: priceBreakdown.unitMrp,
        frontElements,
        backElements,
        elementsSummary: summary,
        previewDataUrl,
        createdAt: new Date().toISOString(),
      });

      if (syncWarning) {
        showToast(
          `Added to bag, but admin sync failed: ${syncWarning}`,
          'error'
        );
      } else {
        showToast(
          `Added Custom ${selectedColor.name} 3D Tee (${selectedSize}) × ${quantity} to bag!`,
          'success',
          { label: 'View Bag', path: '/bag' }
        );
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save your custom design right now.'
      );
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="container customize-page">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: '3D Custom T-Shirt Studio' },
        ]}
      />

      {/* Editorial Studio Header */}
      <section className="studio-hero">
        <div>
          <span className="studio-eyebrow">
            <Sparkles size={13} /> STYLEHUB 3D Design Studio
          </span>
          <h1 className="studio-title">
            {activeProduct ? activeProduct.name : 'Interactive 3D T-Shirt Designer'}
          </h1>
          <p className="studio-subtitle">
            {activeProduct?.description ||
              'Rotate your 240 GSM combed cotton T-shirt in full 360° 3D, remove photo backgrounds with AI, customize front & back prints, and add straight to your bag.'}
          </p>
        </div>
        <div className="studio-perks">
          <span><Shirt size={15} /> 360° 3D Preview</span>
          {allowBgRemoval && <span><Wand2 size={15} /> AI BG Remover</span>}
          <span><Truck size={15} /> Free Ship above ₹999</span>
          <span><ShieldCheck size={15} /> {activePrintArea?.printingMethods?.[0] || 'HD DTG Print'}</span>
        </div>
      </section>

      {/* Two Clearly Separated Feature Options */}
      <div className="studio-mode-switcher" role="tablist" aria-label="Customization options">
        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'admin-catalog'}
          className={`studio-mode-btn ${studioMode === 'admin-catalog' ? 'is-active' : ''}`}
          onClick={() => setStudioMode('admin-catalog')}
        >
          <Shirt size={16} />
          <div>
            <strong>Choose Admin Customized T-Shirts ({publishedProducts.length})</strong>
            <span>Browse ready admin-configured designs, pick size &amp; colour, and order directly</span>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'create-own'}
          className={`studio-mode-btn ${studioMode === 'create-own' ? 'is-active' : ''}`}
          onClick={() => setStudioMode('create-own')}
        >
          <Sparkles size={16} />
          <div>
            <strong>Create Your Own T-Shirt</strong>
            <span>Full 3D studio with text, image upload, AI BG removal, stickers &amp; saved designs</span>
          </div>
        </button>
      </div>

      {studioMode === 'admin-catalog' ? (
        <AdminCatalogOrderView
          products={publishedProducts}
          loading={productsLoading}
          onAddReadyProductToBag={(sz, colName, qty, customData) => {
            addCustomToCart(sz, colName, qty, customData);
            showToast(
              `Added ${customData.customProductName} (${colName}, ${sz}) × ${qty} to bag!`,
              'success',
              { label: 'View Bag', path: '/bag' }
            );
          }}
          onOpenIn3DStudio={(prod) => {
            setStudioMode('create-own');
            handleSelectBaseProduct(prod, true);
          }}
        />
      ) : (
        <>
      {(activeDesignId || savedDesigns.length > 0) && (
        <div className="studio-product-bar" aria-label="Saved designs">
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {activeDesignId && (
              <span className="studio-design-id-badge">Editing: {activeDesignId}</span>
            )}
            {savedDesigns.length > 0 && (
              <button
                type="button"
                className={`studio-product-pill ${showSavedPanel ? 'is-active' : ''}`}
                onClick={() => setShowSavedPanel((v) => !v)}
              >
                <FolderOpen size={13} />
                <span>My Saved Designs ({savedDesigns.length})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {showSavedPanel && savedDesigns.length > 0 && (
        <div className="studio-saved-drawer" aria-label="My Saved Designs">
          <div className="studio-saved-grid">
            {savedDesigns.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`studio-saved-card ${d.id === activeDesignId ? 'is-active' : ''}`}
                onClick={() => handleLoadSavedDesign(d)}
              >
                {d.frontPreviewUrl && (
                  <img src={d.frontPreviewUrl} alt={d.id} className="studio-saved-thumb" />
                )}
                <div className="studio-saved-info">
                  <strong>{d.id}</strong>
                  <span>
                    {d.colorName} · {d.size} · {formatINR(d.totalPrice)}
                  </span>
                  <em className={`studio-saved-status is-${d.status.toLowerCase().replace(/\s+/g, '-')}`}>
                    {d.status}
                  </em>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {isFinalPreview ? (
        <FinalStaticPreview
          color={selectedColor}
          size={selectedSize}
          quantity={quantity}
          frontElements={frontElements}
          backElements={backElements}
          frontPreviewUrl={frontPreviewUrl}
          backPreviewUrl={backPreviewUrl}
          summary={summarizeCustomElements(frontElements, backElements)}
          priceBreakdown={priceBreakdown}
          formError={formError}
          isAdding={isAdding}
          isDownloadingFull={isExportingFullTee}
          onDownloadFullTShirt={handleDownloadFullTShirtPng}
          onEditDesign={() => {
            setIsFinalPreview(false);
            setFormError('');
          }}
          onAddToBag={handleAddToBag}
        />
      ) : (
        /* Main 3-Column Studio Grid */
        <div ref={studioEditorRef} className="studio-grid-3">
        {/* LEFT PANEL: Colors, Text, Upload + AI BG Remover, Stickers, Layers */}
        <aside className="studio-left-col">
          {/* T-Shirt Color Swatches */}
          <div className="studio-card">
            <div className="studio-card-head">
              <span className="studio-label">1. T-Shirt Color</span>
              <span className="studio-selected-chip">{selectedColor.name}</span>
            </div>
            <div className="color-swatch-row">
              {availableColors.map((col) => {
                const isActive = col.id === selectedColor.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    className={`tee-color-btn ${isActive ? 'is-active' : ''}`}
                    onClick={() => handleColorChange(col)}
                    title={col.name}
                    aria-label={`Select ${col.name} T-shirt`}
                  >
                    <span
                      className="tee-color-circle"
                      style={{
                        backgroundColor: col.hex,
                        borderColor: col.isLight ? '#cbd5e1' : 'rgba(0,0,0,0.08)',
                      }}
                    >
                      {isActive && (
                        <Check size={13} color={col.isLight ? '#1a1d24' : '#ffffff'} />
                      )}
                    </span>
                    <span className="tee-color-label">{col.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Print Side & Design Tools */}
          <div className="studio-card studio-editor-card">
            <div className="studio-card-head">
              <span className="studio-label">2. Design Studio</span>
              <div className="side-mini-switch" role="group" aria-label="Active Print Side">
                <button
                  type="button"
                  className={activeSide === 'front' ? 'is-active' : ''}
                  onClick={() => handleSideSwitch('front')}
                >
                  Front ({frontElements.length})
                </button>
                <button
                  type="button"
                  className={activeSide === 'back' ? 'is-active' : ''}
                  onClick={() => handleSideSwitch('back')}
                >
                  Back ({backElements.length})
                </button>
              </div>
            </div>

            <div className="editor-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'text'}
                className={`editor-tab ${activeTab === 'text' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('text')}
              >
                <Type size={14} />
                <span>Text</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'upload'}
                className={`editor-tab ${activeTab === 'upload' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('upload')}
              >
                <ImagePlus size={14} />
                <span>Upload</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'stickers'}
                className={`editor-tab ${activeTab === 'stickers' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('stickers')}
              >
                <Sparkles size={14} />
                <span>Stickers</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'layers'}
                className={`editor-tab ${activeTab === 'layers' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('layers')}
              >
                <Layers size={14} />
                <span>Layers</span>
              </button>
            </div>

            {/* TAB 1: TEXT */}
            {activeTab === 'text' && (
              <div className="editor-panel">
                <div className="form-field">
                  <label className="studio-sub-label">Add Custom Text ({activeSide})</label>
                  <div className="text-add-row">
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. STYLEHUB 2026"
                      maxLength={60}
                      value={textInput}
                      onChange={(e) => {
                        setTextInput(e.target.value);
                        if (formError) setFormError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddText();
                        }
                      }}
                    />
                    <Button type="button" onClick={handleAddText}>
                      Add
                    </Button>
                  </div>
                </div>

                <div className="editor-subsection">
                  <div className="studio-sub-label">
                    {selectedElement?.type === 'text'
                      ? 'Selected Text Style'
                      : 'Default Text Style'}
                  </div>

                  {selectedElement?.type === 'text' && (
                    <div className="form-field" style={{ marginBottom: '0.65rem' }}>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={60}
                        value={selectedElement.text || ''}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { text: e.target.value })
                        }
                        aria-label="Edit selected text content"
                      />
                    </div>
                  )}

                  <div className="form-grid-2" style={{ gap: '0.55rem', marginBottom: '0.65rem' }}>
                    <div className="form-field">
                      <label className="studio-mini-label">Font</label>
                      <select
                        className="form-input studio-select"
                        value={
                          selectedElement?.type === 'text'
                            ? selectedElement.fontFamily || textFont
                            : textFont
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setTextFont(val);
                          if (selectedElement?.type === 'text') {
                            updateElement(selectedElement.id, { fontFamily: val }, true);
                          }
                        }}
                      >
                        {availableFonts.map((f) => (
                          <option key={f.label} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="studio-mini-label">
                        Size:{' '}
                        <strong>
                          {selectedElement?.type === 'text'
                            ? selectedElement.fontSize || 26
                            : textSize}
                          px
                        </strong>
                      </label>
                      <input
                        type="range"
                        min={12}
                        max={52}
                        className="studio-range"
                        value={
                          selectedElement?.type === 'text'
                            ? selectedElement.fontSize || 26
                            : textSize
                        }
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setTextSize(val);
                          if (selectedElement?.type === 'text') {
                            updateElement(selectedElement.id, { fontSize: val });
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div className="text-style-row">
                    <button
                      type="button"
                      className={`style-toggle-btn ${
                        (selectedElement?.type === 'text'
                          ? selectedElement.fontWeight === '800'
                          : textBold)
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() => {
                        if (selectedElement?.type === 'text') {
                          updateElement(
                            selectedElement.id,
                            { fontWeight: selectedElement.fontWeight === '800' ? '400' : '800' },
                            true
                          );
                        } else {
                          setTextBold((v) => !v);
                        }
                      }}
                    >
                      <Bold size={14} /> Bold
                    </button>
                    <button
                      type="button"
                      className={`style-toggle-btn ${
                        (selectedElement?.type === 'text'
                          ? selectedElement.fontStyle === 'italic'
                          : textItalic)
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() => {
                        if (selectedElement?.type === 'text') {
                          updateElement(
                            selectedElement.id,
                            { fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic' },
                            true
                          );
                        } else {
                          setTextItalic((v) => !v);
                        }
                      }}
                    >
                      <Italic size={14} /> Italic
                    </button>
                  </div>

                  <div className="form-field" style={{ marginTop: '0.7rem' }}>
                    <div className="studio-color-head">
                      <label className="studio-mini-label">Ink Color</label>
                      <label className="studio-custom-color-label">
                        <span>Custom</span>
                        <input
                          type="color"
                          value={
                            selectedElement?.type === 'text'
                              ? selectedElement.color || textColor
                              : textColor
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setTextColor(val);
                            if (selectedElement?.type === 'text') {
                              updateElement(selectedElement.id, { color: val });
                            }
                          }}
                        />
                      </label>
                    </div>
                    <div className="ink-swatch-grid">
                      {TEXT_COLOR_SWATCHES.map((sw) => {
                        const activeHex =
                          selectedElement?.type === 'text'
                            ? selectedElement.color || textColor
                            : textColor;
                        const active = activeHex.toLowerCase() === sw.hex.toLowerCase();
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            className={`ink-swatch ${active ? 'is-active' : ''}`}
                            style={{ backgroundColor: sw.hex }}
                            title={sw.name}
                            onClick={() => {
                              setTextColor(sw.hex);
                              if (selectedElement?.type === 'text') {
                                updateElement(selectedElement.id, { color: sw.hex }, true);
                              }
                            }}
                            aria-label={`Set text color ${sw.name}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: UPLOAD & AI BACKGROUND REMOVER */}
            {activeTab === 'upload' && (
              <div className="editor-panel">
                <div
                  className={`upload-dropzone ${isDraggingFile ? 'is-dragging' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleFileChange}
                    hidden
                  />
                  <div className="upload-dropzone-icon">
                    {isUploading ? (
                      <Loader2 size={22} className="studio-spin" />
                    ) : (
                      <ImagePlus size={22} />
                    )}
                  </div>
                  <strong>{isUploading ? 'Processing image...' : 'Upload Photo or Logo'}</strong>
                  <span>Drag & drop or browse (PNG, JPG, WebP, SVG · Max {maxUploadMb} MB)</span>
                </div>

                {!allowImageUpload && (
                  <p className="studio-inline-error" role="status">
                    <AlertCircle size={14} /> Image uploads are disabled for this T-shirt by admin.
                  </p>
                )}

                {uploadError && (
                  <p className="studio-inline-error" role="alert">
                    <AlertCircle size={14} /> {uploadError}
                  </p>
                )}

                {/* AI Background Remover Card for Selected Image */}
                {allowBgRemoval && selectedElement?.type === 'image' && selectedElement.src ? (
                  <div className="ai-bg-card">
                    <div className="ai-bg-head">
                      <span className="ai-bg-badge">
                        <Wand2 size={12} /> AI Background Remover
                      </span>
                      {selectedElement.bgRemoved && (
                        <span className="ai-bg-done-tag">Transparent PNG</span>
                      )}
                    </div>

                    <div className="ai-bg-compare">
                      <div className="ai-bg-thumb-box">
                        <span>Original</span>
                        <div className="ai-bg-checker">
                          <img
                            src={selectedElement.originalSrc || selectedElement.src}
                            alt="Original upload"
                          />
                        </div>
                      </div>
                      <div className="ai-bg-thumb-box">
                        <span>Applied on 3D</span>
                        <div className="ai-bg-checker">
                          <img src={selectedElement.src} alt="Applied print" />
                        </div>
                      </div>
                    </div>

                    <div className="ai-bg-actions">
                      <Button
                        type="button"
                        size="sm"
                        fullWidth
                        disabled={isRemovingBg}
                        leftIcon={
                          isRemovingBg ? (
                            <Loader2 size={15} className="studio-spin" />
                          ) : (
                            <Wand2 size={15} />
                          )
                        }
                        onClick={() => handleRemoveBackground(selectedElement)}
                      >
                        {isRemovingBg
                          ? bgRemoveProgress || 'Removing Background...'
                          : selectedElement.bgRemoved
                            ? 'Re-run AI Background Removal'
                            : 'Remove Background'}
                      </Button>

                      {selectedElement.bgRemoved && (
                        <div className="ai-bg-secondary-row">
                          <button
                            type="button"
                            className="quick-action-btn"
                            onClick={() => handleRestoreOriginal(selectedElement)}
                          >
                            <RefreshCw size={13} /> Restore Original
                          </button>
                          <button
                            type="button"
                            className="quick-action-btn"
                            onClick={() => handleDownloadTransparentPng(selectedElement)}
                          >
                            <Download size={13} /> Download PNG
                          </button>
                        </div>
                      )}
                    </div>

                    {bgRemoveError && (
                      <p className="studio-inline-error" role="alert" style={{ marginTop: '0.65rem' }}>
                        <AlertCircle size={14} /> {bgRemoveError}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="studio-helper-note">
                    Upload a photo or logo to unlock <strong>AI Background Removal</strong>,
                    transparent PNG download, and instant 3D placement (+₹50 per upload).
                  </p>
                )}
              </div>
            )}

            {/* TAB 3: STICKERS */}
            {activeTab === 'stickers' && (
              <div className="editor-panel">
                <p className="studio-mini-label" style={{ marginBottom: '0.55rem' }}>
                  Click to add to <strong>{activeSide}</strong> 3D print area
                </p>
                <div className="sticker-grid">
                  {availableBuiltInStickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className="sticker-tile"
                      disabled={!allowStickers || sideElements.length >= maxElementsPerSide}
                      onClick={() => handleAddSticker(st.id)}
                      title={`Add ${st.label}`}
                    >
                      <img src={buildStickerDataUrl(st.id)} alt={st.label} />
                      <span>{st.label}</span>
                    </button>
                  ))}
                  {customAdminStickers.map((cst) => (
                    <button
                      key={cst.id}
                      type="button"
                      className="sticker-tile"
                      disabled={!allowStickers || sideElements.length >= maxElementsPerSide}
                      onClick={() => {
                        if (!cst.imageUrl) return;
                        pushHistory();
                        const newEl: CustomDesignElement = {
                          id: makeId(),
                          side: activeSide,
                          type: 'image',
                          x: 50,
                          y: 45,
                          width: 34,
                          height: 34,
                          rotation: 0,
                          src: cst.imageUrl,
                          originalSrc: cst.imageUrl,
                          fileName: cst.label,
                        };
                        setSideElements((prev) => [...prev, newEl]);
                        setSelectedId(newEl.id);
                      }}
                      title={`Add ${cst.label}`}
                    >
                      {cst.imageUrl && <img src={cst.imageUrl} alt={cst.label} />}
                      <span>{cst.label}</span>
                    </button>
                  ))}
                </div>

                {starterTemplates.length > 0 && (
                  <div className="editor-subsection" style={{ marginTop: '0.85rem' }}>
                    <div className="studio-sub-label">Starter Templates</div>
                    <div className="studio-product-pills">
                      {starterTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          className="studio-product-pill"
                          onClick={() => {
                            pushHistory();
                            const cloned = tpl.elements.map((e) => ({
                              ...e,
                              id: makeId(),
                              side: tpl.side,
                            }));
                            if (tpl.side === 'front') {
                              setFrontElements((prev) => [...prev, ...cloned]);
                              handleSideSwitch('front');
                            } else {
                              setBackElements((prev) => [...prev, ...cloned]);
                              handleSideSwitch('back');
                            }
                            showToast(`Applied template "${tpl.name}"`, 'success');
                          }}
                        >
                          <span>{tpl.name}</span>
                          <strong>{tpl.side}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedElement?.type === 'sticker' && (
                  <div className="editor-subsection" style={{ marginTop: '0.85rem' }}>
                    <div className="studio-sub-label">
                      Sticker Color ({selectedElement.stickerLabel})
                    </div>
                    <div className="ink-swatch-grid">
                      {TEXT_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          className={`ink-swatch ${
                            selectedElement.color?.toLowerCase() === sw.hex.toLowerCase()
                              ? 'is-active'
                              : ''
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          onClick={() => updateElement(selectedElement.id, { color: sw.hex }, true)}
                          title={sw.name}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: LAYERS */}
            {activeTab === 'layers' && (
              <div className="editor-panel">
                {sideElements.length === 0 ? (
                  <div className="layers-empty">
                    No design elements on the {activeSide} side yet. Add text, upload an image,
                    or pick a sticker.
                  </div>
                ) : (
                  <div className="layers-list">
                    {[...sideElements].reverse().map((el) => {
                      const active = el.id === selectedId;
                      return (
                        <div
                          key={el.id}
                          className={`layer-row ${active ? 'is-active' : ''}`}
                          onClick={() => setSelectedId(el.id)}
                        >
                          <div className="layer-meta">
                            <span className="layer-type-badge">{el.type}</span>
                            <span className="layer-title">
                              {el.type === 'text'
                                ? el.text
                                : el.type === 'sticker'
                                  ? el.stickerLabel
                                  : el.fileName || 'Uploaded Image'}
                            </span>
                          </div>
                          <div className="layer-actions">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(el.id, 'up');
                              }}
                              title="Bring Forward"
                              aria-label="Bring Forward"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayer(el.id, 'down');
                              }}
                              title="Send Backward"
                              aria-label="Send Backward"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateElement(el.id);
                              }}
                              title="Duplicate"
                              aria-label="Duplicate"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              className="is-danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteElement(el.id);
                              }}
                              title="Delete"
                              aria-label="Delete"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANEL: Realistic Interactive 3D T-Shirt */}
        <section className="studio-center-col">
          {activeProduct && (
            <div className="studio-active-product-bar">
              <div className="studio-active-product-left">
                <img
                  src={
                    (activeSide === 'back'
                      ? activeProduct.backImageUrl
                      : activeProduct.frontImageUrl) || '/images/mockups/tshirt-front-studio.jpg'
                  }
                  alt={activeProduct.name}
                  className="studio-active-product-thumb"
                />
                <span>
                  Customizing: <strong>{activeProduct.name}</strong>
                </span>
              </div>
              <span className="studio-active-product-meta">
                {formatINR(activeProduct.basePrice)} · {selectedColor.name} · Size {selectedSize}
              </span>
            </div>
          )}
          <TShirt3DViewer
            color={selectedColor}
            modelUrl={activeProduct?.model3dUrl}
            frontElements={frontElements}
            backElements={backElements}
            activeSide={activeSide}
            viewMode={viewMode3D}
            showPrintGuide={showPrintGuide}
            selectedId={selectedId}
            onSelectElement={setSelectedId}
            onUpdateElement={(id, patch) => updateElement(id, patch, false)}
            onCommitHistory={pushHistory}
            onViewModeChange={handleViewModeChange}
            onTogglePrintGuide={() => setShowPrintGuide((v) => !v)}
          />

          {/* Miniature Blank T-Shirt Color Strip */}
          <div className="tee-mini-strip" aria-label="Quick T-shirt color switcher">
            {availableColors.map((col) => {
              const isActive = col.id === selectedColor.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  className={`tee-mini-card ${isActive ? 'is-active' : ''}`}
                  onClick={() => handleColorChange(col)}
                  aria-pressed={isActive}
                >
                  <svg viewBox="0 0 420 500" className="tee-mini-svg" aria-hidden="true">
                    <path
                      d={TSHIRT_BODY_PATH}
                      fill={col.hex}
                      stroke={col.stroke}
                      strokeWidth="10"
                    />
                  </svg>
                  <span className="tee-mini-name">{col.name}</span>
                  {isActive && (
                    <span className="tee-mini-check">
                      <Check size={10} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT PANEL: Print Placement, Selected Element Settings, Size, Quantity & Bag CTA */}
        <aside className="studio-right-col">
          {/* Interactive Positioner + Selected Element Settings */}
          <div className="studio-card">
            <div className="studio-card-head">
              <span className="studio-label">3. Position & Transform</span>
              <button
                type="button"
                className="studio-undo-btn"
                disabled={history.length === 0}
                onClick={handleUndo}
                title="Undo last change (Ctrl+Z)"
              >
                <Undo2 size={13} /> Undo
              </button>
            </div>

            <PrintAreaPad
              color={selectedColor}
              side={activeSide}
              size={selectedSize}
              maxWidthCmBySize={activePrintArea?.maxWidthCmBySize}
              elements={sideElements}
              selectedId={selectedId}
              withinPrintArea={designDimensions.withinPrintArea}
              imageAspectMap={imageAspectMap}
              onSelect={setSelectedId}
              onUpdateElement={(id, patch) => updateElement(id, patch, false)}
              onCommitHistory={pushHistory}
            />

            {selectedElement ? (
              <div className="selected-quick-bar" style={{ marginTop: 0, paddingTop: '0.65rem' }}>
                <div className="quick-bar-sliders">
                  <div className="form-field">
                    <label className="studio-mini-label">
                      Size: <strong>{Math.round(selectedElement.width)}%</strong>
                    </label>
                    <input
                      type="range"
                      min={16}
                      max={95}
                      className="studio-range"
                      value={selectedElement.width}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { width: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="studio-mini-label">
                      Rotate: <strong>{selectedElement.rotation || 0}°</strong>
                    </label>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      className="studio-range"
                      value={selectedElement.rotation || 0}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { rotation: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="quick-bar-btns">
                  <button
                    type="button"
                    className="quick-action-btn"
                    onClick={() => updateElement(selectedElement.id, { x: 50, y: 48 }, true)}
                  >
                    <AlignCenter size={13} /> Center
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn"
                    onClick={() => duplicateElement(selectedElement.id)}
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                  <button
                    type="button"
                    className="quick-action-btn is-danger"
                    onClick={() => deleteElement(selectedElement.id)}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ) : (
              <p className="studio-helper-note" style={{ marginTop: '0.25rem' }}>
                Click or drag any element in the print box above to resize, rotate, or center it on
                your 3D T-shirt.
              </p>
            )}

            {/* Design Position & Measurements Panel */}
            <div className="print-dims-box" aria-label="Design Position and Measurements">
              <div className="print-dims-header">
                <span className="print-dims-title">
                  <Ruler size={13} /> Design Position &amp; Measurements
                </span>
                <span className="print-dims-dpi-badge">300 DPI · {activeSide.toUpperCase()}</span>
              </div>

              {selectedMeasurement && (
                <div className="selected-measure-card tabular-nums">
                  <div className="selected-measure-head">
                    <span className="selected-measure-name">
                      <span className="layer-type-badge">{selectedMeasurement.typeLabel}</span>
                      <strong>{selectedMeasurement.label}</strong>
                    </span>
                    <span className="selected-measure-zone">
                      {selectedMeasurement.placementDescription}
                    </span>
                  </div>
                  <div className="selected-measure-grid">
                    <div>
                      <span>Position (X, Y)</span>
                      <strong>
                        {selectedMeasurement.xPct}%, {selectedMeasurement.yPct}%
                      </strong>
                    </div>
                    <div>
                      <span>Size (W × H)</span>
                      <strong>
                        {selectedMeasurement.widthCm} × {selectedMeasurement.heightCm} cm
                      </strong>
                      <small>
                        {selectedMeasurement.widthPx} × {selectedMeasurement.heightPx} px
                      </small>
                    </div>
                    <div>
                      <span>Top / Left Edge</span>
                      <strong>
                        {selectedMeasurement.topEdgeCm} / {selectedMeasurement.leftEdgeCm} cm
                      </strong>
                    </div>
                    <div>
                      <span>Rotation / Area</span>
                      <strong>
                        {selectedMeasurement.rotationDeg}° · {selectedMeasurement.areaUsagePct}%
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="print-dims-grid tabular-nums">
                <div className="print-dims-cell">
                  <span className="print-dims-label">
                    Combined Design ({sideElements.length})
                  </span>
                  <strong className="print-dims-val">
                    {designDimensions.hasElements
                      ? `${designDimensions.widthCm} × ${designDimensions.heightCm} cm`
                      : '—'}
                  </strong>
                  <span className="print-dims-sub">
                    {designDimensions.hasElements
                      ? `${designDimensions.widthPx} × ${designDimensions.heightPx} px · ${designDimensions.areaUsagePct}% used`
                      : 'Add artwork to measure'}
                  </span>
                </div>
                <div className="print-dims-cell">
                  <span className="print-dims-label">Recommended (Size {selectedSize})</span>
                  <strong className="print-dims-val">
                    {designDimensions.maxSpec.maxWidthCm} × {designDimensions.maxSpec.maxHeightCm} cm
                  </strong>
                  <span className="print-dims-sub">
                    {designDimensions.maxSpec.maxWidthPx} × {designDimensions.maxSpec.maxHeightPx} px
                  </span>
                </div>
              </div>
              {designDimensions.hasElements && (
                <div className="print-edges-row tabular-nums" aria-label="Distance from print area edges">
                  <span>Left: <strong>{designDimensions.marginLeftCm} cm</strong></span>
                  <span>Right: <strong>{designDimensions.marginRightCm} cm</strong></span>
                  <span>Top: <strong>{designDimensions.marginTopCm} cm</strong></span>
                  <span>Bottom: <strong>{designDimensions.marginBottomCm} cm</strong></span>
                </div>
              )}
              {designDimensions.hasElements && !designDimensions.withinPrintArea && (
                <p className="print-dims-warn" role="alert">
                  Artwork exceeds the recommended Size {selectedSize} print area. Center or resize
                  inside the dashed print boundary.
                </p>
              )}
              <p className="print-dims-note">
                Synchronized with the 3D T-shirt texture &amp; final preview at 300 DPI for Size{' '}
                {selectedSize}.
              </p>
            </div>
          </div>

          {/* Product Details, Size, Quantity & Pricing */}
          <div className="studio-card">
            <div className="studio-card-head">
              <span className="studio-label">4. Size, Quantity & Price</span>
              <span className="studio-selected-chip">Unisex Fit</span>
            </div>

            <div className="size-qty-row">
              <div>
                <div className="studio-mini-label" style={{ marginBottom: '0.45rem' }}>
                  Select Size
                </div>
                <div className="tee-size-row">
                  {availableSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`tee-size-btn ${selectedSize === sz ? 'is-active' : ''}`}
                      onClick={() => {
                        setSelectedSize(sz);
                        setFormError('');
                      }}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="studio-mini-label" style={{ marginBottom: '0.45rem' }}>
                  Quantity
                </div>
                <div className="qty-stepper" aria-label="Quantity selector">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    disabled={quantity >= 10}
                    aria-label="Increase quantity"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            </div>

            <div className="studio-price-box tabular-nums">
              <div className="studio-price-row">
                <span>
                  Base T-Shirt ({activeProduct?.name || '240 GSM'}, {selectedColor.name})
                </span>
                <span>{formatINR(priceBreakdown.basePrice)}</span>
              </div>
              {priceBreakdown.frontCharge > 0 && (
                <div className="studio-price-row">
                  <span>Front Print Customization</span>
                  <span>+{formatINR(priceBreakdown.frontCharge)}</span>
                </div>
              )}
              {priceBreakdown.backCharge > 0 && (
                <div className="studio-price-row">
                  <span>Back Print Customization</span>
                  <span>+{formatINR(priceBreakdown.backCharge)}</span>
                </div>
              )}
              {priceBreakdown.uploadCharge > 0 && (
                <div className="studio-price-row">
                  <span>
                    Custom Upload Processing ({priceBreakdown.uploadCount} × ₹50)
                  </span>
                  <span>+{formatINR(priceBreakdown.uploadCharge)}</span>
                </div>
              )}
              <div className="studio-price-divider" />
              <div className="studio-price-row">
                <span>Price per Tee</span>
                <span>
                  <strong>{formatINR(priceBreakdown.unitPrice)}</strong>{' '}
                  <span className="product-card-mrp">{formatINR(priceBreakdown.unitMrp)}</span>
                </span>
              </div>
              <div className="studio-price-total">
                <span>Total ({quantity} {quantity === 1 ? 'tee' : 'tees'})</span>
                <span className="studio-total-amount">{formatINR(priceBreakdown.totalPrice)}</span>
              </div>
            </div>

            {formError && (
              <p className="studio-inline-error" role="alert" style={{ marginTop: '0.75rem' }}>
                <AlertCircle size={15} /> {formError}
              </p>
            )}

            <div className="studio-cta-stack">
              <Button
                size="lg"
                fullWidth
                disabled={isGeneratingPreview || isAdding}
                leftIcon={
                  isGeneratingPreview ? (
                    <Loader2 size={18} className="studio-spin" />
                  ) : (
                    <CheckCircle2 size={18} />
                  )
                }
                onClick={handleDonePreview}
              >
                {isGeneratingPreview ? 'Generating Preview...' : 'Done'}
              </Button>
              <Button
                size="md"
                variant="outline"
                fullWidth
                disabled={isSavingDesign || isAdding || isGeneratingPreview}
                leftIcon={
                  isSavingDesign ? (
                    <Loader2 size={16} className="studio-spin" />
                  ) : (
                    <BookmarkCheck size={16} />
                  )
                }
                onClick={() => handleSaveDesign('Saved')}
              >
                {isSavingDesign
                  ? 'Saving Design...'
                  : activeDesignId
                  ? 'Update Saved Design'
                  : 'Save Design'}
              </Button>
              <Button
                size="md"
                variant="secondary"
                fullWidth
                disabled={isAdding || isGeneratingPreview || activeProductOutOfStock}
                leftIcon={
                  isAdding ? (
                    <Loader2 size={16} className="studio-spin" />
                  ) : (
                    <ShoppingBag size={16} />
                  )
                }
                onClick={handleAddToBag}
              >
                {activeProductOutOfStock
                  ? 'Out of Stock'
                  : isAdding
                  ? 'Saving 3D Design...'
                  : 'Add Customized T-Shirt to Bag'}
              </Button>
              <div className="studio-download-row">
                <Button
                  size="md"
                  variant="outline"
                  fullWidth
                  disabled={isExportingDesign || isExportingFullTee || isAdding || isGeneratingPreview}
                  leftIcon={
                    isExportingDesign ? (
                      <Loader2 size={15} className="studio-spin" />
                    ) : (
                      <Download size={15} />
                    )
                  }
                  onClick={handleDownloadDesignPng}
                >
                  {isExportingDesign ? 'Exporting...' : 'Download Design PNG'}
                </Button>
                <Button
                  size="md"
                  variant="outline"
                  fullWidth
                  disabled={isExportingFullTee || isExportingDesign || isAdding || isGeneratingPreview}
                  leftIcon={
                    isExportingFullTee ? (
                      <Loader2 size={15} className="studio-spin" />
                    ) : (
                      <Shirt size={15} />
                    )
                  }
                  onClick={handleDownloadFullTShirtPng}
                >
                  {isExportingFullTee ? 'Preparing PNG...' : 'Download Full T-Shirt'}
                </Button>
              </div>
              <Button
                size="md"
                variant="outline"
                fullWidth
                leftIcon={<RotateCcw size={15} />}
                onClick={handleResetDesign}
                onBlur={() => setConfirmReset(false)}
              >
                {confirmReset ? 'Click Again to Confirm Reset' : 'Reset Design'}
              </Button>
            </div>
          </div>
        </aside>
      </div>
      )}
        </>
      )}
    </div>
  );
};
