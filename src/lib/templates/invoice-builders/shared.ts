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

export const INVOICE_FONT_NAME = 'Angsana New'

export const invoiceFont = (size = 14, bold = false): Partial<ExcelJS.Font> => ({
  name: INVOICE_FONT_NAME,
  size,
  bold,
})

/**
 * Writes the exact standardized 6-row invoice header (Logo + ต้นฉบับ + Title +
 * Contractor/Customer metadata) identically for both Food Innova (16 cols) and KCCP (14 cols).
 */
export async function writeStandardInvoiceHeader(params: {
  workbook: ExcelJS.Workbook
  worksheet: ExcelJS.Worksheet
  lastCol: number
  accountingProfile: { company_name_th: string; address: string; tax_id: string }
  custMeta: { name: string; address: string; taxId: string; phone: string }
  issueDate: string
  docNo: string
}): Promise<void> {
  const { workbook, worksheet, lastCol, accountingProfile, custMeta, issueDate, docNo } = params
  const lastLetter = colLetter(lastCol)

  await addCompanyLogo(workbook, worksheet)

  // Row 1: ต้นฉบับ (top-right)
  worksheet.getRow(1).height = 27.6
  const origCell = worksheet.getCell(`${lastLetter}1`)
  origCell.value = 'ต้นฉบับ'
  origCell.font = invoiceFont(18, true)
  origCell.alignment = { horizontal: 'right', vertical: 'bottom' }

  // Row 2: ใบแจ้งหนี้ ค่าขนส่ง (B2..lastCol, border across A2..lastCol)
  worksheet.mergeCells(`B2:${lastLetter}2`)
  worksheet.getRow(2).height = 33.6
  const titleCell = worksheet.getCell('B2')
  titleCell.value = 'ใบแจ้งหนี้ ค่าขนส่ง'
  titleCell.font = invoiceFont(24, true)
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' }
  for (let c = 1; c <= lastCol; c++) {
    worksheet.getRow(2).getCell(c).border = {
      top: THIN_BORDER_SIDE,
      bottom: THIN_BORDER_SIDE,
      left: c === 1 ? THIN_BORDER_SIDE : undefined,
      right: c === lastCol ? THIN_BORDER_SIDE : undefined,
    }
  }

  // Row 3: ชื่อผู้รับจ้าง | Company | วันที่ | เลขที่
  worksheet.getCell('A3').value = 'ชื่อผู้รับจ้าง'
  worksheet.getCell('A3').font = invoiceFont(14, true)
  worksheet.getCell('A3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('B3:G3')
  worksheet.getCell('B3').value = accountingProfile.company_name_th
  worksheet.getCell('B3').font = invoiceFont(14, true)
  worksheet.getCell('B3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('H3:K3')
  worksheet.getCell('H3').value = `วันที่ ${issueDate}`
  worksheet.getCell('H3').font = invoiceFont(14, true)
  worksheet.getCell('H3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells(`L3:${lastLetter}3`)
  worksheet.getCell('L3').value = `เลขที่ ${docNo}`
  worksheet.getCell('L3').font = invoiceFont(14, true)
  worksheet.getCell('L3').alignment = { horizontal: 'right', vertical: 'middle' }

  // Row 4: ชื่อลูกค้า | Customer Name
  worksheet.getCell('H4').value = 'ชื่อลูกค้า'
  worksheet.getCell('H4').font = invoiceFont(14, true)
  worksheet.getCell('H4').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells(`I4:${lastLetter}4`)
  worksheet.getCell('I4').value = custMeta.name
  worksheet.getCell('I4').font = invoiceFont(14, true)
  worksheet.getCell('I4').alignment = { horizontal: 'left', vertical: 'middle' }

  // Row 5: ที่อยู่ | Contractor Address | ที่อยู่ | Customer Address
  worksheet.getCell('A5').value = 'ที่อยู่'
  worksheet.getCell('A5').font = invoiceFont(14, true)
  worksheet.getCell('A5').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('B5:G5')
  worksheet.getCell('B5').value = accountingProfile.address
  worksheet.getCell('B5').font = invoiceFont(14, false)
  worksheet.getCell('B5').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }

  worksheet.getCell('H5').value = 'ที่อยู่'
  worksheet.getCell('H5').font = invoiceFont(14, true)
  worksheet.getCell('H5').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells(`I5:${lastLetter}5`)
  worksheet.getCell('I5').value = custMeta.address
  worksheet.getCell('I5').font = invoiceFont(14, false)
  worksheet.getCell('I5').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }

  // Row 6: Tax IDs (A6 & H6 left blank; values in B6:G6 and I6..lastCol)
  worksheet.mergeCells('B6:G6')
  worksheet.getCell('B6').value = `เลขประจำตัวผู้เสียภาษี : ${accountingProfile.tax_id}`
  worksheet.getCell('B6').font = invoiceFont(14, false)
  worksheet.getCell('B6').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells(`I6:${lastLetter}6`)
  worksheet.getCell('I6').value = `เลขประจำตัวผู้เสียภาษี : ${custMeta.taxId}`
  worksheet.getCell('I6').font = invoiceFont(14, false)
  worksheet.getCell('I6').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.getRow(3).height = 22
  worksheet.getRow(4).height = 22
  worksheet.getRow(5).height = 32
  worksheet.getRow(6).height = 22

  // Outer box borders for left contractor box (A3:G6) and right customer box (H3:${lastLetter}6)
  for (let r = 3; r <= 6; r++) {
    const row = worksheet.getRow(r)
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).border = {
        top: r === 3 ? THIN_BORDER_SIDE : undefined,
        bottom: r === 6 ? THIN_BORDER_SIDE : undefined,
        left: c === 1 ? THIN_BORDER_SIDE : undefined,
        right: c === 7 ? THIN_BORDER_SIDE : undefined,
      }
    }
    for (let c = 8; c <= lastCol; c++) {
      row.getCell(c).border = {
        top: r === 3 ? THIN_BORDER_SIDE : undefined,
        bottom: r === 6 ? THIN_BORDER_SIDE : undefined,
        left: c === 8 ? THIN_BORDER_SIDE : undefined,
        right: c === lastCol ? THIN_BORDER_SIDE : undefined,
      }
    }
  }
}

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
    cell.font = invoiceFont(14, true)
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
    labelCell.font = { ...invoiceFont(14, true), color }
    labelCell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true }

    const valCell = row.getCell(valueCol)
    valCell.value = value
    valCell.font = { ...invoiceFont(14, true), color }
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
