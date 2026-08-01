'use client'

import { Building2, ShieldCheck } from 'lucide-react'
import { getStoredSession } from '@/lib/auth-api'
import { useOrganization } from './OrganizationProvider'

const OWNER_TENANT_ID = 'ten_wisdombridge_technologies'

export default function AdminViewingBanner() {
  const { activeOrganization, organizations, selectOrganization } = useOrganization()
  const session = typeof window === 'undefined' ? null : getStoredSession()
  const isSuperAdmin = session?.user.roles.includes('super_admin')
  if (!isSuperAdmin || !activeOrganization || activeOrganization.tenant_id === OWNER_TENANT_ID) return null

  const ownerOrganization = organizations.find((item) => item.tenant_id === OWNER_TENANT_ID)

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 py-2.5 text-[#694b12]" role="status">
      <span className="grid size-8 place-items-center rounded-xl bg-[#f6d896] text-[#6f4c00]"><ShieldCheck size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">Viewing <strong>{activeOrganization.name}</strong> as a customer organization.</p>
      </div>
      {ownerOrganization && (
        <button onClick={() => selectOrganization(ownerOrganization)} className="inline-flex items-center gap-2 rounded-xl border border-[#dfbd70] bg-white px-3 py-2 text-xs font-bold text-[#694b12] transition hover:bg-[#fff4d6]">
          <Building2 size={14} />Return to WisdomBridge
        </button>
      )}
    </div>
  )
}
