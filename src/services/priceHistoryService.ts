import { supabase } from './supabase';
import type { PriceHistory } from '../types/database';

export async function fetchPriceHistoryByItem(itemId: string): Promise<PriceHistory[]> {
  const { data, error } = await supabase
    .from('price_history')
    .select(
      `
      *,
      profiles:changed_by (id, full_name, email)
    `
    )
    .eq('item_id', itemId)
    .order('changed_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as PriceHistory[];
}

export async function fetchPriceHistoryInRange(
  startDateIso: string,
  endDateIso: string
): Promise<PriceHistory[]> {
  const { data, error } = await supabase
    .from('price_history')
    .select(
      `
      *,
      items:item_id (id, item_code, item_name, category, unit, photo_path),
      profiles:changed_by (id, full_name, email)
    `
    )
    .eq('change_type', 'update')
    .gte('changed_at', startDateIso)
    .lte('changed_at', endDateIso)
    .order('changed_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as PriceHistory[];
}
