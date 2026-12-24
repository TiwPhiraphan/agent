import { createRoot } from 'react-dom/client'
import Router from './router.tsx'
import './tailwind.css'

createRoot(document.getElementById('root') as HTMLDivElement).render(<Router />)