import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdminStats } from './adminStats.js';

test('computeAdminStats trả về 0 cho danh sách rỗng', () => {
  const stats = computeAdminStats([]);
  assert.deepEqual(stats, {
    total: 0,
    urgentPending: 0,
    inProgress: 0,
    resolved: 0,
    byDepartment: { GV: 0, EC: 0, AC: 0, B2B: 0 },
  });
});

test('computeAdminStats tính đúng 4 KPI và phân bổ 4 bộ phận', () => {
  const stats = computeAdminStats([
    { id: '#ERR-1', department: 'GV', severity: 'Khẩn cấp', status: 'Chờ xử lý' },
    { id: '#ERR-2', department: 'EC', severity: 'Khẩn cấp', status: 'Đang kiểm tra' },
    { id: '#ERR-3', department: 'EC', severity: 'Cao', status: 'Chờ xử lý' },
    { id: '#ERR-4', department: 'AC', severity: 'Trung bình', status: 'Đang kiểm tra' },
    { id: '#ERR-5', department: 'B2B', severity: 'Thấp', status: 'Đã khắc phục' },
    { id: '#ERR-6', department: 'GV', severity: 'Khẩn cấp', status: 'Chờ xử lý' },
  ]);

  assert.equal(stats.total, 6);
  assert.equal(stats.urgentPending, 2);
  assert.equal(stats.inProgress, 2);
  assert.equal(stats.resolved, 1);
  assert.deepEqual(stats.byDepartment, { GV: 2, EC: 2, AC: 1, B2B: 1 });
});
