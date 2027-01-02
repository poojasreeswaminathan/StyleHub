import { CustomDesignElement } from './index';

export interface TShirtColorConfig {
  id: string;
  name: string;
  hex: string;
  shade: string;
  highlight: string;
  stroke: string;
  isLight: boolean;
  defaultTextColor: string;
}

export interface PrintAreaConfig {
  /** Left offset % inside the visual T-shirt garment frame (0-100) */
  leftPct: number;
  /** Top offset % inside the visual T-shirt garment frame (0-100) */
  topPct: number;
  /** Printable width % inside the visual T-shirt garment frame (10-90) */
  widthPct: number;
  /** Printable height % inside the visual T-shirt garment frame (10-90) */
  heightPct: number;
  /** Maximum printable width in cm per T-shirt size (height is derived from print aspect) */
  maxWidthCmBySize: Record<string, number>;
  /** Allowed print placement zones */
  allowedPositions: string[];
  /** Supported printing methods for this side */
  printingMethods: string[];
}

export interface CustomFontOption {
  label: string;
  value: string;
}

export interface CustomStickerAsset {
  id: string;
  label: string;
  defaultColor: string;
  svgInner?: string;
  imageUrl?: string;
}

export interface CustomTemplateItem {
  id: string;
  name: string;
  side: 'front' | 'back';
  elements: CustomDesignElement[];
}

export interface CustomizationAssetsConfig {
  allowText: boolean;
  allowImageUpload: boolean;
  allowStickers: boolean;
  allowBgRemoval: boolean;
  maxElementsPerSide: number;
  maxUploadMb: number;
  allowedFonts: CustomFontOption[];
  /** Enabled built-in sticker IDs (empty array = all built-in stickers enabled) */
  enabledBuiltInStickerIds?: string[];
  /** Admin-added custom stickers/graphics */
  stickers: CustomStickerAsset[];
  /** Admin-created starter design templates */
  templates: CustomTemplateItem[];
}

export type CustomProductStatus = 'draft' | 'published' | 'unpublished';

export interface CustomTshirtProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  basePrice: number;
  baseMrp: number;
  frontPrintCharge: number;
  backPrintCharge: number;
  perUploadCharge: number;
  stockCount: number;
  isInStock: boolean;
  status: CustomProductStatus;
  frontImageUrl: string;
  backImageUrl: string;
  model3dUrl: string;
  colors: TShirtColorConfig[];
  sizes: string[];
  frontPrintArea: PrintAreaConfig;
  backPrintArea: PrintAreaConfig;
  customizationAssets: CustomizationAssetsConfig;
  displayOrder?: number;
  orderCount?: number;
  createdAt: string;
  updatedAt: string;
}
