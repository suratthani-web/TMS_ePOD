"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Bot, X, Send, Loader2, Minimize2, Maximize2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { Fragment, type ReactNode } from "react"

// ── Lightweight markdown renderer (no dependency) ──────────────────
// Handles: **bold**, *italic*/_italic_, `code`, - / * bullets, 1. numbered
// lists, ### headings, and line breaks. Good enough for AI chat replies.
function renderInline(text: string, keyPrefix: string): ReactNode[] {
    const nodes: ReactNode[] = []
    // Split on bold, italic, and inline code while keeping delimiters
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_)/g
    const parts = text.split(regex)
    parts.forEach((part, i) => {
        const key = `${keyPrefix}-${i}`
        if (/^\*\*[^*]+\*\*$/.test(part)) {
            nodes.push(<strong key={key} className="font-bold">{part.slice(2, -2)}</strong>)
        } else if (/^`[^`]+`$/.test(part)) {
            nodes.push(<code key={key} className="px-1.5 py-0.5 rounded bg-muted/60 text-[0.9em] font-mono">{part.slice(1, -1)}</code>)
        } else if (/^\*[^*]+\*$/.test(part) || /^_[^_]+_$/.test(part)) {
            nodes.push(<em key={key} className="italic">{part.slice(1, -1)}</em>)
        } else if (part) {
            nodes.push(<Fragment key={key}>{part}</Fragment>)
        }
    })
    return nodes
}

function MarkdownLite({ text }: { text: string }) {
    const lines = text.split('\n')
    const blocks: ReactNode[] = []
    let list: { ordered: boolean; items: string[] } | null = null

    const flushList = (key: string) => {
        if (!list) return
        const items = list.items.map((it, i) => (
            <li key={`${key}-li-${i}`} className="ml-1">{renderInline(it, `${key}-li-${i}`)}</li>
        ))
        blocks.push(list.ordered
            ? <ol key={key} className="list-decimal pl-5 space-y-1 my-1">{items}</ol>
            : <ul key={key} className="list-disc pl-5 space-y-1 my-1">{items}</ul>)
        list = null
    }

    lines.forEach((raw, idx) => {
        const line = raw.trimEnd()
        const key = `blk-${idx}`
        const bullet = line.match(/^\s*[-*]\s+(.*)$/)
        const numbered = line.match(/^\s*\d+\.\s+(.*)$/)
        const heading = line.match(/^\s*(#{1,3})\s+(.*)$/)

        if (bullet) {
            if (!list || list.ordered) flushList(`${key}-pre`)
            list = list && !list.ordered ? list : { ordered: false, items: [] }
            list.items.push(bullet[1])
        } else if (numbered) {
            if (!list || !list.ordered) flushList(`${key}-pre`)
            list = list && list.ordered ? list : { ordered: true, items: [] }
            list.items.push(numbered[1])
        } else if (heading) {
            flushList(`${key}-pre`)
            blocks.push(<div key={key} className="font-bold text-[1.05em] mt-2 mb-1">{renderInline(heading[2], key)}</div>)
        } else if (line.trim() === '') {
            flushList(`${key}-pre`)
        } else {
            flushList(`${key}-pre`)
            blocks.push(<p key={key} className="leading-relaxed">{renderInline(line, key)}</p>)
        }
    })
    flushList('blk-final')

    return <div className="space-y-1.5">{blocks}</div>
}

type PendingAction = { name: string; args: Record<string, unknown>; summary: string; title?: string; cancelMessage?: string }
const ACTION_SENTINEL = "@@ACTION@@"

export function GlobalAIAssistant() {
    const [isOpen, setIsOpen] = useState(false)
    const [isMinimized, setIsMinimized] = useState(false)
    const [messages, setMessages] = useState<{role: 'bot'|'user', content: string}[]>([])
    const [input, setInput] = useState("")
    const [loading, setLoading] = useState(false)
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
    const scrollRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (messages.length === 0) {
            setMessages([{ role: 'bot', content: "สวัสดีครับ! ผมผู้ช่วย AI ยินดีดูแลคุณ สามารถสอบถามข้อมูล รายได้ งาน หรือสถานะรถได้ทันทีครับ" }])
        }
    }, [messages.length])

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
    }, [messages, loading])

    const handleSend = async () => {
        if (!input.trim() || loading) return
        const userMsg = input.trim()
        setInput("")
        // Snapshot prior conversation (excluding the greeting) to send as context
        const history = messages
            .filter(m => m.content)
            .slice(-8)
            .map(m => ({ role: m.role, content: m.content }))
        setMessages(prev => [...prev, { role: 'user', content: userMsg }])
        setLoading(true)

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                body: JSON.stringify({ message: userMsg, history, stream: true }),
                headers: { 'Content-Type': 'application/json' }
            })

            const contentType = res.headers.get('Content-Type') || ''

            // Streamed text/plain response
            if (res.body && contentType.includes('text/plain')) {
                const reader = res.body.getReader()
                const decoder = new TextDecoder()
                let acc = ""
                let started = false
                let isAction = false
                while (true) {
                    const { done, value } = await reader.read()
                    if (done) break
                    acc += decoder.decode(value, { stream: true })
                    // Function-call turn: hold the "@@ACTION@@{json}" chunk and
                    // show a confirm card instead of rendering it as text.
                    if (!isAction && acc.startsWith(ACTION_SENTINEL)) isAction = true
                    if (isAction || acc.length < ACTION_SENTINEL.length) continue
                    if (!started) {
                        started = true
                        setLoading(false)
                        setMessages(prev => [...prev, { role: 'bot', content: acc }])
                    } else {
                        setMessages(prev => {
                            const copy = [...prev]
                            copy[copy.length - 1] = { role: 'bot', content: acc }
                            return copy
                        })
                    }
                }
                if (isAction) {
                    try {
                        setPendingAction(JSON.parse(acc.slice(ACTION_SENTINEL.length)) as PendingAction)
                    } catch {
                        setMessages(prev => [...prev, { role: 'bot', content: "ไม่สามารถอ่านคำสั่งได้ กรุณาลองใหม่" }])
                    }
                } else if (!started) {
                    setMessages(prev => [...prev, { role: 'bot', content: acc || "ขออภัยครับ ไม่ได้รับข้อมูลตอบกลับ" }])
                }
            } else {
                // JSON fallback (SafeMode / errors / pendingAction)
                const data = await res.json()
                if (data?.pendingAction) {
                    setPendingAction(data.pendingAction as PendingAction)
                } else {
                    setMessages(prev => [...prev, { role: 'bot', content: data.response || "ขออภัยครับ เกิดข้อผิดพลาดในการประมวลผล" }])
                }
            }
        } catch {
            setMessages(prev => [...prev, { role: 'bot', content: "การเชื่อมต่อขัดข้อง กรุณาลองใหม่ครู่เดียวครับ" }])
        } finally {
            setLoading(false)
        }
    }

    const confirmAction = async () => {
        if (!pendingAction || loading) return
        const action = pendingAction
        setPendingAction(null)
        setLoading(true)
        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: 'confirm', confirm: { name: action.name, args: action.args } })
            })
            const data = await res.json().catch(() => ({}))
            setMessages(prev => [...prev, { role: 'bot', content: String(data?.response || "ดำเนินการเสร็จสิ้น") }])
        } catch {
            setMessages(prev => [...prev, { role: 'bot', content: "การเชื่อมต่อขัดข้อง กรุณาลองใหม่ครู่เดียวครับ" }])
        } finally {
            setLoading(false)
        }
    }

    const cancelAction = () => {
        const msg = pendingAction?.cancelMessage || "ยกเลิกแล้วครับ"
        setPendingAction(null)
        setMessages(prev => [...prev, { role: 'bot', content: msg }])
    }

    return (
        <div className="fixed bottom-4 right-4 lg:bottom-10 lg:right-10 z-[1001] pointer-events-none">
            <div className="pointer-events-auto flex flex-col items-end">
                <AnimatePresence>
                    {isOpen && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 20, transformOrigin: 'bottom right' }}
                            animate={{ 
                                opacity: 1, 
                                scale: 1, 
                                y: 0,
                                height: isMinimized ? '80px' : (typeof window !== 'undefined' && window.innerWidth < 1024 ? '500px' : '600px'),
                                width: isMinimized ? (typeof window !== 'undefined' && window.innerWidth < 640 ? '240px' : '300px') : (typeof window !== 'undefined' && window.innerWidth < 640 ? 'calc(100vw - 32px)' : '450px')
                            }}
                            exit={{ opacity: 0, scale: 0.9, y: 20 }}
                            className={cn(
                                "mb-4 lg:mb-6 bg-background/98 backdrop-blur-3xl border border-border/20 rounded-[2rem] shadow-[0_40px_80px_rgba(0,0,0,0.4)] flex flex-col overflow-hidden",
                                isMinimized && "rounded-full"
                            )}
                        >
                            {/* Header */}
                            <div className="p-5 lg:p-6 bg-muted/20 border-b border-border/5 flex items-center justify-between shrink-0">
                                <div className="flex items-center gap-3 lg:gap-4">
                                    <div className="relative">
                                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20 text-primary">
                                            <Bot size={20} strokeWidth={2} />
                                        </div>
                                        <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-background" />
                                    </div>
                                    <div>
                                        <h3 className="text-base lg:text-lg font-bold text-foreground leading-tight">ผู้ช่วย AI อัจฉริยะ</h3>
                                        <div className="flex items-center gap-2">
                                            <div className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Online</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-full"
                                        onClick={() => setIsMinimized(!isMinimized)}
                                    >
                                        {isMinimized ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
                                    </Button>
                                    <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-8 w-8 text-muted-foreground hover:text-rose-500 rounded-full"
                                        onClick={() => setIsOpen(false)}
                                    >
                                        <X size={16} />
                                    </Button>
                                </div>
                            </div>

                            {!isMinimized && (
                                <>
                                    {/* Messages Area */}
                                    <div 
                                        ref={scrollRef}
                                        className="flex-1 overflow-y-auto p-5 lg:p-6 space-y-5 custom-scrollbar bg-slate-50/20"
                                    >
                                        {messages.map((msg, i) => (
                                            <div key={i} className={cn(
                                                "flex items-start gap-3",
                                                msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                                            )}>
                                                <div className={cn(
                                                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border shadow-sm",
                                                    msg.role === 'user' ? 'bg-primary border-primary/20 text-white' : 'bg-white border-border/10 text-primary'
                                                )}>
                                                    {msg.role === 'user' ? 'U' : <Bot size={16} />}
                                                </div>
                                                <div className={cn(
                                                    "max-w-[85%] lg:max-w-[80%] p-4 lg:p-5 rounded-2xl text-[15px] lg:text-base font-medium leading-relaxed tracking-wide",
                                                    msg.role === 'user' 
                                                        ? 'bg-gradient-to-br from-primary to-primary/90 text-white rounded-tr-none shadow-md' 
                                                        : 'bg-white border border-border/20 text-foreground rounded-tl-none shadow-sm'
                                                )}>
                                                    {msg.role === 'bot'
                                                        ? <MarkdownLite text={msg.content} />
                                                        : msg.content}
                                                </div>
                                            </div>
                                        ))}
                                        {loading && (
                                            <div className="flex items-start gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-white border border-border/10 flex items-center justify-center text-primary">
                                                    <Bot size={16} />
                                                </div>
                                                <div className="bg-white border border-border/20 p-4 lg:p-5 rounded-2xl rounded-tl-none flex gap-3 items-center shadow-sm">
                                                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                                    <span className="text-sm font-bold text-muted-foreground italic">กำลังค้นหาข้อมูลพรีเมียมให้คุณ...</span>
                                                </div>
                                            </div>
                                        )}
                                        {pendingAction && (
                                            <div className="flex items-start gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                                                    <Bot size={16} />
                                                </div>
                                                <div className="max-w-[85%] bg-primary/5 border border-primary/30 p-4 rounded-2xl rounded-tl-none space-y-3 shadow-sm">
                                                    <p className="text-sm font-black text-primary">{pendingAction.title || "ยืนยันการดำเนินการ?"}</p>
                                                    <pre className="text-sm font-medium whitespace-pre-wrap leading-relaxed text-foreground font-sans">{pendingAction.summary}</pre>
                                                    <div className="flex gap-2 pt-1">
                                                        <button onClick={confirmAction} disabled={loading} className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-90 active:scale-95 transition-all disabled:opacity-50">✅ ยืนยัน</button>
                                                        <button onClick={cancelAction} disabled={loading} className="px-4 py-2 rounded-xl border border-border bg-background text-sm font-bold hover:bg-muted/60 active:scale-95 transition-all disabled:opacity-50">ยกเลิก</button>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Input Area */}
                                    <div className="p-5 lg:p-6 border-t border-border/10 bg-background">
                                        <div className="flex gap-3 relative">
                                            <Input 
                                                value={input}
                                                onChange={(e) => setInput(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                                placeholder="พิมพ์คำสั่งหรือถามคำถามกับ AI..." 
                                                className="flex-1 bg-muted/30 border-border/20 text-foreground placeholder:text-muted-foreground h-12 lg:h-14 rounded-xl text-base font-medium focus:ring-primary/10 transition-all shadow-inner"
                                            />
                                            <Button 
                                                onClick={handleSend}
                                                disabled={loading || !input.trim()}
                                                className="w-12 h-12 rounded-xl bg-primary hover:bg-primary/90 text-white shrink-0 shadow-md active:scale-95 transition-all"
                                            >
                                                <Send size={18} />
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* FAB Bubble */}
                {!isOpen && (
                    <motion.button
                        layoutId="ai-bubble"
                        onClick={() => setIsOpen(true)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        className="w-16 h-16 lg:w-20 lg:h-20 rounded-2xl lg:rounded-[2rem] bg-primary text-primary-foreground shadow-[0_20px_40px_rgba(255,30,133,0.4)] flex items-center justify-center relative group overflow-hidden border-2 border-border/20"
                    >
                        <div className="absolute inset-0 bg-gradient-to-tr from-white/20 to-transparent pointer-events-none" />
                        <Bot size={24} strokeWidth={2.5} className="group-hover:rotate-12 transition-transform duration-500 lg:w-8 lg:h-8" />
                        
                        {/* Glow Effect */}
                        <div className="absolute inset-0 bg-muted/80 blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
                    </motion.button>
                )}
            </div>
        </div>
    )
}

