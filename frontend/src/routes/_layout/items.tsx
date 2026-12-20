import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { PackageOpen } from "lucide-react"
import { Suspense } from "react"

import { ItemsService } from "@/client"
import { DataTable } from "@/components/Common/DataTable"
import { PageHeader } from "@/components/Common/PageHeader"
import { EmptyState } from "@/components/Common/StateFeedback"
import AddItem from "@/components/Items/AddItem"
import { columns } from "@/components/Items/columns"
import PendingItems from "@/components/Pending/PendingItems"

function getItemsQueryOptions() {
  return {
    queryFn: async () =>
      (await ItemsService.readItems({ query: { skip: 0, limit: 100 } })).data,
    queryKey: ["items"],
  }
}

export const Route = createFileRoute("/_layout/items")({
  component: Items,
  head: () => ({
    meta: [
      {
        title: "Items — AssetOrbit",
      },
    ],
  }),
})

function ItemsTableContent() {
  const { data: items } = useSuspenseQuery(getItemsQueryOptions())

  if (items.data.length === 0) {
    return (
      <EmptyState
        icon={<PackageOpen className="size-5" aria-hidden="true" />}
        title="No items yet"
        description="Add your first workspace item to begin tracking records."
      />
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 orbital-shadow-subtle">
      <DataTable columns={columns} data={items.data} />
    </div>
  )
}

function ItemsTable() {
  return (
    <Suspense fallback={<PendingItems />}>
      <ItemsTableContent />
    </Suspense>
  )
}

function Items() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Items"
        description="Create and manage your workspace items."
        actions={<AddItem />}
      />
      <ItemsTable />
    </div>
  )
}
