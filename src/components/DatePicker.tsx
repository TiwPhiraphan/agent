import { useEffect, useRef, useState } from 'react'

function getBangkokToday(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date())
}

function startOfMonth(date: string): string {
    return `${date.slice(0, 7)}-01`
}

function shiftMonth(date: string, amount: number): string {
    const [year, month] = date.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1 + amount, 1)).toISOString().slice(0, 10)
}

function getCalendarDays(month: string): string[] {
    const [year, monthNumber] = month.split('-').map(Number)
    const first = new Date(Date.UTC(year, monthNumber - 1, 1))
    const firstVisible = new Date(first)
    firstVisible.setUTCDate(1 - first.getUTCDay())
    return Array.from({ length: 42 }, (_, index) => {
        const date = new Date(firstVisible)
        date.setUTCDate(firstVisible.getUTCDate() + index)
        return date.toISOString().slice(0, 10)
    })
}

function formatMonthLabel(date: string): string {
    return new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        month: 'long',
        year: 'numeric',
    }).format(new Date(`${date}T12:00:00+07:00`))
}

function formatDisplayDate(date: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
    const [year, month, day] = date.split('-')
    return `${day}/${month}/${year}`
}

export interface DatePickerProps {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    ariaLabel?: string
    clearable?: boolean
    align?: 'left' | 'right'
    className?: string
}

export function DatePicker({
    value,
    onChange,
    placeholder = 'เลือกวันที่',
    ariaLabel = 'เลือกวันที่',
    clearable = false,
    align = 'left',
    className = 'h-10 rounded-lg border-slate-200 bg-white px-3 text-sm text-slate-800',
}: DatePickerProps) {
    const [open, setOpen] = useState(false)
    const today = getBangkokToday()
    const [calendarMonth, setCalendarMonth] = useState(() =>
        startOfMonth(value || today),
    )
    const pickerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        function handlePointerDown(event: PointerEvent) {
            if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
                setOpen(false)
            }
        }
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', handlePointerDown)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [open])

    function toggleOpen() {
        if (!open) {
            setCalendarMonth(startOfMonth(value || getBangkokToday()))
        }
        setOpen((current) => !current)
    }

    function selectDate(date: string) {
        onChange(date)
        setOpen(false)
    }

    const displayValue = formatDisplayDate(value)
    const days = getCalendarDays(calendarMonth)

    return (
        <div ref={pickerRef} className="relative min-w-0">
            <div className="relative flex items-center">
                <button
                    type="button"
                    aria-label={ariaLabel}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    onClick={toggleOpen}
                    className={`flex w-full min-w-0 cursor-pointer items-center gap-2 border text-left outline-hidden transition hover:border-[#9BCBC3] focus:border-[#168579] focus:ring-3 focus:ring-[#168579]/15 ${clearable && displayValue ? 'pe-8' : ''} ${className}`}
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        className="size-4 shrink-0 text-[#168579]"
                        aria-hidden="true"
                    >
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path strokeLinecap="round" d="M16 3v4M8 3v4M3 10h18" />
                    </svg>
                    <span
                        className={`min-w-0 flex-1 truncate tabular-nums ${displayValue ? 'text-slate-800' : 'text-slate-400'}`}
                    >
                        {displayValue || placeholder}
                    </span>
                    {!(clearable && displayValue) ? (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                        </svg>
                    ) : null}
                </button>
                {clearable && displayValue ? (
                    <button
                        type="button"
                        aria-label="ล้างวันที่"
                        onClick={(event) => {
                            event.stopPropagation()
                            onChange('')
                        }}
                        className="absolute inset-y-0 end-2 flex cursor-pointer items-center justify-center rounded-md px-1 text-slate-400 transition hover:text-slate-700"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-3.5" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="m6 6 12 12M18 6 6 18" />
                        </svg>
                    </button>
                ) : null}
            </div>

            {open ? (
                <div
                    role="dialog"
                    aria-label={ariaLabel}
                    className={`absolute top-full z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl ${align === 'right' ? 'right-0' : 'left-0'}`}
                >
                    <div className="mb-2.5 flex items-center justify-between">
                        <button
                            type="button"
                            aria-label="เดือนก่อนหน้า"
                            onClick={() => setCalendarMonth((current) => shiftMonth(current, -1))}
                            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
                            </svg>
                        </button>
                        <h4 className="text-sm font-semibold text-slate-700">
                            {formatMonthLabel(calendarMonth)}
                        </h4>
                        <button
                            type="button"
                            aria-label="เดือนถัดไป"
                            onClick={() => setCalendarMonth((current) => shiftMonth(current, 1))}
                            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
                            </svg>
                        </button>
                    </div>

                    <div className="grid grid-cols-7 text-center text-[10px] font-medium text-slate-400">
                        {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((weekday) => (
                            <span key={weekday} className="py-1">
                                {weekday}
                            </span>
                        ))}
                    </div>

                    <div className="mt-0.5 grid grid-cols-7 gap-y-1">
                        {days.map((date) => {
                            const selected = date === value
                            const isToday = date === today
                            const outsideMonth = date.slice(0, 7) !== calendarMonth.slice(0, 7)
                            return (
                                <button
                                    key={date}
                                    type="button"
                                    aria-label={formatDisplayDate(date)}
                                    aria-pressed={selected}
                                    onClick={() => selectDate(date)}
                                    className={`mx-auto flex size-8 cursor-pointer items-center justify-center rounded-full text-xs tabular-nums transition ${selected
                                        ? 'bg-[#168579] font-semibold text-white'
                                        : isToday
                                            ? 'bg-[#E5F3F0] font-semibold text-[#126E65] ring-1 ring-[#168579]/30 hover:bg-[#D4ECE7]'
                                            : outsideMonth
                                                ? 'text-slate-300 hover:bg-slate-100'
                                                : 'text-slate-700 hover:bg-slate-100'
                                        }`}
                                >
                                    {Number(date.slice(-2))}
                                </button>
                            )
                        })}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <button
                            type="button"
                            onClick={() => selectDate(getBangkokToday())}
                            className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-[#168579] transition hover:bg-[#F0F8F6]"
                        >
                            วันนี้
                        </button>
                        {clearable && value ? (
                            <button
                                type="button"
                                onClick={() => {
                                    onChange('')
                                    setOpen(false)
                                }}
                                className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                            >
                                ล้างวันที่
                            </button>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    )
}
