'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { LoginModal } from '@/components/auth/LoginModal'

const LandingPage = dynamic(() => import('@/components/LandingPage'), { ssr: false })

export default function HomePage() {
  const [loginOpen, setLoginOpen] = useState(false)

  return (
    <>
      <LandingPage onLaunch={() => setLoginOpen(true)} />
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </>
  )
}
