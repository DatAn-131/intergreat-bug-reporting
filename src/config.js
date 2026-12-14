const ENV_WEBHOOK_URL =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.VITE_GOOGLE_SCRIPT_URL
    ? String(import.meta.env.VITE_GOOGLE_SCRIPT_URL).trim()
    : '';

export const DEFAULT_WEBHOOK_URL =
  ENV_WEBHOOK_URL ||
  'https://script.google.com/macros/s/AKfycbwdkYqWiWA1c3yrCaamxsi017tG2NbJyOgkLfemP27TdQ7eQlwUdFQHO0l-teU9F4_5/exec';

export const DEFAULT_ADMIN_PIN = '1312003';

export const WEBHOOK_STORAGE_KEY = 'err_webhook_url_v1';
export const ADMIN_SESSION_KEY = 'err_admin_unlocked_v1';
export const SENDER_STORAGE_KEY = 'err_sender_info_v1';

export const SEVERITY_LEVELS = ['Khẩn cấp', 'Cao', 'Trung bình', 'Thấp'];
export const TICKET_STATUSES = ['Mới tiếp nhận', 'Đang kiểm tra', 'Đã xử lý'];
