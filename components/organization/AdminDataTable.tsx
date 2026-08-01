'use client'

import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'

export function AdminDataTable({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={`overflow-hidden rounded-[24px] border border-[#d8e0ec] bg-white ${className}`}>{children}</div>
}

export function AdminTableToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  countLabel,
  controls,
}: {
  search?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  countLabel?: string
  controls?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#e7ecf3] px-5 py-4 md:flex-row md:items-center md:justify-between">
      <div className="flex w-full flex-col gap-3 md:flex-row md:items-center">
        {typeof search === 'string' && onSearchChange && (
          <div className="relative w-full md:max-w-sm">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#98a2b3]" />
            <input
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
              className="h-11 w-full rounded-2xl border border-[#d7deea] bg-[#f8faff] pl-10 pr-3.5 text-sm text-[#152033] outline-none transition focus:border-[#76a9ff] focus:bg-white focus:ring-2 focus:ring-[#eaf1ff]"
            />
          </div>
        )}
        {controls}
      </div>

      {countLabel && <p className="shrink-0 text-xs font-semibold text-[#667085]">{countLabel}</p>}
    </div>
  )
}

export function AdminTableScroller({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>
}

export function AdminTable({
  children,
  minWidth,
}: {
  children: ReactNode
  minWidth: string
}) {
  return <table style={{ minWidth }} className="w-full table-fixed border-collapse text-left">{children}</table>
}

export function AdminTableHead({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <th className={`px-4 py-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#667085] ${className}`}>{children}</th>
}

export function AdminTableCell({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <td className={`px-4 py-3.5 text-sm text-[#475467] ${className}`}>{children}</td>
}

export function AdminTableEmpty({
  colSpan,
  icon,
  title,
  detail,
}: {
  colSpan: number
  icon?: ReactNode
  title: string
  detail?: string
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-14 text-center">
        <div className="mx-auto max-w-sm">
          {icon && <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f0f4fa] text-[#8a98ab]">{icon}</span>}
          <p className="mt-3 text-sm font-bold text-[#344054]">{title}</p>
          {detail && <p className="mt-1 text-xs leading-6 text-[#667085]">{detail}</p>}
        </div>
      </td>
    </tr>
  )
}

export function AdminTablePagination({
  currentPage,
  pageCount,
  total,
  pageSize,
  onPrevious,
  onNext,
}: {
  currentPage: number
  pageCount: number
  total: number
  pageSize: number
  onPrevious: () => void
  onNext: () => void
}) {
  const from = total === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const to = Math.min(currentPage * pageSize, total)

  return (
    <div className="flex items-center justify-between border-t border-[#e7ecf3] bg-white px-5 py-4">
      <p className="text-xs text-[#667085]">Showing {from}–{to} of {total}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={onPrevious} disabled={currentPage === 1} className="grid size-9 place-items-center rounded-xl border border-[#d7deea] bg-white text-[#667085] disabled:opacity-40">
          <ChevronLeft size={16} />
        </button>
        <span className="text-xs font-semibold text-[#344054]">Page {currentPage} of {pageCount}</span>
        <button type="button" onClick={onNext} disabled={currentPage === pageCount} className="grid size-9 place-items-center rounded-xl border border-[#d7deea] bg-white text-[#667085] disabled:opacity-40">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
