import ExcelJS from 'exceljs'
import { getFuelPriceNumber } from '@/lib/actions/fuel-actions'
import type { InvoiceBuilderInput } from './types'
import {
  THIN_BORDER_SIDE,
  THIN_BOX_BORDER,
  appendTaxSummaryRows,
  asNum,
  asString,
  buildMergedTableHeader,
  colLetter,
  estimateWrappedLines,
  expandJobRowSpecs,
  formatIsoDate,
  formatThaiDate,
  invoiceFont,
  parseExtraCosts,
  resolveCustomerMeta,
  round2,
  writeStandardInvoiceHeader,
} from './shared'

const FOOD_INNOVA_COLUMNS: Array<{ header: string; width: number }> = [
  { header: 'ลำดับ', width: 7 },
  { header: 'วันที่', width: 12 },
  { header: 'ประเภทรถ', width: 10 },
  { header: 'SO', width: 18 },
  { header: 'สถานที่ต้นทาง', width: 14 },
  { header: 'สถานที่ปลายทาง', width: 38 },
  { header: 'ราคาน้ำมัน', width: 11 },
  { header: 'ค่าจ้าง', width: 12 },
  { header: 'ยกขึ้นชั้น', width: 11 },
  { header: 'ย้ายสินค้าให้ลูกค้า', width: 13 },
  { header: 'เพิ่ม นน. ค่าแบก', width: 13 },
  { header: 'ค่าตีกลับ', width: 11 },
  { header: 'อื่นๆ', width: 11 },
  { header: 'ค่าค้างคืน', width: 11 },
  { header: 'ค่ารอขึ้น-ลงสินค้า', width: 14 },
  { header: 'ค่าจ้างรวม', width: 14 },
]

function extractWheelCount(rawVehicle: string): string {
  const trimmed = rawVehicle.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/(\d+)/)
  return match ? match[1] : trimmed
}

function classifyFoodInnovaExtraCol(rawType: string): number {
  const t = rawType.toLowerCase().trim()
  if (t.includes('ขึ้นชั้น') || t.includes('ยกขึ้น')) return 9 // I: ยกขึ้นชั้น
  if (t.includes('ย้าย')) return 10 // J: ย้ายสินค้าให้ลูกค้า
  if (
    t.includes('ตีกลับ') ||
    t.includes('ตี กลับ') ||
    t.includes('ขนกลับ') ||
    t.includes('return')
  ) {
    return 12 // L: ค่าตีกลับ
  }
  if (t.includes('ค้างคืน') || t.includes('overnight')) return 14 // N: ค่าค้างคืน
  if (t.includes('รอ') || t.includes('wait') || t.includes('overtime')) {
    return 15 // O: ค่ารอขึ้น-ลงสินค้า
  }
  if (
    t.includes('เพิ่ม นน') ||
    t.includes('น้ำหนัก') ||
    t.includes('แบก') ||
    t.includes('แรงงาน') ||
    t.includes('labor')
  ) {
    return 11 // K: เพิ่ม นน. ค่าแบก
  }
  return 13 // M: อื่นๆ
}

