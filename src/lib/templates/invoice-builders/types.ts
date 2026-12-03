export interface AccountingProfile {
  company_name_th: string
  address: string
  tax_id: string
}

export interface InvoiceBuilderInput {
  invoiceId: string
  finalDoc: Record<string, unknown>
  customer: Record<string, unknown> | null
  jobs: Record<string, unknown>[]
  accountingProfile: AccountingProfile
}
