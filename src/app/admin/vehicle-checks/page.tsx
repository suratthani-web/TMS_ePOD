import { createAdminClient } from "@/utils/supabase/server"
import { ChecksClient } from "./checks-client"
import { ShieldCheck } from "lucide-react"

export const revalidate = 0

export default async function AdminVehicleChecksPage() {
    const supabase = createAdminClient()
    
    try {
        const { data: checks } = await supabase
            .from('Vehicle_Checks')
            .select('*')
            .order('Check_Date', { ascending: false })
            .limit(100)

        return (
            <ChecksClient checks={checks || []} />
        )
    } catch {
        return (
            <div className="p-20 text-center space-y-6">
                <ShieldCheck size={64} className="mx-auto text-primary animate-pulse" />
                <h1 className="text-3xl font-black text-foreground tracking-tight">ไม่สามารถโหลดข้อมูลได้</h1>
                <p className="text-muted-foreground font-bold text-lg">ไม่สามารถโหลดข้อมูลการตรวจสภาพรถได้ กรุณาลองใหม่อีกครั้ง</p>
            </div>
        )
    }
}

