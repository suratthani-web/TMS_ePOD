import ExcelJS from 'exceljs'
import { computeTripCarbon } from '@/lib/utils/job-carbon'
import { getCarbonFactors } from '@/lib/actions/carbon-factors'
import { extractSoNumbers } from '@/lib/utils/so-helpers'
import type { InvoiceBuilderInput } from './types'
import {
  THIN_BORDER_SIDE,
  THIN_BOX_BORDER,
  addCompanyLogo,
  appendTaxSummaryRows,
  asNum,
  asString,
  buildMergedTableHeader,
  colLetter,
  estimateWrappedLines,
  formatThaiDate,
  parseDestinationItems,
  parseExtraCosts,
  resolveCustomerMeta,
  round2,
} from './shared'

const KCCP_COLUMNS: Array<{ header: string; width: number }> = [
  { header: 'ลำดับ', width: 7 },
  { header: 'วันที่', width: 13 },
  { header: 'ประเภทรถ', width: 11 },
  { header: 'จำนวนจุดลงสินค้า', width: 13 },
  { header: 'เลขที่ทริป', width: 22 },
  { header: 'สถานที่ปลายทาง', width: 36 },
  { header: 'ปริมาณคาร์บอนฟุตพริ้น (kgCO2e)', width: 16 },
  { header: 'ค่าจ้าง', width: 12 },
  { header: 'ค่าขนสินค้ากลับ', width: 13 },
  { header: 'ค้างคืน', width: 11 },
  { header: 'แรงงานยกของ', width: 12 },
  { header: 'รอลงเกินเวลา', width: 12 },
  { header: 'ค่าแรงขึ้น-ลงสินค้า', width: 14 },
  { header: 'ค่าจ้างรวม', width: 14 },
]

function cleanKccpVehicleType(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '-') return ''
  // Preserve Thai suffixes like "10พ่วง" while stripping "-Wheel" / "ล้อ" / "W"
  const wheelMatch = trimmed.match(/^(\d+)\s*(?:-\s*wheel|wheels?|w|ล้อ)?(.*)$/i)
  if (wheelMatch) {
    const num = wheelMatch[1]
    const suffix = wheelMatch[2].trim()
    if (!suffix) return num
    // If suffix is only punctuation/English "wheel", return just the number
    if (/^(?:wheel|wheels?|-?w)$/i.test(suffix)) return num
    return `${num}${suffix}`
  }
  return trimmed
}

function classifyKccpExtraCol(rawType: string): number {
  const t = rawType.toLowerCase().trim()
  if (
    t.includes('ขนกลับ') ||
    t.includes('ขนสินค้ากลับ') ||
    t.includes('ตีกลับ') ||
    t.includes('ตี กลับ') ||
    t.includes('return')
  ) {
    return 9 // I: ค่าขนสินค้ากลับ
  }
  if (t.includes('ค้างคืน') || t.includes('overnight')) {
    return 10 // J: ค้างคืน
  }
  if (t.includes('รอ') || t.includes('wait') || t.includes('overtime')) {
    return 12 // L: รอลงเกินเวลา
  }
  if (t.includes('ขึ้น-ลง') || t.includes('ขึ้นชั้น') || t.includes('ลงสินค้า')) {
    return 13 // M: ค่าแรงขึ้น-ลงสินค้า
  }
  if (t.includes('แรงงาน') || t.includes('ยกของ') || t.includes('labor')) {
    return 11 // K: แรงงานยกของ
  }
  return 13 // M: ค่าแรงขึ้น-ลงสินค้า (fallback so no charge is lost)
}

