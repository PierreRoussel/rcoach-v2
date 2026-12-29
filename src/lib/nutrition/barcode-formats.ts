import { BarcodeFormat } from '@capacitor-mlkit/barcode-scanning'

export const FOOD_BARCODE_FORMATS = [
  BarcodeFormat.Ean13,
  BarcodeFormat.Ean8,
  BarcodeFormat.UpcA,
  BarcodeFormat.UpcE,
  BarcodeFormat.Code128,
  BarcodeFormat.Code39,
]

/** QR code d'arrivée d'un cours collectif. */
export const QR_CODE_FORMATS = [BarcodeFormat.QrCode]
