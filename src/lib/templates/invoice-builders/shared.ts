import ExcelJS from 'exceljs'
import { INVOICE_TEMPLATE_LUMP_SUM_BASE64 } from '@/lib/templates/invoice_template_base64'

let cachedLogoBuffer: Buffer | null | undefined = undefined

export const round2 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100

/**
 * Extracts and caches the company logo PNG from the bundled lump-sum invoice template,
 * then places it in the top-left corner of the worksheet. Failures never break export.
 */
export async function addCompanyLogo(
  workbook: ExcelJS.Workbook,
  worksheet: ExcelJS.Worksheet
): Promise<void> {
  try {
    if (cachedLogoBuffer === undefined) {
      const tmpWb = new ExcelJS.Workbook()
      const templateBuffer = Buffer.from(INVOICE_TEMPLATE_LUMP_SUM_BASE64, 'base64')
      await tmpWb.xlsx.load(templateBuffer as unknown as ArrayBuffer)
      const media = (
        tmpWb.model as unknown as {
          media?: Array<{ buffer?: Buffer; extension?: string }>
        }
      ).media
      cachedLogoBuffer = media?.[0]?.buffer ?? null
    }
    if (!cachedLogoBuffer) return
    const imageId = workbook.addImage({
      buffer: cachedLogoBuffer as unknown as ExcelJS.Buffer,
      extension: 'png',
    })
    worksheet.addImage(imageId, {
      tl: { col: 0.1, row: 0.1 },
      ext: { width: 92, height: 48 },
    })
  } catch {
    // Logo insertion is decorative; never break invoice export if it fails
  }
}

export const THIN_BORDER_SIDE: Partial<ExcelJS.Border> = { style: 'thin' }

export const THIN_BOX_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BORDER_SIDE,
  left: THIN_BORDER_SIDE,
  bottom: THIN_BORDER_SIDE,
  right: THIN_BORDER_SIDE,
}

export const HEADER_GRAY_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEFEFEF' },
}

export const asString = (value: unknown): string =>
  typeof value === 'string' ? value : value == null ? '' : String(value)

export const asNum = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export const asDateInput = (value: unknown): string | number | Date | null => {
  if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
    return value
  }
  return null
}

/**
 * Formats a date input into YYYY-MM-DD (Bangkok local date fallback when given a Date/ISO timestamp).
 */
export const formatIsoDate = (raw: unknown): string => {
  if (!raw) return '-'
  if (typeof raw === 'string') {
    const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/)
    if (match) return match[1]
  }
  const d = asDateInput(raw)
  if (!d) return '-'
  const dateObj = new Date(d)
  if (Number.isNaN(dateObj.getTime())) return '-'
  return dateObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
}

/**
 * Formats a date input into Buddhist Era d/M/yyyy using th-TH locale.
 */
export const formatThaiDate = (raw: unknown): string => {
  const d = asDateInput(raw)
  if (!d) return '-'
  const dateObj = new Date(d)
  if (Number.isNaN(dateObj.getTime())) return '-'
  return dateObj.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' })
}

export const colLetter = (colIndex: number): string => {
  let col = ''
  let n = colIndex
  while (n > 0) {
    const rem = (n - 1) % 26
    col = String.fromCharCode(65 + rem) + col
    n = Math.floor((n - 1) / 26)
  }
  return col
}

export const visibleLength = (text: string): number => text.replace(/\p{M}/gu, '').length

export const estimateWrappedLines = (text: string, colWidth: number): number => {
  if (!text) return 1
  const perLine = Math.max(8, Math.floor(colWidth * 1.15))
  return text
    .split(/\r?\n/)
    .reduce((acc, part) => acc + Math.max(1, Math.ceil(visibleLength(part) / perLine)), 0)
}

export interface ExtraCostItem {
  type: string
  chargeCust: number
}

export function parseExtraCosts(job: Record<string, unknown>): ExtraCostItem[] {
  let raw = job.extra_costs_json
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      const obj = (item && typeof item === 'object' ? item : {}) as {
        type?: unknown
        charge_cust?: unknown
      }
      return {
        type: asString(obj.type).trim(),
        chargeCust: asNum(obj.charge_cust),
      }
    })
    .filter((item) => item.chargeCust > 0)
}

