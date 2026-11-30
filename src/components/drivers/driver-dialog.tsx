"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createDriver, updateDriver, type DriverFormData } from "@/app/drivers/actions"
import { Loader2, User, Phone, Key, Calendar, Landmark, Save } from "lucide-react"
import { Driver } from "@/lib/supabase/drivers"
import { BANKS } from "@/lib/constants/banks"
import { useLanguage } from "@/components/providers/language-provider"
import { formatGoogleDriveImageUrl } from "@/lib/gdrive/utils"
import { formatThaiId, isValidThaiId, normalizeThaiId } from "@/lib/utils/thai-id"

type DriverDialogProps = {
  mode?: 'create' | 'edit'
  driver?: Partial<Driver>
  vehicles?: { Vehicle_Plate: string; Brand?: string | null }[]
  subcontractors?: { Sub_ID: string; Sub_Name: string }[]
  branches?: { Branch_ID: string; Branch_Name: string }[]
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function DriverDialog({
  mode = 'create',
  driver,
  vehicles = [],
  subcontractors = [],
  branches = [],
  trigger,
  open,
  onOpenChange
}: DriverDialogProps) {
  const router = useRouter()
  const { t } = useLanguage()
  const [loading, setLoading] = useState(false)
  const [internalOpen, setInternalOpen] = useState(false)
  
  const isControlled = open !== undefined
  const show = isControlled ? open : internalOpen
  const setShow = isControlled ? onOpenChange! : setInternalOpen

  const [formData, setFormData] = useState({
    Driver_ID: driver?.Driver_ID || '',
    Driver_Name: driver?.Driver_Name || '',
    Mobile_No: driver?.Mobile_No || '',
    Password: driver?.Password || '',
    Vehicle_Plate: driver?.Vehicle_Plate || '',
    Active_Status: driver?.Active_Status || 'Active',
    Expire_Date: driver?.Expire_Date || '',
    Sub_ID: driver?.Sub_ID || '',
    Branch_ID: (driver as { Branch_ID?: string })?.Branch_ID || '',
    Bank_Name: driver?.Bank_Name || '',
    Bank_Account_No: driver?.Bank_Account_No || '',
    Bank_Account_Name: driver?.Bank_Account_Name || '',
    ID_Card_No: formatThaiId(driver?.ID_Card_No || ''),
    ID_Card_No_Original: driver?.ID_Card_No || '',
    Is_Sub_Owner: (driver as { Is_Sub_Owner?: boolean })?.Is_Sub_Owner || false,
    Image_Url: driver?.Image_Url || '',
  })

  const idCardDigits = normalizeThaiId(formData.ID_Card_No)
  const idCardInvalid = idCardDigits.length > 0 && !isValidThaiId(idCardDigits)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (idCardInvalid) {
      toast.error('เลขบัตรประชาชนไม่ถูกต้อง (ต้องเป็นตัวเลข 13 หลัก)')
      return
    }
    setLoading(true)

    try {
      let result;
      if (mode === 'create') {
        result = await createDriver(formData as unknown as DriverFormData)
      } else if (driver?.Driver_ID) {
        result = await updateDriver(driver.Driver_ID, formData as unknown as DriverFormData)
      } else {
        throw new Error('Driver ID is missing')
      }
      
      if (!result.success) {
        throw new Error(result.message || t('common.error'))
      }

      toast.success(t('common.success'))
      setShow(false)
      router.refresh()
    } catch (err: unknown) {
      const error = err as Error
      toast.error(error.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={show} onOpenChange={setShow}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-[95vw] sm:max-w-xl max-h-[95vh] flex flex-col bg-card/95 backdrop-blur-2xl border-border/5 text-foreground p-0 rounded-[2.5rem] overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.5)]">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary via-accent to-purple-500" />
        
        <DialogHeader className="p-8 pb-0 flex-shrink-0">
          <div className="flex items-center gap-4 mb-2">
              <div className="w-12 h-12 rounded-2xl bg-primary/20 flex items-center justify-center">
                  <User className="text-primary" size={24} />
              </div>
              <div>
                  <DialogTitle className="text-3xl font-black tracking-tighter uppercase whitespace-nowrap">
                      {mode === 'create' ? t('drivers.dialog.title_add') : t('drivers.dialog.title_edit')}
                  </DialogTitle>
                  <p className="text-muted-foreground text-base font-bold font-black uppercase tracking-normal">{t('drivers.dialog.subtitle')}</p>
              </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-8 pt-6 space-y-6 custom-scrollbar">
          {/* Section: Basic Identity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="Driver_ID" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.serial_id')}</Label>
                <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                    <Input
                      id="Driver_ID"
                      value={formData.Driver_ID}
                      onChange={(e) => setFormData({ ...formData, Driver_ID: e.target.value })}
                      placeholder="e.g. DRV-001"
                      required
                      className="h-12 pl-12 rounded-xl bg-muted/50 border-border/10 text-foreground placeholder:text-muted-foreground focus:ring-primary/40"
                    />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="Driver_Name" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.full_designation')}</Label>
                <Input
                  id="Driver_Name"
                  value={formData.Driver_Name}
                  onChange={(e) => setFormData({ ...formData, Driver_Name: e.target.value })}
                  placeholder="Designated Name"
                  required
                  className="h-12 px-6 rounded-xl bg-muted/50 border-border/10 text-foreground placeholder:text-muted-foreground focus:ring-primary/40"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="Mobile_No" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.comm_channel')}</Label>
                <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                    <Input
                      id="Mobile_No"
                      value={formData.Mobile_No}
                      onChange={(e) => setFormData({ ...formData, Mobile_No: e.target.value })}
                      placeholder="0XX-XXX-XXXX"
                      required
                      className="h-12 pl-12 rounded-xl bg-muted/50 border-border/10 text-foreground placeholder:text-muted-foreground focus:ring-primary/40"
                    />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="Password" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.security_key')}</Label>
                <div className="relative">
                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                    <Input
                      id="Password"
                      type="text"
                      value={formData.Password}
                      onChange={(e) => setFormData({ ...formData, Password: e.target.value })}
                      placeholder="••••••••"
                      required={mode === 'create'}
                      className="h-12 pl-12 rounded-xl bg-muted/50 border-border/10 text-foreground placeholder:text-muted-foreground focus:ring-primary/40"
                    />
                </div>
              </div>

              {/* Photo from Google Drive */}
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="Image_Url" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1 flex items-center justify-between">
                  <span>รูปถ่ายคนขับ (ลิงก์ Google Drive หรือ URL)</span>
                  {formData.Image_Url && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, Image_Url: "" })}
                      className="text-xs text-rose-500 hover:underline font-normal"
                    >
                      ล้างรูป
                    </button>
                  )}
                </Label>
                <div className="flex gap-4 items-center">
                  <div className="relative w-14 h-14 rounded-2xl overflow-hidden border border-border bg-muted/50 flex-shrink-0 flex items-center justify-center shadow-xs">
                    {formData.Image_Url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={formatGoogleDriveImageUrl(formData.Image_Url)}
                        alt="Driver Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${formData.Driver_Name || 'driver'}`
                        }}
                      />
                    ) : (
                      <User className="text-muted-foreground/40" size={24} />
                    )}
                  </div>
                  <div className="flex-1 space-y-1">
                    <Input
                      id="Image_Url"
                      value={formData.Image_Url}
                      onChange={(e) => setFormData({ ...formData, Image_Url: e.target.value })}
                      placeholder="วางลิงก์รูป Google Drive (เช่น https://drive.google.com/file/d/...)"
                      className="h-12 px-4 rounded-xl bg-muted/50 border-border/10 text-foreground placeholder:text-muted-foreground text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      * รองรับลิงก์ Google Drive ทุกรูปแบบ หรือ URL รูปภาพทั่วไป
                    </p>
                  </div>
                </div>
              </div>
          </div>

          <div className="h-px bg-muted/50 mx-[-2rem]" />

          {/* Section: Operational Data */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="Expire_Date" className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.licence_integrity_date')}</Label>
                <div className="relative">
                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                    <Input
                        id="Expire_Date"
                        type="date"
                        value={formData.Expire_Date}
                        onChange={(e) => setFormData({ ...formData, Expire_Date: e.target.value })}
                        className="h-12 pl-12 rounded-xl bg-muted/50 border-border/10 text-foreground focus:ring-primary/40 invert-[0.9] dark:invert-0"
                    />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.branch_hq')}</Label>
                <Select value={formData.Branch_ID || undefined} onValueChange={(val) => setFormData({ ...formData, Branch_ID: val })}>
                    <SelectTrigger className="h-12 rounded-xl bg-muted/50 border-border/10 text-foreground">
                        <SelectValue placeholder={t('common.all')} />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border/10 text-foreground">
                        {Array.isArray(branches) && branches.map((b) => (
                            <SelectItem key={b.Branch_ID} value={b.Branch_ID}>{b.Branch_Name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.subcontractor_origin')}</Label>
                <Select value={formData.Sub_ID || "__independent__"} onValueChange={(val) => setFormData({ ...formData, Sub_ID: val === "__independent__" ? "" : val })}>
                    <SelectTrigger className="h-12 rounded-xl bg-muted/50 border-border/10 text-foreground">
                        <SelectValue placeholder={t('drivers.dialog.independent')} />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border/10 text-foreground">
                        <SelectItem value="__independent__">{t('drivers.dialog.independent')}</SelectItem>
                        {Array.isArray(subcontractors) && subcontractors.map((s) => (
                            <SelectItem key={s.Sub_ID} value={s.Sub_ID}>{s.Sub_Name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {/* เจ้าของสังกัด: โชว์เฉพาะเมื่อเลือกสังกัดแล้ว — คนนี้จะเห็นใบสำคัญจ่ายของสังกัดในแอป */}
                {formData.Sub_ID && (
                  <label className="flex items-start gap-2.5 mt-2 p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.Is_Sub_Owner}
                      onChange={(e) => setFormData({ ...formData, Is_Sub_Owner: e.target.checked })}
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                    <span className="text-sm">
                      <span className="font-bold">เป็นเจ้าของสังกัด (รับใบสำคัญจ่ายของสังกัด)</span>
                      <span className="block text-xs text-muted-foreground mt-0.5">
                        ติ๊กให้คนขับ 1 คนต่อสังกัด — ใบสำคัญจ่ายแบบ &ldquo;รถร่วม&rdquo; จะเข้าบัญชีคนนี้ให้เปิดดูในแอป
                      </span>
                    </span>
                  </label>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-base font-bold font-black uppercase tracking-tight text-muted-foreground ml-1">{t('drivers.dialog.asset_allocation')}</Label>
                <Select value={formData.Vehicle_Plate || "__none__"} onValueChange={(val) => setFormData({ ...formData, Vehicle_Plate: val === "__none__" ? "" : val })}>
                    <SelectTrigger className="h-12 rounded-xl bg-muted/50 border-border/10 text-foreground">
                        <SelectValue placeholder={t('common.no_data')} />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border/10 text-foreground">
                        <SelectItem value="__none__">{t('common.no_data')}</SelectItem>
                        {Array.isArray(vehicles) && vehicles.map((v) => (
                            <SelectItem key={v.Vehicle_Plate} value={v.Vehicle_Plate}>{v.Vehicle_Plate}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>
          </div>

          {/* Section: Financial Interface */}
          <div className="p-6 rounded-3xl bg-muted/50 border border-border/10 space-y-6">
            <div className="flex items-center gap-3">
                 <div className="p-2 bg-emerald-500/20 rounded-xl">
                    <Landmark size={18} className="text-emerald-400" /> 
                 </div>
                 <h4 className="text-base font-bold font-black text-emerald-400 uppercase tracking-normal">Compensation Channel</h4>
            </div>
            
            <div className="space-y-2">
                <Label className="text-base font-bold font-black text-muted-foreground uppercase tracking-tight">{t('drivers.dialog.institution')}</Label>
                <Select value={formData.Bank_Name || "__none__"} onValueChange={(val) => setFormData({ ...formData, Bank_Name: val === "__none__" ? "" : val })}>
                    <SelectTrigger className="h-12 border-border/10 bg-background text-foreground border-border">
                        <SelectValue placeholder={t('common.search')} />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border/10 text-foreground">
                        <SelectItem value="__none__">{t('common.no_data')}</SelectItem>
                        {BANKS.map((b) => (
                            <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label className="text-base font-bold font-black text-muted-foreground uppercase tracking-tight">{t('drivers.dialog.account_serial')}</Label>
                    <Input
                        value={formData.Bank_Account_No}
                        onChange={(e) => setFormData({ ...formData, Bank_Account_No: e.target.value })}
                        placeholder="000-0-00000-0"
                        className="h-12 bg-background border-border text-foreground placeholder:text-muted-foreground"
                    />
                </div>
                <div className="space-y-2">
                    <Label className="text-base font-bold font-black text-muted-foreground uppercase tracking-tight">{t('drivers.dialog.legal_account_name')}</Label>
                    <Input
                        value={formData.Bank_Account_Name}
                        onChange={(e) => setFormData({ ...formData, Bank_Account_Name: e.target.value })}
                        placeholder="Verified Full Name"
                        className="h-12 bg-background border-border text-foreground placeholder:text-muted-foreground"
                    />
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="ID_Card_No" className="text-base font-bold font-black text-muted-foreground tracking-tight">เลขบัตรประชาชน (สำหรับใบสำคัญจ่าย / 50 ทวิ)</Label>
                <Input
                    id="ID_Card_No"
                    inputMode="numeric"
                    autoComplete="off"
                    value={formData.ID_Card_No}
                    onChange={(e) => setFormData({ ...formData, ID_Card_No: e.target.value })}
                    onBlur={() => setFormData(f => ({ ...f, ID_Card_No: formatThaiId(f.ID_Card_No) }))}
                    placeholder="x-xxxx-xxxxx-xx-x"
                    aria-invalid={idCardInvalid}
                    className={`h-12 bg-background border-border text-foreground placeholder:text-muted-foreground font-mono ${idCardInvalid ? 'border-destructive' : ''}`}
                />
                {idCardInvalid && (
                    <p className="text-sm text-destructive">เลขบัตรไม่ถูกต้อง — ต้องเป็นตัวเลข 13 หลักและเลขตรวจสอบหลักสุดท้ายถูกต้อง</p>
                )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button 
                type="button" 
                variant="ghost" 
                onClick={() => setShow(false)}
                className="h-14 px-8 rounded-2xl text-muted-foreground font-black uppercase tracking-tight text-foreground"
            >
              {t('drivers.dialog.abort')}
            </Button>
            <Button 
                type="submit" 
                disabled={loading} 
                className="h-14 px-12 rounded-2xl bg-primary hover:brightness-110 text-primary-foreground font-bold shadow-xl shadow-primary/20 gap-3"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save size={18} />}
              {mode === 'create' ? t('drivers.dialog.execute') : t('drivers.dialog.sync')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

