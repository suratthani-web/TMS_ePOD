"use client"

import * as React from "react"
import { motion } from "framer-motion"
import { Sidebar } from "./sidebar"
import { Header } from "./header"

interface DashboardLayoutProps {
  children: React.ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
  const [isMounted, setIsMounted] = React.useState(false)
  // Tracks whether the user has explicitly toggled the sidebar this device.
  const hasManualPref = React.useRef(false)

  // Load state on mount
  React.useEffect(() => {
    const saved = localStorage.getItem("sidebar_collapsed")
    if (saved !== null) {
      hasManualPref.current = true
      setSidebarCollapsed(saved === "true")
    } else if (localStorage.getItem("sidebar_is_customer") === "true") {
      // Known customer (from cache) → start collapsed to avoid the sidebar
      // flashing open on login. No manual pref is saved, so this stays automatic.
      setSidebarCollapsed(true)
    }
    setIsMounted(true)
  }, [])

  // Close mobile drawer on Escape
  React.useEffect(() => {
    if (!mobileMenuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [mobileMenuOpen])

  const handleToggle = () => {
    hasManualPref.current = true
    const newState = !sidebarCollapsed
    setSidebarCollapsed(newState)
    localStorage.setItem("sidebar_collapsed", String(newState))
  }

  // Called by the sidebar once it resolves whether the user is a customer.
  // Covers the very first login, where no cached customer flag exists yet.
  const handleCustomerResolved = React.useCallback((isCust: boolean) => {
    if (isCust && !hasManualPref.current && localStorage.getItem("sidebar_collapsed") === null) {
      setSidebarCollapsed(true)
    }
  }, [])

  return (
    <div className="h-screen w-full bg-background text-foreground transition-colors duration-300 selection:bg-primary/30 font-sans overflow-hidden flex flex-col">
      {/* Header (Top Level) */}
      <Header
        sidebarCollapsed={sidebarCollapsed}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      {/* Mobile Sidebar Drawer (< lg) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[70] lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="เมนูนำทาง"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">
            <Sidebar
              collapsed={false}
              onToggle={() => setMobileMenuOpen(false)}
              onCustomerResolved={handleCustomerResolved}
              isMobileDrawer
            />
          </div>
        </div>
      )}

      <div className="relative flex flex-1 h-full overflow-hidden">
        {/* Desktop Sidebar Space Controller (This pushes the content) */}
        <div
          className="hidden lg:block h-full shrink-0 transition-all duration-500 ease-in-out relative z-30"
          style={{ width: sidebarCollapsed ? '80px' : '240px' }}
        >
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggle={handleToggle}
            onCustomerResolved={handleCustomerResolved}
          />
        </div>

        {/* Main Content Area (Independent Scroll) */}
        <motion.main
            initial={{ opacity: 0 }}
            animate={isMounted ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="flex-1 h-full overflow-y-auto custom-scrollbar pt-20 relative z-20"
        >
            <div className="relative">
                <div className="p-4 lg:p-6 max-w-[2000px] min-h-full">
                    {children}
                </div>
            </div>
        </motion.main>
      </div>
      {/* <GlobalAIAssistant /> */}
    </div>
  )
}
