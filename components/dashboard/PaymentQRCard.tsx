import React, { useEffect, useState } from 'react';
import { Scan } from 'lucide-react';
import { getTvSettings } from '../../services/api';
import UpiQr from '../common/UpiQr';

export const PaymentQRCard: React.FC = () => {
    const [upiVpa, setUpiVpa] = useState<string>('');
    const [upiPayeeName, setUpiPayeeName] = useState<string>('Karuna Villa');
    const [quickAmount, setQuickAmount] = useState<string>('');

    useEffect(() => {
        let cancelled = false;
        getTvSettings()
            .then((cfg) => {
                if (!cancelled && cfg) {
                    setUpiVpa((cfg.upiVpa || '').trim());
                    setUpiPayeeName((cfg.upiPayeeName || 'Karuna Villa').trim());
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, []);

    const parsedAmount = parseFloat(quickAmount);
    const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined;

    return (
        <div className="bg-white/70 backdrop-blur-xl p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all group h-full">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <p className="text-slate-500 text-sm font-medium">Quick Payment</p>
                    <h3 className="text-2xl font-bold text-slate-900 mt-1">Scan to Pay</h3>
                </div>
                <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center text-blue-500 group-hover:scale-110 transition-transform">
                    <Scan size={20} />
                </div>
            </div>

            {upiVpa ? (
                <div className="space-y-3">
                    <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                            Optional Amount (₹)
                        </label>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="Enter amount or leave blank"
                            value={quickAmount}
                            onChange={(e) => setQuickAmount(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <UpiQr
                        vpa={upiVpa}
                        payeeName={upiPayeeName}
                        amount={validAmount}
                        size={190}
                    />
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center space-y-4">
                    <div className="p-3 bg-white border-2 border-dashed border-slate-200 rounded-xl group-hover:border-blue-500/30 transition-colors">
                        <img
                            src="/assets/upi-qr.jpg"
                            alt="UPI QR Code"
                            className="w-64 h-64 object-contain mix-blend-multiply"
                        />
                    </div>
                    <div className="text-center">
                        <p className="text-xs text-slate-500 bg-slate-50 px-3 py-1 rounded-full inline-block">
                            Set UPI VPA in Rooms → Room TVs settings for dynamic QR
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};
