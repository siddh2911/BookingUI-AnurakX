import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Check } from 'lucide-react';

interface UpiQrProps {
  vpa: string;
  payeeName?: string;
  amount?: number;
  bookingId?: string | number;
  note?: string;
  size?: number;
  onMarkReceived?: () => void;
}

export function buildUpiUri({
  vpa,
  payeeName = 'Karuna Villa',
  amount,
  bookingId,
  note,
}: {
  vpa: string;
  payeeName?: string;
  amount?: number;
  bookingId?: string | number;
  note?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', vpa.trim());
  params.set('pn', (payeeName || 'Karuna Villa').trim());
  if (amount != null && Number.isFinite(amount) && amount > 0) {
    params.set('am', Number(amount).toFixed(2));
  }
  params.set('cu', 'INR');
  const txnNote = note || (bookingId != null ? `KV-${bookingId}` : 'Karuna Villa Stay');
  params.set('tn', txnNote);
  return `upi://pay?${params.toString()}`;
}

export const UpiQr: React.FC<UpiQrProps> = ({
  vpa,
  payeeName = 'Karuna Villa',
  amount,
  bookingId,
  note,
  size = 180,
  onMarkReceived,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const trimmedVpa = (vpa || '').trim();
  const upiUri = trimmedVpa
    ? buildUpiUri({ vpa: trimmedVpa, payeeName, amount, bookingId, note })
    : '';

  useEffect(() => {
    let active = true;
    if (!upiUri) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: size * 2,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri, size]);

  if (!trimmedVpa || !dataUrl) return null;

  const handleCopyVpa = () => {
    navigator.clipboard?.writeText(trimmedVpa).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex flex-col items-center gap-3 p-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/40">
      <div className="flex items-center justify-between w-full">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Scan UPI to Pay Balance
          </p>
          {amount != null && amount > 0 && (
            <p className="text-lg font-bold text-slate-900">
              ₹{Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </p>
          )}
        </div>
        {bookingId != null && (
          <span className="text-[11px] font-mono bg-white px-2.5 py-1 rounded-full border border-emerald-200 text-slate-600">
            KV-{bookingId}
          </span>
        )}
      </div>

      <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-sm">
        <img
          src={dataUrl}
          alt={`UPI QR code for ${payeeName}`}
          style={{ width: size, height: size }}
          className="block rounded-lg"
        />
      </div>

      <button
        type="button"
        onClick={handleCopyVpa}
        className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-600 bg-white px-3 py-1 rounded-full border border-slate-200 hover:border-slate-300"
        title="Copy UPI ID"
      >
        <span>{trimmedVpa}</span>
        {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
      </button>

      {onMarkReceived && (
        <button
          type="button"
          onClick={onMarkReceived}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
        >
          <CheckCircle2 size={15} />
          Mark Received (UPI Settlement)
        </button>
      )}
    </div>
  );
};

export default UpiQr;
