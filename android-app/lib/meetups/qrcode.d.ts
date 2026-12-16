// Just the part of the qrcode package the door screen uses (its @types pull in Node's types).
declare module 'qrcode' {
  interface QRCodeModel {
    modules: { size: number; data: Uint8Array | boolean[] }
  }
  const QRCode: { create(text: string, opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): QRCodeModel }
  export default QRCode
}

declare module 'bs58' {
  const bs58: { encode(bytes: Uint8Array): string; decode(text: string): Uint8Array }
  export default bs58
}
