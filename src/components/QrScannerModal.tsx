import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

type QrScannerModalProps = {
    open: boolean
    onClose: () => void
    onScan: (pno: string) => 'added' | 'duplicate'
}

type PausedScanState = {
    pno: string
    outcome: 'added' | 'duplicate'
} | null

export default function QrScannerModal({ open, onClose, onScan }: QrScannerModalProps) {
    if (!open) return null
    return <QrScannerDialog onClose={onClose} onScan={onScan} />
}

function QrScannerDialog({
    onClose,
    onScan,
}: {
    onClose: () => void
    onScan: (pno: string) => 'added' | 'duplicate'
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null)
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const onScanRef = useRef(onScan)
    const pausedRef = useRef(false)

    useEffect(() => {
        onScanRef.current = onScan
    }, [onScan])

    const [cameraError, setCameraError] = useState<string | null>(null)
    const [pausedScan, setPausedScan] = useState<PausedScanState>(null)
    const [warnNote, setWarnNote] = useState<string | null>(null)
    const [scannedCount, setScannedCount] = useState(0)

    const resumeScanning = () => {
        if (!pausedRef.current) return
        pausedRef.current = false
        setPausedScan(null)
        setWarnNote(null)
    }

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [onClose])

    useEffect(() => {
        let active = true
        let stream: MediaStream | null = null
        let rafId = 0

        const playBeep = (isDuplicate: boolean) => {
            try {
                const AudioCtx = window.AudioContext
                if (!AudioCtx) return
                const ctx = new AudioCtx()
                const osc = ctx.createOscillator()
                const gain = ctx.createGain()
                osc.type = 'sine'
                osc.frequency.value = isDuplicate ? 523.25 : 1046.5
                gain.gain.value = 0.08
                osc.connect(gain)
                gain.connect(ctx.destination)
                osc.start()
                osc.stop(ctx.currentTime + 0.09)
                osc.onended = () => {
                    void ctx.close().catch(() => undefined)
                }
            } catch {
                // Ignore audio errors
            }
        }

        const startCamera = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง')
                return
            }

            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: 'environment' },
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                    },
                    audio: false,
                })

                if (!active) {
                    stream.getTracks().forEach((track) => track.stop())
                    return
                }

                const video = videoRef.current
                if (!video) return
                video.srcObject = stream
                await video.play()

                const tick = () => {
                    if (!active) return
                    const v = videoRef.current
                    const canvas = canvasRef.current
                    if (
                        !pausedRef.current &&
                        v &&
                        canvas &&
                        v.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA
                    ) {
                        const width = v.videoWidth
                        const height = v.videoHeight
                        if (width > 0 && height > 0) {
                            if (canvas.width !== width) canvas.width = width
                            if (canvas.height !== height) canvas.height = height
                            const ctx = canvas.getContext('2d', { willReadFrequently: true })
                            if (ctx) {
                                ctx.drawImage(v, 0, 0, width, height)
                                const imageData = ctx.getImageData(0, 0, width, height)
                                const decoded = jsQR(imageData.data, width, height, {
                                    inversionAttempts: 'dontInvert',
                                })
                                if (decoded?.data) {
                                    const raw = decoded.data.trim().toUpperCase()
                                    if (raw) {
                                        if (raw.startsWith('TH')) {
                                            pausedRef.current = true
                                            const outcome = onScanRef.current(raw)
                                            playBeep(outcome === 'duplicate')
                                            if (outcome === 'added') {
                                                setScannedCount((c) => c + 1)
                                            }
                                            setWarnNote(null)
                                            setPausedScan({ pno: raw, outcome })
                                        } else {
                                            setWarnNote(
                                                `ข้าม "${raw.slice(0, 24)}" (รับเฉพาะ QR ที่ขึ้นต้นด้วย TH)`,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                    rafId = requestAnimationFrame(tick)
                }

                rafId = requestAnimationFrame(tick)
            } catch (err) {
                if (!active) return
                const message =
                    err instanceof DOMException && err.name === 'NotAllowedError'
                        ? 'ไม่ได้รับอนุญาตให้ใช้งานกล้อง กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์'
                        : 'ไม่สามารถเปิดกล้องได้ กรุณาตรวจสอบอุปกรณ์หรือสิทธิ์การใช้งาน'
                setCameraError(message)
            }
        }

        void startCamera()

        return () => {
            active = false
            if (rafId) cancelAnimationFrame(rafId)
            if (stream) {
                stream.getTracks().forEach((track) => track.stop())
            }
        }
    }, [])

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="สแกน QR Code พัสดุ"
        >
            <div
                className={`w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl ${
                    pausedScan ? 'cursor-pointer' : ''
                }`}
                onClick={(event) => {
                    event.stopPropagation()
                    if (pausedScan) resumeScanning()
                }}
            >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        <h3 className="text-base font-bold text-slate-900">
                            สแกน QR Code พัสดุ
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                            รองรับเฉพาะ QR Code ที่ขึ้นต้นด้วย{' '}
                            <span className="font-semibold text-[#168579]">TH</span> (ไม่สแกนบาร์โค้ด)
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation()
                            onClose()
                        }}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                        aria-label="ปิดหน้าต่างสแกน"
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="p-5">
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-950">
                        {cameraError ? (
                            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                                <svg className="mb-2 h-10 w-10 text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                                </svg>
                                <p className="text-sm font-medium text-rose-100">{cameraError}</p>
                            </div>
                        ) : (
                            <>
                                <video
                                    ref={videoRef}
                                    playsInline
                                    muted
                                    className="h-full w-full object-cover"
                                />
                                {!pausedScan ? (
                                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                        <div className="h-44 w-44 rounded-2xl border-2 border-[#34d399] shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]" />
                                    </div>
                                ) : (
                                    <div className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-slate-950/80 p-5 text-center text-white backdrop-blur-[2px]">
                                        {pausedScan.outcome === 'added' ? (
                                            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-400/50">
                                                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                                </svg>
                                            </div>
                                        ) : (
                                            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-amber-300 ring-2 ring-amber-400/50">
                                                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                                                </svg>
                                            </div>
                                        )}

                                        <span
                                            className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                                                pausedScan.outcome === 'added'
                                                    ? 'bg-emerald-500/25 text-emerald-300'
                                                    : 'bg-amber-500/25 text-amber-200'
                                            }`}
                                        >
                                            {pausedScan.outcome === 'added'
                                                ? 'รับแล้ว'
                                                : 'ซ้ำ (มีในรายการพักแล้ว)'}
                                        </span>

                                        <p className="mt-2 text-lg font-bold tracking-wide text-white tabular-nums">
                                            {pausedScan.pno}
                                        </p>

                                        <p className="mt-4 text-xs font-medium text-slate-300">
                                            แตะที่ว่างเพื่อเริ่มสแกนต่อ
                                        </p>
                                    </div>
                                )}
                            </>
                        )}
                        <canvas ref={canvasRef} className="hidden" />
                    </div>

                    {warnNote && !pausedScan && (
                        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                            {warnNote}
                        </div>
                    )}

                    <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-500 tabular-nums">
                            สแกนเพิ่มรอบนี้: <strong className="text-slate-900">{scannedCount}</strong> รายการ
                        </span>
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation()
                                onClose()
                            }}
                            className="cursor-pointer rounded-xl bg-[#168579] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#126E65]"
                        >
                            เสร็จสิ้น
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
