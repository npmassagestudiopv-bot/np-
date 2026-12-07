import { PDFDocument, rgb, type PDFFont } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';
import { italicFont, sansFont, serifFont } from './assets.ts';
import { LOCATIONS, VOUCHERS, type VoucherOrder } from './catalog.ts';

const pointsPerMillimetre = 72 / 25.4;
const pageWidth = 210 * pointsPerMillimetre;
const pageHeight = 148 * pointsPerMillimetre;
const designWidth = 780;
const designHeight = 520;
const scale = pageWidth / designWidth;
const verticalInset = (pageHeight - designHeight * scale) / 2;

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
  const yOnPage = (y: number) => verticalInset + y * scale;
  const rule = (x1: number, x2: number, y: number, color = pale) =>
    page.drawLine({
      start: { x: x1 * scale, y: yOnPage(y) }, end: { x: x2 * scale, y: yOnPage(y) },
      thickness: .7 * scale, color,
    });
  const put = (text: string, font: PDFFont, size: number, x: number, y: number, color = ink) =>
    page.drawText(supported(text, font), { x: x * scale, y: yOnPage(y), size: size * scale, font, color });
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
  page.drawRectangle({ x: 0, y: 0, width: 235 * scale, height: pageHeight, color: green });
  const frameInset = 19 * scale;
  page.drawRectangle({
    x: frameInset, y: frameInset, width: 197 * scale, height: pageHeight - 2 * frameInset,
    borderColor: gold, borderWidth: .7 * scale,
  });
  const mark = 'NP';
  put(mark, serif, 74, (235 - serif.widthOfTextAtSize(mark, 74)) / 2, 344, cream);
  rule(68, 167, 324, gold);
  put('MASSAGE STUDIO', sans, 12, 63, 299, cream);
  put('ПОДАРЪЧЕН ВАУЧЕР', sans, 9.5, 65, 279, gold);
  rule(47, 188, 143, gold);
  put('ЗАПАЗВАНЕ НА ЧАС', sans, 9.5, 47, 122, gold);
  put('+359 988 926 120', sans, 13, 47, 100, cream);
  const locationLines = order.location === 'vt'
    ? ['Велико Търново', 'бул. „България“ 72']
    : order.location === 'pavlikeni'
      ? ['Павликени', 'ул. „Атанас Дончев“ 10']
      : ['В. Търново · бул. „България“ 72', 'Павликени · ул. „Атанас Дончев“ 10'];
  locationLines.forEach((line, i) => block(line, sans, 142, 1, 10, 47, 73 - i * 14, cream));

  const left = 271;
  const right = 744;
  const product = VOUCHERS[order.product];
  put('ПОДАРЪК ЗА ПОЧИВКА', sans, 10, left, 468, muted);
  block(product.name, serif, 472, 1, 38, left, 414);
  put(product.detail + '  ·  ' + order.quantity + ' бр.', sans, 11, left, 386, muted);
  rule(left, right, 366);

  const names = [
    { label: 'ПОДАРЯВА', value: order.sender, x: left },
    { label: 'ПОЛУЧАВА', value: order.recipient || 'Притежателят на ваучера', x: 516 },
  ];
  for (const name of names) {
    put(name.label, sans, 9.5, name.x, 342, muted);
    block(name.value, serif, 218, 2, 20, name.x, 316);
  }
  rule(left, right, 275);
  if (order.occasion) block(order.occasion, italic, 470, 1, 24, left, 239);
  if (order.message) block(order.message, sans, 467, 7, 13, left, order.occasion ? 210 : 233, muted);

  rule(left, right, 90);
  put('КОД НА ВАУЧЕРА', sans, 9.5, left, 67, muted);
  put(order.code, sans, 13, left, 45);
  put(order.paid_at ? 'ВАЛИДЕН ДО' : 'ПРЕДВАРИТЕЛЕН ПРЕГЛЕД', sans, 9.5, 516, 67, muted);
  put(order.paid_at ? voucherExpiry(order.paid_at) : 'Издава се след плащане', sans, 13, 516, 45);
  return document.saveAsBase64({ useObjectStreams: false });
}
