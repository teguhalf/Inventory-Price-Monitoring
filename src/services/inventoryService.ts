import { supabase } from './supabase';
import { itemSearchFilter } from '../utils/search';
import { generateRandomItemCode } from '../utils/itemCode';
import type { InventoryItem } from '../types/database';

const BUCKET = 'item-images';
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// In-memory cache for signed URLs to avoid redundant requests
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedItemImageUrl(photoPath: string | null): Promise<string | null> {
  if (!photoPath) return null;

  const cached = signedUrlCache.get(photoPath);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(photoPath, 3600);

  if (error || !data?.signedUrl) {
    return null;
  }

  signedUrlCache.set(photoPath, {
    url: data.signedUrl,
    expiresAt: Date.now() + 3600 * 1000,
  });

  return data.signedUrl;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return 'Format gambar harus JPEG, JPG, PNG, atau WebP.';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Ukuran file asli melebihi batas maksimal 5 MB.';
  }
  return null;
}

export async function uploadItemImage(blob: Blob): Promise<string> {
  if (blob.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Ukuran gambar hasil kompresi melebihi 5 MB.');
  }

  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const fileName = `items/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

  const { data, error } = await supabase.storage.from(BUCKET).upload(fileName, blob, {
    contentType: blob.type || 'image/webp',
    upsert: false,
  });

  if (error) {
    throw new Error(`Gagal mengunggah foto: ${error.message}`);
  }

  return data.path;
}

export async function deleteItemImage(photoPath: string | null): Promise<void> {
  if (!photoPath) return;
  signedUrlCache.delete(photoPath);
  await supabase.storage.from(BUCKET).remove([photoPath]);
}

export async function fetchItems(
  status: 'active' | 'inactive' = 'active',
  searchQuery = ''
): Promise<InventoryItem[]> {
  let query = supabase
    .from('items')
    .select('*')
    .eq('is_active', status === 'active')
    .order('updated_at', { ascending: false });

  const trimmed = searchQuery.trim();
  if (trimmed) {
    query = query.or(itemSearchFilter(trimmed));
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as InventoryItem[];
}

export async function fetchActiveItems(searchQuery = ''): Promise<InventoryItem[]> {
  return fetchItems('active', searchQuery);
}

export async function generateUniqueItemCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateRandomItemCode();
    const { data, error } = await supabase
      .from('items')
      .select('id')
      .eq('item_code', candidate)
      .maybeSingle();

    if (error) {
      // Fallback to generated candidate if query fails
      return candidate;
    }
    if (!data) {
      return candidate;
    }
  }
  return generateRandomItemCode();
}

export async function fetchItemById(id: string): Promise<InventoryItem | null> {
  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return data as InventoryItem | null;
}

export interface CreateItemPayload {
  item_code: string;
  item_name: string;
  category: string;
  specification: string;
  unit: string;
  current_price: number;
  photo_path: string | null;
}

export async function createItem(payload: CreateItemPayload): Promise<{ item_id: string }> {
  const { data, error } = await supabase.rpc('create_item_with_initial_history', {
    p_item_code: payload.item_code,
    p_item_name: payload.item_name,
    p_category: payload.category,
    p_specification: payload.specification,
    p_unit: payload.unit,
    p_current_price: payload.current_price,
    p_photo_path: payload.photo_path,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data as { item_id: string };
}

export interface UpdateItemPayload {
  item_id: string;
  item_code: string;
  item_name: string;
  category: string;
  specification: string;
  unit: string;
  new_price: number;
  change_note: string;
  photo_path: string | null;
}

export interface UpdateItemResult {
  item_id: string;
  price_changed: boolean;
  price_history_id: string | null;
}

export async function updateItemWithPriceChange(
  payload: UpdateItemPayload
): Promise<UpdateItemResult> {
  const { data, error } = await supabase.rpc('update_item_with_price_change', {
    p_item_id: payload.item_id,
    p_item_code: payload.item_code,
    p_item_name: payload.item_name,
    p_category: payload.category,
    p_specification: payload.specification,
    p_unit: payload.unit,
    p_new_price: payload.new_price,
    p_change_note: payload.change_note || null,
    p_photo_path: payload.photo_path,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data as UpdateItemResult;
}

export async function softDeleteItem(itemId: string): Promise<void> {
  const { error } = await supabase.rpc('soft_delete_item', {
    p_item_id: itemId,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function reactivateItem(itemId: string): Promise<void> {
  const { error } = await supabase.rpc('reactivate_item', {
    p_item_id: itemId,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function hardDeleteItem(itemId: string): Promise<void> {
  const { data, error } = await supabase.rpc('hard_delete_item', {
    p_item_id: itemId,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (typeof data === 'string' && data) {
    await deleteItemImage(data);
  }
}