export async function buildFoodInnovaInvoiceWorkbook(
  input: InvoiceBuilderInput
): Promise<ExcelJS.Workbook> {
  const { invoiceId, finalDoc, customer, jobs, accountingProfile } = input

  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet('ใบแจ้งหนี้')

  const custMeta = resolveCustomerMeta(finalDoc, customer)
  const docNo = asString(finalDoc.Invoice_ID || finalDoc.Billing_Note_ID || invoiceId)
  const docDate = formatThaiDate(finalDoc.Issue_Date || finalDoc.Billing_Date)

  await writeStandardInvoiceHeader({
    workbook,
    worksheet,
    lastCol: 16,
    accountingProfile,
    custMeta,
    issueDate: docDate,
    docNo,
  })

  // Table header: Row 7-8
  worksheet.getRow(7).height = 24
  worksheet.getRow(8).height = 24
  buildMergedTableHeader(worksheet, 7, 8, FOOD_INNOVA_COLUMNS)

  // Fuel price cache keyed by YYYY-MM-DD
  const fuelCache = new Map<string, number | ''>()
  const fetchFuel = async (dateKey: string): Promise<number | ''> => {
    if (!dateKey || dateKey === '-') return ''
    if (fuelCache.has(dateKey)) return fuelCache.get(dateKey)!
    try {
      const price = await getFuelPriceNumber(dateKey)
      const val = typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : ''
      fuelCache.set(dateKey, val)
      return val
    } catch {
      fuelCache.set(dateKey, '')
      return ''
    }
  }

  // Data rows start at Row 9
  const firstDataRow = 9
  let currentRow = firstDataRow
  let seq = 1
  const colSums: Record<number, number> = {
    8: 0,
    9: 0,
    10: 0,
    11: 0,
    12: 0,
    13: 0,
    14: 0,
    15: 0,
    16: 0,
  }

  for (const job of jobs) {
    const specs = expandJobRowSpecs(job)
    const effectiveSpecs =
      specs.length > 0 ? specs : [{ name: asString(job.Dest_Location).trim(), soNo: '' }]

    const dateStr = formatIsoDate(job.Plan_Date)
    const fuelPrice = await fetchFuel(dateStr)
    const vehicleStr = extractWheelCount(asString(job.Vehicle_Type))
    const originStr = asString(job.Origin_Location).trim()

    // Compute monetary columns for main row
    const baseWage = asNum(job.Price_Cust_Total)
    const extrasByCol: Record<number, number> = {
      9: 0,
      10: 0,
      11: 0,
      12: 0,
      13: 0,
      14: 0,
      15: 0,
    }

    const extraLegacy = asNum(job.Price_Cust_Extra) + asNum(job.Price_Cust_Other)
    if (extraLegacy > 0) extrasByCol[13] += extraLegacy
    const laborLegacy = asNum(job.Charge_Labor)
    if (laborLegacy > 0) extrasByCol[11] += laborLegacy
    const waitLegacy = asNum(job.Charge_Wait)
    if (waitLegacy > 0) extrasByCol[15] += waitLegacy

    for (const item of parseExtraCosts(job)) {
      const targetCol = classifyFoodInnovaExtraCol(item.type)
      extrasByCol[targetCol] += item.chargeCust
    }

    const rowTotal = round2(
      baseWage +
      Object.values(extrasByCol).reduce((sum, val) => sum + val, 0)
    )

    effectiveSpecs.forEach((spec, idx) => {
      const isMain = idx === 0
      const r = currentRow++
      const row = worksheet.getRow(r)

      row.getCell(1).value = seq++
      row.getCell(2).value = dateStr
      row.getCell(3).value = isMain ? vehicleStr : ''
      row.getCell(4).value = spec.soNo || ''
      row.getCell(5).value = isMain ? originStr : ''
      row.getCell(6).value = spec.name || ''
      row.getCell(7).value = fuelPrice === '' ? null : fuelPrice

      if (isMain) {
        row.getCell(8).value = baseWage > 0 ? baseWage : null
        colSums[8] += baseWage
        for (let c = 9; c <= 15; c++) {
          const val = extrasByCol[c] || 0
          row.getCell(c).value = val > 0 ? val : null
          colSums[c] += val
        }
        row.getCell(16).value = {
          formula: `SUM(H${r}:O${r})`,
          result: rowTotal,
        }
        colSums[16] += rowTotal
      } else {
        for (let c = 8; c <= 15; c++) {
          row.getCell(c).value = null
        }
        row.getCell(16).value = {
          formula: `SUM(H${r}:O${r})`,
          result: 0,
        }
      }

      for (let c = 1; c <= 16; c++) {
        const cell = row.getCell(c)
        cell.font = invoiceFont(14, false)
        cell.border = THIN_BOX_BORDER
        if (c >= 7) {
          cell.numFmt = '#,##0.00'
          cell.alignment = { horizontal: 'right', vertical: 'middle' }
        } else if (c === 5 || c === 6) {
          cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }
        } else {
          cell.alignment = { horizontal: 'center', vertical: 'middle' }
        }
      }

      const lines = Math.max(
        estimateWrappedLines(asString(row.getCell(5).value), 14),
        estimateWrappedLines(asString(row.getCell(6).value), 38)
      )
      row.height = Math.max(22, lines * 19 + 4)
    })
  }

  const lastDataRow = Math.max(firstDataRow, currentRow - 1)
  const sumRow = lastDataRow + 1
  const summaryRowObj = worksheet.getRow(sumRow)
  summaryRowObj.height = 26

  worksheet.mergeCells(sumRow, 1, sumRow, 7)
  const noteCell = summaryRowObj.getCell(1)
  noteCell.value = `** หมายเหตุ จำนวนเที่ยว ${jobs.length} เที่ยว **`
  noteCell.font = invoiceFont(14, true)
  noteCell.alignment = { horizontal: 'left', vertical: 'middle' }

  for (let c = 1; c <= 7; c++) {
    summaryRowObj.getCell(c).border = THIN_BOX_BORDER
  }

  for (let c = 8; c <= 16; c++) {
    const letter = colLetter(c)
    const cell = summaryRowObj.getCell(c)
    cell.value = {
      formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`,
      result: round2(colSums[c] || 0),
    }
    cell.font = invoiceFont(14, true)
    cell.numFmt = '#,##0.00'
    cell.alignment = { horizontal: 'right', vertical: 'middle' }
    cell.border = {
      top: THIN_BORDER_SIDE,
      left: THIN_BORDER_SIDE,
      right: THIN_BORDER_SIDE,
      bottom: { style: 'double' },
    }
  }

  // Optional Discount / VAT / WHT rows aligned on columns N-P
  const lastSummaryRow = appendTaxSummaryRows({
    worksheet,
    finalDoc,
    summaryRow: sumRow,
    subtotal: round2(colSums[16] || 0),
    labelStartCol: 14, // N
    labelEndCol: 15, // O
    valueCol: 16, // P
  })

  // Signature block below summary
  const signLabelRow = lastSummaryRow + 2
  worksheet.getRow(lastSummaryRow + 1).height = 10

  const signBoxes: Array<[number, number, string, string]> = [
    [9, 11, 'ผู้จัดทำเอกสาร', `วันที่ ${docDate}`],
    [14, 15, 'ผู้รับเอกสาร', 'วันที่'],
  ]

  for (let r = signLabelRow; r <= signLabelRow + 3; r++) {
    worksheet.getRow(r).height = 22
  }

  for (const [c1, c2, label, dateText] of signBoxes) {
    worksheet.mergeCells(signLabelRow, c1, signLabelRow, c2)
    const lab = worksheet.getRow(signLabelRow).getCell(c1)
    lab.value = label
    lab.font = invoiceFont(14, true)
    lab.alignment = { horizontal: 'center', vertical: 'middle' }

    worksheet.mergeCells(signLabelRow + 1, c1, signLabelRow + 2, c2)
    for (let r = signLabelRow; r <= signLabelRow + 2; r++) {
      for (let c = c1; c <= c2; c++) {
        worksheet.getRow(r).getCell(c).border = THIN_BOX_BORDER
      }
    }

    worksheet.mergeCells(signLabelRow + 3, c1, signLabelRow + 3, c2)
    const dateCell = worksheet.getRow(signLabelRow + 3).getCell(c1)
    dateCell.value = dateText
    dateCell.font = invoiceFont(14, false)
    dateCell.alignment = { horizontal: 'center', vertical: 'middle' }
  }

  // Page setup: landscape A4
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '7:8',
    printArea: `A1:P${signLabelRow + 3}`,
  }

  return workbook
}
