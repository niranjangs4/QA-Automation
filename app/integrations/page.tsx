'use client'

import dynamic from 'next/dynamic'

const ChatInterface = dynamic(() => import('@/components/chat/ChatInterface'), {
  ssr: false,
})

/** Integrations entry — full app shell with Integrations screen active (Jira Explore + Chrome execution). */
export default function IntegrationsRoute() {
  return <ChatInterface />
}
