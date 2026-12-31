export type UserRole = 'admin' | 'user';

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_path: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  item_code: string;
  item_name: string;
  category: string | null;
  specification: string | null;
  unit: string | null;
  current_price: number;
  photo_path: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface PriceHistory {
  id: string;
  item_id: string;
  old_price: number | null;
  new_price: number;
  changed_by: string | null;
  change_note: string | null;
  change_type: 'initial' | 'update';
  changed_at: string;
  // Joined fields
  items?: Pick<InventoryItem, 'id' | 'item_code' | 'item_name' | 'category' | 'unit' | 'photo_path'>;
  profiles?: Pick<Profile, 'id' | 'full_name' | 'email'>;
}

export interface TelegramSubscription {
  id: string;
  user_id: string;
  chat_id: string;
  telegram_username?: string | null;
  telegram_first_name?: string | null;
  is_active: boolean;
  verified_at: string;
  created_at: string;
}

export type NotificationChannel = 'telegram' | 'email';
export type NotificationStatus = 'pending' | 'processing' | 'sent' | 'failed';

export interface NotificationOutbox {
  id: string;
  price_history_id: string;
  channel: NotificationChannel;
  recipient: string;
  payload: Record<string, unknown>;
  status: NotificationStatus;
  attempt_count: number;
  max_attempts: number;
  next_attempt_at: string;
  locked_at: string | null;
  sent_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  outbox_id: string;
  attempt_number: number;
  status: 'sent' | 'failed';
  provider_message_id: string | null;
  response_message: string | null;
  attempted_at: string;
}
