"use server"

import { createClient, createAdminClient } from '@/utils/supabase/server'

export type Customer = {
  Customer_ID: string
  Customer_Name: string
  Contact_Person: string | null
  Phone: string | null
  Email: string | null
  Address: string | null
  Tax_ID: string | null
  Branch_ID: string | null
  Credit_Term?: number | null
  Is_Active: boolean | null
  Origin_Location?: string | null
  Dest_Location?: string | null
  Default_Origin?: string | null
  Line_User_ID?: string | null
  Price_Per_Unit?: number | null
  Incentive_Sensor_Check?: boolean | null
  Line_Notify_Disabled?: boolean | null
  Require_Scan?: boolean | null // legacy: ใช้เป็น fallback ของทั้งรับ+ส่ง
  Require_Scan_Pickup?: boolean | null   // บังคับสแกนตอนรับ
  Require_Scan_Delivery?: boolean | null // บังคับสแกนตอนส่ง
  // แสดงตำแหน่งรถ (แผนที่ live) บนหน้าแดชบอร์ดลูกค้าไหม — ปิดสำหรับลูกค้าที่ใช้รถสังกัด
  // ซึ่งพิกัดค้างอยู่ที่เดิม (default = แสดง)
  Show_Live_Tracking?: boolean | null
  Invoice_Template?: string | null
}

// อ่านค่า flag แสดงตำแหน่งรถของลูกค้ารายเดียว (server-to-server). default = true
export async function getCustomerShowLiveTracking(customerId: string): Promise<boolean> {
  try {
    const supabase = createAdminClient()
    const { data } = await supabase
      .from('Master_Customers')
      .select('Show_Live_Tracking')
      .eq('Customer_ID', customerId)
      .maybeSingle()
    // null/undefined → ถือว่าแสดง (ค่าเริ่มต้น)
    return data?.Show_Live_Tracking !== false
  } catch {
    return true
  }
}

// Get all customers
import { getUserBranchId, isSuperAdmin, getCustomerId, isAdmin } from "@/lib/permissions"

export async function getAllCustomers(page?: number, limit?: number, query?: string, providedBranchId?: string) {
  try {
    const isSuper = await isSuperAdmin()
    const isAdminUser = await isAdmin()
    const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()
    
    let queryBuilder = supabase.from('Master_Customers').select('*', { count: 'exact' })
    
    // Filter by Branch
    const userBranchId = await getUserBranchId()
    const customerId = await getCustomerId()
    
    if (customerId) {
        queryBuilder = queryBuilder.eq('Customer_ID', customerId)
    } else {
        // STRICT ISOLATION
        if (!isSuper) {
            if (userBranchId && userBranchId !== 'All') {
                queryBuilder = queryBuilder.eq('Branch_ID', userBranchId)
            } else {
                return { data: [], count: 0 }
            }
        } else {
            // Only Super Admins can use the provided branch filter
            const targetBranch = providedBranchId || userBranchId
            if (targetBranch && targetBranch !== 'All') {
                queryBuilder = queryBuilder.eq('Branch_ID', targetBranch)
            }
        }

    }

    
    if (query) {
      const cleanQuery = query.trim().replace(/[,()]/g, '').trim()
      if (cleanQuery) {
        const noSpace = cleanQuery.replace(/\s+/g, '')
        const wildcardSpaces = cleanQuery.replace(/\s+/g, '%')
        const conditions = [
          `Customer_Name.ilike.%${cleanQuery}%`,
          `Customer_ID.ilike.%${cleanQuery}%`,
          `Phone.ilike.%${cleanQuery}%`,
          `Contact_Person.ilike.%${cleanQuery}%`,
          `Address.ilike.%${cleanQuery}%`,
        ]
        if (noSpace !== cleanQuery && noSpace.length > 0) {
          conditions.push(
            `Customer_Name.ilike.%${noSpace}%`,
            `Phone.ilike.%${noSpace}%`,
          )
        }
        if (wildcardSpaces !== cleanQuery && wildcardSpaces.length > 0) {
          conditions.push(
            `Customer_Name.ilike.%${wildcardSpaces}%`,
            `Address.ilike.%${wildcardSpaces}%`,
          )
        }
        queryBuilder = queryBuilder.or(conditions.join(','))
      }
    }
    
    if (page && limit) {
      const from = (page - 1) * limit
      const to = from + limit - 1
      queryBuilder = queryBuilder.range(from, to)
    }
    
    const { data, error, count } = await queryBuilder.order('Customer_ID', { ascending: false })
    
    if (error) {
      return { data: [], count: 0 }
    }
    
    return { data: data || [], count: count || 0 }
  } catch {
    return { data: [], count: 0 }
  }
}

