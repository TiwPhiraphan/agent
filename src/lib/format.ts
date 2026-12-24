export function formatBalance(balance?: string | number | null): string {
    if (balance === undefined || balance === null || balance === '') {
        return '0.00'
    }
    const num = typeof balance === 'number' ? balance : Number(balance)
    if (Number.isNaN(num)) {
        return String(balance)
    }
    return num.toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })
}
