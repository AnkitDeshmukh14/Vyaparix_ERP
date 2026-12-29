import React from 'react';
import { Printer, Download, MessageSquare, Share2, X } from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { selectSettings } from '../../features/settings/settingsSlice';
import { selectAllShops } from '../../features/shops/shopSlice';
import { formatCurrency, formatDate, formatPhone } from '../../utils/formatters';
import { BarcodeDisplay } from '../common/BarcodeDisplay';
import { Button } from '../common/Button';

export const PrintableInvoice = ({ invoice, onClose }) => {
  const settings = useAppSelector(selectSettings);
  const shops = useAppSelector(selectAllShops);

  if (!invoice) return null;

  const invoiceShop = shops.find((s) => s.id === invoice.shopId) || shops[0];

  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    const cleanPhone = (invoice.customerPhone || '').replace(/\D/g, '');
    const text = `Hello ${invoice.customerName}, here are your invoice details from ${settings.businessName}:
Invoice No: ${invoice.invoiceNumber}
Total Amount: ${formatCurrency(invoice.grandTotal)}
Paid: ${formatCurrency(invoice.paidAmount)}
Pending: ${formatCurrency(invoice.pendingAmount)}
Thank you for your business!`;

    const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      {/* Container */}
      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Control Bar (Hidden on print) */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">Invoice Preview</span>
            <span className="text-xs bg-slate-800 px-2 py-0.5 rounded text-indigo-300 font-mono">
              {invoice.invoiceNumber}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="success" icon={MessageSquare} onClick={handleShareWhatsApp}>
              Share on WhatsApp
            </Button>
            <Button size="sm" variant="secondary" icon={Printer} onClick={handlePrint}>
              Print Invoice
            </Button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-2 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="p-8 overflow-y-auto bg-white text-slate-900 text-xs font-sans print:p-0">
          {/* Header */}
          <div className="flex justify-between items-start pb-6 border-b-2 border-slate-900">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white font-black text-base flex items-center justify-center overflow-hidden shrink-0">
                  {settings.logoUrl ? (
                    <img src={settings.logoUrl} alt={settings.businessName} className="w-full h-full object-contain bg-white p-0.5" />
                  ) : (
                    (settings.businessName || 'V').charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">{settings.businessName}</h2>
                  <p className="text-[11px] text-slate-500 font-medium">{settings.tagline}</p>
                </div>
              </div>

              <div className="mt-3 text-slate-600 text-[11px] space-y-0.5">
                <p>{invoiceShop.address}</p>
                <p>Phone: {formatPhone(invoiceShop.phone)} | Email: {invoiceShop.email}</p>
              </div>
            </div>

            {/* Right: Invoice Barcode & Metadata */}
            <div className="flex flex-col items-end text-right">
              <span className="text-xl font-extrabold uppercase tracking-wider text-indigo-700">SALES INVOICE</span>
              <p className="font-mono font-bold text-sm text-slate-900 mt-1">{invoice.invoiceNumber}</p>
              <p className="text-[11px] text-slate-500">Date: {formatDate(invoice.invoiceDate)}</p>
              <p className="text-[11px] text-slate-500">Time: {invoice.invoiceTime || '12:00 PM'}</p>

              {/* Automatic Invoice Barcode */}
              <div className="mt-2">
                <BarcodeDisplay
                  value={invoice.barcodeNumber || invoice.invoiceNumber}
                  showDownload={false}
                  height={34}
                  width={1.4}
                />
              </div>
            </div>
          </div>

          {/* Billed To / Customer Details */}
          <div className="grid grid-cols-2 gap-6 py-4 border-b border-slate-200">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Billed To (Customer):</p>
              <p className="text-sm font-bold text-slate-900 mt-1">{invoice.customerName}</p>
              <p className="text-[11px] text-slate-600 mt-0.5">Phone: {formatPhone(invoice.customerPhone)}</p>
            </div>

            <div className="text-right">
              <p className="text-[10px] uppercase font-bold text-slate-400">Payment Status:</p>
              <span className={`inline-block mt-1 px-3 py-1 rounded font-bold text-xs uppercase ${
                invoice.paymentStatus === 'Paid'
                  ? 'bg-emerald-100 text-emerald-800'
                  : invoice.paymentStatus === 'Partial'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-800'
              }`}>
                {invoice.paymentStatus}
              </span>
              <p className="text-[11px] text-slate-500 mt-1">Branch: {invoiceShop.name}</p>
              {invoice.priceMode && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase">
                  {invoice.priceMode} Billing
                </span>
              )}
            </div>
          </div>

          {/* Items Table (Tax removed) */}
          <div className="py-4">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-slate-900 bg-slate-50 text-slate-800 font-bold">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 font-mono">SKU / Barcode</th>
                  <th className="py-2.5 px-3 text-right">MRP (₹)</th>
                  <th className="py-2.5 px-3 text-right">Rate (₹)</th>
                  <th className="py-2.5 px-3 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoice.items.map((line, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{line.itemName}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      <div>{line.sku || '-'}</div>
                      {line.barcode && <div className="text-[10px] text-slate-400 font-bold">BC: {line.barcode}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400 line-through">₹{line.mrp || line.salePrice}</td>
                    <td className="py-2.5 px-3 text-right font-medium">₹{line.salePrice}</td>
                    <td className="py-2.5 px-3 text-center font-bold">
                      {line.quantity} {line.unit || 'Pcs'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      ₹{line.total?.toLocaleString('en-IN') || (line.salePrice * line.quantity).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary & Payment Breakdown (Tax removed) */}
          <div className="grid grid-cols-2 gap-6 pt-4 border-t-2 border-slate-900">
            {/* Split Payment Details */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-2">
                Settlement & Payment Modes
              </p>
              <div className="space-y-1 text-[11px]">
                {invoice.paymentBreakdown ? (
                  <>
                    {Number(invoice.paymentBreakdown.cash) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Cash Tendered:</span>
                        <span className="font-semibold">{formatCurrency(invoice.paymentBreakdown.cash)}</span>
                      </div>
                    )}
                    {Number(invoice.paymentBreakdown.upi) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>UPI / QR Settlement:</span>
                        <span className="font-semibold">{formatCurrency(invoice.paymentBreakdown.upi)}</span>
                      </div>
                    )}
                    {Number(invoice.paymentBreakdown.bank) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Bank Transfer:</span>
                        <span className="font-semibold">{formatCurrency(invoice.paymentBreakdown.bank)}</span>
                      </div>
                    )}
                    {Number(invoice.paymentBreakdown.card) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Card Payment:</span>
                        <span className="font-semibold">{formatCurrency(invoice.paymentBreakdown.card)}</span>
                      </div>
                    )}
                    {Number(invoice.paymentBreakdown.cheque) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Cheque:</span>
                        <span className="font-semibold">{formatCurrency(invoice.paymentBreakdown.cheque)}</span>
                      </div>
                    )}
                    {Number(invoice.advancePaid ?? invoice.paymentBreakdown?.advance ?? 0) > 0 && (
                      <div className="flex justify-between text-indigo-700 font-semibold">
                        <span>Advance Adjusted:</span>
                        <span>{formatCurrency(invoice.advancePaid ?? invoice.paymentBreakdown?.advance)}</span>
                      </div>
                    )}
                    {Number(invoice.paidAmount) <= 0 && (
                      <div className="text-slate-500 italic">No payment received yet (Credit Invoice)</div>
                    )}
                  </>
                ) : Number(invoice.paidAmount) > 0 ? (
                  <div className="flex justify-between text-slate-600">
                    <span>Amount Paid:</span>
                    <span className="font-semibold">{formatCurrency(invoice.paidAmount)}</span>
                  </div>
                ) : (
                  <div className="text-slate-500 italic">No payment received yet (Credit Invoice)</div>
                )}
                <div className="border-t border-slate-200 pt-1 flex justify-between font-bold text-rose-600">
                  <span>Balance Due / Credit:</span>
                  <span>{formatCurrency(invoice.pendingAmount)}</span>
                </div>
              </div>
            </div>

            {/* Calculations Totals */}
            <div className="space-y-1.5 text-right">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-medium">{formatCurrency(invoice.subtotal)}</span>
              </div>
              {invoice.totalDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Discount:</span>
                  <span>-{formatCurrency(invoice.totalDiscount)}</span>
                </div>
              )}
              <div className="border-t-2 border-slate-900 pt-1.5 flex justify-between text-base font-black text-indigo-700">
                <span>Grand Total:</span>
                <span>{formatCurrency(invoice.grandTotal)}</span>
              </div>
              {Number(invoice.advancePaid ?? invoice.paymentBreakdown?.advance ?? 0) > 0 && (
                <>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Less: Advance Paid:</span>
                    <span>-{formatCurrency(invoice.advancePaid ?? invoice.paymentBreakdown?.advance)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-bold border-t border-slate-200 pt-1">
                    <span>Net Payable After Advance:</span>
                    <span>
                      {formatCurrency(
                        Math.max(0, Number(invoice.grandTotal || 0) - Number(invoice.advancePaid ?? invoice.paymentBreakdown?.advance ?? 0))
                      )}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Terms & Footer */}
          <div className="mt-8 pt-4 border-t border-slate-200 text-[10px] text-slate-500 space-y-1">
            <p>1. Goods once sold will be serviced as per standard warranty terms.</p>
            <p>2. Subject to local jurisdiction only. E. & O.E.</p>
            <p className="text-center pt-4 font-bold text-slate-400">
              Generated digitally via {settings.businessName} • {settings.tagline}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