export async function buildKccpInvoiceWorkbook(
  input: InvoiceBuilderInput
): Promise<ExcelJS.Workbook> {
  const { invoiceId, finalDoc, customer, jobs, accountingProfile } = input

  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet('ใบแจ้งหนี้')

  await addCompanyLogo(workbook, worksheet)

  // Header Rows 1-6
  worksheet.getRow(1).height = 26
  const origCell = worksheet.getCell('N1')
  origCell.value = 'ต้นฉบับ'
  origCell.font = { bold: true, size: 16 }
  origCell.alignment = { horizontal: 'right', vertical: 'bottom' }

  worksheet.mergeCells('B2:N2')
  worksheet.getRow(2).height = 32
  const titleCell = worksheet.getCell('B2')
  titleCell.value = 'ใบแจ้งหนี้ ค่าขนส่ง'
  titleCell.font = { bold: true, size: 18 }
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' }
  for (let c = 1; c <= 14; c++) {
    worksheet.getRow(2).getCell(c).border = {
      top: THIN_BORDER_SIDE,
      bottom: THIN_BORDER_SIDE,
      left: c === 1 ? THIN_BORDER_SIDE : undefined,
      right: c === 14 ? THIN_BORDER_SIDE : undefined,
    }
  }

  const custMeta = resolveCustomerMeta(finalDoc, customer)
  const docNo = asString(finalDoc.Invoice_ID || finalDoc.Billing_Note_ID || invoiceId)
  const issueDate = formatThaiDate(finalDoc.Issue_Date || finalDoc.Billing_Date)

  // Row 3: Contractor name & Document metadata
  worksheet.getCell('A3').value = 'ชื่อผู้รับจ้าง'
  worksheet.getCell('A3').font = { bold: true, size: 10 }
  worksheet.getCell('A3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('B3:G3')
  worksheet.getCell('B3').value = accountingProfile.company_name_th
  worksheet.getCell('B3').font = { bold: true, size: 11 }
  worksheet.getCell('B3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('H3:K3')
  worksheet.getCell('H3').value = `วันที่ ${issueDate}`
  worksheet.getCell('H3').font = { bold: true, size: 10 }
  worksheet.getCell('H3').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('L3:N3')
  worksheet.getCell('L3').value = `เลขที่ ${docNo}`
  worksheet.getCell('L3').font = { bold: true, size: 10 }
  worksheet.getCell('L3').alignment = { horizontal: 'right', vertical: 'middle' }

  // Row 4: Customer name
  worksheet.mergeCells('I4:N4')
  worksheet.getCell('I4').value = custMeta.name
  worksheet.getCell('I4').font = { bold: true, size: 11 }
  worksheet.getCell('I4').alignment = { horizontal: 'left', vertical: 'middle' }

  // Row 5: Addresses
  worksheet.getCell('A5').value = 'ที่อยู่'
  worksheet.getCell('A5').font = { bold: true, size: 10 }
  worksheet.getCell('A5').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('B5:G5')
  worksheet.getCell('B5').value = accountingProfile.address
  worksheet.getCell('B5').font = { size: 10 }
  worksheet.getCell('B5').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }

  worksheet.getCell('H5').value = 'ที่อยู่'
  worksheet.getCell('H5').font = { bold: true, size: 10 }
  worksheet.getCell('H5').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('I5:N5')
  worksheet.getCell('I5').value = custMeta.address
  worksheet.getCell('I5').font = { size: 10 }
  worksheet.getCell('I5').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }

  // Row 6: Tax IDs
  worksheet.mergeCells('A6:G6')
  worksheet.getCell('A6').value = `เลขประจำตัวผู้เสียภาษี : ${accountingProfile.tax_id}`
  worksheet.getCell('A6').font = { size: 10 }
  worksheet.getCell('A6').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.mergeCells('H6:N6')
  worksheet.getCell('H6').value = `เลขประจำตัวผู้เสียภาษี : ${custMeta.taxId}`
  worksheet.getCell('H6').font = { size: 10 }
  worksheet.getCell('H6').alignment = { horizontal: 'left', vertical: 'middle' }

  worksheet.getRow(3).height = 20
  worksheet.getRow(4).height = 20
  worksheet.getRow(5).height = 28
  worksheet.getRow(6).height = 20

  // Table header: Row 7-9
  worksheet.getRow(7).height = 18
  worksheet.getRow(8).height = 18
  worksheet.getRow(9).height = 18
  buildMergedTableHeader(worksheet, 7, 9, KCCP_COLUMNS)

  const carbonFactors = await getCarbonFactors()

  const firstDataRow = 10
  const totalTableRows = Math.max(30, jobs.length)
  const colSums: Record<number, number> = {
    7: 0,
    8: 0,
    9: 0,
    10: 0,
    11: 0,
    12: 0,
    13: 0,
    14: 0,
  }

  for (let i = 0; i < totalTableRows; i++) {
    const r = firstDataRow + i
    const row = worksheet.getRow(r)
    const job = jobs[i]

    if (job) {
      const tripDate = formatThaiDate(job.Plan_Date)
      const vehicleType = cleanKccpVehicleType(asString(job.Vehicle_Type))
      const totalDrop = asNum(job.Total_Drop)
      const tripSo = extractSoNumbers(job.original_destinations_json, job.Ref_No).join(', ')

      let dest = asString(job.Dest_Location).trim()
      if (!dest) {
        const parsedDests = parseDestinationItems(job).map((d) => d.name).filter(Boolean)
        dest = parsedDests.join(' → ') || asString(job.Route_Name).trim()
      }

      const distKm = asNum(job.Est_Distance_KM)
      const rawCo2 = distKm > 0
        ? computeTripCarbon(
            job as { Est_Distance_KM?: number | null; Vehicle_Type?: string | null; Weight_Kg?: number | null },
            carbonFactors
          )?.co2Kg ?? 0
        : 0
      const co2Value = round2(rawCo2)

      const baseWage = asNum(job.Price_Cust_Total)
      const extrasByCol: Record<number, number> = {
        9: 0,
        10: 0,
        11: 0,
        12: 0,
        13: 0,
      }

      const laborLegacy = asNum(job.Charge_Labor)
      if (laborLegacy > 0) extrasByCol[11] += laborLegacy
      const waitLegacy = asNum(job.Charge_Wait)
      if (waitLegacy > 0) extrasByCol[12] += waitLegacy
      const extraLegacy = asNum(job.Price_Cust_Extra) + asNum(job.Price_Cust_Other)
      if (extraLegacy > 0) extrasByCol[13] += extraLegacy

      for (const item of parseExtraCosts(job)) {
        const targetCol = classifyKccpExtraCol(item.type)
        extrasByCol[targetCol] += item.chargeCust
      }

      const rowTotal = round2(
        baseWage + Object.values(extrasByCol).reduce((sum, val) => sum + val, 0)
      )

      row.getCell(1).value = i + 1
      row.getCell(2).value = tripDate
      row.getCell(3).value = vehicleType
      row.getCell(4).value = totalDrop > 0 ? totalDrop : ''
      row.getCell(5).value = tripSo
      row.getCell(6).value = dest
      row.getCell(7).value = co2Value > 0 ? co2Value : null
      row.getCell(8).value = baseWage > 0 ? baseWage : null

      colSums[7] += co2Value
      colSums[8] += baseWage

      for (let c = 9; c <= 13; c++) {
        const val = extrasByCol[c] || 0
        row.getCell(c).value = val > 0 ? val : null
        colSums[c] += val
      }

      row.getCell(14).value = {
        formula: `SUM(H${r}:M${r})`,
        result: rowTotal,
      }
      colSums[14] += rowTotal

      const lines = Math.max(
        estimateWrappedLines(tripSo, 22),
        estimateWrappedLines(dest, 36)
      )
      row.height = Math.max(20, lines * 15 + 4)
    } else {
      row.getCell(1).value = i + 1
      row.height = 20
    }

    for (let c = 1; c <= 14; c++) {
      const cell = row.getCell(c)
      cell.font = { size: 10 }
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
  }

  const lastRow = firstDataRow + totalTableRows - 1
  const sumRow = lastRow + 1
  const summaryRowObj = worksheet.getRow(sumRow)
  summaryRowObj.height = 24

  for (let c = 1; c <= 6; c++) {
    summaryRowObj.getCell(c).border = THIN_BOX_BORDER
  }

  for (let c = 7; c <= 14; c++) {
    const letter = colLetter(c)
    const cell = summaryRowObj.getCell(c)
    cell.value = {
      formula: `SUM(${letter}${firstDataRow}:${letter}${lastRow})`,
      result: round2(colSums[c] || 0),
    }
    cell.font = { bold: true, size: 11 }
    cell.numFmt = '#,##0.00'
    cell.alignment = { horizontal: 'right', vertical: 'middle' }
    cell.border = {
      top: THIN_BORDER_SIDE,
      left: THIN_BORDER_SIDE,
      right: THIN_BORDER_SIDE,
      bottom: { style: 'double' },
    }
  }

  // Optional Discount / VAT / Grand Total / WHT / Net Total rows
  const lastSummaryRow = appendTaxSummaryRows({
    worksheet,
    finalDoc,
    summaryRow: sumRow,
    subtotal: round2(colSums[14] || 0),
    labelStartCol: 10, // J
    labelEndCol: 13, // M
    valueCol: 14, // N
  })

  // Signature block: ผู้จัดทำ (J-K) and ผู้รับเอกสาร (M-N)
  const signLabelRow = lastSummaryRow + 2
  worksheet.getRow(lastSummaryRow + 1).height = 10

  const signBoxes: Array<[number, number, string, string]> = [
    [10, 11, 'ผู้จัดทำ', `วันที่ ${issueDate}`],
    [13, 14, 'ผู้รับเอกสาร', 'วันที่'],
  ]

  for (const [c1, c2, label, dateText] of signBoxes) {
    worksheet.mergeCells(signLabelRow, c1, signLabelRow, c2)
    const lab = worksheet.getRow(signLabelRow).getCell(c1)
    lab.value = label
    lab.font = { bold: true, size: 11 }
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
    dateCell.font = { size: 10 }
    dateCell.alignment = { horizontal: 'center', vertical: 'middle' }
  }

  // Page setup: landscape A4
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '7:9',
    printArea: `A1:N${signLabelRow + 3}`,
  }

  return workbook
}
