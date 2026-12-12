export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDate(isoOrDate: string): string {
  if (!isoOrDate) return '';
  const parsed = new Date(isoOrDate.length === 10 ? `${isoOrDate}T12:00:00` : isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function createSampleCheckDataUri(side: 'front' | 'back', amountText: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = side === 'front' ? '#F5F7FA' : '#F8FAFC';
  ctx.fillRect(0, 0, 640, 300);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 612, 272);

  if (side === 'front') {
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('MERIDIAN DEMO PAYER LLC', 34, 48);
    ctx.fillStyle = '#475569';
    ctx.font = '13px sans-serif';
    ctx.fillText('SIMULATED CHECK #1088 · NOT A REAL NEGOTIABLE INSTRUMENT', 34, 70);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`$${amountText || '250.00'}`, 480, 128);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(468, 102, 136, 38);

    ctx.fillStyle = '#334155';
    ctx.font = '14px sans-serif';
    ctx.fillText('PAY TO THE ORDER OF:  Demo Customer (Simulated)', 34, 130);
    ctx.beginPath();
    ctx.moveTo(34, 142);
    ctx.lineTo(445, 142);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '14px monospace';
    ctx.fillText('|:000000000|:  000010889921  1088', 34, 255);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ENDORSE HERE (SIMULATED DEMO CHECK BACK)', 34, 56);
    ctx.strokeStyle = '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(34, 96);
    ctx.lineTo(420, 96);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.font = 'italic 18px serif';
    ctx.fillText('For Mobile Deposit Only — Meridian Crest Bank Demo', 38, 88);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px sans-serif';
    ctx.fillText('Simulated endorsement preview for demonstration testing only.', 34, 250);
  }

  return canvas.toDataURL('image/png');
}
