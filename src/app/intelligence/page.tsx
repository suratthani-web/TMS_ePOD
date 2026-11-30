"use client"

import { useState, useEffect } from "react"
import { DashboardLayout } from "@/components/layout/dashboard-layout"
import { PremiumCard } from "@/components/ui/premium-card"
import { PremiumButton } from "@/components/ui/premium-button"
import { Input } from "@/components/ui/input"
import { Send, Bot, User, Loader2, Zap, ShieldCheck, Activity, Target } from "lucide-react"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/components/providers/language-provider"

export default function ChatPage() {
    const { t } = useLanguage()
    const [messages, setMessages] = useState<{role: 'bot'|'user', content: string}[]>([])
    const [input, setInput] = useState("")
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        setMessages([{ role: 'bot', content: t('intelligence.initial_message') }])
    }, [t])

    const handleSend = async (overrideMsg?: string) => {
        const messageToSend = overrideMsg || input
        if (!messageToSend.trim() || loading) return
 
        const userMsg = messageToSend.trim()
        setInput("")
        setMessages(prev => [...prev, { role: 'user', content: userMsg }])
        setLoading(true)
 
        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                body: JSON.stringify({ message: userMsg }),
                headers: { 'Content-Type': 'application/json' }
            })
            const data = await res.json()
            setMessages(prev => [...prev, { role: 'bot', content: data.response || t('intelligence.error_protocol') }])
        } catch {
            setMessages(prev => [...prev, { role: 'bot', content: t('intelligence.system_offline') }])
        } finally {
            setLoading(false)
        }
    }

    return (
        <DashboardLayout>
            <div className="max-w-5xl mx-auto h-[calc(100vh-100px)] lg:h-[calc(100vh-140px)] flex flex-col gap-4 lg:gap-8 pb-4 lg:pb-8">
                {/* Tactical Intelligence Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10 bg-background/60 backdrop-blur-3xl p-6 lg:p-10 rounded-2xl lg:rounded-[3.5rem] border border-border/5 shadow-2xl relative group ring-1 ring-border/5 hover:ring-primary/20 transition-all duration-700">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 blur-[100px] pointer-events-none" />
                    
                    <div className="relative z-10 space-y-3 lg:space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-primary/20 rounded-xl shadow-lg">
                                <Bot className="text-primary" size={20} />
                            </div>
                            <h2 className="text-base font-bold font-black text-primary uppercase tracking-[0.4em]">{t('intelligence.neural_core')}</h2>
                        </div>
                        <h1 className="text-3xl lg:text-5xl font-black text-foreground tracking-tighter flex items-center gap-5 uppercase premium-text-gradient">
                            {t('intelligence.title')}
                        </h1>
                        <p className="text-muted-foreground font-bold text-lg font-bold lg:text-xl tracking-wide opacity-80 uppercase tracking-widest italic">{t('intelligence.subtitle')}</p>
                    </div>

                    <div className="flex items-center gap-4 bg-muted/50 p-3 lg:p-4 rounded-xl lg:rounded-2xl border border-border/10 backdrop-blur-md relative z-10 w-fit">
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-[0_0_12px_rgba(255,30,133,1)]" />
                            <span className="text-base font-bold font-black text-primary uppercase tracking-widest leading-none">{t('intelligence.core_active')}</span>
                        </div>
                    </div>
                </div>

                <div className="flex-1 flex flex-col gap-6 overflow-hidden">
                    <PremiumCard className="flex-1 flex flex-col bg-background/40 backdrop-blur-3xl border border-border/5 shadow-3xl rounded-2xl lg:rounded-[3.5rem] overflow-hidden relative group/chat">
                        <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.02] to-transparent pointer-events-none" />
                        
                        {/* Status Bar */}
                        <div className="px-6 lg:px-10 py-3 lg:py-4 bg-muted/30 border-b border-border/5 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <Activity size={12} className="text-primary animate-pulse" />
                                <span className="text-base font-bold font-black text-muted-foreground uppercase tracking-[0.4em]">{t('intelligence.uplink_stable')}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <ShieldCheck size={12} className="text-emerald-500" />
                                <span className="text-base font-bold font-black text-emerald-500/60 uppercase tracking-[0.3em]">{t('intelligence.secure_grid')}</span>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-6 lg:space-y-8 p-6 lg:p-10 custom-scrollbar pr-4">
                            {messages.length === 1 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-4 mb-8 lg:mb-12">
                                    {[
                                        { label: t('intelligence.chips.financial'), query: t('intelligence.queries.financial'), icon: Activity },
                                        { label: t('intelligence.chips.integrity'), query: t('intelligence.queries.integrity'), icon: ShieldCheck },
                                        { label: t('intelligence.chips.alerts'), query: t('intelligence.queries.alerts'), icon: Zap },
                                        { label: t('intelligence.chips.esg'), query: t('intelligence.queries.esg'), icon: Target },
                                        { label: t('intelligence.chips.performance'), query: t('intelligence.queries.performance'), icon: Bot },
                                        { label: t('intelligence.chips.mission'), query: t('intelligence.queries.mission'), icon: User },
                                    ].map((chip, i) => (
                                        <button 
                                            key={i}
                                            onClick={() => handleSend(chip.query)}
                                            className="p-4 lg:p-6 bg-muted/40 border border-border/5 rounded-xl lg:rounded-[2rem] text-left hover:bg-primary/10 hover:border-primary/30 transition-all group/chip flex items-center gap-4 shadow-xl"
                                        >
                                            <div className="p-2 lg:p-3 bg-muted/50 rounded-lg lg:rounded-xl text-muted-foreground group-hover/chip:text-primary transition-colors border border-border/5 group-hover/chip:scale-110 duration-500">
                                                <chip.icon size={16} strokeWidth={2.5} className="lg:w-[18px] lg:h-[18px]" />
                                            </div>
                                            <p className="text-base font-bold lg:text-base font-bold font-black text-muted-foreground group-hover/chip:text-foreground uppercase tracking-widest transition-colors leading-tight italic">{chip.label}</p>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {messages.map((msg, i) => (
                                <div key={i} className={cn(
                                    "flex items-end gap-3 lg:gap-5",
                                    msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                                )}>
                                    <div className={cn(
                                        "w-10 h-10 lg:w-12 lg:h-12 rounded-xl lg:rounded-2xl flex items-center justify-center shrink-0 border shadow-2xl shadow-xl",
                                        msg.role === 'user' 
                                            ? 'bg-primary border-primary/20 text-primary-foreground' 
                                            : 'bg-muted/50 border-border/10 text-primary'
                                    )}>
                                        {msg.role === 'user' ? <User size={18} strokeWidth={2.5} className="lg:w-5 lg:h-5" /> : <Bot size={18} strokeWidth={2.5} className="lg:w-5 lg:h-5" />}
                                    </div>
                                    <div className={cn(
                                        "max-w-[85%] lg:max-w-[75%] p-5 lg:p-8 rounded-xl lg:rounded-[2.5rem] relative group/msg transition-all duration-300 shadow-3xl",
                                        msg.role === 'user' 
                                        ? 'bg-primary text-primary-foreground rounded-br-none shadow-primary/10' 
                                        : 'bg-muted/40 text-muted-foreground border border-border/5 rounded-bl-none'
                                    )}>
                                        <div className="text-[12px] lg:text-[13px] font-black leading-relaxed whitespace-pre-wrap uppercase tracking-tight italic">
                                            {msg.content}
                                        </div>
                                        <div className={cn(
                                            "absolute bottom-[-16px] lg:bottom-[-20px] text-[7px] lg:text-base font-bold font-black opacity-20 uppercase tracking-[0.2em] italic",
                                            msg.role === 'user' ? 'right-0' : 'left-0'
                                        )}>
                                            {msg.role === 'user' ? t('common.elite_force') : t('common.intel_engine')}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div className="flex justify-start items-end gap-3 lg:gap-5">
                                    <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-xl lg:rounded-2xl bg-muted/50 border border-border/10 flex items-center justify-center text-primary animate-pulse">
                                        <Bot size={18} strokeWidth={2.5} className="lg:w-5 lg:h-5" />
                                    </div>
                                    <div className="bg-white/[0.01] border border-border/5 p-5 lg:p-8 rounded-xl lg:rounded-[2.5rem] rounded-bl-none flex gap-3 lg:gap-4 items-center shadow-2xl relative">
                                        <div className="relative">
                                            <Loader2 className="w-5 h-5 lg:w-6 lg:h-6 animate-spin text-primary" strokeWidth={3} />
                                            <div className="absolute inset-0 blur-md bg-primary/20 animate-pulse" />
                                        </div>
                                        <span className="text-base font-bold lg:text-base font-bold font-black uppercase tracking-[0.5em] text-primary italic">{t('intelligence.processing')}</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Tactical Input Area */}
                        <div className="p-6 lg:p-10 bg-muted/30 border-t border-border/5">
                            <div className="flex gap-4 lg:gap-6 relative max-w-4xl mx-auto items-center">
                                <div className="flex-1 relative group h-14 lg:h-20">
                                    <div className="absolute inset-0 bg-primary/5 rounded-2xl lg:rounded-3xl blur-2xl opacity-0 group-focus-within:opacity-100 transition-opacity pointer-events-none" />
                                    <Input 
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                        placeholder={t('intelligence.placeholder')}
                                        className="h-full rounded-xl lg:rounded-2xl bg-background border-border/5 text-foreground placeholder:text-muted-foreground pl-6 lg:pl-10 pr-16 lg:pr-20 focus-visible:ring-primary/40 focus:border-primary/50 transition-all text-base font-bold lg:text-xl font-black uppercase tracking-widest shadow-inner italic"
                                    />
                                    <div className="absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 flex items-center gap-2 pointer-events-none opacity-20">
                                        <span className="text-[7px] lg:text-base font-bold font-black hidden sm:block">ENT</span>
                                        <div className="w-0.5 h-2 lg:w-1 lg:h-3 bg-white/50 hidden sm:block" />
                                    </div>
                                </div>
                                <PremiumButton 
                                    onClick={() => handleSend()}
                                    disabled={loading || !input.trim()}
                                    className="h-14 w-14 lg:h-20 lg:w-20 rounded-xl lg:rounded-2xl bg-primary hover:bg-primary/80 text-primary-foreground shadow-xl shadow-primary/20 transition-all hover:scale-110 active:scale-95 flex items-center justify-center shrink-0"
                                >
                                    <Send size={20} strokeWidth={3} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform lg:w-6 lg:h-6" />
                                </PremiumButton>
                            </div>
                        </div>
                    </PremiumCard>
                </div>

                <div className="text-center opacity-40">
                    <p className="inline-flex items-center gap-3 px-6 py-2 bg-muted/50 rounded-full border border-border/5 text-base font-bold font-black text-muted-foreground uppercase tracking-[0.6em]">
                        <Zap size={14} className="text-primary" /> {t('intelligence.unit_stable')}
                    </p>
                </div>
            </div>
        </DashboardLayout>
    )
}

