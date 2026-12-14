import { DEPARTMENTS } from './ticketUtils.js';

/**
 * Tính toán 4 chỉ số KPI và phân bổ lỗi theo 4 bộ phận (GV, EC, AC, B2B).
 * @param {Array<Record<string, any>>} tickets
 * @returns {{
 *   total: number,
 *   urgentPending: number,
 *   inProgress: number,
 *   resolved: number,
 *   byDepartment: Record<'GV' | 'EC' | 'AC' | 'B2B', number>
 * }}
 */
export function computeAdminStats(tickets = []) {
  const byDepartment = {
    GV: 0,
    EC: 0,
    AC: 0,
    B2B: 0,
  };

  let total = 0;
  let urgentPending = 0;
  let inProgress = 0;
  let resolved = 0;

  for (const ticket of tickets) {
    if (!ticket) continue;
    total += 1;

    const status = String(ticket.status ?? 'Mới tiếp nhận').trim();
    const severity = String(ticket.severity ?? ticket.priority ?? 'Trung bình').trim();
    const dept = String(ticket.department ?? '').trim();

    if (severity === 'Khẩn cấp' && (status === 'Mới tiếp nhận' || status === 'Chờ xử lý')) {
      urgentPending += 1;
    }
    if (status === 'Đang kiểm tra') {
      inProgress += 1;
    } else if (status === 'Đã xử lý' || status === 'Đã khắc phục') {
      resolved += 1;
    }

    if (DEPARTMENTS.includes(dept)) {
      byDepartment[dept] += 1;
    }
  }

  return {
    total,
    urgentPending,
    inProgress,
    resolved,
    byDepartment,
  };
}
