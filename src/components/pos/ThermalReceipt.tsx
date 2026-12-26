import React, { useRef, useState } from 'react';
import { Printer, Download } from 'lucide-react';
import { PosBill, PosPaperWidth, PosTaxSettings } from '../../types/pos';
import { DEFAULT_POS_SETTINGS } from '../../utils/posCalculations';
import { formatINR } from '../../utils/formatters';
import { Button } from '../common/Button';
import './ThermalReceipt.css';

interface ThermalReceiptProps {
  bill: PosBill;
  settings?: PosTaxSettings;
  defaultPaperWidth?: PosPaperWidth;
  showControls?: boolean;
}

const buildPrintHtml = (receiptHtml: string, width: PosPaperWidth, title: string) => `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page {
      size: ${width} auto;
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: 'Courier New', Courier, monospace;
      width: ${width};
    }
    .thermal-receipt {
      width: ${width};
      padding: 3.5mm 3mm;
      font-size: ${width === '58mm' ? '9.5px' : '11px'};
      line-height: 1.38;
      border: none;
    }
    .tr-center { text-align: center; }
    .tr-logo { width: 42px; height: 42px; object-fit: contain; margin: 0 auto 4px; display: block; }
    .tr-store-name { font-size: 1.35em; font-weight: 900; letter-spacing: 0.14em; margin: 0; }
    .tr-muted { font-size: 0.88em; color: #222; }
    .tr-divider { border: none; border-top: 1px dashed #111; margin: 6px 0; }
    .tr-divider-solid { border: none; border-top: 1.5px solid #000; margin: 6px 0; }
    .tr-row { display: flex; justify-content: space-between; gap: 6px; }
    .tr-row-bold { font-weight: 700; }
    .tr-grand-total { font-size: 1.25em; font-weight: 900; }
    .tr-table { width: 100%; border-collapse: collapse; margin: 4px 0; }
    .tr-table th { text-align: left; font-weight: 700; border-bottom: 1px dashed #111; padding: 2px 0; font-size: 0.9em; }
    .tr-table td { padding: 3px 0; vertical-align: top; }
    .tr-num { text-align: right; white-space: nowrap; }
    .tr-item-sub { font-size: 0.85em; color: #333; }
    .tr-badge { display: inline-block; border: 1px solid #000; padding: 1px 6px; font-weight: 700; font-size: 0.85em; text-transform: uppercase; margin-top: 2px; }
    .tr-footer { text-align: center; margin-top: 6px; font-size: 0.9em; }
  </style>
</head>
<body>${receiptHtml}</body>
</html>`;

