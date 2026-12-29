import qrcode from 'qrcode-generator';

/** An SVG QR code that opens the join page for a room. */
export function joinQr(origin, code) {
  const qr = qrcode(0, 'M');
  qr.addData(`${origin}/?room=${code}`);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 16, scalable: true });
}
