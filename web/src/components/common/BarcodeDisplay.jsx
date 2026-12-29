import React, { useEffect, useRef } from 'react';
import { Download, Barcode as BarcodeIcon } from 'lucide-react';
import { generateBarcodeSvg, downloadBarcode } from '../../utils/barcodeGenerator';
import { Button } from './Button';

export const BarcodeDisplay = ({
  value,
  label,
  height = 42,
  width = 1.6,
  showDownload = true,
  className = '',
}) => {
  const svgRef = useRef(null);

  useEffect(() => {
    if (svgRef.current && value) {
      generateBarcodeSvg(svgRef.current, value, {
        height,
        width,
        fontSize: 12,
      });
    }
  }, [value, height, width]);

  if (!value) return null;

  return (
    <div className={`flex flex-col items-center p-3 bg-white border border-slate-200 rounded-lg shadow-2xs ${className}`}>
      {label && <span className="text-xs font-semibold text-slate-500 mb-1">{label}</span>}
      <div className="flex justify-center w-full overflow-hidden">
        <svg ref={svgRef} className="max-w-full" />
      </div>
      {showDownload && (
        <Button
          size="sm"
          variant="secondary"
          icon={Download}
          onClick={() => downloadBarcode(value, `barcode-${value}.png`)}
          className="mt-2 text-xs py-1"
        >
          Download Barcode PNG
        </Button>
      )}
    </div>
  );
};
