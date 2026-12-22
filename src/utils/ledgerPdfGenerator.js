import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportLedgerPDF({
  ledger,
  companySettings,
  startDate = '',
  endDate = '',
  logoBase64 = null,
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;

  const companyName = companySettings?.company_name || 'Sree Vasavi Transport';
  const companyAddress =
    companySettings?.address ||
    '1, Sree Vasavi Arcade, Beside Income Tax Office, Near Old Bus Stand, Annamalai Nagar, Hosur, Tamil Nadu 635109';
  const gstin = companySettings?.gstin || '33GUPS2382N1ZF';
  const phone = companySettings?.phone || '9944121306';
  const email = companySettings?.email || 'sreevasavitransporthosur@gmail.com';

  // Top emerald band
  doc.setFillColor(12, 59, 49);
  doc.rect(margin, margin, pageWidth - margin * 2, 2.5, 'F');

  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', margin, margin + 5, 32, 17);
    } catch {
      // ignore if image fails
    }
  }

  doc.setTextColor(12, 59, 49);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(companyName.toUpperCase(), margin + (logoBase64 ? 36 : 0), margin + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const addrLines = doc.splitTextToSize(companyAddress, 98);
  doc.text(addrLines, margin + (logoBase64 ? 36 : 0), margin + 14.5);
  doc.text(`GSTIN: ${gstin}  |  Ph: ${phone}  |  ${email}`, margin + (logoBase64 ? 36 : 0), margin + 22);

  doc.setTextColor(184, 86, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('LEDGER STATEMENT', pageWidth - margin, margin + 10, { align: 'right' });
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - margin, margin + 15, { align: 'right' });
  doc.text(
    `Period: ${startDate || 'Beginning'} to ${endDate || 'Today'}`,
    pageWidth - margin,
    margin + 19.5,
    { align: 'right' }
  );

  // Client Details Box
  const clientTop = margin + 28;
  doc.setFillColor(244, 247, 246);
  doc.rect(margin, clientTop, pageWidth - margin * 2, 16, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, clientTop, pageWidth - margin * 2, 16, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(12, 59, 49);
  doc.text('ACCOUNT / COMPANY:', margin + 3, clientTop + 5.5);
  doc.setFontSize(10);
  doc.text(ledger.client?.name || 'All Companies (Consolidated)', margin + 3, clientTop + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  if (ledger.client?.gstin) {
    doc.text(`GSTIN: ${ledger.client.gstin}   |   State: ${ledger.client.state || '-'}`, margin + 3, clientTop + 14.3);
  }

  // Summary strip on right inside box
  const fmt = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Total Payable (Dr): ${fmt(ledger.totalDebit)}`, pageWidth - margin - 3, clientTop + 5.5, { align: 'right' });
  doc.setTextColor(21, 128, 61);
  doc.text(`Total Paid / Cr: ${fmt(ledger.totalCredit)}`, pageWidth - margin - 3, clientTop + 10, { align: 'right' });
  doc.setTextColor(ledger.closingBalance > 0 ? 185 : 21, ledger.closingBalance > 0 ? 28 : 128, ledger.closingBalance > 0 ? 28 : 61);
  doc.text(`Balance Due: ${fmt(ledger.closingBalance)}`, pageWidth - margin - 3, clientTop + 14.3, { align: 'right' });

  // Ledger Table
  const tableRows = ledger.rows.map((r, idx) => [
    idx + 1,
    r.date || '-',
    r.type,
    r.ref || '-',
    r.particulars || '-',
    r.debit > 0 ? r.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-',
    r.credit > 0 ? r.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-',
    r.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
  ]);

  autoTable(doc, {
    startY: clientTop + 20,
    margin: { left: margin, right: margin },
    head: [['#', 'Date', 'Type', 'Ref No.', 'Particulars', 'Debit (Rs.)', 'Credit (Rs.)', 'Balance (Rs.)']],
    body: tableRows.length > 0 ? tableRows : [['-', '-', '-', '-', 'No ledger entries for selected filter.', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [12, 59, 49],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 7,
      cellPadding: 2,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 18 },
      2: { cellWidth: 20 },
      3: { cellWidth: 24 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = doc.lastAutoTable?.finalY || clientTop + 40;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(12, 59, 49);
  doc.text(`Total Debit (Receivable): ${fmt(ledger.totalDebit)}`, margin, finalY + 8);
  doc.text(`Total Credit (Paid: ${fmt(ledger.totalPaidOnly)} | TDS: ${fmt(ledger.totalTdsOnly)} | Credit Bills: ${fmt(ledger.totalCreditNotesOnly)})`, margin, finalY + 13);
  doc.setFontSize(9.5);
  doc.setTextColor(ledger.closingBalance > 0 ? 185 : 21, ledger.closingBalance > 0 ? 28 : 128, ledger.closingBalance > 0 ? 28 : 61);
  doc.text(`Closing Balance Due: ${fmt(ledger.closingBalance)}`, margin, finalY + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${companyName}`, pageWidth - margin, finalY + 28, { align: 'right' });

  const safeClient = (ledger.client?.name || 'All_Companies').replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`Ledger_Statement_${safeClient}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
