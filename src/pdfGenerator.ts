import jsPDF from 'jspdf';
import QRCode from 'qrcode';

export interface QRItem {
  code: string;
  pin?: string;
  product_name: string;
  batch_number: string;
  url: string;
}

export async function generatePrintReadyPDF(items: QRItem[], batchName: string) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // A4: 210mm x 297mm | 1" x 1" = 25.4mm x 25.4mm (7 columns x 10 rows = 70 per page)
  const cellSize = 25.4;
  const cols = 7;
  const rows = 10;
  const marginX = (210 - cols * cellSize) / 2;
  const marginY = (297 - rows * cellSize) / 2;

  for (let i = 0; i < items.length; i++) {
    if (i > 0 && i % (cols * rows) === 0) {
      doc.addPage();
    }

    const indexInPage = i % (cols * rows);
    const col = indexInPage % cols;
    const row = Math.floor(indexInPage / cols);

    const x = marginX + col * cellSize;
    const y = marginY + row * cellSize;

    // ဖြတ်မျဉ်း (Cut Border)
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.15);
    doc.rect(x, y, cellSize, cellSize);

    // QR Code ပုံ (16.5mm x 16.5mm)
    const qrDataUrl = await QRCode.toDataURL(items[i].url, {
      width: 220,
      margin: 0,
      errorCorrectionLevel: 'M',
    });
    const qrSize = 16.5;
    const qrX = x + (cellSize - qrSize) / 2;
    const qrY = y + 1.5;
    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

    // Code စာသား
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(30, 41, 59);
    doc.text(items[i].code, x + cellSize / 2, y + 20.5, { align: 'center' });

    // 4-Digit Scratch PIN စာသား
    if (items[i].pin) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(220, 38, 38);
      doc.text(`PIN: ${items[i].pin}`, x + cellSize / 2, y + 23.6, { align: 'center' });
    }
  }

  doc.save(`VeriTag_${batchName}_${items.length}pcs.pdf`);
}

export function generateCSV(items: QRItem[], batchName: string) {
  const headers = ['Code', 'PIN', 'Product_Name', 'Batch_Number', 'Verify_URL'];
  const rows = items.map((item) => [
    item.code,
    item.pin || '',
    `"${item.product_name.replace(/"/g, '""')}"`,
    `"${item.batch_number.replace(/"/g, '""')}"`,
    item.url,
  ]);

  const csvContent =
    'data:text/csv;charset=utf-8,' +
    [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `VeriTag_${batchName}_${items.length}pcs.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}