import JsBarcode from 'jsbarcode';

export const generateBarcodeSvg = (svgElement, value, options = {}) => {
  if (!svgElement || !value) return;
  try {
    JsBarcode(svgElement, value, {
      format: 'CODE128',
      lineColor: '#1e293b',
      width: 1.8,
      height: 48,
      displayValue: true,
      font: 'JetBrains Mono',
      fontSize: 12,
      textMargin: 4,
      margin: 8,
      ...options,
    });
  } catch (err) {
    console.error('Failed to generate barcode SVG:', err);
  }
};

export const getBarcodeDataUrl = (value, options = {}) => {
  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, value, {
      format: 'CODE128',
      lineColor: '#1e293b',
      width: 2,
      height: 50,
      displayValue: true,
      fontSize: 13,
      margin: 10,
      ...options,
    });
    return canvas.toDataURL('image/png');
  } catch (err) {
    console.error('Failed to generate barcode Data URL:', err);
    return null;
  }
};

export const downloadBarcode = (value, filename = 'barcode.png') => {
  const dataUrl = getBarcodeDataUrl(value);
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
