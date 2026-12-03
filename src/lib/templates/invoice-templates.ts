export type InvoiceTemplateKey = 'auto' | 'lump_sum' | 'per_unit' | 'food_innova' | 'kccp'

export const INVOICE_TEMPLATE_OPTIONS: Array<{ value: InvoiceTemplateKey; label: string }> = [
  { value: 'auto', label: 'มาตรฐานระบบ (เลือกเหมาเที่ยว/ต่อชิ้นอัตโนมัติ)' },
  { value: 'lump_sum', label: 'มาตรฐาน (เหมาเที่ยว)' },
  { value: 'per_unit', label: 'มาตรฐาน (คิดต่อชิ้น)' },
  { value: 'food_innova', label: 'Food Innova (16 คอลัมน์ + SO + ราคาน้ำมัน)' },
  { value: 'kccp', label: 'KCCP (14 คอลัมน์ + เลขที่ทริป + คาร์บอน)' },
]
