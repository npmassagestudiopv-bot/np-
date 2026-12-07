import { PDFDocument, rgb, type PDFFont } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import { italicFont, sansFont, serifFont } from './assets.ts';
import { LOCATIONS, VOUCHERS, type VoucherOrder } from './catalog.ts';

const pointsPerMillimetre = 72 / 25.4;
const pageWidth = 200 * pointsPerMillimetre;
const pageHeight = 100 * pointsPerMillimetre;
const scale = pointsPerMillimetre / 4;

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
  const [serif, italic, sans] = await Promise.all([
    document.embedFont(serifFont, { subset: true }),
    document.embedFont(italicFont, { subset: true }),
    document.embedFont(sansFont),
  ]);
  const page = document.addPage([pageWidth, pageHeight]);
  const paper = rgb(.97, .95, .91);
  const green = rgb(.09, .17, .14);
  const cream = rgb(.99, .97, .91);
  const ink = rgb(.12, .17, .14);
  const muted = rgb(.28, .34, .29);
  const gold = rgb(.76, .64, .44);
  const pale = rgb(.87, .84, .75);
  const rule = (x1: number, x2: number, y: number, color = pale) =>
    page.drawLine({
      start: { x: x1 * scale, y: y * scale }, end: { x: x2 * scale, y: y * scale },
      thickness: .7 * scale, color,
    });
  const put = (text: string, font: PDFFont, size: number, x: number, y: number, color = ink) =>
    page.drawText(supported(text, font), { x: x * scale, y: y * scale, size: size * scale, font, color });
  function fitted(text: string, font: PDFFont, width: number, maxLines: number, fontSize: number) {
    const value = supported(text, font);
    let size = fontSize;
    let lines = wrap(value, font, size, width);
    while (lines.length > maxLines) {
      size -= .5;
      lines = wrap(value, font, size, width);
    }
    return { lines, size };
  }
  function block(text: string, font: PDFFont, width: number, maxLines: number, fontSize: number, x: number, y: number, color = ink) {
    const { lines, size } = fitted(text, font, width, maxLines, fontSize);
    lines.forEach((line, index) => put(line, font, size, x, y - index * size * 1.24, color));
  }

  page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: paper });
  const sidebar = 218;
  const frameInset = 16 * scale;
  page.drawRectangle({ x: 0, y: 0, width: sidebar * scale, height: pageHeight, color: green });
  page.drawRectangle({
    x: frameInset, y: frameInset, width: sidebar * scale - 2 * frameInset, height: pageHeight - 2 * frameInset,
    borderColor: gold, borderWidth: .7 * scale,
  });
  const sidebarTitle = (text: string, font: PDFFont, size: number, y: number, color = cream) =>
    put(text, font, size, (sidebar - font.widthOfTextAtSize(text, size)) / 2, y, color);
  sidebarTitle('NP', serif, 68, 261);
  rule(62, 156, 243, gold);
  sidebarTitle('MASSAGE STUDIO', sans, 12.5, 222);
  sidebarTitle('ПОДАРЪЧЕН ВАУЧЕР', sans, 10, 203, gold);
  rule(36, 182, 117, gold);
  put('ЗАПАЗВАНЕ НА ЧАС', sans, 10, 36, 97, gold);
  put('+359 988 926 120', sans, 14, 36, 77, cream);
  const locationLines = order.location === 'vt'
    ? ['Велико Търново', 'бул. „България“ 72']
    : order.location === 'pavlikeni'
      ? ['Павликени', 'ул. „Атанас Дончев“ 10']
      : ['В. Търново · бул. „България“ 72', 'Павликени · ул. „Атанас Дончев“ 10'];
  locationLines.forEach((line, i) => block(line, sans, 146, 1, 10, 36, 55 - i * 15, cream));

  const left = 248;
  const right = 768;
  const secondColumn = 520;
  const contentWidth = right - left;
  const product = VOUCHERS[order.product];
  put('ПОДАРЪК ЗА ПОЧИВКА', sans, 11, left, 362, muted);
  block(product.name, serif, contentWidth, 1, 39, left, 322);
  put(product.detail + '  ·  ' + order.quantity + ' бр.', sans, 12, left, 294, muted);
  rule(left, right, 277);

  const names = [
    { label: 'ПОДАРЯВА', value: order.sender, x: left },
    { label: 'ПОЛУЧАВА', value: order.recipient || 'Притежателят на ваучера', x: secondColumn },
  ];
  for (const name of names) {
    put(name.label, sans, 10, name.x, 258, muted);
    block(name.value, serif, 248, 2, 20, name.x, 240);
  }
  rule(left, right, 205);
  if (order.occasion) block(order.occasion, italic, contentWidth, 1, 24, left, 176);
  if (order.message) block(order.message, sans, contentWidth, 7, 12.5, left, order.occasion ? 154 : 178, muted);

  rule(left, right, 53);
  put('КОД НА ВАУЧЕРА', sans, 10, left, 37, muted);
  put(order.code, sans, 13, left, 19);
  put(order.paid_at ? 'ВАЛИДЕН ДО' : 'ПРЕДВАРИТЕЛЕН ПРЕГЛЕД', sans, 10, secondColumn, 37, muted);
  put(order.paid_at ? voucherExpiry(order.paid_at) : 'Издава се след плащане', sans, 13, secondColumn, 19);
  return document.saveAsBase64({ useObjectStreams: false });
}
