'use client'
import dynamic from 'next/dynamic'

// Only in the browser, because the open tab is read from the address.
export default dynamic(() => import('./components/Fitness'), { ssr: false })
