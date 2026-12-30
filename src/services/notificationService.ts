import { supabase } from './supabase';
import type { TelegramSubscription } from '../types/database';

export async function triggerProcessNotifications(): Promise<{
  processed?: number;
  sent?: number;
  failed?: number;
} | null> {
  try {
    const { data, error } = await supabase.functions.invoke('process-notifications', {
      body: {},
    });
    if (error) {
      console.warn('Notification dispatcher trigger warning:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('Notification dispatcher unavailable:', err);
    return null;
  }
}

export async function createTelegramLinkToken(): Promise<{
  deep_link: string;
  expires_at: string;
}> {
  const { data, error } = await supabase.functions.invoke('create-telegram-link-token', {
    body: {},
  });

  if (error) {
    throw new Error(error.message || 'Gagal membuat tautan Telegram.');
  }

  if (!data?.deep_link) {
    throw new Error('Respon server tidak valid saat membuat tautan Telegram.');
  }

  return data as { deep_link: string; expires_at: string };
}

export async function getTelegramSubscription(
  userId: string
): Promise<TelegramSubscription | null> {
  const { data, error } = await supabase
    .from('telegram_subscriptions')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as TelegramSubscription | null;
}

export async function disconnectTelegram(userId: string): Promise<void> {
  const { error } = await supabase
    .from('telegram_subscriptions')
    .delete()
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
