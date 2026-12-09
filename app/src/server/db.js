export function fromD1(d1) {
  if (!d1) throw new Error("The D1 database binding DB is not set.");
  return {
    async first(sql, ...params) {
      const row = await d1.prepare(sql).bind(...params).first();
      return row ?? null;
    },
    async all(sql, ...params) {
      const res = await d1.prepare(sql).bind(...params).all();
      return res.results || [];
    },
    async run(sql, ...params) {
      return d1.prepare(sql).bind(...params).run();
    },
  };
}
