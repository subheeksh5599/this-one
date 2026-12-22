// Compares every descriptor in A with every one in B and keeps the best two for each side, in one pass.
// Rows are padded to 32 or 64 bytes. Results: [index, best, second] as i32 triples, A's rows then B's.
export function memory_need(bytes: i32): void {
  const pages = ((bytes + 65535) >>> 16) - memory.size();
  if (pages > 0) memory.grow(pages);
}

export function match(a: usize, na: i32, b: usize, nb: i32, stride: i32, out: usize): void {
  const outB: usize = out + na * 12;
  for (let j = 0; j < nb; j++) {
    const p = outB + j * 12;
    store<i32>(p, -1);
    store<i32>(p, 9999, 4);
    store<i32>(p, 9999, 8);
  }
  const wide = stride == 64;
  for (let i = 0; i < na; i++) {
    const pa = a + i * stride;
    const a0 = v128.load(pa);
    const a1 = v128.load(pa, 16);
    const a2 = wide ? v128.load(pa, 32) : i8x16.splat(0);
    const a3 = wide ? v128.load(pa, 48) : i8x16.splat(0);
    let index = -1;
    let best = 9999;
    let second = 9999;
    let pb = b;
    let p = outB;
    for (let j = 0; j < nb; j++) {
      let sum = i8x16.add(
        i8x16.popcnt(v128.xor(a0, v128.load(pb))),
        i8x16.popcnt(v128.xor(a1, v128.load(pb, 16))),
      );
      if (wide) {
        sum = i8x16.add(sum, i8x16.add(
          i8x16.popcnt(v128.xor(a2, v128.load(pb, 32))),
          i8x16.popcnt(v128.xor(a3, v128.load(pb, 48))),
        ));
      }
      const quad = i32x4.extadd_pairwise_i16x8_u(i16x8.extadd_pairwise_i8x16_u(sum));
      const pair = i64x2.add(quad, i8x16.shuffle(quad, quad, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7));
      const d = i32x4.extract_lane(pair, 0) + i32x4.extract_lane(pair, 1);
      if (d < best) {
        second = best;
        best = d;
        index = j;
      } else if (d < second) {
        second = d;
      }
      if (d < load<i32>(p, 4)) {
        store<i32>(p, load<i32>(p, 4), 8);
        store<i32>(p, d, 4);
        store<i32>(p, i);
      } else if (d < load<i32>(p, 8)) {
        store<i32>(p, d, 8);
      }
      pb += stride;
      p += 12;
    }
    const q = out + i * 12;
    store<i32>(q, index);
    store<i32>(q, best, 4);
    store<i32>(q, second, 8);
  }
}
