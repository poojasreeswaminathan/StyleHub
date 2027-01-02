import { CustomDesignElement } from './index';

export type CustomerDesignStatus =
  | 'Draft'
  | 'Saved'
  | 'Added to Bag'
  | 'Ordered'
  | 'Reviewed'
  | 'In Production'
  | 'Completed';

export interface CustomerDesignAsset {
  id: string;
  designId: string;
  side: 'front' | 'back';
  elementId: string;
  assetType: 'uploaded_image' | 'original_image' | 'sticker' | 'front_preview' | 'back_preview';
  fileName?: string;
  storagePath?: string;
  publicUrl: string;
  createdAt: string;
}

export interface CustomerDesignPrintSettings {
  dpi: number;
  selectedSize: string;
  frontMaxWidthCm?: number;
  frontMaxHeightCm?: number;
  backMaxWidthCm?: number;
  backMaxHeightCm?: number;
  frontDesignWidthCm?: number;
  frontDesignHeightCm?: number;
  backDesignWidthCm?: number;
  backDesignHeightCm?: number;
  printingMethods?: string[];
}

export interface CustomerCustomDesign {
  id: string;
  ownerKey: string;
  customerUserId?: string;
  customerName: string;
  customerEmail?: string;
  customProductId?: string;
  customProductName: string;
  colorName: string;
  colorHex: string;
  size: string;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  printSettings: CustomerDesignPrintSettings;
  frontPreviewUrl: string;
  backPreviewUrl: string;
  basePrice: number;
  customizationCharge: number;
  totalPrice: number;
  status: CustomerDesignStatus;
  orderId?: string;
  adminNotes?: string;
  assets?: CustomerDesignAsset[];
  createdAt: string;
  updatedAt: string;
}