function extractMissingColumn(message?: string): string | null {
  if (!message) return null
  const postgrestMatch = message.match(/Could not find the '([^']+)' column/i)
  if (postgrestMatch?.[1]) return postgrestMatch[1]
  const pgMatch = message.match(/column "([^"]+)"(?: of relation [^ ]+)? does not exist/i)
  if (pgMatch?.[1]) return pgMatch[1]
  if (/Invoice_Template/i.test(message)) return 'Invoice_Template'
  if (/'Email'|column\s+.*Email/i.test(message)) return 'Email'
  return null
}

async function runWithMissingColumnRetry<TData, TError extends { message?: string } | null>(
  initialPayload: Record<string, unknown>,
  run: (payload: Record<string, unknown>) => PromiseLike<{ data: TData; error: TError }>
) {
  const payload: Record<string, unknown> = { ...initialPayload }
  let result = await run(payload)
  for (let attempt = 0; attempt < 2 && result.error; attempt++) {
    const missingCol = extractMissingColumn(result.error.message)
    if (!missingCol || !(missingCol in payload)) break
    delete payload[missingCol]
    result = await run(payload)
  }
  return result
}

// Create customer
export async function createCustomer(customerData: Partial<Customer>) {
  try {
    const isSuper = await isSuperAdmin()
    const isAdminUser = await isAdmin()
    const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()
    
    // Generate ID if not provided: CUST-YYYYMM-XXXX
    let customerId = customerData.Customer_ID
    if (!customerId) {
        const dateStr = new Date().toISOString().slice(2,7).replace('-','') // YYMM
        const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
        customerId = `CUST-${dateStr}-${random}`
    }

    // Get User Branch
    const branchId = await getUserBranchId()

    const insertPayload = {
        Customer_ID: customerId,
        Customer_Name: customerData.Customer_Name,
        Contact_Person: customerData.Contact_Person,
        Phone: customerData.Phone,
        Email: customerData.Email || null,
        Address: customerData.Address,
        Tax_ID: customerData.Tax_ID,
        Branch_ID: (isSuper && customerData.Branch_ID && customerData.Branch_ID !== 'All') 
                    ? customerData.Branch_ID 
                    : (branchId !== 'All' ? branchId : 'HQ'), 

        Credit_Term: customerData.Credit_Term || 30, // Default to 30 days if not set
        Price_Per_Unit: customerData.Price_Per_Unit || 0,
        Incentive_Sensor_Check: (customerData as { Incentive_Sensor_Check?: boolean }).Incentive_Sensor_Check || false,
        Line_Notify_Disabled: customerData.Line_Notify_Disabled || false,
        Require_Scan: customerData.Require_Scan || false,
        // Separate pickup/delivery scan mandates; fall back to the legacy flag.
        Require_Scan_Pickup: customerData.Require_Scan_Pickup ?? customerData.Require_Scan ?? false,
        Require_Scan_Delivery: customerData.Require_Scan_Delivery ?? customerData.Require_Scan ?? false,
        Invoice_Template: customerData.Invoice_Template || 'auto',
    }

    const { data, error } = await runWithMissingColumnRetry(insertPayload, (payload) =>
      supabase
        .from('Master_Customers')
        .insert(payload)
        .select()
        .single()
    )
    
    if (error) {
      return { success: false, error }
    }
    return { success: true, data }
  } catch (e) {
    return { success: false, error: e }
  }
}

