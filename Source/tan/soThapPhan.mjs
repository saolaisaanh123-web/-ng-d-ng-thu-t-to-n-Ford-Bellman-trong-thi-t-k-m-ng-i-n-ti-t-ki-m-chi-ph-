// Phép cộng/trừ theo đơn vị thập phân chung, dùng cho dijkstra.mjs và soSanhPhi.mjs.
// Cách làm giống Bellman–Ford của Hoàng: 0,1 + 0,2 cho đúng 0,3.

export function failure(code, message) {
  return Object.assign(new Error(message), { code });
}

// Số thập phân = units × 10^exponent (đọc được cả ký pháp 1e-7 và 1e+21).
function decimalParts(value) {
  const [mantissa, power = "0"] = String(value).split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  return { units: BigInt(whole + fraction), exponent: Number(power) - fraction.length };
}

function unitsAt(parts, exponent) {
  return parts.units * 10n ** BigInt(parts.exponent - exponent);
}

function combine(a, b, sign) {
  const left = decimalParts(a);
  const right = decimalParts(b);
  const exponent = Math.min(left.exponent, right.exponent);
  const units = unitsAt(left, exponent) + BigInt(sign) * unitsAt(right, exponent);
  return { units, exponent, value: Number(units + "e" + exponent) };
}

// a + b. Ném COST_OUT_OF_RANGE nếu tổng không lưu đúng trong kiểu Number.
export function addExact(a, b) {
  if (b === 0) return a;
  if (a === 0) return b;
  const sum = a + b;
  if (Number.isSafeInteger(a) && Number.isSafeInteger(b) && Number.isSafeInteger(sum)) return sum;
  const { units, exponent, value } = combine(a, b, 1);
  if (Number.isFinite(value)) {
    const stored = decimalParts(value);
    const common = Math.min(exponent, stored.exponent);
    if (unitsAt({ units, exponent }, common) === unitsAt(stored, common)) return value;
  }
  throw failure("COST_OUT_OF_RANGE", "Tổng phí nằm ngoài phạm vi hoặc độ chính xác của kiểu Number.");
}

// a − b. Dùng để hiển thị chênh lệch phí nên nếu hiệu thập phân không lưu đúng
// được thì trả a − b thông thường; chỉ ném lỗi khi kết quả không hữu hạn.
export function subtractExact(a, b) {
  if (a === b) return 0;
  if (b === 0) return a;
  const plain = a - b;
  if (Number.isSafeInteger(a) && Number.isSafeInteger(b) && Number.isSafeInteger(plain)) return plain;
  const { value } = combine(a, b, -1);
  const result = Number.isFinite(value) ? value : plain;
  if (!Number.isFinite(result)) {
    throw failure("COST_OUT_OF_RANGE", "Chênh lệch phí nằm ngoài phạm vi của kiểu Number.");
  }
  return result;
}
