import { PDFDocument, rgb, type PDFFont } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import { scriptFont, sansFont, templateImage } from './assets.ts';
import { LOCATIONS, VOUCHERS, type VoucherOrder } from './catalog.ts';

const width = 768;
const height = 512;

function supported(text: string, font: PDFFont) {
  const available = new Set(font.getCharacterSet());
  return Array.from(text.replace(/\s+/gu, ' '), (letter) => available.has(letter.codePointAt(0)!) ? letter : '?').join('');
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = '';
      for (const letter of word) {
        if (font.widthOfTextAtSize(line + letter, size) > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += letter;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function voucherExpiry(issuedAt: string) {
  const dates = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Sofia',
  }).formatToParts(new Date(issuedAt));
  const readPart = (type: string) => Number(dates.find((part) => part.type === type)?.value);
  const target = new Date(Date.UTC(readPart('year'), readPart('month') - 1 + 6, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(lastDay, readPart('day')));
  return new Intl.DateTimeFormat('bg-BG', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
  }).format(target);
}

export async function makeVoucherPdf(order: VoucherOrder) {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.registerFontkit(fontkit);
  document.setTitle('Подаръчен ваучер ' + order.code);
  document.setAuthor('NP Massage Studio');
  const issueDate = order.paid_at ?? order.created_at;
  document.setCreationDate(new Date(issueDate));
  document.setModificationDate(new Date(issueDate));
  const [background, script, sans] = await Promise.all([
    document.embedJpg(templateImage),
    document.embedFont(scriptFont, { subset: true }),
    document.embedFont(sansFont),
  ]);
  const page = document.addPage([width, height]);
  page.drawImage(background, { x: 0, y: 0, width, height });
  const ink = rgb(0.13, 0.1, 0.08);
  const cream = rgb(1, 0.97, 0.9);

  function centered(text: string, font: PDFFont, size: number, maximum: number, x: number, top: number, color = ink) {
    const value = supported(text, font);
    const measured = font.widthOfTextAtSize(value, size);
    const fitted = measured > maximum ? size * maximum / measured : size;
    page.drawText(value, { x: x - font.widthOfTextAtSize(value, fitted) / 2, y: height - top, size: fitted, font, color });
  }

  centered(VOUCHERS[order.product].name.toLocaleUpperCase('bg'), sans, 28, 338, 468, 171);
  centered('×' + order.quantity, sans, 38, 63, 382, 270, cream);
  centered(order.sender, script, 34, 237, 167, 297);
  centered(order.recipient, script, 34, 237, 613, 297);
  centered(order.occasion || 'Подарък за теб', script, 31, 468, 384, 365);
  const message = supported(order.message, script);
  let size = 19;
  let lines = wrap(message, script, size, 546);
  while ((lines.length > 3 || (lines.length === 3 && size > 16)) && size > 5) {
    lines = wrap(message, script, --size, 546);
  }
  const lineHeight = size * .87;
  const firstLine = 398 - (lines.length - 1) * lineHeight / 2;
  lines.forEach((line, index) => centered(line, script, size, 546, 384, firstLine + index * lineHeight));
  const details = order.paid_at
    ? order.code + '   ·   Валиден до ' + voucherExpiry(order.paid_at) + '   ·   ' + LOCATIONS[order.location]
    : 'Предварителен преглед   ·   ' + order.code;
  centered(details, sans, 9.5, 550, 384, 477);
  return document.saveAsBase64({ useObjectStreams: false });
}
