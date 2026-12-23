'use client';

import React, { useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Category, State } from '@/lib/admin/store';
import { productImage } from '@/lib/admin/store';
import { categoryService } from '@/services/categories';
import { ApiError } from '@/lib/http';
import { PageHeading } from '@/components/admin/layout/page-heading';
import { StatusBadge } from '@/components/admin/shared/status-badge';
import { formatDate } from '@/components/admin/shared/formatters';
import { Modal } from '@/components/admin/admin-extras';
import { AdminRefreshButton } from '@/components/admin/shared/AdminRefreshButton';
import { ImageUploadField, type UploadedImageValue } from '@/components/admin/shared/image-upload-field';
import { resolveCategoryImagePayload } from '@/services/uploads';

interface CategoriesViewProps {
  data: State;
  update: (fn: (s: State) => State) => void;
}

export function CategoriesView(_props: CategoriesViewProps) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Category | null | false>(false);
  const [modalError, setModalError] = useState('');
  // Optional image upload state (ImageKit via POST /admin/image-upload, type=category).
  // Keep URL + fileId together; only set after a successful upload.
  const [uploadedImage, setUploadedImage] = useState<UploadedImageValue | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // 1. React Query fetch with automatic caching, deduplication & zero infinite loops.
  //    Categories list uses its own key ['categories','list'] (full Category shape);
  //    the Products page uses ['categories','options'] — both under the ['categories'] root
  //    so invalidating ['categories'] refreshes both, but their caches are isolated.
  const { data: categories = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['categories', 'list'],
    queryFn: async () => {
      const res = await categoryService.getAll();
      const list = res?.data || [];
      return list.map((cat: any): Category => ({
        id: cat._id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description || '',
        image: cat.image || productImage(0),
        active: cat.isActive ?? true,
        created: cat.createdAt ? cat.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
        productCount: typeof cat.productCount === 'number' ? cat.productCount : 0,
      }));
    },
  });

  // 2. React Query Mutation: Create / Update
  const saveMutation = useMutation({
    mutationFn: async ({
      isEditing,
      id,
      payload,
    }: {
      isEditing: boolean;
      id?: string;
      payload: any;
    }) => {
      if (isEditing && id) {
        return categoryService.update(id, payload);
      }
      return categoryService.create(payload);
    },
    onSuccess: (res, variables) => {
      // Category mutations -> Categories + Products + Dashboard.
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditing(false);
      setModalError('');
      // Use actual backend message instead of hardcoding
      const backendMessage = res?.message || (variables.isEditing ? 'Category updated' : 'Category created');
      toast.success(backendMessage);
    },
    onError: (err: any) => {
      const msg = err instanceof ApiError ? (err.message || 'Operation failed') : (err?.message || 'Could not save category');
      setModalError(msg);
      toast.error(msg);
    },
  });

  // 3. React Query Mutation: Toggle Status
  const statusMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      categoryService.updateStatus(id, active),
    onSuccess: (res) => {
      // Category mutations -> Categories + Products + Dashboard.
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      // Use actual backend message
      toast.success(res?.message || 'Category status updated successfully');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to update category status');
    },
  });

  // 4. React Query Mutation: Delete
  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoryService.delete(id),
    onSuccess: (res) => {
      // Category mutations -> Categories + Products + Dashboard.
      // Refresh category + product queries; backend re-attaches counts & unlinks products.
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });

      // Backend returns { success, message, data: { softDeleted, message } }.
      const payload = (res?.data ?? {}) as { softDeleted?: boolean; message?: string };
      const softDeleted = Boolean(payload.softDeleted);
      const message =
        res?.message ??
        payload.message ??
        (softDeleted
          ? 'Category has associated products, so it was deactivated instead of deleted.'
          : 'Category deleted successfully');
      toast.success(message);
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Could not delete category');
    },
  });

  // No dummy fallback: show only real backend data. Empty list -> empty state; error -> error state.
  const displayList = categories;
  const filteredList = displayList.filter((c) =>
    `${c.name} ${c.description}`.toLowerCase().includes(query.toLowerCase())
  );

  // Reset image-upload state whenever the modal target changes (open/close/switch).
  React.useEffect(() => {
    setUploadedImage(null);
    setUploadingImage(false);
  }, [editing]);

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saveMutation.isPending) return;
    if (uploadingImage) {
      setModalError('Please wait for the image upload to finish before saving.');
      return;
    }
    setModalError('');

    const form = new FormData(e.currentTarget);
    const name = String(form.get('name')).trim();
    const description = String(form.get('description'));
    const defaultImage = productImage(0);
    // The manual field is prefilled with the current display image or the default placeholder.
    // Do NOT send image back on an unchanged edit: preserves canonical stored URL + imageFileId.
    const initialManualImage = (editing ? editing.image : '') || defaultImage;
    const manualImage = String(form.get('image') || '');
    const imagePayload = resolveCategoryImagePayload({
      isEditing: Boolean(editing && editing.id),
      uploadedImage,
      manualImageUrl: manualImage,
      initialImageUrl: initialManualImage,
      fallbackUrl: defaultImage,
    });

    const active = form.get('active') === 'on';

    saveMutation.mutate({
      isEditing: Boolean(editing && editing.id),
      id: editing ? editing.id : undefined,
      payload: {
        name,
        description,
        ...imagePayload,
        isActive: active,
        isVisible: active,
      },
    });
  };

  const toggleStatus = (category: Category) => {
    statusMutation.mutate({ id: category.id, active: !category.active });
  };

  const removeCategory = (category: Category) => {
    // No frontend dummy-data guard. The backend decides hard vs soft delete
    // based on actual linked products in the database.
    if (!confirm(`Delete ${category.name}? If it has linked products it will be deactivated instead of permanently removed.`)) return;
    deleteMutation.mutate(category.id);
  };

  return (
    <>
      <PageHeading
        eyebrow="CATALOGUE CONTROL"
        title="Categories"
        description="Organize your collections and control what appears on your website."
        action={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <AdminRefreshButton queryKeys={[['categories']]} />
            <button
              className="primary-button"
              onClick={() => {
                setModalError('');
                setEditing(null);
              }}
            >
              <Plus size={16} /> Create category
            </button>
          </div>
        }
      />

      {isError && !isLoading && (
        <div className="form-error" role="alert" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>
            {error instanceof ApiError ? (error.message || 'Could not load categories.') : 'Could not load categories.'}
          </span>
          <button type="button" className="secondary-button compact" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel content-panel">
        <div className="list-toolbar">
          <div>
            <strong>{displayList.length} collections</strong>
            <span> · {displayList.filter((c) => c.active).length} active</span>
            {isLoading && <span style={{ marginLeft: 8, opacity: 0.6 }}>(Syncing...)</span>}
            {isError && <span style={{ marginLeft: 8, opacity: 0.6 }}>(Sync failed)</span>}
          </div>
          <label className="inline-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search categories"
            />
          </label>
        </div>

        <div className="category-grid">
          {filteredList.map((c) => (
            <article className="category-card" key={c.id}>
              <div className="category-cover">
                <img
                  src={c.image}
                  alt={c.name}
                  loading="lazy"
                  onError={(e) => {
                    const fallback = productImage(0);
                    if (e.currentTarget.src === fallback) return;
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = fallback;
                  }}
                />
                <StatusBadge value={c.active ? 'Active' : 'Inactive'} />
                <button
                  className="icon-button category-edit"
                  aria-label={`Edit ${c.name}`}
                  onClick={() => {
                    setModalError('');
                    setEditing(c);
                  }}
                >
                  <Pencil size={15} />
                </button>
              </div>
              <div className="category-body">
                <div className="category-title">
                  <h3>{c.name}</h3>
                  <span>
                    {c.productCount ?? 0} products
                  </span>
                </div>
                <p>{c.description}</p>
                <div className="category-meta">
                  <span>/{c.slug}</span>
                  <span>Created {formatDate(c.created)}</span>
                </div>
                <div className="category-actions">
                  <button
                    className="secondary-button compact"
                    onClick={() => {
                      setModalError('');
                      setEditing(c);
                    }}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    className="secondary-button compact"
                    onClick={() => toggleStatus(c)}
                    disabled={statusMutation.isPending}
                  >
                    {c.active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    className="icon-button danger-icon"
                    aria-label="Delete category"
                    onClick={() => removeCategory(c)}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
        {!isLoading && !isError && categories.length === 0 && (
          <div className="empty-state">No categories yet.</div>
        )}
        {!isLoading && !isError && categories.length > 0 && filteredList.length === 0 && (
          <div className="empty-state">No categories match your search.</div>
        )}
      </section>

      {editing !== false && (
        <Modal
          title={editing ? 'Edit category' : 'Create category'}
          onClose={() => setEditing(false)}
        >
          <form className="admin-form" onSubmit={save}>
            {modalError && (
              <div className="form-error" role="alert">
                {modalError}
              </div>
            )}
            <div className="form-grid">
              <label>
                Category name
                <input
                  name="name"
                  defaultValue={editing?.name}
                  required
                  disabled={saveMutation.isPending}
                />
              </label>
              <label>
                Slug
                <input
                  name="slug"
                  defaultValue={editing?.slug}
                  placeholder="auto-generated by backend"
                  disabled={saveMutation.isPending}
                />
              </label>
              <label className="full-field">
                Description
                <textarea
                  name="description"
                  defaultValue={editing?.description}
                  rows={3}
                  disabled={saveMutation.isPending}
                />
              </label>
              <label>
                Image URL
                <input
                  name="image"
                  defaultValue={editing?.image || productImage(0)}
                  disabled={saveMutation.isPending || uploadingImage}
                />
              </label>
              <ImageUploadField
                key={editing ? `edit-${editing.id}` : 'create'}
                type="category"
                disabled={saveMutation.isPending}
                onUploadedImageChange={setUploadedImage}
                onUploadingChange={setUploadingImage}
                helperText={
                  uploadedImage
                    ? 'Uploaded image will be used and takes priority over the Image URL above.'
                    : 'Optional. Drag & drop or browse. JPEG, PNG or WebP. Max 3 MB. An uploaded image takes priority over the Image URL above.'
                }
              />
              <label className="toggle-field">
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={editing?.active ?? true}
                  disabled={saveMutation.isPending}
                />{' '}
                Visible on website
              </label>
            </div>
            <div className="modal-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setEditing(false)}
                disabled={saveMutation.isPending}
              >
                Cancel
              </button>
              <button className="primary-button" type="submit" disabled={saveMutation.isPending || uploadingImage}>
                {saveMutation.isPending ? 'Saving...' : uploadingImage ? 'Uploading image...' : 'Save category'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
