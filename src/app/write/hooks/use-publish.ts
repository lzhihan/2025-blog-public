import { useCallback } from 'react'
import { readFileAsText } from '@/lib/file-utils'
import { toast } from 'sonner'
import { pushBlog } from '../services/push-blog'
import { deleteBlog } from '../services/delete-blog'
import { useWriteStore, makeAutoSlug } from '../stores/write-store'
import { useAuthStore } from '@/hooks/use-auth'
import { invalidateBlogCache } from '@/lib/load-blog'

export function usePublish() {
	const { loading, setLoading, form, cover, images, attachments, mode, originalSlug, clearDraft } = useWriteStore()
	const { isAuth, setPrivateKey } = useAuthStore()

	const onChoosePrivateKey = useCallback(
		async (file: File) => {
			const pem = await readFileAsText(file)
			setPrivateKey(pem)
		},
		[setPrivateKey]
	)

	const onPublish = useCallback(async () => {
		try {
			setLoading(true)
			let effectiveForm = form
			if (mode === 'create' && !form.slug.trim()) {
				if (!form.title.trim()) {
					toast.error('请先填写标题')
					return
				}
				const slug = makeAutoSlug(form.title, form.date)
				useWriteStore.getState().updateForm({ slug })
				effectiveForm = { ...form, slug }
			}
			if (mode === 'create' && effectiveForm.slug) {
				try {
					const res = await fetch('/blogs/index.json', { cache: 'no-store' })
					if (res.ok) {
						const list = await res.json()
						if (Array.isArray(list) && list.some((it: any) => it?.slug === effectiveForm.slug)) {
							toast.error('该链接标识已被其他文章占用，请修改后再发布')
							return
						}
					}
				} catch {
					// 索引读取失败时以提交结果为准
				}
			}
			await pushBlog({
				form: effectiveForm,
				cover,
				images,
				attachments,
				mode,
				originalSlug
			})

			invalidateBlogCache(originalSlug || effectiveForm.slug)
			if (mode === 'create') {
				clearDraft()
			}
			const successMsg = mode === 'edit' ? '更新成功' : '发布成功'
			toast.success(successMsg)
		} catch (err: any) {
			console.error(err)
			toast.error(err?.message || '操作失败')
		} finally {
			setLoading(false)
		}
	}, [form, cover, images, attachments, mode, originalSlug, setLoading, clearDraft])

	const onDelete = useCallback(async () => {
		const targetSlug = originalSlug || form.slug
		if (!targetSlug) {
			toast.error('缺少 slug，无法删除')
			return
		}
		try {
			setLoading(true)
			await deleteBlog(targetSlug)
		} catch (err: any) {
			console.error(err)
			toast.error(err?.message || '删除失败')
		} finally {
			setLoading(false)
		}
	}, [form.slug, originalSlug, setLoading])

	return {
		isAuth,
		loading,
		onChoosePrivateKey,
		onPublish,
		onDelete
	}
}
