// The upload-size cap limits compressed bytes; this separately limits how much
// ZIP content XLSX parsing is allowed to expand in browser memory.
export const MAX_SPREADSHEET_UNCOMPRESSED_BYTES = 64 * 1024 * 1024
export const MAX_SPREADSHEET_ARCHIVE_ENTRIES = 2000
export const SPREADSHEET_ARCHIVE_TOO_LARGE = 'SPREADSHEET_ARCHIVE_TOO_LARGE'
export const SPREADSHEET_ARCHIVE_TOO_COMPLEX = 'SPREADSHEET_ARCHIVE_TOO_COMPLEX'

const ZIP_CENTRAL_HEADER = 0x02014b50
const ZIP_END_OF_CENTRAL_DIRECTORY = 0x06054b50
const MAX_ZIP_COMMENT_BYTES = 0xffff

function isZip(data: ArrayBuffer): boolean {
  if (data.byteLength < 4) return false
  const bytes = new Uint8Array(data, 0, 4)
  return bytes[0] === 0x50 && bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
}

function findEndOfCentralDirectory(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 22 - MAX_ZIP_COMMENT_BYTES)
  for (let offset = view.byteLength - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) !== ZIP_END_OF_CENTRAL_DIRECTORY) continue
    const commentLength = view.getUint16(offset + 20, true)
    if (offset + 22 + commentLength === view.byteLength) return offset
  }
  return -1
}

/** Check ZIP central-directory metadata before XLSX expands or parses entries. */
export function validateSpreadsheetArchive(data: ArrayBuffer): void {
  if (!isZip(data)) return // CSV and legacy XLS are not ZIP containers.
  const view = new DataView(data)
  const endOffset = findEndOfCentralDirectory(view)
  if (endOffset < 0) throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)

  const diskNumber = view.getUint16(endOffset + 4, true)
  const centralDirectoryDisk = view.getUint16(endOffset + 6, true)
  const entriesOnDisk = view.getUint16(endOffset + 8, true)
  const entryCount = view.getUint16(endOffset + 10, true)
  const centralDirectorySize = view.getUint32(endOffset + 12, true)
  const centralDirectoryOffset = view.getUint32(endOffset + 16, true)
  if (diskNumber !== 0 || centralDirectoryDisk !== 0 || entriesOnDisk !== entryCount ||
      entryCount === 0xffff || centralDirectorySize === 0xffffffff || centralDirectoryOffset === 0xffffffff ||
      entryCount > MAX_SPREADSHEET_ARCHIVE_ENTRIES) {
    throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)
  }
  if (centralDirectoryOffset + centralDirectorySize > endOffset) {
    throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)
  }

  let offset = centralDirectoryOffset
  let expandedBytes = 0
  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > centralDirectoryOffset + centralDirectorySize ||
        view.getUint32(offset, true) !== ZIP_CENTRAL_HEADER) {
      throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)
    }
    const compressedSize = view.getUint32(offset + 20, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const recordLength = 46 + nameLength + extraLength + commentLength
    if (offset + recordLength > centralDirectoryOffset + centralDirectorySize) {
      throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)
    }
    // ZIP64 sizes require a separate 64-bit parser. Such sizes cannot be safe
    // within this app's compressed and expanded upload budgets, so reject them.
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      throw new Error(SPREADSHEET_ARCHIVE_TOO_LARGE)
    }
    expandedBytes += uncompressedSize
    if (expandedBytes > MAX_SPREADSHEET_UNCOMPRESSED_BYTES) {
      throw new Error(SPREADSHEET_ARCHIVE_TOO_LARGE)
    }
    offset += recordLength
  }
  if (offset !== centralDirectoryOffset + centralDirectorySize) {
    throw new Error(SPREADSHEET_ARCHIVE_TOO_COMPLEX)
  }
}