export function splitSoNumbers(raw: unknown): string[] {
  const trimmed = asString(raw).trim()
  if (!trimmed) return []
  return trimmed
    .split(/(?:[,;\r\n]+|\s+\/\s+)/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function parseDestinationItems(
  job: Record<string, unknown>
): Array<{ name: string; soNo: string }> {
  let v: unknown = job.original_destinations_json
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      v = null
    }
  }
  if (Array.isArray(v)) {
    const items = v
      .map((d) => {
        const obj = (d && typeof d === 'object' ? d : {}) as {
          name?: unknown
          destination?: unknown
          so_no?: unknown
        }
        return {
          name: asString(obj.name ?? obj.destination).trim(),
          soNo: obj.so_no ? asString(obj.so_no).trim() : '',
        }
      })
      .filter((item) => item.name.length > 0)
    if (items.length > 0) return items
  }
  if (job.Dest_Location) {
    return asString(job.Dest_Location)
      .split('→')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ name, soNo: '' }))
  }
  return []
}

export function expandJobRowSpecs(
  job: Record<string, unknown>
): Array<{ name: string; soNo: string }> {
  const drops = parseDestinationItems(job)
  const baseDrops =
    drops.length > 0 ? drops : [{ name: asString(job.Dest_Location).trim(), soNo: '' }]

  const anyDropHasSo = baseDrops.some((d) => Boolean(d.soNo))
  const refSos = splitSoNumbers(job.Ref_No)
  const specs: Array<{ name: string; soNo: string }> = []

  baseDrops.forEach((drop, idx) => {
    let soList: string[]
    if (drop.soNo) {
      soList = splitSoNumbers(drop.soNo)
    } else if (!anyDropHasSo && refSos.length > 0) {
      if (refSos.length === baseDrops.length) {
        soList = [refSos[idx]]
      } else if (idx === 0) {
        soList = refSos
      } else {
        soList = ['']
      }
    } else {
      soList = ['']
    }

    if (soList.length === 0) {
      specs.push({ name: drop.name, soNo: '' })
    } else {
      for (const soNo of soList) {
        specs.push({ name: drop.name, soNo })
      }
    }
  })

  return specs
}

export function resolveCustomerMeta(
  finalDoc: Record<string, unknown>,
  customer: Record<string, unknown> | null
) {
  const joined =
    finalDoc.Master_Customers && typeof finalDoc.Master_Customers === 'object'
      ? (finalDoc.Master_Customers as Record<string, unknown>)
      : null

  return {
    name: asString(joined?.Customer_Name || customer?.Customer_Name || finalDoc.Customer_Name || '-').trim() || '-',
    address: asString(joined?.Address || customer?.Address || finalDoc.Customer_Address || '-').trim() || '-',
    taxId: asString(joined?.Tax_ID || customer?.Tax_ID || finalDoc.Customer_Tax_ID || '-').trim() || '-',
    phone: asString(joined?.Phone || customer?.Phone || finalDoc.Customer_Phone || '').trim(),
  }
}

export function buildMergedTableHeader(
  worksheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  columns: Array<{ header: string; width: number }>
) {
  columns.forEach((col, idx) => {
    const c = idx + 1
    worksheet.getColumn(c).width = col.width
    if (endRow > startRow) {
      worksheet.mergeCells(startRow, c, endRow, c)
    }
    const cell = worksheet.getRow(startRow).getCell(c)
    cell.value = col.header
    cell.font = { bold: true, size: 11 }
    cell.fill = HEADER_GRAY_FILL
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }

    for (let r = startRow; r <= endRow; r++) {
      worksheet.getRow(r).getCell(c).border = THIN_BOX_BORDER
    }
  })
}

export interface TaxSummaryOptions {
  worksheet: ExcelJS.Worksheet
  finalDoc: Record<string, unknown>
  summaryRow: number
  subtotal: number
  labelStartCol: number
  labelEndCol: number
  valueCol: number
}

/**
 * Appends Discount / VAT / Grand Total / WHT / Net Total rows if present on finalDoc.
 * Returns the last row index written (or `summaryRow` if no tax/discount rows were added).
 */
