import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useId, useState } from "react"
import { type AssetCategoryPublic, AssetsService } from "@/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/ui/loading-button"
import { extractErrorMessage } from "@/utils"

export function useAssetCategories(orgId: string, enabled = true) {
  return useQuery({
    queryKey: ["org", orgId, "asset-categories"],
    queryFn: async () =>
      (await AssetsService.listAssetCategories({ path: { org_id: orgId } }))
        .data,
    enabled,
  })
}

export function AddAssetCategory({
  orgId,
  onCreated,
}: {
  orgId: string
  onCreated?: (category: AssetCategoryPublic) => void
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [description, setDescription] = useState("")
  const queryKey = ["org", orgId, "asset-categories"]
  const create = useMutation({
    mutationFn: async () =>
      (
        await AssetsService.createAssetCategory({
          path: { org_id: orgId },
          body: {
            name: name.trim(),
            code: code.trim(),
            description: description.trim() || null,
          },
        })
      ).data,
    onSuccess: (category) => {
      queryClient.setQueryData(
        queryKey,
        (
          previous: { data: AssetCategoryPublic[]; count: number } | undefined,
        ) => {
          const data = [
            ...(previous?.data ?? []).filter((item) => item.id !== category.id),
            category,
          ]
          return { data, count: data.length }
        },
      )
      void queryClient.invalidateQueries({ queryKey })
      onCreated?.(category)
      setOpen(false)
    },
  })
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (create.isPending) return
        if (next) {
          setName("")
          setCode("")
          setDescription("")
          create.reset()
        }
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          Add category
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add asset category</DialogTitle>
          <DialogDescription>
            Categories are available to assets in this organization.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (!create.isPending && name.trim() && code.trim()) create.mutate()
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={`${id}-name`}>Category name</Label>
            <Input
              id={`${id}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={100}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-code`}>Category code</Label>
            <Input
              id={`${id}-code`}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
              maxLength={40}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-description`}>Description (optional)</Label>
            <Input
              id={`${id}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={300}
            />
          </div>
          {create.error && (
            <p role="alert" className="text-sm text-critical">
              {extractErrorMessage(create.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <LoadingButton
              type="submit"
              loading={create.isPending}
              disabled={!name.trim() || !code.trim()}
            >
              Create category
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AssetCategories({
  orgId,
  canManage,
}: {
  orgId: string
  canManage: boolean
}) {
  const categories = useAssetCategories(orgId)
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Asset categories</h2>
        {canManage && <AddAssetCategory orgId={orgId} />}
      </div>
      {categories.isPending ? (
        <p role="status">Loading categories</p>
      ) : categories.error ? (
        <p role="alert">{extractErrorMessage(categories.error)}</p>
      ) : categories.data.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No categories yet. Assets can be registered as Uncategorized.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {categories.data.data.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-baseline gap-x-3 px-3 py-2"
            >
              <span>{item.name}</span>
              <span className="orbital-mono text-xs text-muted-foreground">
                {item.code}
              </span>
              {item.description && (
                <span className="text-sm text-muted-foreground">
                  {item.description}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