// Update customer
export async function updateCustomer(id: string, customerData: Partial<Customer>) {
  try {
    const isSuper = await isSuperAdmin()
    const isAdminUser = await isAdmin()
    const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()

    const { Customer_ID: _ignoredId, ...restCustomerData } = customerData
    const updatePayload: Partial<Customer> = {
      ...restCustomerData,
      ...(customerData.Invoice_Template !== undefined
        ? { Invoice_Template: customerData.Invoice_Template || 'auto' }
        : {}),
    }

    const { data, error } = await runWithMissingColumnRetry(
      updatePayload as Record<string, unknown>,
      (payload) =>
        supabase
          .from('Master_Customers')
          .update(payload)
          .eq('Customer_ID', id)
          .select()
          .single()
    )
    
    if (error) {
      return { success: false, error }
    }
    return { success: true, data }
  } catch (e) {
    return { success: false, error: e }
  }
}

// Delete customer
export async function deleteCustomer(id: string) {
  try {
    const isSuper = await isSuperAdmin()
    const isAdminUser = await isAdmin()
    const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()

    const { error } = await supabase
      .from('Master_Customers')
      .delete()
      .eq('Customer_ID', id)
    
    if (error) {
      console.error('[deleteCustomer] error:', error)
      const msg = error.code === '23503'
        ? 'ไม่สามารถลบได้ เนื่องจากมีข้อมูลงาน เอกสาร หรือราคาที่เชื่อมโยงกับลูกค้ารายนี้อยู่'
        : error.message
      return { success: false, message: msg }
    }
    return { success: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Unknown error'
    return { success: false, message: msg }
  }
}

// Bulk create customers
export async function createBulkCustomers(customers: Record<string, unknown>[]) {
    try {
        const isSuper = await isSuperAdmin()
        const isAdminUser = await isAdmin()
        const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()
        const branchId = await getUserBranchId()
        
        // Normalize keys
        const normalizeData = (row: Record<string, unknown>) => {
            const normalized: Record<string, unknown> = {}
            const getValue = (keys: string[]) => {
                const rowKeys = Object.keys(row)
                for (const key of keys) {
                    const foundKey = rowKeys.find(k => k.toLowerCase().replace(/\s+/g, '_') === key.toLowerCase().replace(/\s+/g, '_'))
                    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null) {
                        return row[foundKey]
                    }
                }
                return undefined
            }
    
            normalized.Customer_ID = getValue(['customer_id', 'id', 'รหัสลูกค้า', 'รหัส'])
            normalized.Customer_Name = getValue(['customer_name', 'name', 'company', 'company_name', 'ชื่อลูกค้า', 'ชื่อบริษัท'])
            normalized.Contact_Person = getValue(['contact_person', 'contact', 'ผู้ติดต่อ'])
            normalized.Phone = getValue(['phone', 'mobile', 'tel', 'เบอร์โทร', 'โทรศัพท์'])
            normalized.Email = getValue(['email', 'mail', 'อีเมล'])
            normalized.Address = getValue(['address', 'location', 'ที่อยู่'])
            normalized.Tax_ID = getValue(['tax_id', 'tax', 'เลขผู้เสียภาษี'])
            normalized.Branch_ID = getValue(['branch_id', 'branch', 'สาขา', 'รหัสสาขา'])
            normalized.Line_User_ID = getValue(['line_user_id', 'line_id', 'รหัสไลน์'])
            normalized.Credit_Term = getValue(['credit_term', 'term', 'credit', 'เครดิต', 'เครดิตเทอม'])
            normalized.Price_Per_Unit = getValue(['price_per_unit', 'unit_price', 'rate', 'ราคาต่อหน่วย', 'ราคาต่อชิ้น'])
            
            return normalized
        }
    
        const cleanData = customers.map(c => normalizeData(c)).filter(c => c.Customer_Name)
    
        if (cleanData.length === 0) {
            return { success: false, message: "ไม่พบข้อมูลที่ถูกต้อง (ต้องมีชื่อลูกค้า)" }
        }

        // Generate IDs and prepare for insert
        const customersToInsert = cleanData.map(c => {
             let customerId = c.Customer_ID as string
             if (!customerId) {
                const dateStr = new Date().toISOString().slice(2,7).replace('-','') // YYMM
                const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
                customerId = `CUST-${dateStr}-${random}-${Math.random().toString(36).substr(2, 3).toUpperCase()}`
             }
             
             return {
                Customer_ID: customerId,
                Customer_Name: String(c.Customer_Name || ''),
                Contact_Person: c.Contact_Person,
                Phone: c.Phone,
                Address: c.Address,
                Tax_ID: c.Tax_ID,
                Branch_ID: c.Branch_ID || branchId || 'HQ',
                Line_User_ID: c.Line_User_ID,
                Credit_Term: parseInt(c.Credit_Term as string) || 30,
                Price_Per_Unit: parseFloat(c.Price_Per_Unit as string) || 0
             }
        })

        // Check for existing customers to avoid duplicates by Name or ID
        const namesToCheck = customersToInsert.map(c => c.Customer_Name)
        const idsToCheck = customersToInsert.map(c => c.Customer_ID)
        
        const [{ data: existingByNames }, { data: existingByIds }] = await Promise.all([
            supabase.from('Master_Customers').select('Customer_Name').in('Customer_Name', namesToCheck),
            supabase.from('Master_Customers').select('Customer_ID').in('Customer_ID', idsToCheck)
        ])

        const existingNames = new Set(existingByNames?.map((c: { Customer_Name: string }) => c.Customer_Name) || [])
        const existingIds = new Set(existingByIds?.map((c: { Customer_ID: string }) => c.Customer_ID) || [])
        
        const validInserts = customersToInsert.filter(c => !existingNames.has(c.Customer_Name) && !existingIds.has(c.Customer_ID))

        if (validInserts.length === 0) {
            return { success: true, message: "ไม่มีข้อมูลใหม่ (รายชื่อหรือรหัสซ้ำกับที่มีอยู่ทั้งหมด)" }
        }

        const { error } = await supabase
            .from('Master_Customers')
            .insert(validInserts)

        if (error) {
            return { success: false, message: `Failed to import: ${error.message}` }
        }
    
        const skippedCount = customersToInsert.length - validInserts.length
        return { 
            success: true, 
            message: `นำเข้าสำเร็จ ${validInserts.length} รายการ` + (skippedCount > 0 ? ` (ข้ามซ้ำ ${skippedCount} รายการ)` : '')
        }

    } catch (e: unknown) {
        return { success: false, message: (e as Error).message }
    }
}


export async function getCustomer(customerId: string) {
    try {
        const isSuper = await isSuperAdmin()
        const isAdminUser = await isAdmin()
        const supabase = (isSuper || isAdminUser) ? await createAdminClient() : await createClient()
        
        const { data, error } = await supabase
            .from('Master_Customers')
            .select('*')
            .eq('Customer_ID', customerId)
            .single()
        
        if (error) return null
        return data as Customer
    } catch {
        return null
    }
}

export async function getCustomerName(customerId: string) {
    try {
        const supabase = await createAdminClient()
        const { data, error } = await supabase
            .from('Master_Customers')
            .select('Customer_Name')
            .eq('Customer_ID', customerId)
            .single()
        
        if (error) return null
        return data.Customer_Name
    } catch {
        return null
    }
}
