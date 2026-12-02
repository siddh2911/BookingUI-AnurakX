import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { Booking, Payment, Room } from '../types';
import { MonthlyPnlReport } from './financeApi';
import { GuestRegisterEntry } from './complianceApi';
import { API_BASE_URL } from '../constants/api';
import { getTvSettings } from './api';

export const generateOwnerStatementPdf = (pnl: MonthlyPnlReport) => {
    const doc = new jsPDF();
    const primary: [number, number, number] = [15, 23, 42];
    const secondary: [number, number, number] = [71, 85, 105];
    const accent: [number, number, number] = [79, 70, 229];
    const fmt = (n: number) => `INR ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    doc.text((pnl.hotelName || 'KARUNA VILLA').toUpperCase(), 14, 22);

    doc.setFontSize(11);
    doc.setTextColor(...accent);
    doc.text(`MONTHLY OWNER STATEMENT & P&L — ${pnl.month}`, 14, 29);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...secondary);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 196, 22, { align: 'right' });

    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.line(14, 34, 196, 34);

    // 1. Executive Summary Table
    autoTable(doc, {
        startY: 40,
        head: [['Metric', 'Amount']],
        body: [
            ['Cash Collected (Payments - Refunds)', fmt(pnl.collectedTotal)],
            ['Accrued Revenue (Prorated Room Nights)', fmt(pnl.accruedTotal)],
            ['Total Operating Expenses', fmt(pnl.expensesTotal)],
            ['Estimated OTA Commissions (Reference)', fmt(pnl.estimatedOtaCommissionTotal)],
            ['Net Cash Flow (Collected - Expenses)', fmt(pnl.netCash)],
            ['Net Operating Income (Accrued - Expenses)', fmt(pnl.netAccrual)],
            ['Outstanding Receivables (Checked-Out Unpaid)', fmt(pnl.outstandingReceivables)],
        ],
        theme: 'grid',
        headStyles: { fillColor: primary, textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 9.5, cellPadding: 3 },
        columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });

    const afterSummaryY = (doc as any).lastAutoTable.finalY + 8;

    // 2. Cash Collected by Method & Revenue by Channel
    const cashRows = Object.entries(pnl.cashByMethod || {}).map(([m, v]) => [m, fmt(v)]);
    const channelRows = Object.entries(pnl.revenueByChannel || {}).map(([ch, v]) => {
        const estComm = pnl.estimatedCommissionByChannel?.[ch] || 0;
        return [ch, fmt(v), estComm > 0 ? fmt(estComm) : '-'];
    });

    if (cashRows.length > 0) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...primary);
        doc.text('Cash Collected by Payment Method', 14, afterSummaryY);
        autoTable(doc, {
            startY: afterSummaryY + 3,
            head: [['Payment Method', 'Net Cash']],
            body: cashRows,
            theme: 'striped',
            headStyles: { fillColor: secondary },
            styles: { fontSize: 9 },
            columnStyles: { 1: { halign: 'right' } },
        });
    }

    const afterCashY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : afterSummaryY;
    if (channelRows.length > 0) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...primary);
        doc.text('Accrued Revenue & Estimated Commission by Channel', 14, afterCashY);
        autoTable(doc, {
            startY: afterCashY + 3,
            head: [['Channel', 'Accrued Revenue', 'Est. OTA Commission']],
            body: channelRows,
            theme: 'striped',
            headStyles: { fillColor: secondary },
            styles: { fontSize: 9 },
            columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
        });
    }

    const afterChannelY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : afterCashY;
    const expenseRows = (pnl.expenses || []).map((e) => [
        e.date,
        e.category,
        e.roomNumber ? `Room ${e.roomNumber}` : 'Property',
        e.method || 'Cash',
        e.notes || '-',
        fmt(e.amount),
    ]);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    doc.text('Itemized Operating Expenses', 14, afterChannelY);
    autoTable(doc, {
        startY: afterChannelY + 3,
        head: [['Date', 'Category', 'Scope', 'Method', 'Notes', 'Amount']],
        body: expenseRows.length > 0 ? expenseRows : [['-', 'No expenses recorded this month', '-', '-', '-', fmt(0)]],
        theme: 'striped',
        headStyles: { fillColor: primary },
        styles: { fontSize: 8.5 },
        columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
    });

    doc.save(`Karuna-Villa-Owner-Statement-${pnl.month}.pdf`);
};

export interface FolioChargeLine {
    id?: number;
    category?: string;
    description: string;
    amount: number;
    createdAt?: string;
}

export const generateInvoice = async (
    booking: Booking,
    room?: Room,
    passedPayments?: Payment[],
    passedCharges?: FolioChargeLine[]
) => {
    const doc = new jsPDF();

    // Fetch authoritative folio from backend when available (single source of truth)
    let serverFolio: any = null;
    try {
        const res = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(booking.id)}/folio`, {
            credentials: 'include',
            cache: 'no-store',
        });
        if (res.ok) {
            serverFolio = await res.json();
        }
    } catch {
        // Offline / fallback to passed booking + payments + charges
    }

    // Pull property branding & UPI config from folio or TvScreenSettings
    let propName = serverFolio?.property?.name || '';
    let propTagline = serverFolio?.property?.tagline || '';
    let propPhone = serverFolio?.property?.contactNumber || '+91 8953320940';
    let propEmail = serverFolio?.property?.email || 'karunavillastay@gmail.com';
    let upiVpa = serverFolio?.property?.upiVpa || '';
    let upiPayeeName = serverFolio?.property?.upiPayeeName || '';

    if (!propName || !upiVpa) {
        try {
            const tvCfg = await getTvSettings();
            if (!propName && tvCfg?.propertyNameOverride) propName = tvCfg.propertyNameOverride.trim();
            if (!propTagline && tvCfg?.tagline) propTagline = tvCfg.tagline.trim();
            if (!upiVpa && tvCfg?.upiVpa) upiVpa = tvCfg.upiVpa.trim();
            if (!upiPayeeName && tvCfg?.upiPayeeName) upiPayeeName = tvCfg.upiPayeeName.trim();
        } catch {
            // Keep defaults
        }
    }
    if (!propName) propName = 'KARUNA VILLA';
    if (!propTagline) propTagline = 'PREMIUM STAY & RETREAT';
    if (!upiPayeeName) upiPayeeName = propName;

    // --- Design Tokens (Midnight Slate Theme) ---
    const primaryColor: [number, number, number] = [15, 23, 42];
    const secondaryColor: [number, number, number] = [71, 85, 105];
    const accentColor: [number, number, number] = [79, 70, 229];
    const successColor: [number, number, number] = [5, 150, 105];
    const errorColor: [number, number, number] = [220, 38, 38];
    const lightFill: [number, number, number] = [248, 250, 252];
    const fmt = (n: number) => `INR ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

    // --- Data Pre-processing (Ledger-Accurate) ---
    const checkIn = new Date(serverFolio?.checkInDate || booking.checkInDate);
    const checkOut = new Date(serverFolio?.checkOutDate || booking.checkOutDate);
    const nights = serverFolio?.nights || Math.max(1, Math.round((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)));

    const paymentsList: Payment[] = Array.isArray(serverFolio?.payments)
        ? serverFolio.payments
        : (passedPayments || booking.payments || []);

    const chargesList: FolioChargeLine[] = Array.isArray(serverFolio?.charges)
        ? serverFolio.charges
        : (passedCharges || booking.additionalCharges || []);

    const computeNetPaidFromLedger = (list: Payment[]) =>
        Math.max(
            0,
            list.reduce((sum, p) => {
                const isRefund = String(p.type || '').toLowerCase() === 'refund';
                return sum + (isRefund ? -Number(p.amount || 0) : Number(p.amount || 0));
            }, 0)
        );

    const amount = serverFolio?.totalAmount != null
        ? Number(serverFolio.totalAmount)
        : (booking.totalAmount || (booking.sources?.reduce((sum, s) => sum + (s.amount || 0), 0)) || 0);

    const paid = serverFolio?.netPaid != null
        ? Number(serverFolio.netPaid)
        : (paymentsList.length > 0 ? computeNetPaidFromLedger(paymentsList) : (booking.totalPaid || 0));

    const balance = serverFolio?.balance != null
        ? Number(serverFolio.balance)
        : Math.max(0, amount - paid);

    const roomLabel = serverFolio?.roomNumber
        ? `Room ${serverFolio.roomNumber}`
        : (room ? `Room ${room.number}` : `Room ${booking.roomId}`);

    // --- 1. Header (Letterhead Mode) ---
    doc.setFontSize(26);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(propName.toUpperCase(), 14, 26);

    doc.setFontSize(9.5);
    doc.setTextColor(...accentColor);
    doc.setFont('helvetica', 'bold');
    doc.text(propTagline.toUpperCase(), 14, 33);

    doc.setFontSize(9);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(`${propName.toUpperCase()} VARANASI`, 196, 18, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    const contactLines = [
        'VDA Colony, Phase-1, Badalalpur',
        'Varanasi, Uttar Pradesh 221002',
        propEmail,
        propPhone,
    ];
    contactLines.forEach((line, i) => {
        doc.text(line, 196, 23 + (i * 4.5), { align: 'right' });
    });

    // --- 2. Folio Title + Status Stamp ---
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.4);
    doc.line(14, 44, 196, 44);

    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primaryColor);
    doc.text('GUEST FOLIO & TAX INVOICE', 14, 54);

    // PAID / BALANCE DUE Stamp Badge
    const stampColor = balance > 0 ? errorColor : successColor;
    const stampText = balance > 0 ? 'BALANCE DUE' : 'PAID IN FULL';
    doc.setDrawColor(...stampColor);
    doc.setLineWidth(0.6);
    doc.roundedRect(96, 47.5, 36, 9, 2, 2, 'S');
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...stampColor);
    doc.text(stampText, 114, 53.3, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...secondaryColor);
    doc.text(`FOLIO NO: #INV-${String(booking.id).substring(0, 8).toUpperCase()}`, 196, 51, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(`ISSUED: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`, 196, 56, { align: 'right' });

    doc.setLineWidth(0.1);
    doc.setDrawColor(203, 213, 225);
    doc.line(14, 61, 196, 61);

    // --- 3. Guest & Stay Info Cards ---
    const cardsStartY = 66;
    const cardH = 38;
    doc.setFillColor(...lightFill);
    doc.roundedRect(14, cardsStartY, 95, cardH, 4, 4, 'F');
    doc.roundedRect(114, cardsStartY, 82, cardH, 4, 4, 'F');

    doc.setTextColor(...secondaryColor);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('BILLED TO', 20, cardsStartY + 7);
    doc.setTextColor(...primaryColor);
    doc.setFontSize(11.5);
    doc.text((serverFolio?.guestName || booking.guestName || 'Guest').toUpperCase(), 20, cardsStartY + 15);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...secondaryColor);
    const gPhone = serverFolio?.guestPhone || booking.guestPhone;
    const gEmail = serverFolio?.guestEmail || booking.guestEmail;
    if (gPhone) doc.text(`Phone: ${gPhone}`, 20, cardsStartY + 23);
    doc.text(`Email: ${gEmail || 'Not Provided'}`, 20, cardsStartY + 29);

    doc.setTextColor(...secondaryColor);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('STAY INFORMATION', 120, cardsStartY + 7);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text('Check-In:', 120, cardsStartY + 15);
    doc.text('Check-Out:', 120, cardsStartY + 21);
    doc.text('Duration:', 120, cardsStartY + 27);
    doc.text('Room:', 120, cardsStartY + 33);

    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(checkIn.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }), 150, cardsStartY + 15);
    doc.text(checkOut.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }), 150, cardsStartY + 21);
    doc.text(`${nights} Night${nights > 1 ? 's' : ''}`, 150, cardsStartY + 27);
    doc.text(roomLabel, 150, cardsStartY + 33);

    // --- 4. Stay Segments Table ---
    const segmentRows: string[][] = [];
    if (Array.isArray(serverFolio?.staySegments) && serverFolio.staySegments.length > 0) {
        serverFolio.staySegments.forEach((seg: any) => {
            const dates = seg.startDate && seg.endDate ? `${seg.startDate} to ${seg.endDate}` : `${nights} Nights`;
            segmentRows.push([
                `Accommodation (${seg.source || 'Direct'})`,
                dates,
                `${seg.nights}N`,
                fmt(Number(seg.ratePerNight || 0)),
                fmt(Number(seg.amount || 0)),
            ]);
        });
    } else if (booking.sources && booking.sources.length > 0) {
        booking.sources.forEach((s) => {
            const sStart = s.startDate || booking.checkInDate;
            const sEnd = s.endDate || booking.checkOutDate;
            const sNights = Math.max(1, Math.round((new Date(sEnd).getTime() - new Date(sStart).getTime()) / (1000 * 60 * 60 * 24)));
            const segAmt = Number(s.amount || 0);
            segmentRows.push([
                `Accommodation (${s.source || 'Direct'})`,
                `${sStart} to ${sEnd}`,
                `${sNights}N`,
                fmt(segAmt / sNights),
                fmt(segAmt),
            ]);
        });
    } else {
        const extrasSum = chargesList.reduce((s, c) => s + Number(c.amount || 0), 0);
        const roomAmt = Math.max(0, amount - extrasSum);
        segmentRows.push([
            'Accommodation Charges',
            `${booking.checkInDate} to ${booking.checkOutDate}`,
            `${nights}N`,
            fmt(roomAmt / nights),
            fmt(roomAmt),
        ]);
    }

    autoTable(doc, {
        startY: cardsStartY + cardH + 7,
        theme: 'striped',
        head: [['STAY SEGMENT', 'DATES', 'NIGHTS', 'RATE/NIGHT', 'AMOUNT']],
        body: segmentRows,
        headStyles: { fillColor: primaryColor, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, cellPadding: 4 },
        bodyStyles: { textColor: [51, 65, 85], fontSize: 9, cellPadding: 4 },
        columnStyles: {
            2: { halign: 'center' },
            3: { halign: 'right' },
            4: { halign: 'right', fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14 },
    });

    let cursorY = (doc as any).lastAutoTable.finalY + 6;

    // --- 5. Extras & In-Room Dining Table (when present) ---
    if (chargesList.length > 0) {
        autoTable(doc, {
            startY: cursorY,
            theme: 'striped',
            head: [['EXTRA / CATEGORY', 'DESCRIPTION', 'AMOUNT']],
            body: chargesList.map((c) => [
                c.category || 'Extra',
                c.description || '-',
                fmt(Number(c.amount || 0)),
            ]),
            headStyles: { fillColor: secondaryColor, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5, cellPadding: 3.5 },
            bodyStyles: { textColor: [51, 65, 85], fontSize: 8.5, cellPadding: 3.5 },
            columnStyles: { 2: { halign: 'right', fontStyle: 'bold' } },
            margin: { left: 14, right: 14 },
        });
        cursorY = (doc as any).lastAutoTable.finalY + 6;
    }

    // --- 6. Payment History Ledger Table (Refunds shown negative) ---
    const paymentRows = paymentsList.map((p) => {
        const isRefund = String(p.type || '').toLowerCase() === 'refund';
        const dt = p.date ? new Date(p.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
        const signed = `${isRefund ? '-' : '+'}${fmt(Number(p.amount || 0))}`;
        return [dt, p.method || 'Cash', String(p.type || 'Payment').toUpperCase(), p.notes || '-', signed];
    });

    autoTable(doc, {
        startY: cursorY,
        theme: 'striped',
        head: [['PAYMENT DATE', 'METHOD', 'TYPE', 'NOTES', 'AMOUNT']],
        body: paymentRows.length > 0 ? paymentRows : [['-', 'No payments recorded yet', '-', '-', fmt(0)]],
        headStyles: { fillColor: lightFill, textColor: primaryColor, fontStyle: 'bold', fontSize: 8.5, cellPadding: 3.5 },
        bodyStyles: { textColor: [51, 65, 85], fontSize: 8.5, cellPadding: 3.5 },
        columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
        didParseCell: (hookData) => {
            if (hookData.section === 'body' && hookData.column.index === 4) {
                const text = String(hookData.cell.raw || '');
                if (text.startsWith('-')) {
                    hookData.cell.styles.textColor = errorColor;
                } else if (text.startsWith('+')) {
                    hookData.cell.styles.textColor = successColor;
                }
            }
        },
        margin: { left: 14, right: 14 },
    });

    cursorY = (doc as any).lastAutoTable.finalY + 8;

    // Ensure enough room for Summary + QR block
    if (cursorY > 225) {
        doc.addPage();
        cursorY = 20;
    }

    // --- 7. Financial Summary + Dynamic UPI QR ---
    const summaryStartY = cursorY;
    const qrWidth = 36;
    const qrX = 14;

    if (upiVpa) {
        try {
            const upiUrl = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(upiPayeeName)}${balance > 0 ? '&am=' + balance.toFixed(2) : ''}&cu=INR&tn=${encodeURIComponent(`KV-${booking.id}`)}`;
            const qrDataUrl = await QRCode.toDataURL(upiUrl, {
                width: 200,
                margin: 0,
                color: { dark: '#0f172a', light: '#ffffff' },
            });

            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.5);
            doc.roundedRect(qrX, summaryStartY, qrWidth + 16, qrWidth + 20, 4, 4, 'FD');
            doc.addImage(qrDataUrl, 'PNG', qrX + 8, summaryStartY + 6, qrWidth, qrWidth);

            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...(balance > 0 ? primaryColor : successColor));
            doc.text(balance > 0 ? 'SCAN TO PAY BALANCE' : 'VERIFIED & PAID', qrX + (qrWidth + 16) / 2, summaryStartY + qrWidth + 12, { align: 'center' });
            doc.setFontSize(6.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(...secondaryColor);
            doc.text(upiVpa, qrX + (qrWidth + 16) / 2, summaryStartY + qrWidth + 16.5, { align: 'center' });
        } catch (e) {
            console.error('QR Code generation failed', e);
        }
    }

    const boxWidth = 104;
    const boxX = 196 - boxWidth;
    doc.setFillColor(...lightFill);
    doc.roundedRect(boxX, summaryStartY, boxWidth, 44, 4, 4, 'F');

    const labelX = boxX + 8;
    const valueX = boxX + boxWidth - 8;
    let lineY = summaryStartY + 11;

    doc.setFontSize(9.5);
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Grand Total', labelX, lineY);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text(fmt(amount), valueX, lineY, { align: 'right' });

    lineY += 9;
    doc.setTextColor(...secondaryColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Net Paid (Ledger)', labelX, lineY);
    doc.setTextColor(...successColor);
    doc.setFont('helvetica', 'bold');
    doc.text(fmt(paid), valueX, lineY, { align: 'right' });

    lineY += 8;
    doc.setDrawColor(...secondaryColor);
    doc.setLineWidth(0.2);
    doc.line(boxX + 8, lineY - 3, boxX + boxWidth - 8, lineY - 3);

    lineY += 5;
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    if (balance > 0) {
        doc.setTextColor(...errorColor);
        doc.text('Balance Due', labelX, lineY);
        doc.text(fmt(balance), valueX, lineY, { align: 'right' });
    } else {
        doc.setTextColor(...successColor);
        doc.text('PAID', labelX, lineY);
        doc.text('INR 0', valueX, lineY, { align: 'right' });
    }

    // --- 8. Footer ---
    const pageHeight = doc.internal.pageSize.height;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 18, 196, pageHeight - 18);

    doc.setFontSize(8.5);
    doc.setTextColor(...accentColor);
    doc.setFont('helvetica', 'italic');
    doc.text(`Thank you for choosing ${propName}. We hope to welcome you again!`, 105, pageHeight - 10, { align: 'center' });

    const safeGuestName = (serverFolio?.guestName || booking.guestName || 'Guest').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 15);
    doc.save(`${propName.replace(/\s+/g, '')}_Folio_${safeGuestName}_${String(booking.id).substring(0, 6)}.pdf`);
};

export const generateGuestRegisterPdf = (
    entries: GuestRegisterEntry[],
    fromDate: string,
    toDate: string,
    propertyName = 'Karuna Villa, Varanasi'
) => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const primary: [number, number, number] = [15, 23, 42];
    const secondary: [number, number, number] = [71, 85, 105];

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primary);
    doc.text(`${propertyName.toUpperCase()} — POLICE GUEST REGISTER & FORM C LOG`, 14, 16);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...secondary);
    doc.text(`Period: ${fromDate} to ${toDate}  |  Total Adults Registered: ${entries.length}`, 14, 22);
    doc.text(`Printed: ${new Date().toLocaleString('en-IN')}`, 283, 16, { align: 'right' });

    const body = entries.map((e, i) => [
        String(i + 1),
        e.roomNumber || '-',
        `${e.checkInDate || '-'}\n${e.checkOutDate || '-'}`,
        e.fullName || '-',
        e.mobileNumber || '-',
        e.nationality || 'India',
        e.idType || '-',
        e.foreignGuest && e.passportNo ? e.passportNo : (e.idNumberMasked || '-'),
        e.foreignGuest ? `${e.visaNo || '-'} (${e.visaType || '-'})` : '-',
        `${e.arrivedFrom || '-'} -> ${e.nextDestination || '-'}`,
        e.purpose || '-',
        e.foreignGuest ? (e.formCReference || (e.formCSubmittedAt ? 'Submitted' : 'PENDING')) : 'N/A',
    ]);

    autoTable(doc, {
        startY: 27,
        head: [[
            '#', 'Room', 'In / Out', 'Guest Name', 'Mobile', 'Nationality',
            'ID Type', 'Masked ID / Passport', 'Visa', 'From -> Next', 'Purpose', 'Form C'
        ]],
        body,
        theme: 'grid',
        headStyles: { fillColor: primary, textColor: [255, 255, 255], fontSize: 7.5, fontStyle: 'bold' },
        styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak' },
        margin: { left: 10, right: 10 },
    });

    doc.save(`KarunaVilla_GuestRegister_${fromDate}_to_${toDate}.pdf`);
};