export function appendTaxSummaryRows({
  worksheet,
  finalDoc,
  summaryRow,
  subtotal,
  labelStartCol,
  labelEndCol,
  valueCol,
}: TaxSummaryOptions): number {
  const discountAmount = Math.abs(asNum(finalDoc.Discount_Amount))
  const discountRate = asNum(finalDoc.Discount_Rate ?? finalDoc.Discount_Percent)
  const vatAmount = Math.abs(asNum(finalDoc.VAT_Amount ?? finalDoc.Vat_Amount))
  const vatRate = asNum(finalDoc.VAT_Rate ?? finalDoc.Vat_Rate)
  const whtRate = asNum(finalDoc.WHT_Rate ?? finalDoc.Wht_Rate)
  const rawWhtAmount = Math.abs(asNum(finalDoc.WHT_Amount ?? finalDoc.Wht_Amount))

  const hasDiscount = discountAmount > 0 || discountRate > 0
  const hasVat = vatRate > 0 || vatAmount > 0
  const effectiveDiscount =
    discountAmount > 0 ? discountAmount : Math.round(subtotal * discountRate) / 100
  const totalBeforeTax = subtotal - effectiveDiscount
  const effectiveVat = vatAmount > 0 ? vatAmount : Math.round(totalBeforeTax * vatRate) / 100
  const effectiveWht =
    rawWhtAmount > 0 ? rawWhtAmount : Math.round(totalBeforeTax * whtRate) / 100
  const hasWht = whtRate > 0 || effectiveWht > 0

  if (!hasDiscount && !hasVat && !hasWht) {
    return summaryRow
  }

  const valColLetter = colLetter(valueCol)
  const calculatedGrandTotal = totalBeforeTax + effectiveVat
  let nextRow = summaryRow + 1

  const writeLine = (
    r: number,
    label: string,
    value: ExcelJS.CellValue,
    red = false
  ) => {
    if (labelEndCol > labelStartCol) {
      worksheet.mergeCells(r, labelStartCol, r, labelEndCol)
    }
    const row = worksheet.getRow(r)
    row.height = 22
    const color = { argb: red ? 'FFFF0000' : 'FF000000' }

    const labelCell = row.getCell(labelStartCol)
    labelCell.value = label
    labelCell.font = { bold: true, size: 10, color }
    labelCell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true }

    const valCell = row.getCell(valueCol)
    valCell.value = value
    valCell.font = { bold: true, size: 11, color }
    valCell.numFmt = '#,##0.00'
    valCell.alignment = { horizontal: 'right', vertical: 'middle' }

    for (let c = labelStartCol; c <= valueCol; c++) {
      row.getCell(c).border = THIN_BOX_BORDER
    }
  }

  let baseRef = `${valColLetter}${summaryRow}`
  if (hasDiscount) {
    const discRow = nextRow++
    writeLine(
      discRow,
      `ส่วนลด${discountRate > 0 ? ` ${discountRate}%` : ''}`,
      discountRate > 0
        ? { formula: `-${valColLetter}${summaryRow}*(${discountRate / 100})`, result: -effectiveDiscount }
        : -effectiveDiscount,
      true
    )
    baseRef = `(${valColLetter}${summaryRow}+${valColLetter}${discRow})`
  }

  let vatRef = ''
  if (hasVat) {
    const vatRow = nextRow++
    writeLine(
      vatRow,
      `ภาษีมูลค่าเพิ่ม${vatRate > 0 ? ` ${vatRate}%` : ''}`,
      vatRate > 0
        ? { formula: `${baseRef}*(${vatRate / 100})`, result: effectiveVat }
        : effectiveVat
    )
    vatRef = `+${valColLetter}${vatRow}`
  }

  const gtRow = nextRow++
  writeLine(
    gtRow,
    'จำนวนเงินรวมทั้งสิ้น',
    { formula: `${baseRef}${vatRef}`, result: calculatedGrandTotal },
    true
  )

  let lastRow = gtRow
  if (hasWht) {
    const whtRow = nextRow++
    writeLine(
      whtRow,
      `หัก ณ ที่จ่าย${whtRate > 0 ? ` ${whtRate}%` : ''}`,
      whtRate > 0
        ? { formula: `ROUND(${baseRef}*${whtRate}/100,2)`, result: effectiveWht }
        : effectiveWht,
      true
    )
    const netRow = nextRow++
    writeLine(
      netRow,
      'ยอดจ่ายสุทธิ',
      { formula: `${valColLetter}${gtRow}-${valColLetter}${whtRow}`, result: calculatedGrandTotal - effectiveWht }
    )
    lastRow = netRow
  }

  return lastRow
}