export const ThermalReceipt: React.FC<ThermalReceiptProps> = ({
  bill,
  settings = DEFAULT_POS_SETTINGS,
  defaultPaperWidth,
  showControls = true,
}) => {
  const [paperWidth, setPaperWidth] = useState<PosPaperWidth>(
    defaultPaperWidth || bill.paperWidth || '80mm'
  );
  const receiptRef = useRef<HTMLDivElement>(null);

  const formattedDateTime = new Date(bill.createdAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const cgst = Math.round((bill.gstAmount / 2) * 100) / 100;
  const sgst = Math.round((bill.gstAmount - cgst) * 100) / 100;

  const openPrintWindow = (titleSuffix = '') => {
    const node = receiptRef.current;
    if (!node) return;
    const win = window.open('', '_blank', 'width=420,height=720');
    if (!win) {
      window.print();
      return;
    }
    const html = buildPrintHtml(
      node.outerHTML.replace(
        'src="/assets/stylehub-logo.jpg"',
        `src="${window.location.origin}/assets/stylehub-logo.jpg"`
      ),
      paperWidth,
      `STYLEHUB-${bill.billNumber}${titleSuffix}`
    );
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
    }, 300);
  };

  return (
    <div className="thermal-receipt-wrap">
      {showControls && (
        <div className="thermal-receipt-controls">
          <div className="thermal-paper-toggle" role="group" aria-label="Paper width">
            <button
              type="button"
              className={paperWidth === '58mm' ? 'is-active' : ''}
              onClick={() => setPaperWidth('58mm')}
            >
              58mm
            </button>
            <button
              type="button"
              className={paperWidth === '80mm' ? 'is-active' : ''}
              onClick={() => setPaperWidth('80mm')}
            >
              80mm
            </button>
          </div>
          <Button size="sm" leftIcon={<Printer size={14} />} onClick={() => openPrintWindow()}>
            Print Bill
          </Button>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Download size={14} />}
            onClick={() => openPrintWindow('-PDF')}
          >
            Download PDF
          </Button>
        </div>
      )}

      <div ref={receiptRef} className={`thermal-receipt width-${paperWidth}`}>
        <div className="tr-center">
          <img
            src="/assets/stylehub-logo.jpg"
            alt="STYLEHUB Logo"
            className="tr-logo"
          />
          <p className="tr-store-name">{settings.storeName}</p>
          <p className="tr-muted">{settings.storeAddress}</p>
          <p className="tr-muted">Ph: {settings.storePhone}</p>
          {settings.storeGstin && <p className="tr-muted">GSTIN: {settings.storeGstin}</p>}
          <span className="tr-badge">Tax Invoice</span>
        </div>

        <hr className="tr-divider" />

        <div className="tr-row">
          <span>Bill No:</span>
          <strong>{bill.billNumber}</strong>
        </div>
        <div className="tr-row">
          <span>Date:</span>
          <span>{formattedDateTime}</span>
        </div>
        <div className="tr-row">
          <span>Customer:</span>
          <span>{bill.customerName}</span>
        </div>
        {bill.customerPhone && (
          <div className="tr-row">
            <span>Mobile:</span>
            <span>{bill.customerPhone}</span>
          </div>
        )}

        <hr className="tr-divider" />

        <table className="tr-table">
          <thead>
            <tr>
              <th>Item</th>
              <th className="tr-num">Qty</th>
              <th className="tr-num">Amt</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((item, idx) => (
              <tr key={`${item.productId}-${item.size}-${idx}`}>
                <td>
                  <div>{item.name}</div>
                  <div className="tr-item-sub">
                    {item.size} · {formatINR(item.unitPrice)}
                    {item.discountAmount > 0 && ` (-${formatINR(item.discountAmount)})`}
                  </div>
                </td>
                <td className="tr-num">{item.quantity}</td>
                <td className="tr-num">{formatINR(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <hr className="tr-divider" />

        <div className="tr-row">
          <span>Subtotal ({bill.items.reduce((s, i) => s + i.quantity, 0)} items)</span>
          <span>{formatINR(bill.subtotal)}</span>
        </div>
        {bill.itemDiscountTotal > 0 && (
          <div className="tr-row">
            <span>Item Discount</span>
            <span>-{formatINR(bill.itemDiscountTotal)}</span>
          </div>
        )}
        {bill.overallDiscountAmount > 0 && (
          <div className="tr-row">
            <span>
              Bill Discount
              {bill.overallDiscountType === 'percent' ? ` (${bill.overallDiscountValue}%)` : ''}
            </span>
            <span>-{formatINR(bill.overallDiscountAmount)}</span>
          </div>
        )}
        {bill.gstRate > 0 && (
          <>
            <div className="tr-row">
              <span>Taxable Value</span>
              <span>{formatINR(bill.taxableAmount)}</span>
            </div>
            <div className="tr-row">
              <span>CGST ({bill.gstRate / 2}%)</span>
              <span>{formatINR(cgst)}</span>
            </div>
            <div className="tr-row">
              <span>SGST ({bill.gstRate / 2}%)</span>
              <span>{formatINR(sgst)}</span>
            </div>
          </>
        )}
        {Math.abs(bill.roundOff) > 0 && (
          <div className="tr-row">
            <span>Round Off</span>
            <span>{bill.roundOff >= 0 ? `+${bill.roundOff.toFixed(2)}` : bill.roundOff.toFixed(2)}</span>
          </div>
        )}

        <hr className="tr-divider-solid" />

        <div className="tr-row tr-grand-total">
          <span>GRAND TOTAL</span>
          <span>{formatINR(bill.grandTotal)}</span>
        </div>

        <hr className="tr-divider-solid" />

        <div className="tr-row tr-row-bold">
          <span>Payment Mode</span>
          <span>
            {bill.paymentMethod}
            {bill.isDemo ? ' [DEMO]' : ''}
          </span>
        </div>
        <div className="tr-row">
          <span>Payment Status</span>
          <span>{bill.paymentStatus.toUpperCase()}</span>
        </div>
        {(bill.paymentMethod === 'Cash at Counter' || bill.paymentMethod === 'Cash') &&
          typeof bill.amountReceived === 'number' && (
          <>
            <div className="tr-row">
              <span>Cash Received</span>
              <span>{formatINR(bill.amountReceived)}</span>
            </div>
            <div className="tr-row tr-row-bold">
              <span>Balance Returned</span>
              <span>{formatINR(Math.max(0, bill.balanceAmount ?? bill.amountReceived - bill.grandTotal))}</span>
            </div>
          </>
        )}
        {bill.razorpayPaymentId && (
          <div className="tr-row">
            <span>Txn ID</span>
            <span>{bill.razorpayPaymentId}</span>
          </div>
        )}
        {bill.isDemo && (
          <div className="tr-center tr-muted" style={{ marginTop: 4, fontWeight: 700 }}>
            * DEMO PAYMENT — NOT A REAL CHARGE *
          </div>
        )}

        <hr className="tr-divider" />

        <div className="tr-footer">
          <strong>Thank you for shopping with STYLEHUB!</strong>
          <div className="tr-muted">Exchange within 14 days with original bill.</div>
          <div className="tr-muted" style={{ marginTop: 4 }}>
            *** {paperWidth} Thermal Receipt ***
          </div>
        </div>
      </div>
    </div>
  );
};
